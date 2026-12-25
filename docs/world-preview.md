# Milestone 01 — THE NEW WORLD / THE IMPOSSIBLE PORTAL (`#/world-preview`)

Isolated prototype route. The shipped home portal, storefront, products,
prices, cart and checkout are untouched; this route is **never** promoted
to the default home without visual approval of the CI captures.

## Experience (opening sequence only)

One continuous scroll (Lenis smooth + GSAP ScrollTrigger, same stack as
the shipped portal) drives five intentional camera stages:

1. **Arrival** — partial, mysterious framing of the portal's left pylon
   from the south-east; brand chrome restrained (small wordmark, Shop /
   Story always visible — never an interaction trap).
2. **Reveal** — the camera drifts to true scale: the whole 44 m-wide,
   41 m composition reads at once. “Discover your aura.” (Bodoni Moda
   italic on the second word).
3. **Approach** — the path closes on the dark opening. “Define your
   presence.”
4. **Crossing** — spatially continuous passage through the 7 m-deep
   throat (porcelain shell, soft-black lining/plaster, daylight gradient
   through the opening).
5. **First reveal** — exit into the valley: winding river, forested
   slopes, northern rim hills. End card: “Not just what you wear. What
   you become.” + Explore the collection. Hairline progress throughout.

No second landmark, no regions, no garment installations (later
milestones), no sound (off by design; no audio added at all), no forced
fullscreen.

## Portal design

Asymmetric monumental porcelain structure on a flattened architectural
site, yawed −0.16 rad against the valley axis (the “impossible” skew):
tapered left blade-pylon with bowed outer edge (34.5 m peak), shorter
right pylon with a scooped inner edge (26.5 m), one swept-wing lintel
tapering to a blade tip cantilevered 10 m beyond the right pylon, a
swept fin rising to 41 m at the west root, a recessed inner reveal
frame inside the throat, 17 m clear opening, 7 m
passage depth, plinth + threshold steps both faces. Extruded shapes with
a small bevel; the existing CC0 porcelain PBR set (albedo/normal/
roughness, e.g. `public/textures/porcelain-*.jpg`, licensed in
`public/textures/ATTRIBUTION.md`) streams in over a plain-ivory fallback,
so the material is photographic where it loads and never broken where it
does not. A soft-black plaster lines the throat. Principled PBR only —
no neon, no bloom, no permanent fog (light aerial perspective only).

## Geography

Analytic heightfield (unit-tested in `src/world/worldLayout.test.ts`):
flat site disc (r ≈ 26 m, blended to 68 m), valley floor roll growing
away from the walkway, valley walls from |x| ≈ 24 m, southern hills
behind the arrival, a northern rim (the world the first reveal opens
onto), and a carved river channel with a calm reflective surface strip
emerging from behind the portal and winding north. Vertex-colour
variation (grass/dry/lush/earth/wet-band/rock-by-slope) under streamed
Ground 013 PBR maps (CC0, same delivery as M30/M31).

## Sky & light

Real photographed sky: **Kloofendal 43d Clear (Pure Sky)**, Poly Haven,
Greg Zaal, CC0 — 2K HDR desktop / 1K mobile, byte-verified against the
mirror MANIFEST.tsv (sha256 in `public/models/photographed-valley/ATTRIBUTION.md`).
The sun position was measured from the HDR itself (brightest 8×8 block
at u ≈ 0.598, v ≈ 0.258; previous measurements on this asset family
agree) and the directional sun (`WORLD_SUN_DIR`) is aligned to it via
`WORLD_SKY_ROTATION_Y` using the same azimuth convention as the M30
environment (rotY = azimuth − (u−0.5)·360°). The HDRI also lights the
scene (PMREM environment, intensity 0.45); PCFSoft shadows from the
matching-direction sun. A procedural gradient dome covers load failure
only — it is removed when the photograph arrives.

## Vegetation (reused M30/M31 pipeline)

Scanned CC0 trees (Island Tree 01 + 02, two species, mirrored/rotated,
slope- and spacing-checked), instanced Grass Medium 01 with per-instance
tints, Shrub Sorrel 01 clusters and Rock Moss Set 02 along the river and
slopes. No sphere crowns, no procedural trees, no repeated clusters
(seeded placement, ≥8 m tree spacing). All systems load lazily and
degrade independently.

## Budgets (lazy, streamed after first frame; measured bytes)

| Asset | Desktop | Mobile |
| --- | --- | --- |
| Sky HDR | 4,624,289 B (2K) | 1,184,531 B (1K) |
| Tree 01 / Tree 02 GLB | 3,129,988 + 2,645,576 B | 869,712 + 798,488 B |
| Grass / Sorrel / Rock GLB | 787,980 + 239,092 + 714,160 B | 293,852 + 95,824 + 180,892 B |
| Ground 013 JPG set | ≈1.79 MB | ≈0.35 MB |
| Porcelain PBR set | ≈1.5 MB | ≈0.4 MB |
| **Lazy total** | **≈15.4 MB** | **≈4.2 MB** |

React lazy chunk: `WorldPreview` 22.91 kB raw / 9.33 kB gzip (gzip
printed by the production build; earlier session recorded 818 kB raw /
219 kB gzip for the existing PortalExperience chunk — figures here are
the current build's). DPR capped (2 desktop / 1.75 mobile); mobile
downloads only mobile-resolution assets. If the desktop 2K sky proves
too heavy in visual review, the 1K file ships for both (saves 3.4 MB).

## Fallbacks & accessibility

- **No WebGL / context failure** → composed static fallback (Archivo
  wordmark, Bodoni tagline, Shop / Classic home exits). Verified locally
  in Chromium (screenshot inspected; plain ivory gradient rather than a
  photograph — acceptable for a utility fallback, and honestly not a
  fake 3D claim).
- **Reduced motion** (`prefers-reduced-motion`) → same fallback, no
  scroll choreography.
- Skip-to-shop link; Shop/Story always reachable without completing the
  journey; camera canvas is `aria-hidden`; status loader uses
  `role="status"`; focus styles inherit the house system.

## Verification status (honest)

- `npm run quality`: lint ✓, **87/87 Vitest** (includes 13 new layout/
  choreography/router tests; dense 201-sample spline check: passage
  threading, no terrain penetration, never facing backwards), build ✓.
- Local Chromium (SpArticuz, no WebGL in sandbox): fallback route +
  classic/shop rendering + shop navigation ✓ (zero console errors);
  desktop/mobile assets served at exact byte sizes above.
- **WebGL visual verification is INCOMPLETE in this sandbox.** The eight
  brief frames (desktop/mobile × initial/reveal/approach/crossing/
  first-world) are captured by `e2e/visual.spec.ts`
  (“world-preview portal journey views”, 5 fractions × 5 projects) in CI
  and must be inspected from the run artifact before any approval or
  promotion. Source inspection alone is not visual approval.
- CI run for this commit: see the milestone report / run below
  (unit + e2e jobs; previous M31 run `51803200315` was still in progress
  when M01 began — poll before claiming it green).

## Files

- `src/world/worldLayout.ts` — terrain/river/portal/camera maths (pure).
- `src/world/WorldScene.ts` — Three.js scene (portal, valley, river, sky).
- `src/world/WorldPreview.tsx` — React shell (Lenis/ScrollTrigger, beats,
  fallbacks). `src/world/world.css` — overlay composition.
- Additive wiring: `#/world-preview` in `src/utils/router.ts`, lazy
  branch in `src/App.tsx` (home route and commerce untouched).
- Assets: `public/environment/kloofendal-43d-clear-{1k,2k}.hdr` (CC0,
  provenance in the photographed-valley attribution file).
