'use strict';

/**
 * Minimal G.711 mu-law (ulaw) codec utilities.
 *
 * Twilio Media Streams transmit raw ulaw 8kHz mono audio as base64-encoded
 * payloads. Deepgram's STT accepts the same encoding directly. ElevenLabs can
 * return ulaw_8000 directly, so conversion is only needed when using a TTS
 * that outputs PCM or MP3.
 *
 * These routines implement the ITU-T G.711 standard for mu-law encoding.
 */

const MULAW_BIAS = 0x84;
const MULAW_CLIP = 32635;

/**
 * Encode a signed 16-bit PCM sample to an 8-bit mu-law byte.
 * @param {number} sample - Signed 16-bit integer
 * @returns {number} mu-law encoded byte (0–255)
 */
function encodeSample(sample) {
  let sign = 0;
  if (sample < 0) {
    sample = -sample;
    sign = 0x80;
  }
  if (sample > MULAW_CLIP) sample = MULAW_CLIP;
  sample += MULAW_BIAS;

  let exponent = 7;
  for (let expMask = 0x4000; (sample & expMask) === 0 && exponent > 0; exponent--, expMask >>= 1) {}

  const mantissa = (sample >> (exponent + 3)) & 0x0f;
  const mulawByte = ~(sign | (exponent << 4) | mantissa) & 0xff;
  return mulawByte;
}

/**
 * Decode an 8-bit mu-law byte to a signed 16-bit PCM sample.
 * @param {number} mulawByte - mu-law encoded byte (0–255)
 * @returns {number} Signed 16-bit PCM sample
 */
function decodeSample(mulawByte) {
  mulawByte = ~mulawByte;
  const sign = mulawByte & 0x80;
  const exponent = (mulawByte >> 4) & 0x07;
  const mantissa = mulawByte & 0x0f;
  let sample = ((mantissa << 3) + MULAW_BIAS) << exponent;
  sample -= MULAW_BIAS;
  return sign ? -sample : sample;
}

/**
 * Convert a Buffer of signed 16-bit LE PCM samples to mu-law bytes.
 * @param {Buffer} pcmBuffer - Raw PCM16LE buffer
 * @returns {Buffer} mu-law encoded buffer (half the size)
 */
function pcm16ToMulaw(pcmBuffer) {
  const sampleCount = Math.floor(pcmBuffer.length / 2);
  const mulawBuffer = Buffer.allocUnsafe(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    const sample = pcmBuffer.readInt16LE(i * 2);
    mulawBuffer[i] = encodeSample(sample);
  }
  return mulawBuffer;
}

/**
 * Convert a Buffer of mu-law bytes to signed 16-bit LE PCM samples.
 * @param {Buffer} mulawBuffer - mu-law encoded buffer
 * @returns {Buffer} PCM16LE buffer (double the size)
 */
function mulawToPcm16(mulawBuffer) {
  const pcmBuffer = Buffer.allocUnsafe(mulawBuffer.length * 2);
  for (let i = 0; i < mulawBuffer.length; i++) {
    const sample = decodeSample(mulawBuffer[i]);
    pcmBuffer.writeInt16LE(sample, i * 2);
  }
  return pcmBuffer;
}

/**
 * Wrap a raw mu-law audio buffer as a Twilio Media Stream "media" event payload.
 * @param {string} streamSid - Twilio stream SID
 * @param {Buffer} mulawBuffer - Raw mu-law audio bytes
 * @returns {string} JSON string ready to send over the WebSocket
 */
function toTwilioMediaEvent(streamSid, mulawBuffer) {
  return JSON.stringify({
    event: 'media',
    streamSid,
    media: {
      payload: mulawBuffer.toString('base64'),
    },
  });
}

/**
 * Send a "mark" event over the Twilio WebSocket so we know when audio finishes.
 * @param {string} streamSid
 * @param {string} markName - Arbitrary label
 * @returns {string} JSON string
 */
function toTwilioMarkEvent(streamSid, markName) {
  return JSON.stringify({
    event: 'mark',
    streamSid,
    mark: { name: markName },
  });
}

/**
 * Clear Twilio's audio buffer (interrupts any currently-playing audio).
 * @param {string} streamSid
 * @returns {string} JSON string
 */
function toTwilioClearEvent(streamSid) {
  return JSON.stringify({ event: 'clear', streamSid });
}

module.exports = {
  pcm16ToMulaw,
  mulawToPcm16,
  toTwilioMediaEvent,
  toTwilioMarkEvent,
  toTwilioClearEvent,
};
