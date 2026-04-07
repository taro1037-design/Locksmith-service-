'use strict';

/**
 * Speech-to-Text service using Deepgram's real-time streaming API.
 *
 * Each phone call gets its own STT session. Audio chunks (ulaw 8kHz base64
 * payloads from Twilio) are forwarded directly to Deepgram. When Deepgram
 * finalises an utterance it emits a 'transcript' event with the text.
 *
 * Usage:
 *   const stt = createSttSession(apiKey);
 *   stt.on('transcript', (text) => { ... });
 *   stt.sendAudio(base64Payload);   // called for every Twilio media event
 *   stt.close();                    // called when the call ends
 */

const EventEmitter = require('events');
const WebSocket = require('ws');

const DEEPGRAM_URL =
  'wss://api.deepgram.com/v1/listen' +
  '?encoding=mulaw' +
  '&sample_rate=8000' +
  '&channels=1' +
  '&model=nova-2-phonecall' +
  '&language=en-US' +
  '&endpointing=500' +
  '&interim_results=false' +
  '&utterance_end_ms=1000' +
  '&smart_format=true';

/**
 * Create a new STT session backed by a Deepgram WebSocket.
 *
 * @param {string} apiKey - Deepgram API key
 * @returns {EventEmitter & { sendAudio(b64: string): void, close(): void }}
 */
function createSttSession(apiKey) {
  const emitter = new EventEmitter();
  let ready = false;
  const audioQueue = [];

  const ws = new WebSocket(DEEPGRAM_URL, {
    headers: { Authorization: `Token ${apiKey}` },
  });

  ws.on('open', () => {
    ready = true;
    // Drain any buffered audio that arrived before the WS opened
    for (const payload of audioQueue) {
      ws.send(Buffer.from(payload, 'base64'));
    }
    audioQueue.length = 0;
  });

  ws.on('message', (data) => {
    let msg;
    try {
      msg = JSON.parse(data.toString());
    } catch {
      return;
    }

    // Only care about final transcripts with actual content
    if (
      msg.type === 'Results' &&
      msg.is_final &&
      msg.channel?.alternatives?.[0]?.transcript
    ) {
      const text = msg.channel.alternatives[0].transcript.trim();
      if (text) emitter.emit('transcript', text);
    }
  });

  ws.on('error', (err) => {
    emitter.emit('error', err);
  });

  ws.on('close', () => {
    emitter.emit('close');
  });

  /**
   * Forward a base64-encoded ulaw audio chunk to Deepgram.
   * @param {string} base64Payload
   */
  function sendAudio(base64Payload) {
    const buf = Buffer.from(base64Payload, 'base64');
    if (ready && ws.readyState === WebSocket.OPEN) {
      ws.send(buf);
    } else {
      audioQueue.push(base64Payload);
    }
  }

  /**
   * Gracefully close the Deepgram connection.
   */
  function close() {
    if (ws.readyState === WebSocket.OPEN) {
      // Send close message per Deepgram protocol
      ws.send(JSON.stringify({ type: 'CloseStream' }));
      ws.close();
    }
  }

  emitter.sendAudio = sendAudio;
  emitter.close = close;

  return emitter;
}

module.exports = { createSttSession };
