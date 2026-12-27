import type { Metadata } from "next";
import {
  Playfair_Display,
  Inter,
  Dancing_Script,
  Noto_Sans_Devanagari,
  Jaini_Purva,
  Yatra_One,
  Montserrat,
  Cinzel,
  Pacifico,
  Kalam,
  Amita,
  Oswald,
} from "next/font/google";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";
import { MotionProvider } from "@/components/shared/MotionProvider";

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-heading",
  display: "swap",
  weight: ["400", "500", "600", "700", "800", "900"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const dancingScript = Dancing_Script({
  subsets: ["latin"],
  variable: "--font-cursive",
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-devanagari",
  display: "swap",
});

const jainiPurva = Jaini_Purva({
  subsets: ["latin", "devanagari"],
  variable: "--font-jaini-purva",
  display: "swap",
  weight: "400",
});

const yatraOne = Yatra_One({
  subsets: ["latin", "devanagari"],
  variable: "--font-yatra-one",
  display: "swap",
  weight: "400",
});

const montserrat = Montserrat({
  subsets: ["latin"],
  variable: "--font-montserrat",
  display: "swap",
});

const cinzel = Cinzel({
  subsets: ["latin"],
  variable: "--font-cinzel",
  display: "swap",
});

const pacifico = Pacifico({
  subsets: ["latin"],
  variable: "--font-pacifico",
  display: "swap",
  weight: "400",
});

const kalam = Kalam({
  subsets: ["latin", "devanagari"],
  variable: "--font-kalam",
  display: "swap",
  weight: ["300", "400", "700"],
});

const amita = Amita({
  subsets: ["latin", "devanagari"],
  variable: "--font-amita",
  display: "swap",
  weight: ["400", "700"],
});

const oswald = Oswald({
  subsets: ["latin"],
  variable: "--font-oswald",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PAHAL — Ek Nanha Kadam | Quantum University",
  description:
    "PAHAL is the premier student social responsibility club at Quantum University, dedicated to community service through Sunday visits, mega drives, and the annual Ankuran festival.",
  keywords: [
    "PAHAL",
    "Quantum University",
    "Social Responsibility",
    "Student Club",
    "Community Service",
    "Ankuran",
    "NGO",
    "Volunteering",
  ],
  openGraph: {
    title: "PAHAL — Ek Nanha Kadam",
    description:
      "Premier student social responsibility club at Quantum University",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const fontVars = [
    playfair.variable,
    inter.variable,
    dancingScript.variable,
    notoDevanagari.variable,
    jainiPurva.variable,
    yatraOne.variable,
    montserrat.variable,
    cinzel.variable,
    pacifico.variable,
    kalam.variable,
    amita.variable,
    oswald.variable,
  ].join(" ");

  return (
    <html lang="en" className={fontVars}>
      <body>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-md focus:bg-[#880E4F] focus:text-white focus:shadow-lg"
        >
          Skip to main content
        </a>
        <MotionProvider>{children}</MotionProvider>
        <Analytics />
      </body>
    </html>
  );
}
