import type { Metadata } from "next";
import type { ReactNode } from "react";
import { eventDescription, eventTitle } from "@/lib/event-identity";
import "./globals.css";

const deploymentHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;

export const metadata: Metadata = {
  metadataBase: new URL(deploymentHost ? `https://${deploymentHost}` : "http://localhost:3000"),
  title: eventTitle,
  description: eventDescription,
  openGraph: { title: eventTitle, description: eventDescription, type: "website", locale: "es_AR" },
  twitter: { card: "summary_large_image", title: eventTitle, description: eventDescription },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-AR">
      <body>{children}</body>
    </html>
  );
}
