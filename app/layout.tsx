import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PRIZMAA — Queer Culture & Community",
  description: "Discover independent queer culture, welcoming communities, creative events and opportunities across Europe and the Mediterranean.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
