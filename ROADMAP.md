# Pranesh AI — Product Roadmap

This roadmap tracks the next major product phase. Existing chat, provider integrations, attachment handling and production-hardening work must remain intact.

## Phase 1 — Accounts and cloud data
- [x] Email/password registration and login
- [x] Secure session handling, logout and password reset
- [x] User-owned cloud conversation history
- [x] Conversation sync across signed-in devices (text and attachment metadata; file bytes not yet stored)
- [x] Row-level security so users can access only their own data

## Phase 2 — Live AI and voice
- [ ] Stream assistant responses incrementally
- [ ] Stop/cancel generation and handle interrupted streams
- [ ] Voice input (speech-to-text) with permission and error states
- [ ] Voice output (text-to-speech) with playback controls

## Phase 3 — Plans, usage and billing
- [ ] Free and Premium plan definitions
- [ ] Server-side usage metering and quotas
- [ ] Usage dashboard and limit notifications
- [ ] Subscription checkout, renewal, cancellation and billing portal
- [ ] Verified payment webhooks and subscription entitlement checks
- [ ] Never trust client-side plan or usage values for authorization

## Phase 4 — WhatsApp
- [ ] Explicit WhatsApp account linking and consent
- [ ] Secure webhook/message processing
- [ ] Map WhatsApp users to Pranesh AI accounts safely
- [ ] Usage metering, opt-out and message delivery/error handling
- [ ] Keep credentials and provider tokens server-side

## Architecture and deployment prerequisites
- Supabase Auth + Postgres for identity and cloud history, with RLS on every exposed user-data table.
- A payment provider that supports the user's country and recurring subscriptions; confirm provider/account before implementation.
- A WhatsApp Business Platform provider/account and verified webhook URL; personal QR/Baileys sessions are not a production substitute.
- Vercel environment variables for public Supabase URL/publishable key and server-only secrets. Never commit secrets or paste them into chat.
- Integration tests for auth isolation, streaming disconnects, quota enforcement, payment webhook signatures and WhatsApp webhook verification.

## Delivery rule
Implement each phase on a feature branch, run type-check/build/tests, deploy a preview, and only merge to `main` after approval. Features requiring external account activation or credentials remain clearly marked as awaiting setup rather than being presented as live.
