# Valley Reconstruction (Phase 08) — authored terrain provenance

## Source data

`public/terrain/valley-heightfield.bin` is a **synthetic, deliberately
authored heightfield generated in this repository** — it is **not** a
DEM, not scanned data, and no external elevation dataset was used.
Public DEM products (SRTM/Copernicus at 30–90 m posting) are far too
coarse for a 720 m-wide valley and their hosts are unreachable from
the authoring environment; rather than misrepresent a resampled
product as suitable, the landscape was authored from explicit
geological design primitives (Phase 08, Part 2B).

## Generation (reproducible)

`node scripts/build-valley-terrain.mjs` (deterministic seed). Method:

1. Sample the signed-off analytic baseline (`afbee70`
   `terrainHeightAt`) only as a constraint/blend reference.
2. Construct the macro landscape from designed components:
   asymmetric valley cross-sections (talus apron → cliff band with a
   ledge break → shoulder → crest ridgeline → descending back slope,
   east wall systematically higher/steeper than west), crest
   distance/height control tables along the valley, six connected
   spur ridges, eight tributary gully networks with alluvial fans,
   a west floodplain terrace, and a stepped lobate headwall with a
   lowered gate notch.
3. Add slope-masked subordinate ridged detail, then refine with
   thermal (talus) and hydraulic droplet erosion.
4. Constraint-blend back to the analytic baseline at the portal
   disc, trail/camera corridor, river channel, waterline, gate
   approach and grid borders — the existing journey (cameras, path,
   water, grounding) is preserved by construction.
5. Bake material channels from the final surface: curvature AO,
   talus propensity (moderate slopes below cliff bands, outside
   gullies), and gully flow/wetness.

## Format

Little-endian, row-major from the south edge, 361×291 cells at 2 m
(x ∈ [−360, 360], z ∈ [−520, 60]):

- heights: uint16 centimetres offset by −20 m (210,102 bytes)
- packed channels: uint8 per cell — bits 0–2 AO, bits 3–5 talus,
  bits 6–7 flow (105,051 bytes)

Total 315,153 bytes, loaded once at startup
(`src/world/valleyHeightfield.ts`); sampled synchronously by
`terrainHeightAt` with edge fade outside the extent.

## Licence

Project-authored data generated from in-repository code; no external
data or assets are embodied in the heightfield. Existing photographic
terrain textures and scanned vegetation remain under their documented
CC0 provenance (see `public/textures/terrain-ph01/ATTRIBUTION.md` and
`public/models/photographed-valley/ATTRIBUTION.md`).
