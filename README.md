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
