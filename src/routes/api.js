'use strict';

/**
 * Browser-based testing API.
 *
 * POST /api/chat  — accepts a text message from the web UI, runs it through
 *                   the Claude dispatcher, and returns the spoken response.
 *
 * POST /api/reset — clears the conversation for a given session so the tester
 *                   can start a fresh call without reloading the page.
 */

const express = require('express');
const { getCall, deleteCall } = require('../stateStore');
const { getDispatcherResponse } = require('../dispatcher');
const { dispatch } = require('../services/dispatchService');

const router = express.Router();

// POST /api/chat
router.post('/chat', async (req, res) => {
  const { sessionId, message } = req.body;

  if (!sessionId || !message) {
    return res.status(400).json({ error: 'sessionId and message are required' });
  }

  const callData = getCall(sessionId);

  // __START__ is a sentinel sent by the browser when the user presses "Call".
  // We inject the opening greeting directly rather than passing it to Claude,
  // which keeps history consistent with the Twilio Gather mode.
  if (message === '__START__') {
    const greeting = "Locksmith service, how can I help you today?";
    callData.history.push({ role: 'assistant', content: greeting });
    return res.json({ response: greeting, state: callData.state, dispatched: false });
  }

  try {
    const response = await getDispatcherResponse(callData, message);

    // If the dispatcher just confirmed dispatch, fire SMS notifications
    if (callData.state.dispatch_confirmed && !callData._dispatched) {
      callData._dispatched = true;
      dispatch(callData.state).catch((err) =>
        console.error('[api] Dispatch SMS error:', err.message)
      );
    }

    return res.json({
      response,
      state: callData.state,
      dispatched: !!callData._dispatched,
    });
  } catch (err) {
    console.error('[api] Claude error:', err.message);
    return res.status(500).json({ error: 'Dispatcher error. Please try again.' });
  }
});

// POST /api/reset
router.post('/reset', (req, res) => {
  const { sessionId } = req.body;
  if (sessionId) deleteCall(sessionId);
  res.json({ ok: true });
});

module.exports = router;
