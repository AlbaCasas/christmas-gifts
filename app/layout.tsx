import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

/*
 * The three faces. Next loads them early and gives each one a fallback of the
 * same width, so the words do not move when the real font arrives.
 */
const hand = localFont({
  src: [
    { path: "../node_modules/@fontsource/kalam/files/kalam-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../node_modules/@fontsource/kalam/files/kalam-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--face-hand",
  display: "swap",
});
const display = localFont({
  src: "../node_modules/@fontsource/yeseva-one/files/yeseva-one-latin-400-normal.woff2",
  weight: "400",
  variable: "--face-display",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});
const text = localFont({
  src: "../node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2",
  weight: "300 900",
  variable: "--face-text",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Amigo invisible de Reyes",
  description: "Escribe tu carta a los Reyes Magos.",
  // Personal links are private. Search engines must not list them.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#050a1f",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${hand.variable} ${display.variable} ${text.variable}`}>
      <body>
        {/* The page has its own layer, so a sheet is always above all of it. */}
        <div className="root">{children}</div>
      </body>
    </html>
  );
}
