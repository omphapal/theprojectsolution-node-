import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, DM_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { SITE } from "@/lib/site";
import Providers from "@/components/layout/Providers";
import ConsentAndTracking from "@/components/layout/ConsentAndTracking";

// Display: expressive grotesque with width + optical-size axes for headlines.
const head = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-head", axes: ["wdth", "opsz"], display: "swap" });
// Body: DM Sans — the live site's body face, kept for brand continuity.
const body = DM_Sans({ subsets: ["latin"], variable: "--font-body", axes: ["opsz"], display: "swap" });
// Technical metadata: stacks, file types, step numbers.
const code = JetBrains_Mono({ subsets: ["latin"], variable: "--font-code", weight: ["400", "500"], display: "swap" });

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

export const viewport: Viewport = { themeColor: "#f6f1e9", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" data-scroll-behavior="smooth" className={`${head.variable} ${body.variable} ${code.variable}`}>
      <body>
        <Providers>{children}</Providers>
        <ConsentAndTracking />
      </body>
    </html>
  );
}
