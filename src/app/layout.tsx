import type { Metadata, Viewport } from "next";
import "@fontsource/bricolage-grotesque/600.css";
import "@fontsource/bricolage-grotesque/800.css";
import "@fontsource/instrument-sans/400.css";
import "@fontsource/instrument-sans/600.css";
import "@fontsource/instrument-sans/700.css";
import "@fontsource/dm-mono/400.css";
import "@fontsource/dm-mono/500.css";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { APP_URL } from "@/lib/config";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: "Sofadive: find what's stuck down your wallet's sofa",
  description:
    "An agent for your own BNB Chain wallet. Finds unclaimed rewards, sweeps risky approvals, bundles dust, mirrors your habits, and sends gifts to any Agent ID. You confirm every transaction.",
  openGraph: { images: ["/api/mirror-card?h=sofadive&a=Sofa%20Diver&t=Find%20what%27s%20stuck%20down%20your%20wallet%27s%20sofa."] },
};
export const viewport: Viewport = { themeColor: "#07060b", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <Header />
          {children}
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
