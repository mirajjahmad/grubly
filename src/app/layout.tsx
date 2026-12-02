import type { Metadata, Viewport } from "next";
import { Geist, Instrument_Serif } from "next/font/google";
import "./globals.css";

// Editorial serif for headlines (with a real italic), clean grotesk for everything else.
const display = Instrument_Serif({ variable: "--font-display", subsets: ["latin"], weight: "400", style: ["normal", "italic"] });
const sans = Geist({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Grubly — stop deciding, start eating",
  description: "Grubly learns what you're in the mood for and spins up 1–3 places to eat.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Grubly", statusBarStyle: "default" },
  // ?v= busts browsers' favicon cache when the mark changes.
  icons: { icon: { url: "/icon.svg?v=2", type: "image/svg+xml" }, apple: "/icon.svg?v=2" },
};

export const viewport: Viewport = {
  themeColor: "#F9F8F7",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} h-full antialiased`}>
      <body className="min-h-full bg-cream font-body text-ink">{children}</body>
    </html>
  );
}
