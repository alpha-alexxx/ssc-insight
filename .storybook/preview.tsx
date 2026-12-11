import { definePreview } from "@storybook/nextjs-vite";
import addonA11y from "@storybook/addon-a11y";
import addonDocs from "@storybook/addon-docs";
import React from "react";

import "../src/app/globals.css";

/**
 * The design system's theme axes, exposed as Storybook globals:
 *  - theme: light/dark -> toggles `class="dark"` on <html> (next-themes axis)
 *  - palette: the six data-theme palettes (graphite is the :root default)
 * Components under test inherit the same tokens the app ships.
 */
const PALETTES = ["graphite", "terracotta", "blue", "lime", "violet", "rose"];

type ThemeGlobals = { theme?: "light" | "dark"; palette?: string; children?: React.ReactNode };

const ThemeWrapper = ({ theme, palette, children }: ThemeGlobals) => {
  React.useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    if (palette && palette !== "graphite") root.setAttribute("data-theme", palette);
    else root.removeAttribute("data-theme");
  }, [theme, palette]);
  return <div className="min-h-screen bg-background p-8 text-foreground">{children}</div>;
};

export default definePreview({
  addons: [addonA11y(), addonDocs()],
  decorators: [
    (Story, context) => (
      <ThemeWrapper theme={context.globals.theme} palette={context.globals.palette}>
        <Story />
      </ThemeWrapper>
    ),
  ],
  parameters: {
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
    viewport: {
      viewports: {
        phone320: { name: "Phone 320", styles: { width: "320px", height: "568px" } },
        phone375: { name: "Phone 375", styles: { width: "375px", height: "667px" } },
        tablet768: { name: "Tablet 768", styles: { width: "768px", height: "1024px" } },
        desktop1280: { name: "Desktop 1280", styles: { width: "1280px", height: "800px" } },
      },
    },
  },
  globalTypes: {
    theme: {
      name: "Theme",
      description: "Light/dark axis (class on <html>)",
      toolbar: {
        icon: "mirror",
        items: [
          { value: "light", title: "Light" },
          { value: "dark", title: "Dark" },
        ],
        dynamicTitle: true,
      },
    },
    palette: {
      name: "Palette",
      description: "data-theme axis (graphite = default)",
      toolbar: {
        icon: "paintbrush",
        items: PALETTES.map((p) => ({ value: p, title: p[0].toUpperCase() + p.slice(1) })),
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: "light", palette: "graphite" },
});
