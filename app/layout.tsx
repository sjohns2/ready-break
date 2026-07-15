import type { Metadata } from "next";
import { Fredoka, Nunito } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Providers } from "./providers";
import "./globals.css";

// 1c "Playful" design direction — Fredoka (display/UI) + Nunito (body).
// Exposed as CSS variables so the playful surfaces can opt in without
// changing the rest of the app's typography.
const fredoka = Fredoka({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-fredoka",
});
const nunito = Nunito({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-nunito",
});

export const metadata: Metadata = {
  title: "Ready? Break!",
  description: "Round of 32 (tutorial) → Final prediction contest",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: next-themes sets class/style on <html> before
    // hydration, which React would otherwise flag as a mismatch.
    <html lang="en" className={`${fredoka.variable} ${nunito.variable}`} suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <Providers>
          {children}
          <ThemeToggle />
          <Toaster richColors position="top-right" />
        </Providers>
      </body>
    </html>
  );
}
