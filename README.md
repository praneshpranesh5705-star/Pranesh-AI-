# Pranesh AI

A standalone, ChatGPT-style AI assistant starter built with Next.js. It includes a responsive dark chat UI, local chat history, image/text-file attachments, and a provider switcher for OpenRouter, Gemini and Groq.

## Requirements

- Node.js 20+
- At least one provider API key
- Git and a GitHub account for deployment

## Run locally

```bash
npm install
cp .env.example .env.local
# Add one or more API keys to .env.local
npm run dev
```

Open http://localhost:3000.

## Provider setup

- **OpenRouter:** create an API key at https://openrouter.ai/keys. The default model is a free model slug, but availability and rate limits are controlled by OpenRouter and the model provider.
- **Gemini:** create a key at https://aistudio.google.com/apikey.
- **Groq:** create a key at https://console.groq.com/keys.

Never add API keys to frontend code or variables prefixed with `NEXT_PUBLIC_`. Add secrets to Vercel Project Settings → Environment Variables for deployment.

## Current starter capabilities

- Multi-provider selection (OpenRouter, Gemini, Groq)
- Text chat with conversation context
- Browser-local chat history
- Image attachments passed to compatible vision models
- TXT and Markdown file text extraction
- PDF attachment selection (PDF text extraction is not implemented yet)
- Responsive dark interface

## Before public launch

This is a development starter, not a production-ready paid SaaS. Chat history is currently stored in the browser only. Add Supabase Auth + database + Storage, server-side rate limiting, abuse protection, privacy controls, PDF extraction, streaming responses, billing, and usage metering before public launch. Verify the selected model supports image input; not every free model does.

## Deployment

1. Push this repository to GitHub.
2. Import the repository into Vercel.
3. Add provider API keys as encrypted environment variables.
4. Deploy and test each provider independently.
