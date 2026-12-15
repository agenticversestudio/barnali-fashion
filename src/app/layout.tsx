import type { Metadata } from "next";
import { Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import { ThemeProvider } from "@/context/ThemeContext";
import "./globals.css";

// Unified parent UI & numeral font: Plus Jakarta Sans. Boutique monogram accent: Playfair Display.
const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Barnali Fashion — Bridal, Pre-Wedding, Gents & Maternity Rentals CRM",
  description:
    "Bridal & Sider Lehengas, Engagement, Pre-Wedding & Maternity Gowns, Gents Blazers, Tuxedos & Jodhpuri, Couple Pairs, Haldi-Mehendi Outfits and Jewellery — rental studio CRM for Barnali Fashion, Bargarh, Odisha.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon.png?v=3", type: "image/png", sizes: "64x64" },
      { url: "/icons/icon-192.png?v=3", type: "image/png", sizes: "192x192" },
    ],
    shortcut: [{ url: "/favicon.ico?v=3" }],
    apple: [{ url: "/apple-icon.png?v=3", type: "image/png", sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Barnali CRM",
  },
};

export const viewport = {
  themeColor: "#9F1239",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${playfair.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Runs before first paint: sets theme and sidebar width from saved choice so a refresh never flashes. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=null;try{t=localStorage.getItem('bf_theme')}catch(e){}if(t!=='dark'&&t!=='light'){t='light'}document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t;var s=null;try{s=localStorage.getItem('bf_sidebar_collapsed')}catch(e){}var w=window.innerWidth;var c=s!==null?s==='true':(w>=1024&&w<1280);document.documentElement.dataset.sidebar=c?'collapsed':'expanded'}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <ThemeProvider>{children}</ThemeProvider>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js').catch(function(err) {
                    console.log('SW registration note:', err.message);
                  });
                });
              }
            `,
          }}
        />
      </body>
    </html>
  );
}
