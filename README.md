# INFINITE AURA®

**NOT JUST WHAT YOU WEAR. WHAT YOU BECOME.**

Independent fashion label designed in India — heavyweight streetwear, training essentials,
honest denim and accessories with intent. Discover your aura. Define your presence. Built with React, TypeScript, Vite, Framer Motion, GSAP
and Lucide.

## Developer guide

### What this is
INFINITE AURA® is a frontend-only fashion storefront (React + TypeScript +
Vite). The home route (`#/`) is an immersive, lazy-loaded Three.js portal
journey that also sells: visitors scroll a winding landscape, discover
garments in place, and can open the shop/bag at any point. Classic
storefront pages live at `#/classic`, `#/shop`, `#/product/:id`,
`#/checkout` and `#/story`. Routing is hash-based, so the production build
is plain static files servable by any static host with no rewrites.

There is **no backend**: checkout validates locally and ends in an honest
preview notice (nothing is charged, no order is created), and the
newsletter form is UI-only. See `PROJECT_STATUS.md` for the backend
roadmap and `/.env.example` for configuration policy (no environment
variables are required today; missing future config must fail loudly,
never silently fake functionality).

### Stack
React 18 · TypeScript (strict) · Vite 5 · Three.js (portal only,
lazy-loaded) · framer-motion · GSAP · Lenis · Lucide icons · Fontsource
(Archivo + Bodoni Moda, self-hosted). Tests: Vitest + Testing Library +
axe-core (jsdom), Playwright (CI browser gate).

### Installation
Requires Node ≥ 20.
```bash
npm install
```

### Environment setup
None required. Copy `.env.example` only if/when backend configuration is
introduced; never commit real secrets (`.env*` is gitignored except the
example file).

### Development server
```bash
npm run dev        # http://localhost:5173  (host 0.0.0.0, HMR)
```
Run **one** dev server at a time. Stop it cleanly with Ctrl-C in its
terminal. If port 5173 is taken by a stale instance from an earlier
session, identify it first (`ss -tlnp | grep 5173`, check the PID's
command line belongs to this repo) and stop that process — do not just
let Vite drift to 5174, 5175…

### Production build & preview
```bash
npm run build      # tsc + vite build → dist/
npm run preview    # http://localhost:4173
```
Stop the preview with Ctrl-C. `npm run clean` removes `dist/`,
`test-results/` and captured screenshots.

### Tests & quality gate
```bash
npm run quality    # lint (tsc, incl. e2e + configs) + all unit/integration tests + build
npm run test       # Vitest unit + integration suite
npm run test:a11y  # axe structural checks (jsdom)
npm run test:e2e   # Playwright browser suite (needs: npx playwright install chromium)
```
CI (`.github/workflows/quality.yml`) runs lint/tests/build on every push
and PR, plus the Playwright suite (5 viewport projects) with screenshot
artifacts. Note honestly: jsdom tests cannot judge contrast or WebGL —
those live in the browser suite.

### Project structure
```
src/
  pages/       Home (classic), Shop, ProductDetail, Checkout, Story
  components/  Header, Footer, CartDrawer, ProductCard, Newsletter, Reveal
  context/     CartContext (cart state + persistence)
  data/        products.ts — catalogue, collections, shipping constants
  portal/      PortalExperience.tsx (journey/UI) + PortalScene.ts (Three.js world)
  utils/       router.ts (hash routing), format.ts (INR)
  test/        Vitest setup/stubs
  __tests__/   integration + a11y suites (unit tests sit beside sources)
e2e/           Playwright smoke / a11y / visual-capture suites
public/        images/ (product + campaign), textures/ (porcelain PBR sets)
```

### Deployment prerequisites
Any static host: serve `dist/` at the root; because routing is
hash-based, deep links like `/index.html#/shop` work without server
rewrites. Build requires only Node (no env vars, no secrets). Large
runtime assets are local: portal textures ≈ 2 MB, images in `public/`.

### Known unfinished backend functionality
Payment processing, order creation/receipts, newsletter storage, real
social handles — see `PROJECT_STATUS.md`. The UI states this honestly
everywhere instead of simulating success.

---

## Milestone history

## Milestone 01 — The Impossible Portal

The landing experience (`#/`) is now a cinematic portal sequence, built in
`src/portal/`:

1. **The Arrival** — a procedural Three.js porcelain hall with a folded,
   segment-built sculptural portal (no stock imagery). The portal leans
   toward your cursor; ENTER is the threshold.
2. **The Crossing** — a GSAP-timed camera flight through the opening as the
   frame's segments part and the light falls to soft black. Skippable.
3. **The First Environment** — one continuous scroll journey (Lenis +
   ScrollTrigger) through a monolith field with phased typography:
   *"Not just what you wear. What you become."*

Reduced-motion and no-WebGL users get a CSS-composed portal and a static
world. The previous ecommerce homepage is preserved at `#/classic`, and
Shop / Product / Checkout / Story remain fully functional — the world HUD's
Collections, About and Bag link into them.

## Milestone 27 — Visual Realism Rescue

