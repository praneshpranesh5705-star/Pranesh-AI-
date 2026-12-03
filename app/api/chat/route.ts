import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

type Attachment = { name: string; type: string; data: string };
type ChatMessage = { role: "user" | "assistant"; content: string; attachments?: Attachment[] };

const PROVIDERS: Record<string, { url: string; key: string | undefined; model: string }> = {
  gemini: {
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    key: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
  },
  groq: {
    url: "https://api.groq.com/openai/v1/chat/completions",
    key: process.env.GROQ_API_KEY,
    model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
  },
  openrouter: {
    url: "https://openrouter.ai/api/v1/chat/completions",
    key: process.env.OPENROUTER_API_KEY,
    model: process.env.OPENROUTER_MODEL || "openrouter/auto",
  },
};

async function extractPdfText(dataUrl: string): Promise<string> {
  try {
    const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
    const bytes = new Uint8Array(Buffer.from(base64, "base64"));
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const document = await pdfjs.getDocument({ data: bytes }).promise;
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= Math.min(document.numPages, 10); pageNumber++) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(content.items.map((item: { str?: string }) => item.str || "").join(" "));
    }
    return pages.join("\\n").slice(0, 22000);
  } catch (error) {
    console.error("PDF extraction failed:", error);
    return "";
  }
}

function dataUrlToText(dataUrl: string): string {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return "";
  try { return Buffer.from(dataUrl.slice(comma + 1), "base64").toString("utf8"); } catch { return ""; }
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.text();
    if (raw.length > 9_000_000) return NextResponse.json({ error: "Your upload is too large. Please keep the total request under 9 MB." }, { status: 413 });
    const body = JSON.parse(raw);
    const providerName = String(body.provider || "gemini");
    const provider = PROVIDERS[providerName];
    const messages = body.messages as ChatMessage[];

    if (!provider) return NextResponse.json({ error: "Unknown AI provider." }, { status: 400 });
    if (!provider.key) return NextResponse.json({ error: "Add " + providerName.toUpperCase() + "_API_KEY in Vercel → Settings → Environment Variables, then redeploy." }, { status: 400 });
    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 30) return NextResponse.json({ error: "Please send a valid conversation (up to 30 messages)." }, { status: 400 });

    const normalized = await Promise.all(messages.slice(-16).map(async (message) => {
      if (!["user", "assistant"].includes(message.role) || typeof message.content !== "string") throw new Error("Invalid message format.");
      const attachments = Array.isArray(message.attachments) ? message.attachments : [];
      const content: Array<Record<string, unknown>> = [{ type: "text", text: message.content || "Please analyze the attached file(s)." }];
      for (const file of attachments.slice(0, 4)) {
        if (!file || typeof file.data !== "string" || typeof file.name !== "string") continue;
        if (file.type?.startsWith("image/")) {
          if (providerName === "groq") {
            content.push({ type: "text", text: "Image attached: " + file.name + ". The selected Groq model may not support image input; switch to Gemini or a vision model if image analysis is needed." });
          } else content.push({ type: "image_url", image_url: { url: file.data } });
        } else if (file.type === "text/plain" || file.type === "text/markdown" || /\.(txt|md)$/i.test(file.name)) {
          content.push({ type: "text", text: "\n\nFile: " + file.name + "\n" + dataUrlToText(file.data).slice(0, 18000) });
        } else if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
          const extracted = await extractPdfText(file.data);\n          content.push({ type: "text", text: extracted ? "\\n\\nPDF: " + file.name + "\\n" + extracted : "The attached PDF " + file.name + " could not be read (it may be scanned or password-protected). Ask the user to provide selectable text or images of the relevant pages." });
        }
      }
      return { role: message.role, content: content.length === 1 ? message.content : content };
    });

    const upstream = await fetch(provider.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + provider.key },
      body: JSON.stringify({
        model: provider.model,
        messages: [
          { role: "system", content: "You are Pranesh AI, a helpful, accurate, friendly general-purpose assistant. Answer clearly and honestly. Never claim to have read an attachment if its content was not provided." },
          ...normalized,
        ],
        temperature: 0.7,
        max_tokens: 1800,
      }),
      signal: AbortSignal.timeout(55000),
    });
    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const detail = result?.error?.message || result?.message || "Provider returned HTTP " + upstream.status;
      return NextResponse.json({ error: providerName + " error: " + String(detail).slice(0, 500) }, { status: 502 });
    }
    const reply = result?.choices?.[0]?.message?.content;
    const text = typeof reply === "string" ? reply : Array.isArray(reply) ? reply.map((part: {text?: string}) => part.text || "").join("\n") : "";
    if (!text.trim()) return NextResponse.json({ error: "The AI provider returned an empty response. Try another provider." }, { status: 502 });
    return NextResponse.json({ reply: text, provider: providerName, model: provider.model });
  } catch (error) {
    console.error("Pranesh AI chat error:", error);
    return NextResponse.json({ error: error instanceof Error && error.message === "Invalid message format." ? error.message : "Something went wrong while contacting the AI provider. Please try again." }, { status: 500 });
  }
}
