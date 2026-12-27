import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Présence", template: "%s · Présence" },
  description: "Présences universitaires par QR Code",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#f3f4f4", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
