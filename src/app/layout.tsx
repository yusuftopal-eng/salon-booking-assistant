import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Salon Asistanı", template: "%s · Salon Asistanı" },
  description: "Güzellik salonları için AI destekli randevu sistemi.",
};

export const viewport: Viewport = { themeColor: "#8a2d5c" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
