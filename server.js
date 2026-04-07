'use strict';

/**
 * Locksmith Voice Dispatcher — Main Server
 *
 * Starts an Express HTTP server that:
 *  - Handles Twilio voice webhooks at /voice/*
 *  - (Streaming mode) Upgrades WebSocket connections at /voice/stream
 *    and hands them to the Media Stream handler.
 *
 * Set USE_STREAMING=true in .env to enable the WebSocket/Deepgram/ElevenLabs
 * pipeline. Otherwise the server runs in Gather mode (no extra API keys needed).
 */

const http = require('http');
const express = require('express');
const config = require('./src/config');

const path = require('path');
const app = express();

// Parse Twilio's URL-encoded webhook bodies
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

// ── Browser test UI (static files) ───────────────────────────────────────────
app.use(express.static(path.join(__dirname, 'public')));

// ── Browser test API ──────────────────────────────────────────────────────────
const apiRouter = require('./src/routes/api');
app.use('/api', apiRouter);

// ── Voice routes (Twilio webhooks) ────────────────────────────────────────────
const voiceRouter = require('./src/routes/twilio');
app.use('/voice', voiceRouter);

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  const { activeCallCount } = require('./src/stateStore');
  res.json({
    status: 'ok',
    mode: config.useStreaming ? 'streaming' : 'gather',
    activeCalls: activeCallCount(),
    timestamp: new Date().toISOString(),
  });
});

// ── HTTP server ───────────────────────────────────────────────────────────────
const server = http.createServer(app);

// ── WebSocket server (streaming mode only) ────────────────────────────────────
if (config.useStreaming) {
  const WebSocket = require('ws');
  const { handleConnection } = require('./src/websocket/mediaStreamHandler');

  const wss = new WebSocket.Server({ server, path: '/voice/stream' });

  wss.on('connection', (ws, req) => {
    console.log(`[ws] New connection from ${req.socket.remoteAddress}`);
    handleConnection(ws);
  });

  wss.on('error', (err) => {
    console.error('[ws] WebSocket server error:', err.message);
  });

  console.log('[server] WebSocket Media Stream handler attached at /voice/stream');
}

// ── Start listening ───────────────────────────────────────────────────────────
server.listen(config.port, () => {
  console.log('─────────────────────────────────────────────────');
  console.log(` ${config.businessName} — Voice Dispatcher`);
  console.log(`  Port    : ${config.port}`);
  console.log(`  Mode    : ${config.useStreaming ? 'Streaming (Deepgram + ElevenLabs)' : 'Gather (Twilio STT/TTS)'}`);
  console.log(`  Test UI : http://localhost:${config.port}/`);
  if (config.publicUrl) {
    console.log(`  Public  : ${config.publicUrl}`);
    console.log(`  Test UI : ${config.publicUrl}/`);
    console.log(`  Webhook : ${config.publicUrl}/voice/incoming`);
  }
  console.log('─────────────────────────────────────────────────');
});

// ── Graceful shutdown ─────────────────────────────────────────────────────────
process.on('SIGTERM', () => {
  console.log('[server] SIGTERM received, shutting down...');
  server.close(() => process.exit(0));
});

process.on('SIGINT', () => {
  console.log('[server] SIGINT received, shutting down...');
  server.close(() => process.exit(0));
});
