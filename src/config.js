'use strict';

require('dotenv').config();

function require_env(key) {
  const val = process.env[key];
  if (!val) throw new Error(`Missing required environment variable: ${key}`);
  return val;
}

module.exports = {
  port: parseInt(process.env.PORT || '3000', 10),
  publicUrl: process.env.PUBLIC_URL || '',

  // Anthropic
  anthropicApiKey: require_env('ANTHROPIC_API_KEY'),
  claudeModel: process.env.CLAUDE_MODEL || 'claude-sonnet-4-6',

  // Twilio
  twilioAccountSid: require_env('TWILIO_ACCOUNT_SID'),
  twilioAuthToken: require_env('TWILIO_AUTH_TOKEN'),
  twilioPhoneNumber: require_env('TWILIO_PHONE_NUMBER'),
  technicianPhone: process.env.TECHNICIAN_PHONE_NUMBER || '',
  validateTwilioSignature: process.env.VALIDATE_TWILIO_SIGNATURE === 'true',

  // Voice (Gather mode TTS)
  // Options: Polly.Matthew, Polly.Joanna, Polly.Matthew-Neural, Google.en-US-Neural2-D
  twilioVoice: process.env.TWILIO_VOICE || 'Polly.Matthew',

  // Deepgram STT (streaming mode)
  deepgramApiKey: process.env.DEEPGRAM_API_KEY || '',

  // ElevenLabs TTS (streaming mode)
  elevenLabsApiKey: process.env.ELEVENLABS_API_KEY || '',
  elevenLabsVoiceId: process.env.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM',

  // Feature flags
  // true  → WebSocket Media Stream + Deepgram STT + ElevenLabs TTS (low latency)
  // false → Twilio <Gather> speech recognition + <Say> TTS (simple, no extra keys needed)
  useStreaming: process.env.USE_STREAMING === 'true',

  // Business info
  businessName: process.env.BUSINESS_NAME || 'FastKey Locksmith',
};
