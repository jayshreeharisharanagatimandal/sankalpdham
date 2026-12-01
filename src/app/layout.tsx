import type { Metadata, Viewport } from "next";
import { balooBhai, geistMono, hanken, notoDevanagari } from "@/config/fonts";
import { siteConfig } from "@/config/site";
import { PwaRegister } from "@/components/pwa";
import { I18nProvider } from "@/lib/i18n/client";
import { getLang } from "@/lib/i18n/server";
import "./globals.css";
import "./simple-ui.css";

export const instant = false;

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: { default: siteConfig.shareTitle, template: `%s · ${siteConfig.name}` },
  description: `${siteConfig.templeGujarati}, ${siteConfig.placeGujarati} · ${siteConfig.temple}, ${siteConfig.place}`,
  applicationName: siteConfig.name,
  appleWebApp: { capable: true, title: siteConfig.name, statusBarStyle: "default" },
  // Link preview card (WhatsApp, Facebook, X). The image comes from app/opengraph-image.jpg.
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    title: siteConfig.shareTitle,
    description: `જય અનાદિ શ્રીકૃષ્ણનારાયણ · ${siteConfig.temple}, ${siteConfig.place}`,
    locale: "gu_IN",
    alternateLocale: ["en_IN", "hi_IN"],
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.shareTitle,
    description: `${siteConfig.temple}, ${siteConfig.place}`,
  },
};

export const viewport: Viewport = {
  // Colour of the phone's browser bar.
  themeColor: "#fdfaf6",
  // Use the full screen on phones with a notch; spacing is handled with safe-area insets.
  viewportFit: "cover",
};

// Light by default. "dark" forces dark; "auto" follows the phone's own setting.
const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("sankalpdham-theme");var d=document.documentElement;if(t==="dark"){d.dataset.theme="dark";}else if(t==="auto"){delete d.dataset.theme;}else{d.dataset.theme="light";}}catch(e){}})();`;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const lang = await getLang();
  return (
    <html
      data-theme="light"
      lang={lang}
      suppressHydrationWarning
      className={`${hanken.variable} ${balooBhai.variable} ${notoDevanagari.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        <I18nProvider initialLang={lang}>{children}</I18nProvider>
        <PwaRegister />
      </body>
    </html>
  );
}
