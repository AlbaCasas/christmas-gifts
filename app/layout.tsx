import type { Metadata, Viewport } from "next";
import "@fontsource-variable/figtree";
import "@fontsource/yeseva-one";
import "@fontsource/kalam/300.css";
import "@fontsource/kalam/400.css";
import "@fontsource/kalam/700.css";
import "./globals.css";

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
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
