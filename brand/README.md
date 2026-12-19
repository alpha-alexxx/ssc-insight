# Orbit Zone · Brand Identity 2.0

Open [the interactive book](index.html) in a browser or use the [19-page print edition](Orbit-Zone-Brand-Guidelines.pdf). Both work offline. The book includes a theme preview and embedded downloads. Open it directly if an embedded viewer restricts downloads.

## Choose an asset

- [Overview board](06-applications/brand-board/overview.png) · 3600 × 1800 px
- [Master logo](02-logos/master/orbit-zone.svg) · transparent Graphite artwork with the original vector lettering and underline. Use the [reversed version](02-logos/master/reversed.svg) on dark surfaces.
- [Motion gallery](index.html#motion) · select a still, then use Play, Pause, Resume or Restart. All seven [original animated SVGs](02-logos/motion/) retain their own timing, colours and lettering. Reduced-motion users see stills until they request playback. Standalone SVGs follow their own motion settings.
- [Logo usage](02-logos/usage.md) · sizes, clear space, colour and common mistakes
- [Strategy](01-strategy/brand-strategy.md) and [voice](01-strategy/verbal-identity.md) · the promise, values and writing examples
- [Colour reference](03-foundations/colours.md) and [typography](03-foundations/typography.md) · signature inks and all twelve product modes
- [Graphic language](04-graphic-language/iconography.md) · line art, patterns, materials and photography direction
- [Product design](05-product-design/design-system.md) · interface guidance and six illustrative screens. No live account or production data is included.
- [Applications](06-applications/) · social graphics, app icons, the brand board and an illustrated linen journal mockup. The A5 front cover is at trim size. Arrange bleed and a physical colour proof with the printer.

Use the [themed sets](02-logos/themed/) for Graphite, Terracotta, Blue, Lime, Violet and Rose in light or dark mode. Each folder contains the symbol, wordmark, horizontal and stacked artwork in SVG and transparent PNG. The files named \*-white use Graphite dark’s light foreground ink. The dark app tiles and favicons include a background.

All generated colours come from [globals.css](../src/app/globals.css). The logo uses primary and neutral stops. The [CSS snapshot](03-foundations/brand-tokens.css) scopes variables to a data-orbit attribute such as data-orbit="violet-dark". The [JSON snapshot](03-foundations/brand-tokens.json) lists the resolved stops by shape. The O shares the ring gradient, the letters and underline share the sweep, and the dot shares the satellite.

Open editable artwork in a browser for the embedded webfonts. Desktop design tools may need local Poppins and Roboto installed to edit live text. The webfonts and licences are included under 07-source/fonts. Keep original exports before customising artwork.

## Rebuild inside the source project

The exported book and assets are self-contained. Regeneration reads the project’s src/app/globals.css and uses the installed Node dependencies, including Sharp, PostCSS, Culori, Prettier and Playwright. Set CHROMIUM_PATH to the local Chromium executable if it is outside /usr/bin. ORBIT_PLAYWRIGHT can point to a separate playwright-core installation.

From the repository root run the following commands. The first rebuilds the exported files and generated guides. Pass --book to rebuild just the book and PDF from the existing set.

```sh
node brand/07-source/export-tools/build.mjs
node brand/07-source/export-tools/verify.mjs
```

The [four static originals](07-source/reference/v2/) supply the geometry, view boxes, masks and gradient positions. The earlier [PNG](07-source/reference/original.png) is archived for reference. The generator removes the artboard backgrounds and maps stops to theme tokens in identity.mjs. The seven motion files serve directly as sources and downloads. The [checksum manifest](07-source/reference/v2.sha256) covers all 11 uploads.

Edit the generators for lasting changes. Rebuilding overwrites derived exports and leaves the originals in place. Use the book-only option after changes to the book layout or motion gallery.
