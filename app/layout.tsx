import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "The Impossible Heist",
  description: "A world-model-powered heist where the museum learns how you think.",
};

export const viewport: Viewport = {
  themeColor: "#071217",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
