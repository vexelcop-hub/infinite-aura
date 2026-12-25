# The Photographed Valley — asset pipeline & prototype (Milestone 30)

One representative section of the existing M19 journey — the pavilion
crossing and first garment valley, `x ∈ [-38, 38]`, `z ∈ [-50, 34]` — is
dressed with genuine CC0 scanned/photographed assets in place of the
procedural vegetation and rocks. The route, camera spline, pavilion,
garment anchors, catalogue, prices and commerce are unchanged. Outside
the zone the procedural world is exactly as approved in M28.

## Assets used (all CC0 1.0)

| Role | Original | Author | Primary source | Derivative |
| --- | --- | --- | --- | --- |
| Mature tree (3–4 placements) | Island Tree 01 | Rico Cilliers, Rob Tuytel | polyhaven.com/a/island_tree_01 | `public/models/photographed-valley/island-tree-01-{desktop,mobile}.glb` |
| Ground vegetation tufts (42 desktop / 22 mobile instances) | Grass Medium 01 | Rico Cilliers, Rob Tuytel | polyhaven.com/a/grass_medium_01 | `grass-medium-01-*.glb` |
| Low shrub / groundcover (24 / 16 instances) | Shrub Sorrel 01 | Rico Cilliers | polyhaven.com/a/shrub_sorrel_01 | `shrub-sorrel-01-*.glb` |
| Rocks (6 / 4 placements, extracted individuals) | Rock Moss Set 02 | Kless Gyzen | polyhaven.com/a/rock_moss_set_02 | `rock-moss-set-02-*.glb` |
| Photographic ground (prototype patch) | Ground 013 (2K-JPG PBR) | ambientCG | ambientcg.com/a/Ground013 | `public/textures/photographed-valley/ground013-*` |
| HDRI → PMREM environment | Day Environment HDRI 011 (1K EXR) | ambientCG | ambientcg.com/a/DayEnvironmentHDRI011 | `public/environment/day-environment-hdri-011-*` |

Provenance detail, licence links and derivative hashes:
`public/models/photographed-valley/ATTRIBUTION.md`. Sandbox downloads from
the primary CDNs are blocked, so source bytes came from public CC0 GitHub
mirrors and were verified byte-for-byte against the mirrors'
MANIFEST.tsv SHA-256 ledgers (which list the canonical Poly Haven /
ambientCG file URLs). Inspected but **rejected** for the prototype:
Shrub 01 (source grouping is a planar specimen row, 156k tris) — recorded
here so a future expansion does not re-litigate it blindly.

## Processing pipeline (reproducible)

Models — glTF Transform CLI 4.5.1, per asset:

```
copy → weld → simplify → resize → webp → quantize → meshopt
```

| Asset | Desktop: ratio / error / texture cap | Mobile: ratio / error / texture cap |
| --- | --- | --- |
| Island Tree 01 (1.60M tris source) | 0.055 / 0.01 / 1024px q85 | 0.012 / 0.02 / 512px q80 |
| Grass Medium 01 (24.7k source) | 0.35 / 0.005 / 1024px q85 | 0.12 / 0.01 / 512px q80 |
| Shrub Sorrel 01 (3.3k source) | 0.55 / 0.003 / 1024px q85 | 0.25 / 0.006 / 512px q80 |
| Rock Moss Set 02 (57.6k source) | 0.18 / 0.005 / 1024px q85 | 0.055 / 0.01 / 512px q80 |

Ground maps: ImageMagick resize of the 2K-JPG set (desktop 1024px
q82/q88n/q82r; mobile 512px q78/q84n/q78r). HDRI mobile derivative:
2×2 box average of the half-float EXR channels (OpenEXR), 512×256.
Resulting geometry is quantized (`KHR_mesh_quantization`) and
meshopt-compressed (`EXT_meshopt_compression`); textures are WebP
(`EXT_texture_webp`). Three r188 loads all three natively (decoder wired
in `loadPhotographedModel`).

## Runtime pipeline (`src/portal/photographedValley.ts`)

- `photographedModelUrl / photographedGroundUrls / photographedHdriUrl`
  select desktop/mobile derivatives by the existing `isMobile` device
  test — mobile never downloads desktop-resolution assets.
- `loadPhotographedModel` + `preparePhotographedModel`: GLTFLoader with
  MeshoptDecoder; shadows on; sRGB only on colour maps, linear on
  normal/roughness/AO; anisotropy clamped to device capability.
