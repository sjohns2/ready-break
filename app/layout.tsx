import type { Metadata, Viewport } from "next";
import { Baloo_2, Nunito } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { Providers } from "./providers";
import "./globals.css";

// "The Board" design system: Baloo 2 does ALL UI text (weights do the
// hierarchy); Nunito is reserved for long-form body copy. Exposed as CSS
// variables consumed by the token layer in globals.css.
const baloo = Baloo_2({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-baloo",
});
const nunito = Nunito({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-nunito",
});

export const metadata: Metadata = {
  title: "Ready? Break!",
  description: "Your daily team huddle, on your phone",
};

// Browser chrome matches the default Aurora scene.
export const viewport: Viewport = {
  themeColor: "#0c1a33",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: next-themes stamps data-theme on <html>
    // before hydration, which React would otherwise flag as a mismatch.
    <html lang="en" className={`${baloo.variable} ${nunito.variable}`} suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <Providers>
          {children}
          <Toaster richColors position="top-right" />
        </Providers>
      </body>
    </html>
  );
}
