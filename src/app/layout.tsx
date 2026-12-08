import type { Metadata } from "next";
import { Public_Sans } from "next/font/google";
import { Providers } from "@/components/providers/providers";
import "./globals.css";

const fonte = Public_Sans({ variable: "--font-sans", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "DIACA — Secretaria Acadêmica", template: "%s · DIACA" },
  description: "Plataforma da Secretaria Acadêmica: solicitações, cancelamentos, atendimentos, calendário e consolidação.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning className={`${fonte.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
