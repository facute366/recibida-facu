import type { Metadata } from "next";
import type { ReactNode } from "react";
import { eventDescription, eventShareTitle } from "@/lib/event-identity";
import "./globals.css";

const siteUrl = "https://recibida-teja.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: eventShareTitle,
  description: eventDescription,
  openGraph: {
    title: eventShareTitle,
    description: eventDescription,
    url: siteUrl,
    type: "website",
    locale: "es_AR",
  },
  twitter: { card: "summary_large_image", title: eventShareTitle, description: eventDescription },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-AR">
      <body>{children}</body>
    </html>
  );
}
