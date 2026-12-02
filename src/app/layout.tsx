import type { Metadata, Viewport } from "next";
import { Geist, Instrument_Serif } from "next/font/google";
import { WebAnalytics } from "@/components/WebAnalytics";
import "./globals.css";

// Editorial serif for headlines (with a real italic), clean grotesk for everything else.
const display = Instrument_Serif({ variable: "--font-display", subsets: ["latin"], weight: "400", style: ["normal", "italic"] });
const sans = Geist({ variable: "--font-body", subsets: ["latin"] });

const TITLE = "Grubly — stop deciding, start eating";
const DESCRIPTION = "Can't pick where to eat? Grubly learns your taste and spins up 1–3 places you'll actually want.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "https://eatgrubly.com"),
  title: TITLE,
  description: DESCRIPTION,
  applicationName: "Grubly",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Grubly", statusBarStyle: "default" },
  // ?v= busts browsers' favicon cache when the mark changes. Apple/iMessage need PNGs, not SVG.
  icons: {
    icon: [{ url: "/icon.svg?v=2", type: "image/svg+xml" }, { url: "/icon-192.png?v=2", type: "image/png", sizes: "192x192" }],
    apple: { url: "/apple-touch-icon.png?v=2", sizes: "180x180" },
  },
  // Link previews (iMessage, Slack, WhatsApp, X…)
  openGraph: {
    type: "website",
    siteName: "Grubly",
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: "/og.png?v=1", width: 1200, height: 630, alt: "Grubly — Stop deciding. Start eating." }],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/og.png?v=1"] },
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
      <body className="min-h-full bg-cream font-body text-ink">
        {children}
        <WebAnalytics />
      </body>
    </html>
  );
}
