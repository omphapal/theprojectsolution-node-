import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SITE } from "@/lib/site";
import Providers from "@/components/layout/Providers";
import ConsentAndTracking from "@/components/layout/ConsentAndTracking";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name} — Engineering Projects & Technical Guidance`, template: `%s | ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  icons: { icon: "/brand/project-solution-mark.png", apple: "/brand/apple-touch-icon.png" },
  openGraph: {
    title: `${SITE.name} — Engineering Projects & Technical Guidance`,
    description: SITE.description,
    images: [{ url: "/brand/project-solution-social.png", width: 1200, height: 630, alt: "Project Solution official logo" }],
  },
  twitter: { card: "summary_large_image", images: ["/brand/project-solution-social.png"] },
};

export const viewport: Viewport = { themeColor: "#f7f5f8", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
        <ConsentAndTracking />
      </body>
    </html>
  );
}
