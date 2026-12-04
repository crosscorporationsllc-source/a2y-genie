# A2Y GENIE — private supervised pilot

Android-first installable PWA for the Samsung Galaxy S21 pilot, with iPhone-compatible browser architecture. Supervised by default: no unattended external actions, purchases, messages, or emergency calls.

Includes mobile-first PWA, local chat and user-managed notes, browser voice dictation and speech, Cloudflare Worker API, signed HttpOnly password-gated sessions, server-only OpenRouter adapter, D1 rate-limit schema, and deployment instructions.

## Cloudflare setup
1. Create D1 database a2y-genie-db; replace database_id in wrangler.toml.
2. In **Workers & Pages → a2y-genie → Settings → Variables and Secrets → Production**, add these as **Secrets** (not plain-text vars):
   - `PILOT_PASSWORD`: choose a strong password you will enter on the GENIE sign-in screen.
   - `AUTH_SECRET`: generate a unique random value with at least 32 characters. Do not reuse your GENIE password.
   - `OPENROUTER_API_KEY`: your existing OpenRouter key (leave it server-side; never put it in the browser).
   Save the changes and redeploy the Worker so the runtime receives the secrets.
3. Apply migrations: npx wrangler d1 migrations apply a2y-genie-db --remote
4. Deploy: npx wrangler deploy
5. Verify `/api/health` reports `authConfigured: true`, then open the app and sign in with `PILOT_PASSWORD`.
6. Test text chat, microphone transcription, voice settings, and sign-out. `/api/chat` and `/api/transcribe` now require a valid signed HttpOnly session cookie; `/api/session` reports the actual session state and `/api/logout` clears it.
7. Add genie.gymmy.vip as a Worker custom domain after health checks. DNS/account changes require the owner's Cloudflare account.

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


## Session security
- The UI does not reveal the app until the Worker confirms a valid signed session.
- Login issues a 12-hour Secure, HttpOnly, SameSite=Strict cookie signed with AUTH_SECRET.
- Chat and transcription reject anonymous requests.
- Login attempts use the existing D1 rate limiter. Keep the D1 binding and migration active.
- This is a single-password pilot, not multi-user identity management. Keep the URL private and do not store highly sensitive information until server-side memory and full security review are complete.
