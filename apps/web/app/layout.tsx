import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import "./globals.css";

// Fonts are bundled LOCALLY (no build-time fetch to Google, no external host in
// the browser bundle) so the storefront builds deterministically offline.
// Montserrat = bold sans for UI; Pacifico = script display for logo/hero/tabs.
const sans = localFont({
  src: "../fonts/Montserrat-latin-var.woff2",
  variable: "--font-sans",
  weight: "100 900",
  style: "normal",
  display: "swap",
});

const script = localFont({
  src: "../fonts/Pacifico-latin.woff2",
  variable: "--font-script",
  weight: "400",
  style: "normal",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Sugoi Sushi · Rollos y sushi a domicilio",
  description:
    "Ordena en línea los rollos, entradas y bebidas de Sugoi Sushi. Hecho al momento, directo a tu mesa.",
  applicationName: "Sugoi Sushi",
  openGraph: {
    title: "Sugoi Sushi · El antojo no tiene límites",
    description: "Rollos y sushi frescos, ordena ahora en línea.",
    locale: "es_MX",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0F0F10",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="es-MX" className={`${sans.variable} ${script.variable}`}>
      <body>{children}</body>
    </html>
  );
}
