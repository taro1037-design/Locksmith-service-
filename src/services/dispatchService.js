'use strict';

/**
 * Dispatch service — triggered once the AI confirms a job.
 *
 * Actions performed:
 *  1. SMS to on-call technician with job details
 *  2. Confirmation SMS to the customer
 *  3. Console log of the completed job record (extend to CRM/webhook as needed)
 */

const twilio = require('twilio');
const config = require('../config');

const client = twilio(config.twilioAccountSid, config.twilioAuthToken);

/**
 * @typedef {Object} JobState
 * @property {string|null} customer_name
 * @property {string|null} phone_number
 * @property {string|null} location
 * @property {string|null} service_type
 * @property {string|null} urgency_level
 * @property {string|null} price_range
 */

/**
 * Send dispatch notifications and log the job.
 * @param {JobState} state
 */
async function dispatch(state) {
  const {
    customer_name = 'Customer',
    phone_number,
    location = 'Unknown',
    service_type = 'locksmith service',
    urgency_level = 'normal',
    price_range = 'TBD',
  } = state;

  const timestamp = new Date().toLocaleString('en-US', { timeZone: 'America/New_York' });

  // --- SMS to technician ---
  if (config.technicianPhone) {
    const techMessage =
      `🔑 NEW JOB [${timestamp}]\n` +
      `Service: ${service_type}\n` +
      `Customer: ${customer_name}\n` +
      `Phone: ${phone_number || 'N/A'}\n` +
      `Location: ${location}\n` +
      `Urgency: ${urgency_level}\n` +
      `Price: ${price_range}\n` +
      `ETA target: 15–30 min`;

    try {
      await client.messages.create({
        body: techMessage,
        from: config.twilioPhoneNumber,
        to: config.technicianPhone,
      });
      console.log(`[dispatch] Technician SMS sent to ${config.technicianPhone}`);
    } catch (err) {
      console.error('[dispatch] Failed to send technician SMS:', err.message);
    }
  }

  // --- Confirmation SMS to customer ---
  if (phone_number) {
    const customerMessage =
      `Hi ${customer_name}, this is ${config.businessName}. ` +
      `Your technician is on the way! ETA: 15–30 min. ` +
      `Questions? Call us back at any time.`;

    try {
      await client.messages.create({
        body: customerMessage,
        from: config.twilioPhoneNumber,
        to: phone_number,
      });
      console.log(`[dispatch] Customer SMS sent to ${phone_number}`);
    } catch (err) {
      console.error('[dispatch] Failed to send customer SMS:', err.message);
    }
  }

  // --- Job record log (extend to CRM/database as needed) ---
  const jobRecord = {
    timestamp,
    customer_name,
    phone_number,
    location,
    service_type,
    urgency_level,
    price_range,
    status: 'dispatched',
  };

  console.log('[dispatch] JOB CONFIRMED:', JSON.stringify(jobRecord, null, 2));
}

module.exports = { dispatch };
