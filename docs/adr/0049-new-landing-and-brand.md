# ADR 0049: A new landing at the root, and a new mark and type across the platform

- Status: accepted (2026-11-29)
- Decided by: Diego. He asked for a new landing with a 3D scroll story, reviewed it as a separate
  page and asked on 2026-11-29 to make it the official one, replacing the hackathon home ("quiero
  que esta sea la landing oficial... reemplaza la actual"). He also asked for a new logo, chose
  the proposal, and asked to carry it and the type to the whole platform, the APK included
  ("quiero que lo cambies para toda la plataforma, la apk, y todo, con el nuevo logotipo y
  fuentes"). He chose to keep the app on the same domain. Claude designed the landing, the mark
  and the rules below. Diego confirmed them on 2026-11-29:
  "confirmo las adr 0049 y 0050, sube la rama con su PR".

## Context
[ADR 0018](0018-keep-the-hackathon-design.md) kept the hackathon's look: the eco palette, the
shadcn components and a home page with a stock forest photo. The home sat inside the app, so its
bar showed the visitor's wallet session. The logo was a 1 MB raster image inside an SVG, and the
type was the browser's default.

## Decision
- **The landing replaces the home at `/`.** It tells the deposit as a story that moves with the
  scroll: a 3D scene (a person throws a bottle, the camera follows it into the smart bin, the
  phone shows the advance, the camera rises over the campus), then sections told with 2D
  illustrations (the split of a sale, who gets what, how a certificate is checked, the honest
  status) and a call for a pilot. It has its own layout: no app bar, no session. Every figure on it
  comes from the code or a decision record; examples say so.
- **The app stays where it is.** Its pages keep their paths (`/recycling`, `/console`, `/center`,
  `/container/…`, `/certificates/…`), so no printed QR code or certificate link breaks. The
  landing's styles are scoped under `.landing` so they never reach them, and Three.js loads only on
  the landing.
- **The pilot button opens WhatsApp** with a prefilled message, when the repository variable
  `CONTACT_WHATSAPP` (digits with the country code) is set at build time. Without it the button
  is not shown.
- **The mark is a Z drawn as a circle.** The bars are the arcs of one circle cut by a diagonal at
  44°, and a lime dot fills the gap on the left: the name, the cycle and the bottle each person
  adds. Geometry on a 64 grid: radius 23, stroke 7.6 with round ends, dot of radius 4.8. The word
  is "zyrcle" in lowercase. Files, outlined, in `brand/` of the standalone landing; in code in
  `apps/web/src/lib/brand.ts`, `apps/mobile/src/ui/Brand.tsx` and the certificate PDF.
- **The type is four open-source families.** Instrument Sans for text, Bricolage Grotesque for
  headings and big figures, Instrument Serif italic for one accented phrase in a title, and
  JetBrains Mono for codes and labels. All are under the SIL Open Font License. The web
  self-hosts them (Fontsource), so the Content-Security-Policy does not change and no third party
  sees the visits; the app bundles them (Expo Google Fonts); the PDF embeds them.
- **The palette stays.** Forest `#1E4D22`, lime `#84CC16` and the greens of ADR 0018 remain; the
  lime is now the mark's dot and the one accent.
- **Copy rules of ADR 0018 stay:** Spanish (Colombia), plain words, no invented numbers.

## Consequences
- ADR 0018's first point (keep the hackathon's visual design) is superseded by this record; its
  copy rules are not.
- The Android app needs a new build for the icon, splash and fonts.
- The landing's own page weight is about 250 KB compressed before the 3D scene, which loads after
  and only there (about 250 KB more). Phones get a lighter scene (smaller shadows, lower
  resolution), and people who ask for reduced motion see each moment as a still.
- The landing shows what Zyrcle does today with simulated containers and says so; it must be
  updated when the pilot starts.

## Amendments
- **2026-11-29, the sections below the 3D scene:** Diego asked to replace the 2D illustrations,
  which moved inside a card, with something more visual that changes scene with the scroll. A
  first version drew a growing root and a vine; he turned it down: the sideways part held the
  scroll at each title, a dark scene in the middle broke the page, and roots have nothing to do
  with Zyrcle. Claude proposed "the cycle" and he chose it ("dale, hazlo con el ciclo"), then
  approved it ("me gusta, sube la rama, abre PR, mergea y despliega"). Every section below the 3D
  scene is now told with one shape, the ring of the mark, on the light theme until the pilot:
  - **Reparto:** the ring draws around the sale and splits into four arcs as long as each share;
    the participants' arc becomes one dot per deposit, and one of them is the visitor's.
  - **Para quién:** the people in the cycle sit on the ring, which turns with the scroll and brings
    each one to the top. Nothing holds the scroll and nothing moves sideways.
  - **Verificable:** the certificate writes itself while a ring closes around it, then becomes a
    seal stamped on it.
  - **Estado:** the ring is the timeline, filled as far as today; the stretch to a pilot is dotted.
  - **Piloto:** the ring closes into the mark, as before. It is the only dark scene, at the end.

  The scenes are built with Framer Motion (already a dependency of the web app). With reduced
  motion each one shows its finished state. The copy and figures are those of the sections they
  replace.
