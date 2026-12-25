# Milestone 01 — THE NEW WORLD / THE IMPOSSIBLE PORTAL (`#/world-preview`)

Isolated prototype route. The shipped home portal, storefront, products,
prices, cart and checkout are untouched; this route is **never** promoted
to the default home without visual approval of the CI captures.

## Creative Independence — INFINITE AURA 2.0

Non-negotiable rules for this world (established by Milestone 03):

- **No creative inheritance** from M19/M30/M31 or any previous immersive
  implementation. Existing geometry, assets, terrain, architecture,
  camera paths, lighting, effects and storytelling are **not approved
  merely because they already exist**.
- **Every element must independently justify its place** against the new
  vision: monumental impossible architecture in believable nature,
  cinematic, restrained, unmistakably INFINITE AURA® — never a generic
  architecture visualization, game environment, or ordinary doorway.
- **Reuse only on merit.** Technology or assets (today: the CC0 scanned
  pipeline, Lenis/ScrollTrigger, extruded-geometry construction) may be
  kept only where they demonstrably serve the desired result — and must
  be re-evaluated whenever evidence says otherwise.
- **No sunk-cost decisions.** Effort already spent on the legacy world
  is not a reason to carry any of its creative choices forward.
- **Protected regardless:** brand identity, catalog, collections,
  product imagery, navigation, cart, checkout, payments — and the
  legacy experience remains **recoverable** in Git history and its
  existing routes until the new direction is approved. Preservation is
  for safety, not influence.
- The new experience is judged by its **own creative quality**, not by
  similarity to (or difference from) the old project.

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

## Vegetation (scanned CC0 models — provenance, not inheritance)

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
  (“world-preview portal journey views”, 5 fractions × desktop+mobile) in CI
  and must be inspected from the run artifact before any approval or
  promotion. Source inspection alone is not visual approval.
- CI run for this commit: see the milestone report / run below
  (unit + e2e jobs; previous M31 run `51803200315` was still in progress
  when M01 began — poll before claiming it green).

## Fast visual capture (dedicated CI pipeline)

Creative iteration on the opening does **not** need the full browser
suite. `.github/workflows/world-visual.yml` runs only the five-stage
`#/world-preview` WebGL journey (desktop 1440×900 + mobile 390×844)
plus lint/unit gating for world code, under a 14-minute timeout
(desktop SwiftShader readback + Lenis settle waits are slow;
typical successful run ~6–9 minutes). Captures are also published
to the orphan `world-visual-evidence` branch (force-updated per
run) because CI artifact downloads can be egress-blocked; the
artifact remains canonical. Settling waits on the scene progress
signal (hairline `scaleX`) — Lenis smoothing lags instant jumps
at software-render frame rates.

**Manual trigger:** GitHub → **Actions** tab → **World Visual Capture**
→ **Run workflow** → Run. It also fires automatically on pushes
touching `src/world/**`, the journey test, the capture config, or the
world's assets (HDR/Ground 013/porcelain/photographed models).
World-only pushes skip the full suite in `quality.yml`
(`paths-ignore`); any commerce/app/test change and every PR still run
the full gate there.

**Interpreting the evidence:** download the **`world-preview-captures`**
artifact from the run. Inside:
`e2e/screenshots/<project>/world-preview/01-initial-mysterious.png` …
`05-first-world-glimpse.png`, per project (`desktop-1440x900`,
`mobile-390x844`). A green run guarantees a **real WebGL context**
(the test probes `webgl2`/`webgl` and asserts the mounted canvas
*before* capturing — fallback renders fail closed and produce no
frames, so PNGs in the artifact are genuine 3D evidence, never
fallback substitutions). A red run at the probe means the runner
could not initialize WebGL (environment problem, not a design
result); a red run later means a capture/assertion failure — check
`test-results/` traces in the same artifact.

## Opening quality gate — M03 audit (no rendered evidence yet)

Code-level audit against the INFINITE AURA 2.0 vision. **No 3D frame of
the M02 opening has been rendered in the authoring environment** (the
sandbox Chromium creates no WebGL context — probed null across webgl2,
webgl and experimental variants at M03; CI artifacts are not
downloadable from the sandbox). Everything below is therefore
*unverified risk*, not observed defect, ranked by likely visitor
impact:

1. **Hero read (genuine risk):** the portal is still built from flat
   extrusions. From oblique angles, depth faces dominate and the
   ExtrudeGeometry sidewall UVs stretch the porcelain texture along the
   7 m depth — the monument may still read as decorated slabs rather
   than sculpted porcelain. First-frame identity depends on this.