- `placeObjectOnGround`: grounds by the object's own scaled bounding-box
  base sampled on the analytic terrain (plus a small burial), so nothing
  floats or sinks on the zone's gentle relief.
- `collectNamedMeshes` extracts individuals from source packs (single
  rocks, single sorrel plants, single grass clumps) so placements never
  repeat the supplier's tray arrangement; `createInstancedFromMesh`
  instances grass/sorrel per source mesh.
- PortalScene swaps per system: procedural instances inside the zone are
  recorded during `buildFold` and zero-scaled **only after** the matching
  scanned asset loads. Any fetch failure keeps the procedural system —
  the scene is never left emptier than M28.
- Ground: a terrain-following patch (same `terrainHeight` function,
  +0.035 m, polygon-offset) with 4-component vertex colours giving a
  7 m feathered edge and low-frequency tonal drift over the repeating
  tile. Hidden until its maps arrive.
- Environment: the EXR feeds PMREM (`fromEquirectangular`), rotated
  ~49° about Y so its measured sun azimuth (u≈0.508) aligns with the
  fixed shadow sun (`SUN_OFFSET`), and scaled by `pvEnvFactor = 0.55`
  (EXR sun peaks >300 linear vs 6 in the painted canvas). The visible
  painted sky dome and fog are deliberately retained (brand + horizon
  continuity); the procedural PMREM remains the fallback.

## Measured budgets (this prototype)

Downloaded lazily after first frame, per device class:

| | Desktop | Mobile |
| --- | --- | --- |
| Models (4 GLBs) | 4.87 MB | 1.44 MB |
| Ground maps (3 JPG) | 1.79 MB | 0.35 MB |
| HDRI EXR | 1.97 MB | 0.51 MB |
| **Total lazy payload** | **≈8.6 MB** | **≈2.3 MB** |

Geometry (source → derivative, per file): Island Tree 1,599,403 → 84,472
desktop / 19,131 mobile tris; Grass Medium 24,730 → 11,922 / 6,632;
Sorrel 3,319 → 2,581 / 1,849; Rock Set 57,647 → 14,696 / 5,202.
Drawn in-zone (desktop): trees 4×84,472 ≈ 338k, grass ≈29k, sorrel
≈5.6k, rocks ≈13.2k tris; mobile ≈57k + 9k + 3k + 3k. Added draw calls:
trees 12 (4 clones × 3 material primitives), grass ≤17 instanced,
sorrel ≤11 instanced, rocks 6 — offset in part because suppressed
procedural instanced meshes still issue their draw calls with
zero-scale instances (a build-time zone exclusion is the obvious
expansion cleanup). Texture GPU memory (RGBA + mipmaps, shared across
clones): desktop ≈5.6 MiB per 1024² map ×21 model maps + ground 3 ≈
134 MiB; mobile ≈1.4 MiB ×21 + ground ≈33 MiB. Portal JS chunk grew
646.16 kB → 816.82 kB (gzip 167.93 → 218.51 kB) from the GLTF/EXR
loaders; index chunk unchanged (455.00 kB).

## Verification status

- `npm run quality` (lint + Vitest + build): see milestone report.
  New suite `src/portal/photographedValley.test.ts` (6 tests) covers the
  zone predicate, URL/LOD selection, triangle/texture accounting,
  bounding-box grounding and instancing.
- Rendered before/after screenshots are captured by
  `e2e/visual.spec.ts` ("photographed valley prototype views": pavilion
  approach / crossing exit / first garment valley, every viewport
  project) in GitHub Actions. **No screenshot has been inspected in the
  sandbox (no browser binary)** — visual validation is CI/human-gated,
  and no realism claim is made from source inspection alone.

## Known weaknesses / expansion criteria

- Suppressed procedural meshes still draw zero-scale instances; exclude
  zone placements at build time once expansion is approved.
- Island Tree is cloned ×3–4 with rotation/scale variation only; a
  second scanned species would break the remaining repetition.
- The ground patch is a feathered overlay, not a re-authored terrain;
  macro relief still comes from the analytic heightfield (M29 cause #1),
  which assets alone do not fix.
- HDRI is environment-only; visible sky/fog remain painted. Replacing
  the dome with the HDRI is a separate art-direction decision.
- Expansion beyond the zone is justified only if the CI screenshots show
  the zone reading as photographic at journey distance without breaking
  the pavilion sightlines — the M30 success criterion.
