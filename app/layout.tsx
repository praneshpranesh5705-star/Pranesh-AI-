import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pranesh AI — Your AI workspace",
  description: "A premium personal AI workspace for writing, learning, reasoning and exploring ideas.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
