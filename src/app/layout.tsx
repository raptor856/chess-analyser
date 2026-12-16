import type { Metadata } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/Toast";

export const metadata: Metadata = {
  title: "Ultimate Chess Analyzer",
  description: "Analyse de parties d'échecs avec Stockfish",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body className="min-h-screen antialiased"><ToastProvider>{children}</ToastProvider></body>
    </html>
  );
}
