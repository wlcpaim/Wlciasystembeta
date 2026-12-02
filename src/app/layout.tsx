import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WlcBot — Vendas automatizadas com IA no Telegram",
  description:
    "Suas vendas no Telegram automatizadas por agentes especializados.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#06080c",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="bg-ink-950 text-grok-text antialiased">{children}</body>
    </html>
  );
}
