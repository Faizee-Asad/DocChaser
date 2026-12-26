import type { Metadata, Viewport } from "next";
import "./globals.css";

const appUrl =
  process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://docchaser-4ga49d.amplify.app";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "DocChaser — Secure Client Document Collection for CA Firms",
    template: "%s | DocChaser",
  },
  description:
    "Open-source, self-hostable client document collection portal for small CA and tax consultant firms. Send WhatsApp links, collect PDFs/photos in English or Hindi with no client login, review files, and auto-delete after retention.",
  openGraph: {
    type: "website",
    siteName: "DocChaser",
    title: "DocChaser — Secure Client Document Collection for CA Firms",
    description:
      "Stop chasing client documents on WhatsApp. Collect ITR and GST documents securely with zero client login, EN/HI upload links, review workflow, and automatic retention deletion.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
