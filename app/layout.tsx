import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pranesh AI — Your AI workspace",
  description: "A personal AI assistant for writing, learning, reasoning and exploring ideas.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
