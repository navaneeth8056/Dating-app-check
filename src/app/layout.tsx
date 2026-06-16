import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Speed Date — Rotation Prototype",
  description: "Timed 1:1 video rotation prototype on Daily.co",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
