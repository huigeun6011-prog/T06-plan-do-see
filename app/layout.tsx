import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Plan-Do-See" };

// Original files, unmodified (ADR 0006); the family name lands in --pd-font.
const tmoney = localFont({
  src: [
    { path: "./fonts/TmoneyRoundWindRegular.otf", weight: "400", style: "normal" },
    { path: "./fonts/TmoneyRoundWindExtraBold.otf", weight: "800", style: "normal" },
  ],
  variable: "--pd-font",
  display: "swap",
  fallback: ["Malgun Gothic", "system-ui", "sans-serif"],
});

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko" className={tmoney.variable}>
      <body>{children}</body>
    </html>
  );
}
