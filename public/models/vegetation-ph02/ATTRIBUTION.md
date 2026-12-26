# Phase 02 vegetation library — provenance & licences

All assets are **CC0-1.0** (Poly Haven, https://polyhaven.com — public domain
dedication, no attribution required; recorded here voluntarily for audit).
New species were sourced from the CC0 mirrors at
https://github.com/zuujis-cc0 (repos `polyhaven-models-nature`,
`polyhaven-models-nature-2`, `polyhaven-models-nature-3`,
`polyhaven-models-nature-5`) because `dl.polyhaven.org` is unreachable from
the authoring sandbox. Files are the repository's `2k/` glTF variants,
reprocessed locally (see below). The four pre-existing species are byte-for-byte
copies of the derivatives in `public/models/photographed-valley/` (see that
folder's ATTRIBUTION.md for their original processing).

## Processing (new species)

Raw Poly Haven photogrammetry scans run 150k–7M triangles per asset. Each was
reprocessed with `@gltf-transform/cli@4.1.0`:

```
gltf-transform optimize <asset>_2k.gltf <out>.glb --compress meshopt \
  --simplify true --simplify-ratio <r> --simplify-error <e> \
  --simplify-lock-border false --texture-compress webp \
  --texture-size <2048|1024 hi / 1024|512 lo> \
  --flatten true --join false --palette false
```

`*-desktop.glb` = hi tier (near-route LOD), `*-mobile.glb` = lo tier
(far/mobile). Triangle counts below are measured from the shipped files
(index count ÷ 3). Photogrammetry leaf islands impose a simplification
floor on some scans; those species ship single-tier at their floor and are
budget-managed by placement counts instead (see `VEGETATION_SPECIES` in
`src/world/worldLayout.ts`). Multi-mesh small assets (grasses, fern,
shrubs, debris) were additionally `--join`-merged to a single mesh.

## New species (hi/lo triangles)

| File id | Poly Haven asset | Source repo | Hi | Lo |
|---|---|---|---|---|
| island-tree-03 | island_tree_03 | nature-2 | 95,346 | 94,783 |
| fir-tree-01 | fir_tree_01 | nature-2 | 98,417 | 98,426 |
| quiver-tree-01 | quiver_tree_01 | nature-5 | 19,988 | 6,989 |
| tree-small-02 | tree_small_02 | nature-5 | 90,845 | 91,553 |
| fir-sapling-medium | fir_sapling_medium | nature | 18,759 | 18,605 |
| pine-sapling-small | pine_sapling_small | nature-3 | 11,713 | 4,080 |
| shrub-01 | shrub_01 | nature-5 | 10,999 | 6,603 |
| shrub-02 | shrub_02 | nature-5 | 6,172 | 2,731 |
| shrub-04 | shrub_04 | nature-5 | 5,855 | 2,696 |
| rooibos-bush | wild_rooibos_bush | nature-5 | 9,165 | 4,458 |
| fern-02 | fern_02 | nature | 1,443 | 999 |
| grass-medium-02 | grass_medium_02 | nature-2 | 2,342 | 1,400 |
| grass-bermuda-01 | grass_bermuda_01 | nature-2 | 400 | 400 |
| bark-debris-01 | bark_debris_01 | nature | 10,086 | 10,118 |
| dry-branches-01 | dry_branches_medium_01 | nature | 4,351 | 4,339 |
| dead-trunk-01 | dead_tree_trunk | nature | 12,000 | 4,992 |
| tree-stump-01 | tree_stump_01 | nature-5 | 7,500 | 3,799 |
| rock-moss-set-01 | rock_moss_set_01 | nature-5 | 10,995 | 5,493 |

Excluded: `jacaranda_tree` — meshoptimizer cannot simplify its canopy scan
below ~649k triangles at any error tolerance; unusable under Phase 02 budgets.

## Pre-existing species (copied derivatives, hi/lo triangles)

| File id | Hi | Lo |
|---|---|---|
| island-tree-01 | 84,472 | 19,131 |
| island-tree-02 | 64,774 | 17,112 |
| shrub-sorrel-01 | 2,581 | 1,849 |
| rock-moss-set-02 | 14,696 | 5,202 |
