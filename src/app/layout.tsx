import type { Metadata } from "next";
import Script from "next/script";
import { Lora, Work_Sans, Geist_Mono, Cormorant_Garamond, Pinyon_Script } from "next/font/google";
import "./globals.css";
import "@xyflow/react/dist/style.css";

const lora = Lora({
  variable: "--font-lora",
  subsets: ["latin"],
});

const workSans = Work_Sans({
  variable: "--font-work-sans",
  subsets: ["latin"],
});

// Lettrage du titre « Racines » : capitale calligraphique + romain élégant.
const brandScript = Pinyon_Script({
  variable: "--font-brand-script",
  subsets: ["latin"],
  weight: "400",
});

const brandSerif = Cormorant_Garamond({
  variable: "--font-brand-serif",
  subsets: ["latin"],
  weight: ["600", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Racines",
  description: "Application généalogique V1",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      data-theme="light"
      suppressHydrationWarning
      className={`${lora.variable} ${workSans.variable} ${brandScript.variable} ${brandSerif.variable} ${geistMono.variable}`}
    >
      <head>
        <Script
          id="theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("theme");if(t==="dark"||t==="light")document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}