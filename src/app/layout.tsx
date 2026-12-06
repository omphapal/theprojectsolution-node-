import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { SITE } from "@/lib/site";
import Providers from "@/components/layout/Providers";
import ConsentAndTracking from "@/components/layout/ConsentAndTracking";

// Headlines and body: Geist, a precise neo-grotesque (variable weight).
const body = Geist({ subsets: ["latin"], variable: "--font-body", display: "swap" });
// Editorial emphasis: one serif-italic phrase per heading.
const accent = Instrument_Serif({ subsets: ["latin"], variable: "--font-accent", weight: "400", style: ["normal", "italic"], display: "swap" });
// Technical metadata: stacks, file types, step numbers.
const code = Geist_Mono({ subsets: ["latin"], variable: "--font-code", weight: ["400", "500"], display: "swap" });

const title = `${SITE.name} — Final-Year Project Discovery & Guidance`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: title, template: `%s | ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  icons: { icon: "/brand/project-solution-mark.png", apple: "/brand/apple-touch-icon.png" },
  openGraph: {
    title,
    description: SITE.description,
    siteName: SITE.name,
    locale: "en_IN",
    type: "website",
    images: [{ url: "/brand/project-solution-social.png", width: 1200, height: 630, alt: "The Project Solution logo" }],
  },
  twitter: { card: "summary_large_image", images: ["/brand/project-solution-social.png"] },
};

export const viewport: Viewport = { themeColor: "#f5f2ed", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" data-scroll-behavior="smooth" className={`${body.variable} ${accent.variable} ${code.variable}`}>
      <body>
        {/* Scroll reveals start transparent; without JavaScript they must simply be visible. */}
        <noscript><style>{"[data-reveal]{opacity:1!important;transform:none!important}"}</style></noscript>
        <Providers>{children}</Providers>
        <ConsentAndTracking />
      </body>
    </html>
  );
}