One focused pass aimed at *why* the world still read as an architectural
render after M21–M25, ranked by visual impact from a source audit (no
browser exists in this sandbox — cache re-checked, still empty — so
**nothing here was seen rendered**; the user's live preview is the judge).

1. **Foliage form (biggest).** Crowns were faceted icosphere "balls" with
   flat shading and no leaf-scale detail — the loudest low-poly tell.
   Canopy/shrub geometry is now vertex-welded (`mergeVertices`) with smooth
   normals, and both gained a procedural leaf-cluster bump (soft clumps +
   2,600 rotated leaf dabs, tile-wrapped) that mip-averages at distance and
   grains the surface up close. Silhouette displacement, crown gradient,
   instance colours and all placements are unchanged. Trunks/branches also
   gained bark bump from the existing photographic bump set — they were
   perfectly smooth tubes.
2. **Terrain surface.** The 256px single-scale speckle repeated 90× read
   as uniform procedural wash. The detail canvas is now 512px with 34 soft
   tonal patches beneath 16,000 grains — multi-scale variation breaks the
   tiling read without touching terrain geometry or vertex colours.
3. **Sky backdrop.** A 1024×1024 gradient with 30 faint ellipses stretched
   around the sphere. Now 2048×1024 with 64 stronger cloud forms and a soft
   warm horizon glow (azimuth-uniform; the same canvas feeds PMREM, so sky
   and environment light stay one atmosphere).
4. **Residual ambient flatness** — identified, deliberately *not* re-tuned:
   light levels were already adjusted blind twice (M22/M25); more blind
   numbers are exactly what this rescue avoids. The `?tone=agx` live A/B
   hook from M25 remains the honest lever here.
5. **Structured placement repetition** (terrace-line rocks, cluster
   centres) — identified, deliberately not shuffled blind; composition
   changes without rendered evidence risk making it worse.

Journey/terrain/planting blocks are hash-identical to baseline; the full
quality gate passes (67 tests, lint, build); preview HTTP 200. Portal
chunk 646.2 kB (+3.7 kB for the merge utility); no new draw calls, mobile
geometry detail unchanged. What remains artificial until a human looks:
crown silhouette softness at close range, parametric terrain fold
regularity, and the still-smooth canvas sky — the next honest step is a
rendered viewing pass (yours, or CI's Playwright screenshots), not more
code.

## Milestone 26 — Frontend Completion & Quality Gate

A pre-launch audit of every route, component and interaction, followed by
fixes and a permanent automated gate. **67 unit/integration tests now pass**
(`npm run quality` = lint + tests + production build), plus jsdom axe checks.
Browser E2E (Playwright, 85 instances across 5 viewports) is configured and
runs in GitHub Actions — it is honestly **not executed in this sandbox**
(Chromium download is blocked by the egress allowlist; `--list` collects all
85 cleanly, launch fails with "Executable doesn't exist").

Defects found by audit and fixed:

- **Router fragment bug:** Footer's Philosophy link (`#/story#philosophy`)
  parsed as path `story#philosophy` and fell through to the portal home.
  `parseRoute` now strips secondary fragments; Story also scrolls on
  same-route hashchange. Regression-tested at unit and App level.
- **Checkout honesty:** a valid submission previously produced a fake
  "order confirmed, receipt emailed" screen with no backend. It now ends in
  an honest preview notice (no payment taken, no order created, bag left
  intact), payment copy no longer claims live redirects, and duplicate
  submissions are guarded. Form labels are now properly associated
  (`htmlFor`/ids) with errors wired via `aria-describedby`.
- **Cart hardening:** stored carts are sanitised on load (unknown products
  dropped, bogus sizes fall back, quantities merged and clamped 1–9);
  `add`/`setQty` clamp and ignore non-finite quantities.
- **Buy Now** no longer opens the drawer over the checkout page.
- **Accessibility:** Shop heading order h1→h3 corrected (found by axe);
  false `tablist` roles on filter chips/gallery thumbs replaced with
  pressed/group semantics; size and payment radiogroups gained roving
  tabindex + arrow keys; cart drawer got real modal focus management
  (initial focus, Tab trap, focus return); accordion panels gained
  `aria-controls`/regions; size-guide table gained `scope="col"`.
- **Polish:** newsletter success no longer claims a subscription exists;
  PDP free-shipping hint now accounts for quantity; removed the React 18
  `fetchPriority` console warning, an unused Bodoni italic font load, dead
  `.rating` CSS and a dead Header constant; quantity buttons 32px → 36px.

Test coverage: router/format/catalogue integrity (incl. every referenced
image must exist on disk), cart operations + persistence + corruption
recovery, Shop filter/search/sort, PDP size/qty/gallery/BuyNow/404, drawer
quantities/focus/Escape, checkout validation/shipping math/honest notice,
header menu+search, newsletter honesty, App route smoke, and axe structural
checks (jsdom cannot evaluate contrast — the CI browser suite reports those
as annotations for design review rather than silently passing them).

Performance measured, architecture preserved: initial JS 455 kB (153 kB
gzip) with the 642 kB portal chunk still lazy-loaded only on the portal
route; all new tooling is dev-only. Remaining backend dependencies are
documented in code and the milestone report: payment processing, order
creation/receipts, newsletter storage, and real social handles. Nothing
about pricing, catalogue, placements or the journey changed.

## Milestone 25 — Beyond the Architectural Render

The user inspected the live preview and named the problem: **B — architectural
3D render**. This milestone audits why, in three ranked causes, and fixes only
what measurement justifies. No browser exists in this sandbox (M24 evidence
stands), so nothing here was seen rendered — instead, the pipeline was
measured. The one genuinely judgement-dependent choice (tone mapping) ships
as a live-browser experiment, below.

**1. Rendering configuration.** The basics were already correct: ACES tone
mapping, sRGB output, physical light units (three r188 defaults), PCFSoft
shadows at 2048², MSAA + pixel-ratio caps, PMREM environment from the same
canvas as the visible dome, linear fog. The flatness came from stacking:
PMREM image-based light already models sky ambient, yet a HemisphereLight
(0.24) and an opposing fill (0.15) were added on top — a triple ambient wash
that erases sun modelling, the core of the CAD-viewport look. Hemisphere and
fill now only lift the shade floor (0.07–0.11 / 0.05–0.08); the environment
remains the ambient. The PMREM sun card was also only 2.2× the sky canvas
(max 1.0) — real sun/sky luminance ratios are orders higher, so the
environment carried no directional highlight and porcelain answered like
matte plastic. Now ×6: a defined specular sun, still far from HDR extremes.
Fog colour is now the dome's own equator colour (#e3dbc6, computed from the
canvas stops at v=0.5) so fogged terrain melts into sky without a seam band.

**2. Assets.** Native-resolution sampling of the photographic porcelain set:
albedo p5–p95 spans only 223–238 (6% luminance) and roughness 0.84–0.91
(stdev 0.023) — a measurably uniform surface that responds identically
everywhere. Roughness contrast was expanded ×2.6 around the unchanged mean
(stdev now 0.058; underside ×2.2) and porcelain albedo micro-contrast ×1.5,
both sizes. Terrain detail/bump textures also gained the 16× anisotropy every
other texture already had (they were defaulting to 1× — grazing-angle blur).
The unreferenced 1.2 MB `sky.hdr` (never loaded; a snowy shoreline panorama
rejected as this place's sky in M14) was removed; git history retains it.

**3. Vegetation response.** Canopy/shrub facets responded uniformly because
every vertex of a crown carried the same material response. Crowns and
shrubs now carry a per-vertex gradient (dark interior → lit top, riding the
existing grain hash), and grass blades run dark base → lit tip. Silhouettes,
placements and counts are untouched — only material response changed.

**Photographic experiment (live browser).** Tone mapping is the one choice
that cannot be settled without eyes. Add `?tone=agx` or `?tone=neutral` to
the preview URL (before the `#` route, e.g. `…/?tone=agx#/`) to A/B against
the default ACES in the real browser. AgX preserves highlight hue better;
ACES is softer. Default path is unchanged and carries no experiment cost
beyond one query parse at startup.

Preservation is hash-proven (route, splines, surfaces, terrain, fold setup,
cluster planting byte-identical); lint/build pass; preview HTTP 200. Chunk
642.4 kB (+0.7 kB). Whether M25 actually reads as *photographed* is for the
user's next look at the live preview — the experiment hook exists precisely
so that judgement stays with human eyes.

## Milestone 24 — The Reality Test

First priority was establishing whether the world can actually be rendered
here. It cannot — evidence: no browser binaries anywhere under /usr or /opt
(`sensible-browser` is a 2023 stub script), no Playwright/Puppeteer/Selenium
installed or cached, and both browser download CDNs (playwright.dev,
storage.googleapis.com) unreachable from this sandbox's egress allowlist.
A headless-gl shim was rejected: `PortalScene` needs a full DOM/WebGL surface,
which is not a genuine shortcut. So this milestone is a source + numerical
audit only — **nothing below was seen rendered**, and no camera changes were
made (brief §5: rendered evidence first).

Provable grounding defects found numerically and fixed:

- **Valley-edge column pad floated 0.67 m** — the sheet falls 1.7 m across
  its 1.4 m footprint at (13.5, −27). The pad is now sized to the sampled
  slope (2.0 m tall there, ~0.3 m elsewhere) and sits on its lowest corner;
  its support decal follows the same sampled minimum (was floating ~1.2 m
  on the downhill edge) and gained polygon offset.
- **Sheet trees floated up to 0.26 m** on their downhill trunk edge (pleat
  curvature defeats slope estimates; verified — a slope-based embed still
  left 0.15 m of air). Trunks now ground by their sampled lowest base point;
  dense 32-angle × 3-girth replica: worst float −0.012 m (grounded).
- **Grass bases** buried 0.06 m instead of 0.02 m so downhill blade edges
  cannot hover on slopes.

Audited and left alone, with numbers: fin plinths and the threshold platform
(fully embedded, slope 0.000 in the flattened site), shrubs (centre slopes
≤ 0.11 — embed already covers the downhill edge), and the 74 terrain trees
(flat-zone slopes ~0; cluster planting already slope-screened).

Preservation is hash-proven again (route, splines, surfaces, terrain, fold
setup, cluster planting byte-identical); lint/build pass; preview HTTP 200.
Everything compositional — framing, reveal quality, how the fixes above
actually look — remains unverified until a human opens the live preview.

## Milestone 23 — The Cinematic Experience

A coherence pass over the M22 world: landscape as one geographical place,
vegetation habits varied, sky/fog shade relationship tightened. No camera,
route, placement, copy or commerce changes — and with no browser in the build
sandbox, no speculative composition changes either (brief §7): every change
below is supported by source inspection or numerical replica, and the journey
blocks are again byte-identical to baseline (hash-verified: route keys,
splines, `surfaceHeight`, `roofHeight`, `terrainHeight`, fold setup, cluster
planting and grass placement rules).

- **Three grass tuft structures** (star, fan, dense) share the placement rules
  and wind material — the sward stops reading as one stencil.
- **Rock outcrops now form geology**: satellite shards cluster around main
  stones (140 mains + 204 satellites, exact replica: zero corridor violations,
  worst-case still half-buried, per-variant counts within capacity).
- **Canopy rhythm varies per branch**: 2–3 blobs at jittered stations instead
  of a fixed three-blob ladder (capacity-safe by construction).
- **Sky/fog coherence under shade**: the dome now dims to 28% under the roof
  (was 45%), stepping with the fog instead of glowing against it at exits.

Verification: lint/build pass, preview HTTP 200. **Visual verification remains
incomplete** — no browser tooling in the sandbox (rechecked); desktop/mobile
views were not rendered, and nothing here is claimed as seen.

## Milestone 22 — Cinematic Worldcraft

A focused refinement pass on the M21 world — vegetation character, geological
detail and cinematic natural light. The M19 journey, M20 brand layer, campaign
imagery, placements and commerce are untouched; the route keys, splines,
`surfaceHeight`, `roofHeight`, `terrainHeight` and the M21 cluster planting are
byte-identical to the baseline (hash-verified), so camera composition is
preserved by construction rather than re-tuned blind.

- **Vegetation with individual character** — three bent/leaning trunk variants
  with per-instance bark tint (branch origins follow the bent trunk top
  exactly), a kinked branch variant alongside the straight one, five canopy
  geometry variants with smooth lump-plus-grain displacement replacing the
  hash spikes, and a lifted foliage colour/env response so canopies transmit
  light instead of crushing. The 60 M21 background trees now rotate through
  four silhouettes; the sixteen framing trees keep the rich variant.
- **Geological detail** — 140 instanced rock outcrops (70 on mobile), two
  displaced variants, slope-screened and half-buried (replica-verified worst
  case still buried), clustered along the terrace lines and hill foot. Desktop
  terrain resolution rises 160² → 192² over the same analytic heights; mobile
  stays 128².
- **Cinematic natural light** — sun lowered 44.5° → 38.3° for raking modelling
  across folds and land (the PMREM environment sun card moved in exact
  proportion, so visible light and environment still agree); fog now melts
  toward the sky's horizon tone instead of porcelain cream; the sky canvas
  gains a cooler zenith whisper separating sky from horizon melt; key light
  softened a touch and the shade floor lifted for underside detail.

Verification: lint and production build pass; preview serves HTTP 200 for the
app, textures and imagery. **Visual verification is incomplete** — no browser
exists in the build sandbox (checked again this milestone), so desktop/mobile
rendered views could not be captured. Structural and numerical checks above
are proven; how the world *looks* still awaits a human viewing pass.

## Milestone 21 — The Art of Natural Realism

A realism pass over the M19 world, not a rebuild. The journey, campaign imagery,
placements, typography and copy are untouched; only the world's physical
convincingness changed. Audit found the most artificial patterns were, in impact
order: the periodic sine-ring hill silhouette, cloned tree canopies in two
flanking rows, naked-box terraces and a cylindrical "ridge", sine-quilted terrain
colouring, an apron plane slicing through distant undulations, flat-grey pavilion
fascia, and exponential fog washing the mid-ground.

- **Landscape** — the hill rim is now value noise sampled on a circle (seamless,
  heights 5–20 m vs the old 2–24 m lobes); terrain colour patches use noise
  octaves instead of sine products, with exposed earth concentrated in gullies
  and moisture-dark low ground. The apron now sits below every undulation.
- **Vegetation** — three canopy-geometry variants (the sixteen hand-placed
  framing trees keep the rich variant), variable 2–4 branch counts, warmer tips,
  and 60 clustered background trees in natural depth layers outside the corridor
  (exact replica-verified: corridor-clear, slope-screened, terrain-grounded).
  Shrubs embed by their own scale; grass blades are smaller with a soft-edged
  corridor and noise patches — no mown line, no oversized spikes.
- **Architecture** — terraces rebuilt as ground-following battered retaining
  walls with vertex-shaded bases (and the old ridge cylinder removed);
  porcelain fascia material replaces the flat grey band; columns gain bearing
  capitals and base trim; soft contact shadows ground every support.
- **Light & atmosphere** — PCFSoft shadows on desktop, linear distance fog
  (55–75 m → 300–360 m) instead of exponential wash, lifted shade floor so the
  pavilion underside never crushes, and a finer 1024 sky canvas feeding both
  the visible dome and the PMREM environment.

Preservation is proven, not asserted: the route keys, journey splines,
`surfaceHeight`, `roofHeight` and fold setup are byte-identical to the M20
baseline (hash-compared); lint and production build pass; preview serves the
app, textures and imagery with HTTP 200. Visual verification remains
**incomplete** — no browser is available in the build sandbox, so the realism
changes still deserve a human viewing pass (opening landscape, pavilion
underside, garment discoveries, mobile).

## Milestone 20 — The Complete Brand Transformation

One brand-wide visual, editorial and content overhaul on top of the preserved M19
journey and storefront. Core line: **"Not just what you wear. What you become."**
Storytelling headline: *"Discover your aura. Define your presence."* Clothing expresses
who the wearer already is — it is never framed as something a person needs in order to
become attractive, valuable or confident.

- **Typography** — self-hosted via Fontsource (no external font CDN): **Archivo**
  400–900 for headings/UI/body, **Bodoni Moda** 600/700/800 + italics as the editorial
  serif accent (moved words in display headlines, manifesto emphasis, portal narrative
  lines). Manrope/DM Sans and Google Fonts removed. Prices use tabular numerals.
- **Palette tokens** — Porcelain `#EAE8E1`, Soft Black `#252525`, Off-White `#F7F6F2`,
  Neutral Grey `#A5A5A1`; porcelain/dark contrast leads. Legacy `--olive`/`--taupe`
  accents retained only where earlier design detail depended on them.
- **Copy** — every customer-facing page rewritten in one voice using the approved
  chapter foundation (The Aura Within → Infinite Aura®). Demo/dev language removed from
  the UI; unverified claims removed or softened (displayed ratings and the Top-Rated
  sort, the generic Care accordion, the "size down" fit claim, the ₹49 COD fee copy —
  totals logic untouched — and the newsletter discount-code promise). Remaining
  business claims (e.g. 7-day returns) are flagged for confirmation in the M20 report.
- **Imagery** — three new generated campaign assets in one art direction (monumental
  folded pavilion in a valley, misty sunrise valley, folded-porcelain crease close-up)
  now carry the Home campaign band, the Story hero grid and the Shop landing head, and
  the OG/social image. All genuine catalogue photography retained; PDP galleries trimmed
  to images that actually show the named garment. The Signet Ring's primary photo was
  corrected to the brushed square-faced signet (`product-chain.jpg`); the amber-stone
  ring photo did not match the described product. Four verified-unreferenced assets
  removed: `campaign.jpg`, `chain-silk.jpg`, `fleece-stack.jpg`, `signet-ring.jpg`.
- **Preserved** — the M19 portal journey, world and chapter copy (one fallback eyebrow
  aligned), React/TS/Vite architecture, hash routing, Supabase integration points,
  cart, checkout/payment flow and all pricing/inventory logic. No payment, pricing or
  order logic was modified.

Verification: `npm run lint` and `npm run build` pass; preview serves HTTP 200 for the
app and all new imagery; asset audit shows 24 referenced images = 24 files on disk.
Visual verification is **incomplete** — no browser is available in the build sandbox,
so layout-critical changes (serif accents, gallery trims, new campaign placements)
still need a human pass in a real browser.

## Milestone 19 — The World of Infinite Aura: A Route Designed in Plan

M18 made the camera honest; M19 makes the journey a place you walk.
The route is now designed first in plan (x, z) — 30 keys as a walker
meets the site — arc-length parameterised (two-pass), then mapped from
scroll by distance travelled: a monotone scalar Hermite carries scroll
fraction to arc-length fraction, where the composed pacing lives, and
the plan spline itself is evaluated in arc-length space with vector
bisector tangents (direction = mid-angle of incoming/outgoing secants,
magnitude = mean secant speed), so the camera turns the way the route
turns. The standard Hermite end-basis from M18 is preserved; position,
velocity and orientation remain continuous at every key and reverse
scrolling retraces the path exactly.

The walk: a descending eastern arc across the plain brings the
pavilion in diagonally; the crossing threads the roof east-of-centre,
drifting to mid-span beneath the crease, and exits toward the first
garment pocket; the world route then makes the journey's one true
switchback — east around the Eclipse niche, west across the pleat
furrow past Pivot and Raw, bending back east so the gaze rests on Raw
through the turn, then along the eastern shoulder and around a final
bend to settle between Signet and Chain straight into the terminus
rise. Every turn is laid out as a wide arc in plan, so heading varies
widely (−58°…+46°) while curvature stays gentle. Pacing is by design,
not by scroll slice: the world section is mapped from a walking-speed
plan (slowest, 16 m/100 vh, through the roof exit and the pleat bend
where garments wake; brisker 20–21 m/100 vh on the open Raw/shoulder
legs; settling to rest at the terminus). Two framing trees join the
planting (west of the switchback, beyond the shoulder bend).

Verified against the production keys parsed from source (desktop +
mobile independently): arc 174.2 m / 177.9 m, heading −58°…+46°,
total variation ~639°, minimum turning radius 2.8 m / 2.9 m (at the
pleat apex), knot velocity jump zero by construction (finite-difference
probes across every key scale linearly to zero), z never reverses,
minimum ground clearance 1.48 m, roof headroom ≥9.4 m, pitch −7°…+9°,
speeds 9.6–32.8 m/100 vh (median ~20–22) with no stalls. Garment
encounters (world p): Eclipse closest 3.2 m, seen from 16 m at
p≈0.03, full rise ~0.12–0.20 (Ch03); Pivot 4.7 m, from 16 m at p≈0.25
(Ch04); Raw 2.0 m, from 16 m at p≈0.43 with the gaze resting on it
through the bend (Ch05); Signet 4.3 m and Chain 2.7 m from 16 m at
p≈0.67–0.69, passing close near p≈0.83–0.88 (Ch06). Chapter beats and
HUD destinations retimed to these encounters (Ch03 0.06–0.30, Ch04
0.32–0.52, Ch05 0.55–0.78, Ch06 0.80–0.92, Ch07 from 0.88); world
scroll lengthened 420→460 vh so the longer route keeps a composed
pace. Catalogue, commerce, routes, Discovery behaviour, keyboard/
touch/reduced-motion unchanged. Visual verification incomplete — no
browser in the sandbox; the felt quality of the switchback and bends
is unverified by rendered inspection.

## Milestone 18 — The Natural Journey: A Visitor Route, Not a Camera Spline

The M16/M17 camera route was audited numerically against the production
spline before any change. Two defects were found. (1) The route itself
was a left–right slalom: alternating pockets at ±4–6.5 m every ~18 m
produced headings of −34°…+55° (desktop + mobile), a minimum turning
radius of ~4–6 m, heading total variation of ~480–500°, and look-target
offsets up to ±53° from the direction of travel — the camera swung to
each pocket while looking somewhere else. (2) The M17 "corrected"
Hermite end-basis `h11` in fact duplicated `h10` (`t3 − 2t² + t` instead
of the standard `t³ − t²`), forcing velocity to zero at every key:
measured knot-velocity discontinuities of 362 (desktop) / 394 (mobile)
units per unit-u and a 24–27× speed ratio — the camera pulsed to a stop
at each waypoint. M18 restores the standard Hermite end-basis (the
pre-M17 form), which makes knot velocity equal the shared tangent from
both sides by construction.

The route is redesigned as one physical visitor path with three
purposeful bends, each motivated by a landmark: (1) a single descending
arc from the west overlook to the threshold, the pavilion growing
progressively with its roof diagonal leading the eye (no forecourt
swoop); (2) entry under the front fascia left of centre, drifting right
beneath the roof so its crease and fins pass overhead-left, then arcing
around the Eclipse niche on its east side (the bay mouth faces
south-east) at ~3 m; (3) one long curve east across the valley floor and
the pleat furrow near x=0 to the Raw Selvedge side, settling back to
centre between the Signet/Chain pair and straightening into the
terminus. Eye height now follows the ground: every key from the
crossing onward sits 1.75 m above the actual sheet at its (x, z).
Look targets sit ~10–12 m ahead, biased to the next garment,
niche, or roof feature — gaze leads, the path never slaloms. Desktop
and mobile share the same physical route (only overlook start distance
differs). Re-verified against the production keys (parsed from source):
heading −6°…+19°, total variation ~93° (world ~61°), minimum turning
radius ~19 m, speed ratio ~2.2× (largely the preserved world easing),
knot velocity jump 0.0, z-monotonic, minimum ground clearance 1.43 m,
roof-underside headroom ≥8.3 m, garment closest approaches 2.6–3.7 m
(Raw improves from 7.1 m), gaze offsets within −24°…+7° of travel.
Chapter timing is preserved: garments reach full rise at world
p≈0.21 (Eclipse, in Ch03), 0.40 (Pivot, Ch04), 0.54 (Raw), 0.77
(Signet) and 0.79 (Chain, Ch06). Seven chapters, Discovery, catalogue,
commerce, routes, keyboard/touch/reduced-motion and scroll reversal
unchanged; no new architecture or vegetation. Visual verification
incomplete — no browser in the sandbox, so the perceived naturalness
of the bends is unverified by rendered inspection.

## Milestone 17 — The Art of Realism: Seven Chapters of the Fashion Journey

An immersive fashion journey in seven chapters — The Aura Within,
Discover Your Aura, Express Yourself, Define Your Presence, Own Your
Aura, Infinite Possibilities, Infinite Aura® — mapped onto the existing
M16 world/camera/garments: chapter beats are scrubbed to the scroll
positions where real garments are discovered (Ch03 at the first niche,
Ch04 at the pleat/Raw sequence, Ch05 centred emotional peak, Ch06 at the
accessories, Ch07 collection finale with "Explore the collection").
HUD destinations follow the chapters; direct shop access is unchanged.

Audit fixes P0–P5 included: corrected Hermite `h11` basis in
`evalJourney` (velocity was discontinuous at keys; spline re-verified
numerically — z-monotonic, ≥1.18 m clearance, +12°→−20°→+10° headings);
PMREM sun card aligned to `SUN_OFFSET`; fog thinned (0.014→0.0055 open)
so the hill rim and roof read at distance; shadeNow from the actual
roof footprint; dead point lights removed; canopy geometry displaced
with hash noise (detail 2 desktop / 1 mobile, 9 blobs/tree); grass cones
replaced by crossed leaning-triangle tufts; terrain gains value-noise
fBm, a jittered hill onset, 160²/128² segments and a near-white detail
map over vertex colour; pavilion slab deepened to 1.15 m with edge
beams, a third column (0.8 m section), and fascia/fin UVs; world camera
heights varied and free gaze widened. Catalogue, M12 presentation, M14
niche, Discovery, commerce and routes preserved. Visual verification
incomplete — no browser in the sandbox.

## Milestone 16 — The Wandering World: Winding Route + Naturalistic Planting

The straight processional rail becomes a winding landscape route:
establishing wide from the west clearing → a long rightward swing across
the forecourt → angled pavilion approach → rightward swing under the lip
looking up-left at the underside → left pocket alongside the first
niche → rightward clearing sweep revealing the pleat-zone garment →
alternating valley swings to the Details pocket. Position and look
targets are composed per turn; a numerical replica of the C1 spline
verifies z-monotonic travel, ≥1.11 m clearance above the sheet/roof
underside throughout, and heading swings of +12° → −24° → +11°.
No branching controls — pockets are experienced through path + gaze.

Vegetation is rebuilt for naturalism: trees are clustered specimens with
tapered trunks (independent thickness/height variation), three instanced
branches each, and six irregular canopy blobs along branch ends — no
repeated three-sphere silhouette. Shrubs grow in seven clusters at
terraces/foundations; grass tufts vary non-uniformly in scale, cluster
near trees, and thin out in organic clearings. Terrain colour gains a
fine octave and slope-exposed earth. The M15 pavilion, M12/M14 garment
presentation, Discovery, catalogue and commerce are preserved. Visual
verification incomplete — no browser in the sandbox.

## Milestone 15 — The Living Fold: Monumental Roof in a Living Landscape

Hybrid direction: nature is the world, architecture is the destination,
fashion is the discovery. The sheet-canopy that failed to read as a roof
is replaced by a separate monumental folded-roof pavilion over the
crossing — porcelain folded plate (diagonal Crease sweeping the span,
rising to ~16 m at the back-left) with real 0.9 m thickness, a dark
mineral underside, perimeter fascia, two fin walls under the high edge
and two slender columns at the right — while the sheet beneath becomes
ground. Around it: rolling terrain (flattened at the site, hill rim at
distance, grass/earth vertex-colour mosaic), composed trees framing the
roof, shrub clusters at the terraces, and instanced grass with a subtle
wind sway. The opening camera now starts high and wide (−9.5 m, 6.8 m)
so the first frame is landscape + roof silhouette + threshold, with
architecture leading and typography subordinate. Journey, M12 garment
presentation (incl. the M14 first niche), Discovery, catalogue and all
commerce systems preserved. Visual verification incomplete — no browser
in the sandbox; the opening composition needs screenshot evaluation.

## Milestone 14 — Proof of Place: THE FOLD Becomes a Place

Direction B from the Creative Reality Audit, prototyped on one segment
(arrival forecourt → threshold → crossing → first garment niche):

- **The Fold now stands formed before the visitor arrives.** The approach
  morph is gone — the d=1 surface is baked as the base geometry; reveal
  comes from camera movement, perspective and occlusion only.
- **A site is built around it:** jointed mineral-slab forecourt paving
  (distinct material family from the porcelain roof), lateral stone
  terraces holding the landscape lines, a low distant ridge on the
  horizon, and a raised threshold platform where the path passes beneath
  the canopy lip.
- **Construction becomes readable:** a longitudinal support spine under
  the canopy landing on a plinth, and a stiffening rib tucked under the
  canopy lip following its diagonal.
- **First garment niche is a true architectural bay:** back panel, side
  and head returns with real depth, projecting sill and plinth, built
  against the valley slope. The M12 print/editorial label (real photo,
  name, INR price, View Piece, gaze/touch/keyboard Discovery) aligns to
  the bay mouth. Garments 02–05 are untouched prototypes-in-waiting.
- **One sky for light and sight:** the visible dome and the PMREM
  environment now use the same canvas sky. (The sourced HDRI proved to be
  a snowy shoreline panorama — fine as unseen IBL, wrong as this place's
  sky — so it is no longer loaded.) Shade is computed from architecture
  overhead/around the camera, not scroll phase; the travelling shadowless
  point lights (world fill, crease glint, gaze spotlight) are off.
- **Composed camera:** establishing wide, approach, crossing, and
  garment three-quarter keys replace the centred rail on this segment.

Catalogue, routes, cart, checkout and payments untouched. Visual
verification incomplete — no browser available in the sandbox; the
segment needs screenshot evaluation before expansion.

## Milestone 13 — The Natural World: Photographic Authenticity

Evidence-led corrections only (no browser was available for visual
judgement, so every change follows a diagnosed cause): sheet normals
are now analytic heightfield normals instead of flat per-triangle
facets from the non-indexed geometry; texture tile enlarged (0.20→0.15
UV scale) so the motif repeats less often along the journey; the
foundation-wall bump map (stretched vertically over tall walls) is
removed; the sky gains faint stratocumulus banding over a horizon that
melts into the fog colour; open-air fog thinned (0.023→0.017) and sun/
exposure pulled back (2.65→2.35, exposure ≤1.0) to protect highlight
roll-off on the porcelain; garment aperture shadows now fall away from
the sun's actual direction; and mobile loads 512px variants of the PBR
sets (~170KB instead of ~1.6MB). THE FOLD, the M12 garment presentation
and all commerce systems are preserved.

## Milestone 12 — The Art of Discovery: Photographic Realism + Fashion Presentation

Garment presentation is rebuilt as photographs mounted in the Fold:
the dark panel, padding, offset frame and radial feather mask are gone.
Each catalogue photograph sits flush in a stone-revealed aperture (inset
reveal + one directional cast shadow) with its own editorial format and
focal crop (the gym shot is full-body, the signet image a flat-lay —
both are now cropped onto their subject), and its caption is a museum
wall label written directly on the architecture: index, collection,
name, real INR price and View Piece. The Discovery encounter keeps its
gaze/touch/keyboard behaviour; its attention glow now lives on the
aperture inside the recess. Scene refinements: gentler baked AO,
sky-horizon/fog melt, calmer crease light, and smoothstep easing for
programmatic scrolls. Catalogue data, routes, cart and checkout are
unchanged; product photography is the catalogue's own.

## Milestone 11 — The World Becomes Real: Continuous Motion + Architectural Realism

Movement: the whole journey is now one monotone-cubic spline over scroll
position (position, velocity and orientation continuous at every knot —
no segment hand-offs). Lenis uses a single frame-rate-independent lerp
(no stacked GSAP scrub lag; touch stays native), and the Fold's approach
deformation is a GPU morph between precomputed fields instead of a
~238k-vertex CPU rebuild every few pixels of scroll. Pointer influence
fades to zero at the crossing boundary; free gaze fades in over the
first 15% of the chamber. All smoothing is delta-time based.

Architecture/materials/light: panel reveals and structural bands are
carved into the surface itself; perimeter foundation walls ground the
sheet (and close the terminus); the Discovery photograph rises from a
dark mineral recess liner conformed to the slope. PBR maps were
regenerated from the same CC0 sources — the porcelain normal map was
nearly flat and the underside roughness averaged ~0.02 (polished);
both are now physically plausible limewash/mineral sets. One fixed sun
direction serves the whole journey with a travelling shadow frustum;
environment/hemisphere/fill contributions fall as the visitor passes
under the canopy; the sun sprite and dust points are removed. The
Discovery encounter, all garments and all commerce systems are
unchanged.

## Milestone 10 — The Crossing Reimagined: One Continuous Entrance

The entrance is now a single Lenis + ScrollTrigger journey routed by
absolute scroll position — plain (300vh), crossing (170vh) and chamber
(420vh) are one continuous travel. The ENTER button and its GSAP tween
handoff are gone from the WebGL path: the visitor's own scrolling is
the locomotion, so crossing speed, pauses and reverse travel all belong
to the visitor. Camera travel keeps a near-constant walking velocity
(a whisper of ease, not a launch), FOV barely breathes (44→46), the
horizon roll is removed, and light/fog/exposure evolve gradually as
the canopy overhead takes the view in. The chamber handoff blends from
the crossing's final frame — no snap at the seam, and the Discovery
encounter (gaze light, half-concealed Eclipse Tee) is preserved exactly.
Skip routes remain at every stage ("Skip the journey", "Skip the
crossing", HUD destinations); keyboard, touch and reduced-motion paths
are unchanged, and the no-WebGL fallback keeps its explicit Enter
button. No commerce changes.

## Milestone 09 — The Discovery: The World Notices You

The first unforgettable encounter, built after an independent creative
review diagnosed the journey's core flaw: everything was scheduled by
scroll fraction; the world never responded to the visitor. Beyond the
unchanged crossing, the Eclipse Oversized Tee now rests half-concealed
in valley one (scroll alone only half-raises it, dim). Inside the
world a warm presence light pools where the visitor's gaze lands on
the surface (gaze ray marched against the heightfield — view-centred,
not cursor-following). When that light rests on the garment, it wakes:
rises fully, catches the light, its name and View Piece settle in, and
— if sound is on — the ambience swells softly. Presentation is an
architectural niche: edge-to-edge photo in a stone-hairline frame with
light spill, rather than the floating card of the other discoveries
(unchanged). Touch equivalent: first tap on the dim panel wakes it,
second tap enters the product. Keyboard: focusing the piece wakes it;
Enter always navigates. Reduced-motion/no-WebGL fallback unchanged —
the garment remains a normal static link there, and in the 3D world
View Piece works whether or not it was ever "found". The camera also
settles gently as the chamber is entered. No commerce changes.

## Milestone 08 — The World To Explore

The linear journey gains spatial freedom without becoming a game. Inside
the world the pointer now steers a free gaze (scroll still owns travel;
fine pointers only — touch keeps the calm path), so visitors can look
around the fold and discover what the path doesn't centre. Two new real
catalogue discoveries extend the garment story beyond three fixed spots:
the Pivot Compression Tee rests inside the pleat zone (The Movement),
and the Aura Signet Ring sits in the valley-three recess opposite the
Cuban Chain (The Details). Wayfinding is integrated into the HUD: a
quiet current-destination readout (The Passage / The Form / The
Movement / The Details / The Infinite, tracking scroll position), an
Explore menu that travels directly between those named spaces of the
one continuous world (plus Return to The Origin and Shop Everything),
and a persistent Shop link beside Collections/About/Bag. The brand mark
now returns to The Origin, matching its label. No new geometry, no
commerce changes; garment anchor count and fallback grid absorb the
new pieces automatically.

## Milestone 07 — Visual Direction Pass

No new textures, lights or effects — a composition audit of Milestone 06
and seven surgical corrections where the render still read as CGI:
the sheet now extends behind every camera position (the opening frame's
visible front "table edge" is gone; the plain runs under the viewer to
the horizon); a ground apron reusing the porcelain PBR set seats the
structure in a landscape that catches its shadow and falls dark through
the crossing, replacing the floating-in-void diorama read; shadows move
to PCF with radius penumbra for photographic softness; the surface grid
is finer (72×272 desktop) so facets stop reading as mesh near camera;
dust no longer orbits the world origin; the sun glow is restrained to
a believable glare; garment frames go ghost-quiet (hairline borders,
deeper photo feather) so pieces sit in the architecture rather than in
UI cards. Choreography, geometry design, commerce unchanged.

## Milestone 06 — The Photographic Realism Transformation

Made to be *visible*, not just technically correct. Genuine photographic
materials replace the procedural canvases: CC0 limewash plaster and
charcoal-mineral PBR sets (albedo + derived normal + roughness, seamless
mirrored tiles, credits in `public/textures/ATTRIBUTION.md`) stream in
over the procedural fallback so first paint never waits. A real pure-sky
HDRI (CC0, three.js examples) replaces the synthetic environment for
material response. The flat porcelain void behind the plain becomes a
gradient sky dome with a soft sun glow that tracks the travelling sun
and dims as you cross beneath the fold. Lighting gains photographic
modelling: hemisphere down to 0.22 against a cool opposite fill and a
stronger sun. Contact-shadow decals ground each garment pocket in the
surface; concavity AO deepened. Garments gain a rise-synced warm halo
and a photographic vignette. Geometry, choreography, sound, navigation
and all commerce behaviour preserved.

## Milestone 05 — The Realism Pass

A rendering-quality pass over Milestone 04 (no composition, choreography or
commerce changes). Audit found the CG tells: no environment reflections,
a metallic-glossy underside, uniform roughness on a 512px non-tiling canvas,
a hemisphere wash flattening contrast, and a paper-thin sheet. Fixes:
tileable 1024px plaster texture sets (colour + bump + correlated roughness,
multi-octave mineral variation, anisotropy to 8×); fully dielectric
materials (porcelain micro-textured mineral, underside a matte dark
plaster — no metalness anywhere); a photographic sky PMREM built from a
tiny custom gradient scene so grazing light behaves; hemisphere fill
0.75 → 0.35 with a stronger sun for photographic contrast; shadow
normal-bias; vertex-colour concavity AO recomputed with the surface so
valleys and crease roots stay grounded while deformation scrolls; a
material-thickness edge skirt; exposure that adapts across the crossing;
garment photography graded (contrast/saturation, softened edges, grounding
shadow). Geometry, light choreography and all interaction preserved.

## Milestone 04 — The Cinematic Experience

An upgrade of THE FOLD, not a replacement (baseline checkpointed before work
began). Arrival is now the **Endless Approach**: scroll drives a slow dolly
across the still porcelain plain while the surface itself deforms — the
canopy rises monumental, distant folds emerge, fog thins and the sun swings —
until the fold looms overhead and ENTER is revealed (**Impossible Reveal**).
Crossing and the underside world are unchanged at full deformation. Garment
moments gain an **awakening beam**: light sweeps each piece as it rises from
the fold. An optional procedural ambient soundscape (WebAudio, muted by
default, toggle in arrival bar and world HUD) completes the atmosphere
without ever being required. Commerce behaviour unchanged.

## Milestone 03 — THE FOLD

The wedge portal and architectural avenue have been replaced by **one
continuous sculptural surface**: a parametric sheet that rises into an
overhead canopy at arrival (the portal is the first fold), falls into valleys
where garments rest, pleats, climbs a final crease, and curls back overhead
at the terminus. Porcelain above, soft black beneath. A diagonal **Crease**
ridge — lit by a travelling warm light and by a sun that changes direction as
you progress — is the recurring signature, echoed as a fine diagonal line on
the shop and product pages. Garments rise upright out of the fold as you
arrive alongside them, perspective-matched to the surface, linking to their
real product pages. The reduced-motion/no-WebGL fallback is a composed CSS
Fold with the same garment presentation. Navigation, cart, shop and product
pages are unchanged in behaviour.

## Milestone 02 — The World of Infinite Aura

The First Environment is now a composed architectural avenue — runner inlay,
terraced platforms, rhythmic pylon stations with spanning lintels, and an
echo-portal terminus (no random placement). Three **garment alcoves** stand
along the route; real product imagery from the existing catalogue is
projected into those niches as you travel, each linking straight to its
product page. The finale presents **The Aura Shift** as an in-world
collection index. Navigation (Explore / Collections / About / Bag), skip,
keyboard access, reduced-motion and no-WebGL fallbacks (which include a static
garment presentation), and the full shop/cart remain intact and usable on mobile.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + production build
npm run lint     # TypeScript only
```

## What's inside

- **Home** — cinematic editorial hero (GSAP parallax), THE AURA SHIFT collection discovery,
  featured products, full-bleed campaign, perks and a validated newsletter.
- **Shop** — collection + category filtering, live search, five sort orders, empty state.
- **Product pages** — image galleries, size selection with guide, quantity, accordions,
  buy-now, related pieces.
- **Cart** — animated drawer, quantity controls, free-shipping progress (₹4,999 threshold),
  persisted in `localStorage`.
- **Checkout** — full Indian address validation, UPI / card / COD options, order summary and
  a demo confirmation. **No payment is processed.**
- **Our Story** — brand philosophy and the world of Infinite Aura®.

All prices are INR (`en-IN` formatting). All catalogue data is clearly-marked demo data in
`src/data/products.ts` — swap it for a Supabase query later without touching the UI.

## Architecture

```
src/
  data/products.ts        catalogue, collections, categories (demo data)
  context/CartContext.tsx cart state + localStorage persistence
  utils/                  INR formatting, hash routing
  components/             Header, Footer, CartDrawer, ProductCard, Newsletter, Reveal
  pages/                  Home, Shop, ProductDetail, Checkout, Story
  styles.css              design tokens: Porcelain #EAE8E1 · Soft Black #252525 · Off-White #F7F6F2 · Neutral Grey #A5A5A1
```

Routing is hash-based (`#/shop?collection=gym`) so the static build works anywhere with no
server rewrites. Motion respects `prefers-reduced-motion` via Framer Motion's
`MotionConfig` plus CSS/GSAP guards.

## Future backend (planned, not yet implemented)

1. **Supabase Auth** — customer accounts, magic-link + Google sign-in.
2. **Supabase Postgres** — `products`, `variants`, `inventory`, `orders`, `order_items`.
3. **Admin dashboard** — drop management, stock levels, order fulfilment.
4. **Razorpay** — UPI/cards/net-banking checkout with server-side signature verification;
   COD as fallback. Order creation happens server-side only.
5. **Hardening** — Row Level Security, edge-function payment verification, transactional
   email (order/shipping), analytics.

The current checkout is intentionally a polished frontend demo: it validates and "places" an
order locally, then clears the bag. Nothing is charged and no order leaves the browser.
