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
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    key: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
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

const MAX_TEXT_CHARS = 18000;

function dataUrlToText(dataUrl: string): string {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return "";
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

export async function POST(req: NextRequest) {
  try {
    const raw = await req.text();
    if (raw.length > 9_000_000) {
      return NextResponse.json(
        { error: "Your upload is too large. Please keep the total request under 9 MB." },
        { status: 413 }
      );
    }

    let body: any;
    try {
      body = JSON.parse(raw);
    } catch {
      return NextResponse.json({ error: "The request could not be read. Please try again." }, { status: 400 });
    }

    const providerName = String(body.provider || "gemini");
    const provider = PROVIDERS[providerName];
    const messages = body.messages as ChatMessage[];

    if (!provider) return NextResponse.json({ error: "Unknown AI provider." }, { status: 400 });
    if (!provider.key) {
      return NextResponse.json(
        {
          error:
            "Add " +
            providerName.toUpperCase() +
            "_API_KEY in Vercel → Settings → Environment Variables, then redeploy.",
        },
        { status: 400 }
      );
    }
    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 30) {
      return NextResponse.json({ error: "Please send a valid conversation (up to 30 messages)." }, { status: 400 });
    }

    const normalized = await Promise.all(
      messages.slice(-16).map(async (message) => {
        if (!["user", "assistant"].includes(message.role) || typeof message.content !== "string") {
          throw new Error("Invalid message format.");
        }

        const attachments = Array.isArray(message.attachments) ? message.attachments : [];
        const content: Array<Record<string, unknown>> = [
          { type: "text", text: message.content || "Please analyze the attached file(s)." },
        ];

        for (const file of attachments.slice(0, 4)) {
          if (!file || typeof file.data !== "string" || typeof file.name !== "string") continue;
          // History restored from localStorage keeps the file name but drops the
          // bytes. Sending an empty data URL makes the provider reject the whole
          // request, so skip those instead.
          if (!file.data) continue;

          if (file.type?.startsWith("image/")) {
            if (providerName === "groq") {
              content.push({
                type: "text",
                text:
                  "Image attached: " +
                  file.name +
                  ". The selected Groq model may not support image input; switch to Gemini or a vision model if image analysis is needed.",
              });
            } else {
              content.push({ type: "image_url", image_url: { url: file.data } });
            }
          } else if (isTextFile(file)) {
            const text = dataUrlToText(file.data).slice(0, MAX_TEXT_CHARS);
            if (text.trim()) {
              content.push({ type: "text", text: "\n\nFile: " + file.name + "\n" + text });
            }
          } else if (isPdf(file)) {
            const { text, error } = await extractPdfText(file.data);
            content.push({
              type: "text",
              text: text
                ? "\n\nPDF: " + file.name + "\n" + text
                : "The attached PDF " +
                  file.name +
                  " could not be read: " +
                  (error || "unknown reason") +
                  " Tell the user this plainly instead of guessing at its contents.",
            });
          }
        }

        return { role: message.role, content: content.length === 1 ? message.content : content };
      })
    );

    const upstream = await fetch(provider.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + provider.key },
      body: JSON.stringify({
        model: provider.model,
        messages: [
          {
            role: "system",
            content:
              "You are Pranesh AI, a helpful, accurate, friendly general-purpose assistant. Answer clearly and honestly. Never claim to have read an attachment if its content was not provided.",
          },
          ...normalized,
        ],
        temperature: 0.7,
        max_tokens: 1800,
      }),
      signal: AbortSignal.timeout(55000),
    });

    const result: any = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      const detail = result?.error?.message || result?.message || "Provider returned HTTP " + upstream.status;
      return NextResponse.json(
        { error: provider.label + " error: " + String(detail).slice(0, 500) },
        { status: 502 }
      );
    }

    const reply = result?.choices?.[0]?.message?.content;
    const text =
      typeof reply === "string"
        ? reply
        : Array.isArray(reply)
          ? reply.map((part: { text?: string }) => part.text || "").join("\n")
          : "";

    if (!text.trim()) {
      return NextResponse.json(
        { error: "The AI provider returned an empty response. Try another provider." },
        { status: 502 }
      );
    }

    return NextResponse.json({ reply: text, provider: providerName, model: provider.model });
  } catch (error) {
    console.error("Pranesh AI chat error:", error);
    const isFormat = error instanceof Error && error.message === "Invalid message format.";
    return NextResponse.json(
      {
        error: isFormat
          ? error.message
          : "Something went wrong while contacting the AI provider. Please try again.",
      },
      { status: isFormat ? 400 : 500 }
    );
  }
}
