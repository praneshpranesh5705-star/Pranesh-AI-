# Pranesh AI

A personal ChatGPT-style AI workspace built with Next.js 14, React and TypeScript.

## Features

- Responsive dark interface with mobile navigation
- Multiple conversations saved in the current browser
- Provider switcher for Google Gemini, Groq and OpenRouter
- Text conversations with recent context
- Image, PDF (up to 10 pages of selectable text), TXT and Markdown attachments
- API keys remain on the server; never use `NEXT_PUBLIC_` for provider secrets
- API request validation, attachment limits and best-effort in-memory rate limiting
- Health endpoint that reports configured providers without exposing secrets
- GitHub Actions type-check and production-build workflow

## Requirements

- Node.js 20 or newer
- At least one provider API key

## Run locally

```bash
npm install
cp .env.example .env.local
```

Add one or more provider keys to `.env.local`, then run:

```bash
npm run dev
```

Open http://localhost:3000.

## Provider keys

- Gemini: https://aistudio.google.com/apikey
- Groq: https://console.groq.com/keys
- OpenRouter: https://openrouter.ai/keys

Set the matching environment variable in Vercel → Project → Settings → Environment Variables. Redeploy after changing environment variables.

| Variable | Required | Default model |
|---|---|---|
| `GEMINI_API_KEY` | One provider key is required | `gemini-2.5-flash` |
| `GROQ_API_KEY` | Optional | `llama-3.3-70b-versatile` |
| `OPENROUTER_API_KEY` | Optional | `openrouter/auto` |

Optional model overrides: `GEMINI_MODEL`, `GROQ_MODEL`, and `OPENROUTER_MODEL`.

## API health check

After deployment, visit `/api/health`. It returns the app status and whether each provider key is configured. It never returns the key values.

## Checks

```bash
npm run typecheck
npm run build
```

GitHub Actions runs both checks on pushes to `main` and `feature/**`, and on pull requests targeting `main`.

## Deployment on Vercel

1. Import this repository into Vercel.
2. Keep the framework preset as Next.js and root directory as `./`.
3. Set at least one provider API key in Project Settings → Environment Variables.
4. Deploy the branch or merge the reviewed pull request into `main`.
5. Confirm the deployment using `/api/health`, then test a real prompt and each configured provider.

## Important limitations

- Chat history is stored only in this browser's local storage. It is not synced across devices or accounts.
- Attachments are not persisted as file contents after a page reload.
- Image analysis depends on the selected model supporting vision. Gemini is the recommended starting provider.
- Groq image attachments are currently described to the model as unavailable rather than analyzed.
- PDF extraction supports up to 10 pages of selectable text. Scanned or password-protected PDFs need OCR or a text export.
- The API rate limiter is best-effort and instance-local. A public multi-instance production service should use a shared Redis/Upstash limiter.
- Authentication, shared cloud history, streaming responses, usage metering, moderation and billing are not included yet.
- Provider quotas, model availability and free-tier limits are controlled by each provider and can change.

## Security notes

Never commit `.env.local` or real API keys. Rotate any key that has been accidentally exposed. Do not send passwords, private keys or other sensitive information in chat attachments.
