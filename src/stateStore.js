'use strict';

// In-memory call state store.
// For multi-instance deployments, replace with Redis.
const calls = new Map();

/**
 * Returns existing call state or creates a fresh one.
 * @param {string} callSid - Twilio CallSid
 * @returns {{ history: Array, state: Object, createdAt: Date }}
 */
function getCall(callSid) {
  if (!calls.has(callSid)) {
    calls.set(callSid, {
      history: [],
      state: {
        customer_name: null,
        phone_number: null,
        location: null,
        service_type: null,
        urgency_level: null,
        price_range: null,
        objection_type: null,
      },
      createdAt: new Date(),
    });
  }
  return calls.get(callSid);
}

/**
 * Removes a call from memory once it ends.
 * @param {string} callSid
 */
function deleteCall(callSid) {
  calls.delete(callSid);
}

/**
 * Returns count of active calls (useful for monitoring).
 */
function activeCallCount() {
  return calls.size;
}

module.exports = { getCall, deleteCall, activeCallCount };
