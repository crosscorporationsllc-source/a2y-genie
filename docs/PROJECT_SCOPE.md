# GENIE pilot scope and acceptance criteria

This repository implements the recovered A2Y GENIE pilot requirements. The original Manus export archive named XtaDonhZMtTfkFTX.zip / A2Y_GENIE_Starter_0_1.zip was not present in the accessible Library during this build, so this is a new implementation from the recovered written specification and backend test reference, not a verified modification of that archive.

## Product
- Android-first AI personal companion and assistant; Samsung Galaxy S21 is the first pilot device.
- Keep the browser/PWA architecture compatible with iPhone.
- Supervised mode is the default. Any later autonomous capabilities require explicit permissions, visible logs and separate review.

## Required capabilities
- Installable, responsive PWA with manifest, service worker, icon and theme metadata.
- Local conversation history that users can review and clear.
- User-controlled local memory notes that users can add and delete.
- Browser speech recognition where available and graceful fallback otherwise.
- Browser text-to-speech where available and graceful fallback otherwise.
- Server-only OpenRouter adapter using the OpenAI-compatible chat completions route.
- Server-side API key and model configuration; no provider credentials in browser assets.
- Clear errors for missing credentials, rate limits, unavailable free route and upstream failures.
- Cloudflare Workers/Assets and D1 schema, local execution and repeatable tests.

## Safety and privacy boundaries
- Do not implement payment processing, emergency calls, SMS, email or unattended external actions.
- Do not solicit or store sensitive personal information in this prototype.
- Local browser history and notes are not a secure multi-device memory vault.

## Budget and deployment constraints
- Target $0 hosting and tooling using GitHub and Cloudflare free tiers.
- Target private hostname genie.gymmy.vip.
- Do not change or connect to GYMMY Shopify.
- Account authorization, Cloudflare secrets, D1 provisioning, custom-domain DNS and production deployment must happen inside the owner's accounts; this repository cannot perform those account-owner approvals.