2. **Throat & modelling light (genuine risk):** high midday sun plus
   the deep soft-black lining may crush the crossing to a featureless
   void, and the lintel underside may go murky instead of luminous.
3. **Mobile framing (genuine risk):** at 390×844 the ~27° horizontal
   FOV cannot contain a 44 m structure at ~42 m; the opening may read
   as cropped planes rather than a mysterious monument.
4. **Legacy geography echo (creative-independence risk):** an axial
   valley, northbound journey and river repeat the retired world's
   spatial grammar. Familiar, not impossible.
5. **Background repetition (genuine, lower impact):** two tree species
   cloned ~45× on desktop, 6.5 m ground-map tiles, and fog (80–430 m)
   washing the rim may flatten the first reveal into patterned
   backdrop.

Minor/technical (not visitor-facing defects): idle-drift amplitude
(~1°) may be imperceptible; fallback copy says “fully open below”
while the fallback is a single screen.

**Gate status:** the opening is *not* visually approved. It is ready
as an engineering foundation only; rendered desktop+mobile frames
(CI artifact or a real browser) are required before any promotion or
further aesthetic tuning. M03 made no speculative fixes — changes
were documentation and this audit. The next milestone should start
from actual frames.

### M05 first visual review (2026-12-25) — verdicts on the M03 risks

First genuine WebGL frames captured via the dedicated pipeline
(run `51818729854` success, source `486fc49`; all 10 stages
inspected — desktop 1440×900, mobile 390×844, SwiftShader; CI
artifact downloads are egress-blocked from the authoring sandbox,
so captures are also published to the `world-visual-evidence`
branch by the workflow). The portal silhouette is genuinely
sculptural and monumental (fin + blade read in frame 01 on both
devices), and the journey/beats function end-to-end. Five ranked
**verified** weaknesses remain:

1. **Nature grade (highest impact):** near ground reads grey
   gravel/concrete and far hills pale yellow-green — bright hazy
   pastoral, not rich deep nature. Two evidence-based deepening
   iterations (fog, sky intensity, terrain albedo) improved trees
   and near hills but did not cure the ground/rim wash. Needs
   dedicated terrain-texture/colour work, not more blind tweaks.
2. **Crossing moment illegible:** at the throat crossing the bright
   exit fills the frame on both devices; the "dark opening"
   recognition beat never dominates. Look-keys aim out of the exit
   and the 7 m passage is short against a 47° FOV. Needs camera/
   look choreography iteration (next milestone). Capture fractions
   for stage 04 corrected empirically (desktop ≈0.50, mobile ≈0.46).
3. **Black soffit void:** lintel underside renders a near-black
   trapezoid in frame 01 (both devices) — reads as a hole, not
   shadow. Lining lightening did not affect it (it is the extrude
   soffit); cause not confidently isolated, left unfixed rather
   than speculatively tuned.
4. **Porcelain striations:** vertical ribbing persists on inner
   pylon faces at mouth distance (extrude-UV normal minification);
   reduced (repeat 0.04, normalScale 0.4) but visible in frame 03.
5. **Empty foregrounds / text contrast:** slab and near ground
   occupy 35–50% of frames 02–04 as blank pale surfaces; finale
   text sits washed over near-white ground in frame 05.

M03 risk verdicts: hero read — **partially confirmed** (silhouette
strong, UV ribbing confirmed at close range); throat light —
**inverted** (no crush; exit glare is the problem now); mobile
framing — **largely sound** (01 monumental; 05 text contrast weak);
legacy geography echo — **unproven either way** (generic pastoral
valley; distinctiveness not yet earned); background repetition —
**manifests as featureless hills** rather than visible tiling.

**M05 gate verdict:** still *not* approved as the INFINITE AURA 2.0
foundation on visual quality — the engineering/pipeline foundation
is proven (fail-closed WebGL capture works end-to-end, 10/10 frames
retrievable), but the opening scene itself needs the grade and
crossing-choreography work above before aesthetic approval. Home
route remains unchanged; commerce untouched throughout.

## Files

- `src/world/worldLayout.ts` — terrain/river/portal/camera maths (pure).
- `src/world/WorldScene.ts` — Three.js scene (portal, valley, river, sky).
- `src/world/WorldPreview.tsx` — React shell (Lenis/ScrollTrigger, beats,
  fallbacks). `src/world/world.css` — overlay composition.
- Additive wiring: `#/world-preview` in `src/utils/router.ts`, lazy
  branch in `src/App.tsx` (home route and commerce untouched).
- Assets: `public/environment/kloofendal-43d-clear-{1k,2k}.hdr` (CC0,
  provenance in the photographed-valley attribution file).
