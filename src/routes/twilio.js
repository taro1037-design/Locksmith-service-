'use strict';

/**
 * Twilio webhook routes.
 *
 * Two operating modes controlled by config.useStreaming:
 *
 * STREAMING MODE (USE_STREAMING=true)
 *   POST /voice/incoming  →  Returns TwiML that opens a Media Stream WebSocket.
 *                            Audio flows to /voice/stream (ws://). All STT, AI,
 *                            and TTS happen inside mediaStreamHandler.js.
 *
 * GATHER MODE (USE_STREAMING=false, default)
 *   POST /voice/incoming  →  Plays greeting via <Say>, opens <Gather speech>.
 *   POST /voice/gather    →  Receives SpeechResult, calls Claude, replies with
 *                            <Say> + new <Gather>. Simple request/response loop.
 *   POST /voice/silence   →  Handles no-input timeout.
 *
 * POST /voice/status      →  Call status callback for cleanup/logging.
 */

const express = require('express');
const twilio = require('twilio');
const config = require('../config');
const { getCall, deleteCall } = require('../stateStore');
const { getDispatcherResponse } = require('../dispatcher');
const { dispatch } = require('../services/dispatchService');

const router = express.Router();

// ---------------------------------------------------------------------------
// Twilio signature validation middleware (production hardening)
// ---------------------------------------------------------------------------
function twilioValidation(req, res, next) {
  if (!config.validateTwilioSignature) return next();
  const valid = twilio.validateExpressRequest(req, config.twilioAuthToken, {
    url: `${config.publicUrl}${req.originalUrl}`,
  });
  if (!valid) return res.status(403).send('Forbidden');
  next();
}

router.use(twilioValidation);

// ---------------------------------------------------------------------------
// Helper: build a TwiML <Gather> response for the Gather mode
// ---------------------------------------------------------------------------
function gatherResponse(text) {
  const twiml = new twilio.twiml.VoiceResponse();
  const gather = twiml.gather({
    input: 'speech',
    action: '/voice/gather',
    method: 'POST',
    speechTimeout: 'auto',
    speechModel: 'phone_call',
    language: 'en-US',
  });
  gather.say({ voice: config.twilioVoice }, text);
  // If no speech is detected, redirect to the silence handler
  twiml.redirect({ method: 'POST' }, '/voice/silence');
  return twiml.toString();
}

// ---------------------------------------------------------------------------
// POST /voice/incoming — entry point for all inbound calls
// ---------------------------------------------------------------------------
router.post('/incoming', async (req, res) => {
  const callSid = req.body.CallSid;
  const callerNumber = req.body.From || '';

  console.log(`[voice] Incoming call — CallSid=${callSid} From=${callerNumber}`);

  const callData = getCall(callSid);
  if (callerNumber) callData.state.phone_number = callerNumber;

  res.type('text/xml');

  // ── Streaming mode ──────────────────────────────────────────────────────
  if (config.useStreaming) {
    const streamUrl = config.publicUrl
      ? `wss://${config.publicUrl.replace(/^https?:\/\//, '')}/voice/stream`
      : `wss://${req.headers.host}/voice/stream`;

    const twiml = new twilio.twiml.VoiceResponse();
    const connect = twiml.connect();
    const stream = connect.stream({ url: streamUrl });
    stream.parameter({ name: 'callerNumber', value: callerNumber });
    return res.send(twiml.toString());
  }

  // ── Gather mode (default) ───────────────────────────────────────────────
  const greeting = "Locksmith service, how can I help you today?";
  callData.history.push({ role: 'assistant', content: greeting });
  return res.send(gatherResponse(greeting));
});

// ---------------------------------------------------------------------------
// POST /voice/gather — handles speech input in Gather mode
// ---------------------------------------------------------------------------
router.post('/gather', async (req, res) => {
  const callSid = req.body.CallSid;
  const speechResult = req.body.SpeechResult || '';
  const confidence = parseFloat(req.body.Confidence || '0');

  const callData = getCall(callSid);

  res.type('text/xml');

  // Low confidence or empty — ask to repeat
  if (!speechResult.trim() || confidence < 0.25) {
    const twiml = new twilio.twiml.VoiceResponse();
    const gather = twiml.gather({
      input: 'speech',
      action: '/voice/gather',
      method: 'POST',
      speechTimeout: 'auto',
      speechModel: 'phone_call',
      language: 'en-US',
    });
    gather.say({ voice: config.twilioVoice }, "Sorry, can you repeat that for me?");
    twiml.redirect({ method: 'POST' }, '/voice/silence');
    return res.send(twiml.toString());
  }

  console.log(`[voice] Speech: "${speechResult}" (confidence=${confidence.toFixed(2)})`);

  try {
    const response = await getDispatcherResponse(callData, speechResult);
    console.log(`[voice] Dispatcher: "${response}"`);

    // Check if Claude just confirmed dispatch
    if (callData.state.dispatch_confirmed) {
      dispatch(callData.state).catch((err) =>
        console.error('[voice] Dispatch error:', err.message)
      );
    }

    return res.send(gatherResponse(response));
  } catch (err) {
    console.error('[voice] Claude error:', err.message);
    const twiml = new twilio.twiml.VoiceResponse();
    twiml.say(
      { voice: config.twilioVoice },
      "I'm sorry, I'm having a brief issue. Please stay on the line."
    );
    twiml.redirect({ method: 'POST' }, '/voice/gather');
    return res.send(twiml.toString());
  }
});

// ---------------------------------------------------------------------------
// POST /voice/silence — caller didn't respond
// ---------------------------------------------------------------------------
router.post('/silence', async (req, res) => {
  const callSid = req.body.CallSid;
  const callData = getCall(callSid);

  res.type('text/xml');

  try {
    const response = await getDispatcherResponse(
      callData,
      '[The caller has not spoken. Check in with them.]'
    );
    return res.send(gatherResponse(response));
  } catch {
    const twiml = new twilio.twiml.VoiceResponse();
    const gather = twiml.gather({
      input: 'speech',
      action: '/voice/gather',
      method: 'POST',
      speechTimeout: 'auto',
    });
    gather.say({ voice: config.twilioVoice }, "Are you still there?");
    twiml.redirect({ method: 'POST' }, '/voice/silence');
    return res.send(twiml.toString());
  }
});

// ---------------------------------------------------------------------------
// POST /voice/status — Twilio call status callback
// ---------------------------------------------------------------------------
router.post('/status', (req, res) => {
  const { CallSid, CallStatus, CallDuration } = req.body;
  const terminal = ['completed', 'failed', 'busy', 'no-answer', 'canceled'];
  if (terminal.includes(CallStatus)) {
    console.log(`[voice] Call ${CallSid} ended — status=${CallStatus} duration=${CallDuration}s`);
    deleteCall(CallSid);
  }
  res.sendStatus(200);
});

module.exports = router;
