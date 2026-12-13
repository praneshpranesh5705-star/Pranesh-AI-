import { NextRequest, NextResponse } from "next/server";
import { extractPdfText } from "@/lib/pdf";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

type Attachment = { name: string; type: string; data: string };
type ChatMessage = { role: "user" | "assistant"; content: string; attachments?: Attachment[] };

const PROVIDERS: Record<string, { url: string; key: string | undefined; model: string; label: string }> = {
  gemini: {
    label: "Google Gemini",
    url: "https://generativelanguage.googleapis.com/v1beta/models",
    key: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  },
  groq: {
    label: "Groq",
    url: "https://api.groq.com/openai/v1/chat/completions",
    key: process.env.GROQ_API_KEY,
    model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
  },
  openrouter: {
    label: "OpenRouter",
    url: "https://openrouter.ai/api/v1/chat/completions",
    key: process.env.OPENROUTER_API_KEY,
    model: process.env.OPENROUTER_MODEL || "openrouter/auto",
  },
};

const MAX_BODY_BYTES = 9_000_000;
const MAX_TEXT_CHARS = 18_000;
const MAX_MESSAGE_CHARS = 12_000;
const MAX_ATTACHMENTS_PER_MESSAGE = 4;
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

// Best-effort protection for single-instance/serverless bursts. For a public
// multi-instance deployment, add a shared Redis/Upstash limiter.
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 10 * 60 * 1000;

function getClientKey(req: NextRequest) {
  const trusted = req.headers.get("x-real-ip");
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return trusted || forwarded || "unknown";
}

