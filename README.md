# A2Y GENIE — private supervised pilot

Android-first installable PWA for the Samsung Galaxy S21 pilot, with iPhone-compatible browser architecture. Supervised by default: no unattended external actions, purchases, messages, or emergency calls.

Includes mobile-first PWA, local chat and user-managed notes, browser voice dictation and speech, Cloudflare Worker API, signed HttpOnly password-gated sessions, server-only OpenRouter adapter, D1 rate-limit schema, and deployment instructions.

## Cloudflare setup
1. Create D1 database a2y-genie-db; replace database_id in wrangler.toml.
2. Add Worker secrets PILOT_PASSWORD, AUTH_SECRET (long random value), OPENROUTER_API_KEY.
3. Apply migrations: npx wrangler d1 migrations apply a2y-genie-db --remote
4. Deploy: npx wrangler deploy
5. Verify /api/health, sign in, and test chat.
6. Add genie.gymmy.vip as a Worker custom domain after health checks. DNS/account changes require the owner's Cloudflare account.

Node.js 20+: npm install; copy .dev.vars.example to .dev.vars; npm run dev; npm test.

Chat and notes stay in this browser/device; this is not a secure multi-device memory vault. Avoid sensitive personal information. OpenRouter keys remain server-side. Without D1, rate limiting is inactive; configure D1 before inviting pilot users.


## Mobile voice update (Jarvis-style pilot)
- Optional browser hands-free speech recognition while the GENIE page is open.
- Optional "Hello Genie" / "Hey Genie" phrase gate before sending a spoken command.
- Select from voices installed and exposed by the browser's speech engine.
- Adjust spoken reply speed from 0.75x to 1.75x.
- Existing push-to-record transcription remains available as a fallback.

### Important Android limitation
This is a browser/PWA implementation, not a native Android always-on assistant. Chrome may stop speech recognition when the page is backgrounded, the screen is locked, battery optimization is active, or the recognition service ends a session. A true always-available wake word requires a native Android foreground service with microphone permission and persistent notification (and Android still controls background behavior). Voice choices depend on voices installed on the phone.

Do not describe the browser wake phrase as an always-listening Alexa replacement.
