import type { Metadata, Viewport } from "next";
import { Familjen_Grotesk, Schibsted_Grotesk } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/shell/providers";

const head = Familjen_Grotesk({ subsets: ["latin"], variable: "--font-head" });
const body = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font-body" });

export const metadata: Metadata = {
  title: { default: "Economy", template: "%s · Economy" },
  description: "Planera din privatekonomi månad för månad och se vad du har kvar att leva på.",
  appleWebApp: { title: "Economy" },
};
export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#e9eeec" }, { media: "(prefers-color-scheme: dark)", color: "#0b1719" }],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sv" suppressHydrationWarning className={`${head.variable} ${body.variable}`}>
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
