# Locksmith Voice Dispatcher

An AI-powered inbound call dispatcher for a locksmith business. When a customer calls, the system answers as a professional dispatcher, qualifies the job, collects customer details, quotes a price, closes the sale, and dispatches a technician — entirely automatically.

**AI Brain:** Claude (`claude-sonnet-4-6`) via the Anthropic API  
**Phone Infrastructure:** Twilio Voice  
**Two Operating Modes:** Gather (simple) or Streaming (low-latency)

---

## How It Works

```
Customer calls Twilio number
        │
        ▼
POST /voice/incoming  (Twilio webhook)
        │
   ┌────┴────────────────────┐
   │                         │
Gather Mode              Streaming Mode
(default)             (USE_STREAMING=true)
   │                         │
<Gather speech>        WebSocket Media Stream
   │                    Deepgram STT (real-time)
   │                         │
   └────────┬────────────────┘
            │
       Claude AI dispatcher
       (conversation state)
            │
   ┌────────┴────────────────┐
   │                         │
Gather Mode              Streaming Mode
<Say> TwiML TTS         ElevenLabs TTS → audio
            │
     Dispatch confirmed?
            │
     SMS to technician
     SMS to customer
```

### Gather Mode (Default, No Extra Keys)
Uses Twilio's built-in speech recognition and TTS. Each turn: Twilio transcribes speech → server calls Claude → server returns TwiML `<Say>` + `<Gather>`. ~3–5 second turn latency.

### Streaming Mode (`USE_STREAMING=true`)
Uses Twilio Media Streams (WebSocket audio) + Deepgram for real-time STT + ElevenLabs for human-quality TTS. ~1–2 second turn latency. Requires Deepgram and ElevenLabs API keys.

---

## Conversation Flow

1. **Greeting** — "Locksmith service, how can I help you today?"
2. **Problem Detection** — Identifies service type (lockout, lock change, repair)
3. **Urgency** — Determines if emergency
4. **Data Collection** — Name, phone number, exact address
5. **Pricing** — Quotes price range based on service type
6. **Close** — "Do you want me to send a technician now?"
7. **Dispatch** — Confirms address/phone, ETA 15–30 min, sends SMS notifications
8. **Call End** — "Help is on the way. Have your phone nearby."

### Pricing Matrix
| Service | Range |
|---|---|
| House lockout | $75–$150 |
| Car lockout | $65–$120 |
| Lock change | $100–$250 |
| Lock repair | $90–$200 |

---

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` with your credentials:

```env
ANTHROPIC_API_KEY=sk-ant-...
TWILIO_ACCOUNT_SID=ACxxx...
TWILIO_AUTH_TOKEN=your_token
TWILIO_PHONE_NUMBER=+1XXXXXXXXXX
TECHNICIAN_PHONE_NUMBER=+1XXXXXXXXXX   # receives job SMS alerts
PORT=3000
```

### 3. Expose Local Server

Use ngrok or localtunnel to get a public HTTPS URL:

```bash
ngrok http 3000
# or
npm run tunnel
```

Set `PUBLIC_URL=https://your-ngrok-url.ngrok.io` in `.env`.

### 4. Configure Twilio

In your [Twilio Console](https://console.twilio.com):

1. Go to **Phone Numbers → Manage → Active Numbers**
2. Select your number
3. Under **Voice & Fax → A Call Comes In**, set:
   - **Webhook:** `https://your-ngrok-url.ngrok.io/voice/incoming`
   - **Method:** HTTP POST
4. Under **Call Status Changes**, set:
   - **Webhook:** `https://your-ngrok-url.ngrok.io/voice/status`
   - **Method:** HTTP POST
5. Save

### 5. Start the Server

```bash
npm start
# or for development with auto-reload:
npm run dev
```

### 6. Test

Call your Twilio phone number. The dispatcher will answer immediately.

---

## Streaming Mode Setup

For lower latency with Deepgram STT + ElevenLabs TTS:

```env
USE_STREAMING=true
DEEPGRAM_API_KEY=your_deepgram_key
ELEVENLABS_API_KEY=your_elevenlabs_key
ELEVENLABS_VOICE_ID=21m00Tcm4TlvDq8ikWAM   # Rachel (default) or any voice ID
```

Get API keys:
- Deepgram: [deepgram.com](https://deepgram.com) — free tier available
- ElevenLabs: [elevenlabs.io](https://elevenlabs.io) — free tier available

The Twilio webhook configuration is the same. Twilio will automatically use WebSocket media streaming when the TwiML response contains `<Connect><Stream>`.

---

## Project Structure

```
├── server.js                          # Entry point (Express + WebSocket server)
├── package.json
├── .env.example
└── src/
    ├── config.js                      # All env var loading + validation
    ├── dispatcher.js                  # Claude API integration + conversation history
    ├── stateStore.js                  # In-memory call state (keyed by CallSid)
    ├── routes/
    │   └── twilio.js                  # Twilio webhooks (Gather mode + status)
    ├── websocket/
    │   └── mediaStreamHandler.js      # Real-time audio bridge (Streaming mode)
    ├── services/
    │   ├── speechService.js           # Deepgram STT client
    │   ├── ttsService.js              # ElevenLabs TTS client
    │   └── dispatchService.js         # SMS notifications via Twilio
    └── utils/
        └── audioUtils.js             # G.711 mu-law codec + Twilio frame helpers
```

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | Yes | Anthropic API key |
| `TWILIO_ACCOUNT_SID` | Yes | Twilio Account SID |
| `TWILIO_AUTH_TOKEN` | Yes | Twilio Auth Token |
| `TWILIO_PHONE_NUMBER` | Yes | Your Twilio phone number |
| `TECHNICIAN_PHONE_NUMBER` | No | Gets SMS when job is dispatched |
| `PUBLIC_URL` | Recommended | Public HTTPS URL (for WebSocket URL generation) |
| `PORT` | No | Server port (default: 3000) |
| `TWILIO_VOICE` | No | TTS voice for Gather mode (default: `Polly.Matthew`) |
| `USE_STREAMING` | No | Enable WebSocket streaming mode (default: `false`) |
| `DEEPGRAM_API_KEY` | Streaming | Deepgram API key |
| `ELEVENLABS_API_KEY` | Streaming | ElevenLabs API key |
| `ELEVENLABS_VOICE_ID` | No | ElevenLabs voice ID (default: Rachel) |
| `VALIDATE_TWILIO_SIGNATURE` | No | Validate webhook signatures in production (default: `false`) |
| `BUSINESS_NAME` | No | Business name in SMS messages (default: `FastKey Locksmith`) |
| `CLAUDE_MODEL` | No | Claude model to use (default: `claude-sonnet-4-6`) |

---

## Deploying to Production

### Railway / Render / Fly.io

1. Push the repo
2. Set all environment variables in the platform dashboard
3. Set `PUBLIC_URL` to your production domain
4. Set `VALIDATE_TWILIO_SIGNATURE=true`
5. Update Twilio webhook URLs to your production domain

### Important Production Notes

- Enable Twilio signature validation (`VALIDATE_TWILIO_SIGNATURE=true`)
- The in-memory state store is per-process. For multi-instance deployments, replace `stateStore.js` with a Redis-backed store.
- Call state is automatically cleaned up when calls end via the `/voice/status` webhook.

---

## Health Check

```
GET /health
```

Returns:
```json
{
  "status": "ok",
  "mode": "gather",
  "activeCalls": 2,
  "timestamp": "2026-04-07T12:00:00.000Z"
}
```
