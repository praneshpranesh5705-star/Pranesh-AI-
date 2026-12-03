import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

type Attachment = { name: string; type: string; data: string };
type ChatMessage = { role: "user" | "assistant"; content: string; attachments?: Attachment[] };

const PROVIDERS: Record<string, { url: string; key: string | undefined; model: string }> = {
  openrouter: {
    url: "https://openrouter.ai/api/v1/chat/completions",
    key: process.env.OPENROUTER_API_KEY,
    model: process.env.OPENROUTER_MODEL || "qwen/qwen2.5-vl-7b-instruct:free",
  },
  gemini: {
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    key: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
  },
  groq: {
    url: "https://api.groq.com/openai/v1/chat/completions",
    key: process.env.GROQ_API_KEY,
    model: process.env.GROQ_MODEL || "meta-llama/llama-4-scout-17b-16e-instruct",
  },
};

function dataUrlToText(dataUrl: string): string {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return "";
  try { return Buffer.from(dataUrl.slice(comma + 1), "base64").toString("utf8"); } catch { return ""; }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const providerName = String(body.provider || process.env.DEFAULT_PROVIDER || "openrouter");
    const provider = PROVIDERS[providerName];
    const messages = body.messages as ChatMessage[];

    if (!provider) return NextResponse.json({ error: "Unknown AI provider." }, { status: 400 });
    if (!provider.key) return NextResponse.json({ error: `Add the ${providerName.toUpperCase()} API key in your Vercel environment variables or local .env.local file.` }, { status: 400 });
    if (!Array.isArray(messages) || messages.length === 0) return NextResponse.json({ error: "Please enter a message." }, { status: 400 });

    const normalized = messages.slice(-16).map((message) => {
      const attachments = message.attachments || [];
      const content: any[] = [{ type: "text", text: message.content || "Please analyze the attached file(s)." }];
      for (const file of attachments) {
        if (file.type.startsWith("image/")) {
          content.push({ type: "image_url", image_url: { url: file.data } });
        } else if (file.type === "text/plain" || file.type === "text/markdown" || /\.(txt|md)$/i.test(file.name)) {
          const extracted = dataUrlToText(file.data).slice(0, 18000);
          content.push({ type: "text", text: `\n\nFile: ${file.name}\n${extracted}` });
        } else if (file.type === "application/pdf") {
          content.push({ type: "text", text: `\n\nThe user attached ${file.name}. This initial version receives the PDF but does not yet extract its pages. Please ask the user to paste the relevant text or use a TXT export for now.` });
        }
      }
      return { role: message.role, content: content.length === 1 ? message.content : content };
    });

    const upstream = await fetch(provider.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${provider.key}` },
      body: JSON.stringify({
        model: provider.model,
        messages: [
          { role: "system", content: "You are Pranesh AI, a helpful, accurate, friendly general-purpose assistant. Answer clearly and honestly. If you cannot inspect an attachment, say so instead of pretending." },
          ...normalized,
        ],
        temperature: 0.7,
        max_tokens: 1800,
      }),
    });

    const result = await upstream.json();
    if (!upstream.ok) {
      const detail = result?.error?.message || result?.message || `Provider returned HTTP ${upstream.status}`;
      return NextResponse.json({ error: `${providerName} error: ${detail}` }, { status: upstream.status });
    }
    const reply = result?.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) return NextResponse.json({ error: "The AI provider returned an empty response. Try another model." }, { status: 502 });
    return NextResponse.json({ reply, provider: providerName, model: provider.model });
  } catch (error) {
    console.error("Pranesh AI chat error:", error);
    return NextResponse.json({ error: "Something went wrong while contacting the AI provider." }, { status: 500 });
  }
}