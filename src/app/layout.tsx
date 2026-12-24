import type { Metadata } from "next";
import "@fontsource-variable/roboto/index.css";
import "@fontsource-variable/roboto-mono/index.css";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./globals.css";
import "@fontsource-variable/instrument-sans";
import { ThemeProvider } from "@/components/ui/theme-provider";
import { ThemeStyleProvider } from "@/components/ui/theme-style-provider";
import { THEME_PREFS_SCRIPT } from "@/platform/theme-style";
import { Toaster } from "@/components/ui/toast-stack";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { siteOrigin } from "@/platform/site-metadata";

export const metadata: Metadata = {
  metadataBase: siteOrigin(),
  title: {
    default: "SSC Insight · Mock tracker",
    template: "%s · SSC Insight",
  },
  description: "A clear view of your SSC CGL Tier 2 preparation.",
  applicationName: "Orbit Zone",
  icons: {
    icon: "/orbit-zone/symbol-ink.svg",
  },
};

/**
 * Theme handling is split across two providers:
 * - next-themes owns light/dark: it persists the choice under
 *   localStorage("ssc.theme"), applies it to <html class> via its own
 *   before-paint script, and re-evaluates "system" when the OS theme
 *   changes. suppressHydrationWarning is required because the server
 *   renders <html> without the class next-themes' script adds.
 * - ThemeStyleProvider owns data-theme and data-appearance. The inline script
 *   restores both before content paints, defaulting to flat graphite.
 * Toasts come from Hairline's toast-stack (toast() is module-level).
 */
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        {/* Resolve preferences before content, even while the Next runtime loads. */}
        <script id="ssc-theme-prefs" dangerouslySetInnerHTML={{ __html: THEME_PREFS_SCRIPT }} />
        <ThemeProvider
          attribute="class"
          storageKey="ssc.theme"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <ThemeStyleProvider>
            <ErrorBoundary>
              {children}
              <Toaster position="bottom-right" />
            </ErrorBoundary>
          </ThemeStyleProvider>
        </ThemeProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
