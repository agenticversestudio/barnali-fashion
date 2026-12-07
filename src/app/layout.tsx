import type { Metadata } from "next";
import { Geist_Mono, Inter, Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

// Primary Display & UI: Plus Jakarta Sans. Secondary UI: Inter. Editorial brand: Playfair Display. Numbers: Geist Mono.
const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Barnali Fashion — Bridal, Pre-Wedding, Gents & Maternity Rentals CRM",
  description:
    "Bridal & Sider Lehengas, Engagement, Pre-Wedding & Maternity Gowns, Gents Blazers, Tuxedos & Jodhpuri, Couple Pairs, Haldi-Mehendi Outfits and Jewellery — rental studio CRM for Barnali Fashion, Bargarh, Odisha.",
  manifest: "/manifest.webmanifest",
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
      className={`${plusJakarta.variable} ${inter.variable} ${playfair.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Runs before first paint: sets the sidebar width from the saved choice (or viewport default) so a refresh never flashes a wrong or blank rail. Mirrors SidebarContext. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var s=null;try{s=localStorage.getItem('bf_sidebar_collapsed')}catch(e){}var w=window.innerWidth;var c=s!==null?s==='true':(w>=1024&&w<1280);document.documentElement.dataset.sidebar=c?'collapsed':'expanded'}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        {children}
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
