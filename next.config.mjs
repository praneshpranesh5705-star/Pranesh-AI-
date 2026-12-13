/** @type {import('next').NextConfig} */
const nextConfig = {
  // pdfjs-dist loads its worker as a sibling file at runtime. Bundling it into
  // .next/server/chunks breaks that path, so keep it external and make sure the
  // worker file is traced into the serverless function.
  experimental: {
    serverComponentsExternalPackages: ["pdfjs-dist"],
    serverActions: { bodySizeLimit: "12mb" },
    outputFileTracingIncludes: {
      "/api/chat": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"],
    },
  },
};

export default nextConfig;
