# Orbit Zone · First edition

Open [the interactive book](index.html) in a browser or use the [18-page print edition](Orbit-Zone-Brand-Guidelines.pdf). Both work offline. The book includes a theme preview and embedded downloads. Open it directly if an embedded viewer restricts downloads.

## Choose an asset

- [Overview board](06-applications/brand-board/overview.png) · 3600 × 1800 px
- [Master logo](02-logos/master/orbit-zone.svg) · editable paths reconstructed from the large left-hand mark in the [supplied PNG](07-source/reference/original.png). Colours and curves are close approximations. The lettering is outlined and requires no fonts.
- [Logo usage](02-logos/usage.md) · sizes, clear space, colour and common mistakes
- [Strategy](01-strategy/brand-strategy.md) and [voice](01-strategy/verbal-identity.md) · the promise, values and writing examples
- [Colour reference](03-foundations/colours.md) and [typography](03-foundations/typography.md) · signature inks and all twelve product modes
- [Graphic language](04-graphic-language/iconography.md) · line art, patterns, materials and photography direction
- [Product design](05-product-design/design-system.md) · interface guidance and six illustrative screens. No live account or production data is included.
- [Applications](06-applications/) · social graphics, app icons, the brand board and an illustrated linen journal mockup. The A5 front cover is at trim size. Arrange bleed and a physical colour proof with the printer.

Use the master for brand materials. For product UI select an SVG from 02-logos/themed by palette and mode. The CSS snapshot scopes the semantic colours to a data-orbit attribute, such as data-orbit="violet-dark". The JSON includes the original CSS rules and resolved colours. Each colour mark keeps the purple satellite. Single-ink versions reproduce the entire silhouette in one ink.

Open editable artwork in a browser for the embedded webfonts. Desktop design tools may need local Poppins and Roboto installed to edit live text. The webfonts and licences are included under 07-source/fonts. Keep original exports before customising artwork.

## Rebuild inside the source project

The exported book and assets are self-contained. Regeneration reads the project’s src/app/globals.css and uses the installed Node dependencies, including Sharp, PostCSS, Culori, Prettier and Playwright. Set CHROMIUM_PATH to the local Chromium executable if it is outside /usr/bin. ORBIT_PLAYWRIGHT can point to a separate playwright-core installation.

From the repository root run the following commands. The first rebuilds the exported files and generated guides. Pass --book to rebuild just the book and PDF from the existing set.

```sh
node brand/07-source/export-tools/build.mjs
node brand/07-source/export-tools/verify.mjs
```

Edit the master geometry and gradients in identity.mjs for repeatable output. The copy, illustrations, screens and book layout live alongside it. The vector files can also be edited individually. Rebuilding will overwrite those individual edits.
