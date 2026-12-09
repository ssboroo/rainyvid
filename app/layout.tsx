import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RAINYVID — AI Video Studio",
  description: "A multilingual, cloud-first studio for story videos, music videos and lyric videos.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="mn"><body>{children}</body></html>;
}
