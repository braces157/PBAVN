import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import localFont from "next/font/local";
import "./flags.css";
import "./globals.css";
import { SiteHeader } from "@/components/site/site-header";
import { IntentPrefetch } from "@/components/site/intent-prefetch";
import { SiteFooter } from "@/components/site/site-footer";
import { siteUrl } from "@/lib/site";
import { THEME_INIT_SCRIPT } from "@/lib/theme";

const inter = Inter({
  // Preload only the Latin file. The other scripts still load when a page uses them.
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
  axes: ["opsz"],
});

// Geist Mono (OFL, licence alongside) cut to Latin, Vietnamese and symbols at weights
// 400-700, which is all the UI uses: 40 KB instead of 71 KB. To rebuild it:
//   fonttools varLib.instancer GeistMono-Variable.ttf wght=400:700 -o gm.ttf
//   pyftsubset gm.ttf --flavor=woff2 --layout-features='*' --name-IDs='*'
//     --unicodes=U+0000-024F,U+0300-036F,U+1E00-1EFF,U+2000-206F,U+20A0-20CF,U+2122,U+2190-21FF,U+2212-2264,U+2318,U+2500-27BF
const geistMono = localFont({
  src: "./fonts/GeistMono-latin.woff2",
  variable: "--font-geist-mono",
  weight: "400 700",
  adjustFontFallback: false,
  fallback: [
    "ui-monospace",
    "SFMono-Regular",
    "Roboto Mono",
    "Menlo",
    "Monaco",
    "Liberation Mono",
    "DejaVu Sans Mono",
    "Courier New",
    "monospace",
  ],
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: "PBA Hub — 3-Cushion Scores, Stats & Standings",
    template: "%s · PBA Hub",
  },
  description:
    "Live 3-cushion carom scores, inning-by-inning match cards, player averages, prize rankings, and Team League standings across the PBA and LPBA tours.",
  applicationName: "PBA Hub",
  keywords: [
    "PBA",
    "LPBA",
    "3-cushion",
    "carom billiards",
    "PBA Hub",
    "Professional Billiards Association",
    "3 cushion stats",
    "PBA Team League",
  ],
  openGraph: {
    title: "PBA Hub — 3-Cushion Scores, Stats & Standings",
    description:
      "Live 3-cushion scores, inning-by-inning match cards, player averages, rankings and Team League standings.",
    type: "website",
    siteName: "PBA Hub",
  },
  twitter: {
    card: "summary_large_image",
    title: "PBA Hub — 3-Cushion Scores, Stats & Standings",
    description:
      "Live 3-cushion scores, inning-by-inning match cards, player averages, rankings and Team League standings.",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
  colorScheme: "light dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${geistMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:border focus:border-border focus:bg-primary focus:px-3.5 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:shadow-lg"
        >
          Skip to content
        </a>
        <SiteHeader />
        <IntentPrefetch />
        <main id="main" tabIndex={-1} className="relative min-h-[75vh] focus:outline-none">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
