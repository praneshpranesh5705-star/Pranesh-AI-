import path from "node:path";

export const MAX_PDF_PAGES = 10;
export const MAX_PDF_CHARS = 22000;

export type PdfResult = { text: string; error?: string };

let pdfjsPromise: Promise<any> | null = null;

/**
 * pdfjs loads its worker as a sibling file at runtime. Once webpack inlines the
 * library into .next/server/chunks, that relative path points at a directory
 * where the worker does not exist, and every PDF fails with
 * "Setting up fake worker failed". Pinning workerSrc to the real file in
 * node_modules avoids that; next.config.mjs externalises the package so the
 * file is present at runtime.
 */
async function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const pdfjs: any = await import("pdfjs-dist/legacy/build/pdf.mjs");
      try {
        pdfjs.GlobalWorkerOptions.workerSrc = path.join(
          process.cwd(),
          "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"
        );
      } catch {
        // Fall back to pdfjs's own resolution.
      }
      return pdfjs;
    })();
  }
  return pdfjsPromise;
}

/** Decode a `data:application/pdf;base64,...` URL into bytes. */
export function dataUrlToBytes(dataUrl: string): Uint8Array | null {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return null;
  try {
    const bytes = new Uint8Array(Buffer.from(dataUrl.slice(comma + 1), "base64"));
    return bytes.length ? bytes : null;
  } catch {
    return null;
  }
}

/**
 * Extract selectable text from a PDF.
 *
 * Returns a typed, human-readable `error` instead of throwing, so the caller can
 * tell the user what is wrong rather than showing a generic failure.
 */
export async function extractPdfText(dataUrl: string): Promise<PdfResult> {
  const bytes = dataUrlToBytes(dataUrl);
  if (!bytes) return { text: "", error: "The PDF attachment could not be read." };

  let doc: any = null;
  try {
    const pdfjs = await loadPdfjs();
    doc = await pdfjs.getDocument({
      data: bytes,
      useWorkerFetch: false,
      isEvalSupported: false,
      disableFontFace: true,
      // Without this, PDFs using the standard 14 fonts log
      // "Ensure that the standardFontDataUrl API parameter is provided".
      standardFontDataUrl: path.join(process.cwd(), "node_modules/pdfjs-dist/standard_fonts/"),
    }).promise;

    const pages: string[] = [];
    const total = Math.min(doc.numPages, MAX_PDF_PAGES);
    for (let n = 1; n <= total; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const text = content.items
        .map((item: any) => (typeof item.str === "string" ? item.str : ""))
        .join(" ");
      pages.push(text);
      page.cleanup?.();
    }

    const joined = pages
      .join("\n")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    if (joined.length < 20) {
      return {
        text: "",
        error:
          "This PDF has no selectable text — it is probably a scan or a photo. Copy the text out, or run it through OCR first.",
      };
    }

    return { text: joined.slice(0, MAX_PDF_CHARS) };
  } catch (error: any) {
    const name = String(error?.name || "");
    if (name === "PasswordException") {
      return { text: "", error: "This PDF is password-protected. Remove the password and attach it again." };
    }
    if (name === "InvalidPDFException") {
      return { text: "", error: "This file is not a valid PDF, or it is damaged." };
    }
    console.error("PDF extraction failed:", error);
    return { text: "", error: "This PDF could not be read. It may be damaged or use an unsupported format." };
  } finally {
    try {
      await doc?.destroy();
    } catch {
      /* ignore */
    }
  }
}
