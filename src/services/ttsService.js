'use strict';

/**
 * Text-to-Speech service.
 *
 * Supports two backends:
 *   1. ElevenLabs  — High-quality, human-sounding voice. Requests ulaw_8000
 *                    output so audio can be forwarded directly to Twilio with
 *                    no re-encoding. Requires ELEVENLABS_API_KEY.
 *   2. Twilio TTS  — Falls back to Twilio's built-in <Say> verb by injecting
 *                    a TwiML instruction into the live call via the REST API.
 *                    Used when USE_STREAMING=false or no ElevenLabs key set.
 *
 * The streaming mode (ElevenLabs) returns a raw ulaw Buffer.
 * The Twilio fallback returns null (Twilio handles playback internally).
 */

const https = require('https');
const config = require('../config');

/**
 * Synthesise `text` via ElevenLabs and return raw ulaw 8kHz Buffer.
 *
 * @param {string} text
 * @returns {Promise<Buffer>}
 */
async function synthesizeElevenLabs(text) {
  const voiceId = config.elevenLabsVoiceId;
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/stream?output_format=ulaw_8000`;

  const body = JSON.stringify({
    text,
    model_id: 'eleven_turbo_v2',
    voice_settings: {
      stability: 0.45,
      similarity_boost: 0.80,
      style: 0.0,
      use_speaker_boost: true,
    },
  });

  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        method: 'POST',
        headers: {
          'xi-api-key': config.elevenLabsApiKey,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        if (res.statusCode !== 200) {
          let errBody = '';
          res.on('data', (c) => (errBody += c));
          res.on('end', () =>
            reject(new Error(`ElevenLabs HTTP ${res.statusCode}: ${errBody}`))
          );
          return;
        }
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => resolve(Buffer.concat(chunks)));
      }
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

/**
 * Determine which backend to use and synthesise the text.
 *
 * In streaming mode: returns a raw ulaw Buffer to be sent over the WebSocket.
 * In Gather mode:    returns null (caller uses Twilio <Say> in TwiML directly).
 *
 * @param {string} text
 * @returns {Promise<Buffer|null>}
 */
async function synthesize(text) {
  if (config.useStreaming && config.elevenLabsApiKey) {
    return synthesizeElevenLabs(text);
  }
  // Gather mode — TTS is handled inline by Twilio's <Say> verb
  return null;
}

module.exports = { synthesize, synthesizeElevenLabs };
