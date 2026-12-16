import type { Metadata, Viewport } from "next";
import "./globals.css";
import { StoreProvider } from "@/lib/store";
import ServiceWorker from "@/components/ServiceWorker";
import InstallApp from "@/components/InstallApp";

export const metadata: Metadata = {
  title: "TIJAROKHATA — تجار و کھاتہ",
  description: "One Platform. Every Business. Worldwide. Inventory, accounting and khata management.",
  manifest: "manifest.json",
};
export const viewport: Viewport = { themeColor: "#059669", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ur" dir="rtl" suppressHydrationWarning>
      <body><ServiceWorker /><InstallApp /><StoreProvider>{children}</StoreProvider></body>
    </html>
  );
}
