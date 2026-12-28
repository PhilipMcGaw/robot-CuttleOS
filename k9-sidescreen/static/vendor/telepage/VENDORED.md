# Cached TelePage components

These files are a deliberately small, unmodified subset of
[TelePage](https://github.com/dragontpe/teletext-generator), pinned to commit
`1fdfcba804fa889b28096ccbc8cda2f1dd071d5e`:

- `renderer.js` — 40 × 25 canvas character and mosaic renderer.
- `crt-effects.js` — canvas scanline, glow, barrel curve, colour bleed, noise,
  and vignette effects.
- `bedstead.otf` — Bedstead teletext font credited upstream to Ben Harris.
- `LICENSE` — upstream MIT licence for the TelePage code.

The TelePage application, editor, templates, imported clipart, and export code
are not included. K9 Sidescreen supplies its own page content and uses no
external runtime services.

The renderer and CRT effects are covered by the included MIT licence. Bedstead
has a separate CC0-1.0 dedication; the font's upstream maintainer identified
that licence in the [Debian Bedstead package discussion](https://bugs.debian.org/1084211).
