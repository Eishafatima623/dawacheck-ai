import {
  Fraunces,
  Noto_Naskh_Arabic,
  Plus_Jakarta_Sans,
  Spline_Sans_Mono,
} from "next/font/google";
import "./globals.css";

const fraunces = Fraunces({
  weight: ["600", "700"],
  subsets: ["latin"],
  variable: "--font-editorial",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-body",
});

const splineSansMono = Spline_Sans_Mono({
  weight: ["500", "600"],
  subsets: ["latin"],
  variable: "--font-mono",
});

const notoNaskhArabic = Noto_Naskh_Arabic({
  weight: ["400", "600", "700"],
  subsets: ["arabic"],
  variable: "--font-urdu",
});

export const metadata = {
  title: "DawaCheck — AI Clinical Pharmacy Guard & Family Cabinet",
  description:
    "Verify medicine strips & boxes, check symptoms & OTC guidance, inspect food-drug hints, screen interactions, compare Pakistani generics, and schedule reminders in English & Urdu.",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${fraunces.variable} ${plusJakartaSans.variable} ${splineSansMono.variable} ${notoNaskhArabic.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#F9F8F5] text-[#0F2922] font-sans selection:bg-[#EAF5F2] selection:text-[#0B4B3E] dark:bg-[#071A16] dark:text-emerald-50 dark:selection:bg-[#0B4B3E] dark:selection:text-emerald-100">
        {children}
      </body>
    </html>
  );
}