function isRateLimited(key: string) {
  const now = Date.now();
  for (const [id, bucket] of rateBuckets) {
    if (bucket.resetAt <= now) rateBuckets.delete(id);
  }
  const current = rateBuckets.get(key);
  if (!current || current.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  current.count += 1;
  return current.count > RATE_LIMIT;
}

function dataUrlToText(dataUrl: string): string {
  const comma = dataUrl.indexOf(",");
  if (comma < 0 || !dataUrl.startsWith("data:")) return "";
  try {
    return Buffer.from(dataUrl.slice(comma + 1), "base64").toString("utf8");
  } catch {
    return "";
  }
}

function isTextFile(file: Attachment) {
  return file.type === "text/plain" || file.type === "text/markdown" || /\.(txt|md)$/i.test(file.name);
}

function isPdf(file: Attachment) {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

function validateAttachment(file: Attachment) {
  if (!file || typeof file.name !== "string" || typeof file.type !== "string" || typeof file.data !== "string") {
    return "An attachment is invalid. Please remove it and try again.";
  }
  if (file.name.length > 180) return "An attachment filename is too long.";
  // Browser history intentionally stores attachment metadata without file bytes.
  // Allow those historical references; the processing loop skips empty data.
  if (!file.data) return null;
  if (!file.data.startsWith("data:") || !file.data.includes(";base64,")) {
    return "An attachment could not be read. Please attach it again.";
  }
  const encoded = file.data.slice(file.data.indexOf(",") + 1);
  const estimatedBytes = Math.floor((encoded.length * 3) / 4);
  if (estimatedBytes > MAX_ATTACHMENT_BYTES) return file.name + " is larger than 5 MB.";
  const allowedImage = /^image\/(png|jpeg|webp|gif)$/i.test(file.type);
  const allowedText = isTextFile(file);
  const allowedPdf = isPdf(file);
  if (!allowedImage && !allowedText && !allowedPdf) {
    return "Unsupported attachment type. Use PNG, JPG, WEBP, GIF, PDF, TXT or Markdown.";
  }
  if (allowedImage && !file.data.startsWith("data:" + file.type + ";base64,")) {
    return "The image attachment type does not match its data.";
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    if (isRateLimited(getClientKey(req))) {
      return NextResponse.json(
        { error: "You have sent too many requests. Please wait a few minutes and try again." },
        { status: 429, headers: { "Retry-After": "600" } }
      );
    }

    const contentLength = Number(req.headers.get("content-length") || 0);
    if (contentLength > MAX_BODY_BYTES) {
      return NextResponse.json({ error: "Your upload is too large. Keep the total request under 9 MB." }, { status: 413 });
    }
    if (!req.headers.get("content-type")?.includes("application/json")) {
      return NextResponse.json({ error: "This endpoint accepts JSON requests only." }, { status: 415 });
    }

    const raw = await req.text();
    if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
      return NextResponse.json({ error: "Your upload is too large. Keep the total request under 9 MB." }, { status: 413 });
    }

    let body: any;
    try {
      body = JSON.parse(raw);
    } catch {
      return NextResponse.json({ error: "The request could not be read. Please try again." }, { status: 400 });
    }

    const providerName = typeof body?.provider === "string" ? body.provider : "gemini";
    const provider = PROVIDERS[providerName];
    const messages = body?.messages;

    if (!provider) return NextResponse.json({ error: "Unknown AI provider." }, { status: 400 });
    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 30) {
      return NextResponse.json({ error: "Please send a valid conversation (up to 30 messages)." }, { status: 400 });
    }

    for (const message of messages) {
      if (!message || !["user", "assistant"].includes(message.role) || typeof message.content !== "string") {
        return NextResponse.json({ error: "Invalid message format." }, { status: 400 });
      }
      if (message.content.length > MAX_MESSAGE_CHARS) {
        return NextResponse.json({ error: "A message is too long. Please keep each message under 12,000 characters." }, { status: 413 });
      }
      const attachments = message.attachments ?? [];
      if (!Array.isArray(attachments) || attachments.length > MAX_ATTACHMENTS_PER_MESSAGE) {
        return NextResponse.json({ error: "Attach no more than four files to a single message." }, { status: 400 });
      }
      for (const file of attachments) {
        const issue = validateAttachment(file);
        if (issue) return NextResponse.json({ error: issue }, { status: 400 });
      }
    }

    if (!provider.key) {
      return NextResponse.json(
        { error: "Add " + providerName.toUpperCase() + "_API_KEY in Vercel → Settings → Environment Variables, then redeploy." },
        { status: 503 }
      );
    }

    const normalized = await Promise.all(
      messages.slice(-16).map(async (message: ChatMessage) => {
        const attachments = Array.isArray(message.attachments) ? message.attachments : [];
        const content: Array<Record<string, unknown>> = [
          { type: "text", text: message.content || "Please analyze the attached file(s)." },
        ];

        for (const file of attachments) {
          if (file.type.startsWith("image/")) {
            if (providerName === "groq") {
              content.push({
                type: "text",
                text: "Image attached: " + file.name + ". The selected Groq model may not support image input; switch to Gemini or a vision-capable model to analyze it.",
              });
            } else {
              content.push({ type: "image_url", image_url: { url: file.data } });
            }
          } else if (isTextFile(file)) {
            const text = dataUrlToText(file.data).slice(0, MAX_TEXT_CHARS);
            if (text.trim()) content.push({ type: "text", text: "\n\nFile: " + file.name + "\n" + text });
          } else if (isPdf(file)) {
            const { text, error } = await extractPdfText(file.data);
            content.push({
              type: "text",
              text: text
                ? "\n\nPDF: " + file.name + "\n" + text
                : "The attached PDF " + file.name + " could not be read: " + (error || "unknown reason") + " Tell the user this plainly instead of guessing at its contents.",
            });
          }
        }

        return { role: message.role, content: content.length === 1 ? message.content : content };
      })
    );

    const systemPrompt = "You are Pranesh AI, a helpful, accurate, friendly general-purpose assistant. Answer clearly and honestly. Never claim to have read an attachment if its content was not provided.";
    const isGemini = providerName === "gemini";
    const upstream = await fetch(
      isGemini ? provider.url + "/" + encodeURIComponent(provider.model) + ":generateContent" : provider.url,
      {
        method: "POST",
        headers: isGemini
          ? { "Content-Type": "application/json", "x-goog-api-key": provider.key! }
          : { "Content-Type": "application/json", Authorization: "Bearer " + provider.key },
        body: JSON.stringify(
          isGemini
            ? {
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents: normalized.map((message: any) => {
                  const items = typeof message.content === "string"
                    ? [{ type: "text", text: message.content }]
                    : Array.isArray(message.content) ? message.content : [];
                  const parts = items.flatMap((item: any) => {
                    if (item.type === "image_url" && typeof item.image_url?.url === "string") {
                      const match = item.image_url.url.match(/^data:([^;]+);base64,(.+)$/);
                      return match ? [{ inlineData: { mimeType: match[1], data: match[2] } }] : [];
                    }
                    if (typeof item.text === "string" && item.text) return [{ text: item.text }];
                    return [];
                  });
                  return { role: message.role === "assistant" ? "model" : "user", parts };
                }).filter((message: any) => message.parts.length > 0),
                generationConfig: { temperature: 0.7, maxOutputTokens: 1800 },
              }
            : {
                model: provider.model,
                messages: [{ role: "system", content: systemPrompt }, ...normalized],
                temperature: 0.7,
                max_tokens: 1800,
              }
        ),
        signal: AbortSignal.timeout(55000),
      }
    );

    const result: any = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const detail = result?.error?.message || result?.message || "Provider returned HTTP " + upstream.status;
      return NextResponse.json(
        { error: provider.label + " error: " + String(detail).slice(0, 500) },
        { status: 502 }
      );
    }

    const reply = isGemini
      ? result?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || "").join("\n")
      : result?.choices?.[0]?.message?.content;
    const text = typeof reply === "string"
      ? reply
      : Array.isArray(reply)
        ? reply.map((part: { text?: string }) => part.text || "").join("\n")
        : "";

    if (!text.trim()) {
      return NextResponse.json({ error: "The AI provider returned an empty response. Try another provider." }, { status: 502 });
    }

    return NextResponse.json({ reply: text, provider: providerName, model: provider.model });
  } catch (error) {
    console.error("Pranesh AI chat error:", error);
    return NextResponse.json(
      { error: "Something went wrong while contacting the AI provider. Please try again." },
      { status: 500 }
    );
  }
}
