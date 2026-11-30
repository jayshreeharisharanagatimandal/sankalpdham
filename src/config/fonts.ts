import { Baloo_Bhai_2, Geist_Mono, Hanken_Grotesk, Noto_Sans_Devanagari } from "next/font/google";

/** English text (same family as anadishreekrushnanarayan.com). */
export const hanken = Hanken_Grotesk({
  subsets: ["latin"],
  weight: "variable",
  display: "swap",
  variable: "--font-latin",
});

/** Gujarati text. */
export const balooBhai = Baloo_Bhai_2({
  subsets: ["gujarati", "latin"],
  weight: "variable",
  display: "swap",
  variable: "--font-gujarati",
});

/** Hindi text. */
export const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: "variable",
  display: "swap",
  variable: "--font-devanagari",
});

export const geistMono = Geist_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-geist-mono",
});
