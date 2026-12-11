import type { Metadata, Viewport } from "next";
import Nav from "@/components/Nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "Energia · Dados",
  description: "Tarifas ANEEL, PLD CCEE e preços de fornecedores",
  appleWebApp: { capable: true, title: "Energia", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f6f7f9",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-dvh antialiased">
        <Nav />
        <main className="mx-auto max-w-5xl px-4 pb-28 pt-4 md:pb-10 md:pt-6">{children}</main>
      </body>
    </html>
  );
}
