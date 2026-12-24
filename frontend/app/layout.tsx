import type { Metadata, Viewport } from "next";
import { Anek_Latin, Mukta } from "next/font/google";
import "./globals.css";

const anek = Anek_Latin({
  variable: "--font-anek",
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
});

// Mukta also covers Devanagari, for people who type in Hindi.
const mukta = Mukta({
  variable: "--font-mukta",
  subsets: ["latin", "devanagari"],
  weight: ["400", "600", "700"],
});

export const metadata: Metadata = {
  title: { default: "Twiggy Genie", template: "%s | Twiggy Genie" },
  description: "Order food by chatting. Genie follows your diet, allergies and budget.",
};

export const viewport: Viewport = { themeColor: "#f8b91c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${anek.variable} ${mukta.variable} antialiased`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
