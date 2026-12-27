import type { Metadata } from "next";
import "@fontsource-variable/roboto/index.css";
import "@fontsource-variable/roboto-mono/index.css";
import "@fontsource-variable/instrument-sans/index.css";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./globals.css";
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
 * ThemeStyleProvider owns all four appearance axes. The inline script restores
 * palette, surface, density and color mode before content paints, including
 * the resolved dark class and color scheme. suppressHydrationWarning is
 * required because the server renders <html> without client-set attributes.
 * Toasts come from Hairline's toast-stack (toast() is module-level).
 */
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        {/* Resolve preferences before content, even while the Next runtime loads. */}
        <script id="ssc-theme-prefs" dangerouslySetInnerHTML={{ __html: THEME_PREFS_SCRIPT }} />
        <ThemeStyleProvider>
          <ErrorBoundary>
            {children}
            <Toaster position="bottom-right" />
          </ErrorBoundary>
        </ThemeStyleProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
