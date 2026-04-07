'use strict';

/**
 * Twilio Media Stream WebSocket handler.
 *
 * One instance of this handler is created per inbound call when
 * USE_STREAMING=true. It bridges:
 *
 *   Twilio (audio in/out) ←→ Deepgram (STT) ←→ Claude (AI) ←→ ElevenLabs (TTS)
 *
 * Protocol notes:
 *  - Twilio sends JSON-framed events: connected, start, media, stop, mark
 *  - Audio is G.711 mu-law 8kHz mono, base64-encoded in the "media" event
 *  - We forward audio directly to Deepgram (same encoding), receive final
 *    transcripts, feed them to Claude, get a response, synthesise speech via
 *    ElevenLabs (ulaw_8000), and send it back to Twilio as media events.
 */

const config = require('../config');
const { createSttSession } = require('../services/speechService');
const { synthesizeElevenLabs } = require('../services/ttsService');
const { getDispatcherResponse } = require('../dispatcher');
const { dispatch } = require('../services/dispatchService');
const { getCall, deleteCall } = require('../stateStore');
const {
  toTwilioMediaEvent,
  toTwilioMarkEvent,
  toTwilioClearEvent,
} = require('../utils/audioUtils');

// Active sessions: streamSid → session object
const sessions = new Map();

/**
 * Called by the WebSocket server for each new connection.
 * @param {import('ws').WebSocket} ws
 */
function handleConnection(ws) {
  let session = null; // filled on 'start' event

  ws.on('message', async (rawData) => {
    let msg;
    try {
      msg = JSON.parse(rawData.toString());
    } catch {
      return;
    }

    switch (msg.event) {
      case 'connected':
        // Twilio handshake — nothing to do yet
        break;

      case 'start': {
        const { streamSid, callSid, customParameters } = msg.start;
        console.log(`[stream] Call started — callSid=${callSid} streamSid=${streamSid}`);

        const callData = getCall(callSid);
        // Pre-populate phone number from custom parameter if Twilio passes it
        if (customParameters?.callerNumber) {
          callData.state.phone_number = customParameters.callerNumber;
        }

        // Create Deepgram STT session
        const stt = createSttSession(config.deepgramApiKey);

        stt.on('transcript', async (text) => {
          console.log(`[stream] Transcript: "${text}"`);
          if (!session) return;

          try {
            // Get AI response
            const response = await getDispatcherResponse(callData, text);
            console.log(`[stream] Dispatcher: "${response}"`);

            // Check if dispatch was confirmed in this turn
            if (callData.state.dispatch_confirmed) {
              dispatch(callData.state).catch((err) =>
                console.error('[stream] Dispatch error:', err.message)
              );
            }

            // Synthesise and stream audio back
            await playResponse(ws, session.streamSid, response);
          } catch (err) {
            console.error('[stream] Response error:', err.message);
            await playResponse(ws, session.streamSid, "Sorry, one moment please.").catch(() => {});
          }
        });

        stt.on('error', (err) => {
          console.error('[stream] Deepgram error:', err.message);
        });

        session = { callSid, streamSid, callData, stt, speaking: false };
        sessions.set(streamSid, session);

        // Play the opening greeting immediately
        const greeting = "Locksmith service, how can I help you today?";
        callData.history.push({ role: 'assistant', content: greeting });
        playResponse(ws, streamSid, greeting).catch((err) =>
          console.error('[stream] Greeting TTS error:', err.message)
        );
        break;
      }

      case 'media':
        if (session?.stt) {
          session.stt.sendAudio(msg.media.payload);
        }
        break;

      case 'mark':
        // Twilio tells us when our audio finished playing
        if (session) session.speaking = false;
        break;

      case 'stop':
        cleanup(session);
        session = null;
        break;

      default:
        break;
    }
  });

  ws.on('close', () => {
    cleanup(session);
    session = null;
  });

  ws.on('error', (err) => {
    console.error('[stream] WebSocket error:', err.message);
    cleanup(session);
    session = null;
  });
}

/**
 * Synthesise text, chunk it into Twilio media events, and send over WS.
 * @param {import('ws').WebSocket} ws
 * @param {string} streamSid
 * @param {string} text
 */
async function playResponse(ws, streamSid, text) {
  if (!ws || ws.readyState !== 1 /* OPEN */) return;

  const audioBuffer = await synthesizeElevenLabs(text);

  // Clear any currently-playing audio before sending new response
  ws.send(toTwilioClearEvent(streamSid));

  // Twilio Media Stream expects audio in small chunks (≤ 20ms @ 8kHz = 160 bytes)
  const CHUNK_SIZE = 160;
  for (let offset = 0; offset < audioBuffer.length; offset += CHUNK_SIZE) {
    const chunk = audioBuffer.slice(offset, offset + CHUNK_SIZE);
    if (ws.readyState === 1) {
      ws.send(toTwilioMediaEvent(streamSid, chunk));
    }
  }

  // Send mark so we know when playback finishes
  ws.send(toTwilioMarkEvent(streamSid, `response-${Date.now()}`));
}

/**
 * Tear down a session cleanly.
 * @param {Object|null} session
 */
function cleanup(session) {
  if (!session) return;
  console.log(`[stream] Cleaning up session for callSid=${session.callSid}`);
  try { session.stt.close(); } catch {}
  sessions.delete(session.streamSid);
  deleteCall(session.callSid);
}

module.exports = { handleConnection };
