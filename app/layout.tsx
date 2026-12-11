import type { Metadata } from "next";
import "./globals.css";
import "@fontsource/noto-sans/400.css";
import "@fontsource/noto-sans/500.css";
import "@fontsource/noto-sans/600.css";
import "@fontsource/noto-sans/700.css";
import "@fontsource/noto-serif/400.css";
import "@fontsource/noto-serif/700.css";
import "@fontsource/noto-sans-mongolian";
import "@fontsource/manrope/400.css";
import "@fontsource/manrope/500.css";
import "@fontsource/manrope/600.css";
import "@fontsource/manrope/700.css";
import "@fontsource/roboto/400.css";
import "@fontsource/montserrat/400.css";
import "@fontsource/ubuntu/400.css";
import "@fontsource/oswald/400.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/pt-sans/400.css";
import "@fontsource/lora/400.css";

export const metadata: Metadata = {
  title: "RAINYVID — AI Video Studio",
  description: "A multilingual, cloud-first studio for story videos, music videos and lyric videos.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="mn"><body>{children}</body></html>;
}
