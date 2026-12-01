import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WlcBot — Vendas automatizadas com IA no Telegram",
  description:
    "Suas vendas no Telegram automatizadas por agentes especializados.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="bg-grok-bg text-grok-text antialiased">{children}</body>
    </html>
  );
}
