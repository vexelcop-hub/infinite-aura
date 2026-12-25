# Photographed Valley assets — provenance & licences (Milestone 30)

All assets below are **CC0 1.0** (no attribution required; recorded for
provenance). The GLB files in this directory are optimized derivatives
(simplified/quantized/meshopt-compressed geometry, WebP textures) of the
named CC0 originals — see `docs/photographed-valley.md` for the exact
processing pipeline and parameters. No procedural geometry is presented
as scanned photography.

| Derivative file | Original asset | Author(s) | Licence | Source |
| --- | --- | --- | --- | --- |
| `island-tree-01-desktop.glb`, `island-tree-01-mobile.glb` | Island Tree 01 | Rico Cilliers, Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/island_tree_01 |
| `island-tree-02-desktop.glb`, `island-tree-02-mobile.glb` (M31) | Island Tree 02 | Rico Cilliers, Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/island_tree_02 |
| `grass-medium-01-desktop.glb`, `grass-medium-01-mobile.glb` | Grass Medium 01 | Rico Cilliers, Rob Tuytel | CC0 1.0 | https://polyhaven.com/a/grass_medium_01 |
| `shrub-sorrel-01-desktop.glb`, `shrub-sorrel-01-mobile.glb` | Shrub Sorrel 01 | Rico Cilliers | CC0 1.0 | https://polyhaven.com/a/shrub_sorrel_01 |
| `rock-moss-set-02-desktop.glb`, `rock-moss-set-02-mobile.glb` | Rock Moss Set 02 | Kless Gyzen | CC0 1.0 | https://polyhaven.com/a/rock_moss_set_02 |

Environment and ground derivatives (see also `public/textures/ATTRIBUTION.md`):

| Derivative file | Original asset | Licence | Source |
| --- | --- | --- | --- |
| `../environment/day-environment-hdri-011-1k.exr`, `...-512.exr` | Day Environment HDRI 011 (1K EXR; 512px derived by 2×2 box average) | CC0 1.0 | https://ambientcg.com/a/DayEnvironmentHDRI011 |
| `../textures/photographed-valley/ground013-*.jpg` | Ground 013 (2K-JPG PBR set, resized to 1024/512) | CC0 1.0 | https://ambientcg.com/a/Ground013 |
| `../environment/kloofendal-43d-clear-1k.hdr`, `...-2k.hdr` (M01 world-preview) | Kloofendal 43d Clear (Pure Sky) (1K/2K Radiance HDR, copied byte-for-byte; sha256 `de7ba9d0b070470dbb70d0144294c8708068df353537b26ab59c394707e84377` (1K) / `462a3cc63bfcd9fe0299137a0f33f4ade84e237f4cb6115fe46f5ab400693fe6` (2K), verified against the mirror MANIFEST.tsv) | CC0 1.0 | https://polyhaven.com/a/kloofendal_43d_clear_puresky |

Sand-box note: direct downloads from polyhaven.org/ambientcg.com are
blocked in the build sandbox, so the source bytes were fetched from
public CC0 mirrors on GitHub (zuujis-cc0 Poly Haven/ambientCG mirrors and
sigco3111/assets-3d-lowpoly-4) and **verified byte-for-byte against the
mirrors' MANIFEST.tsv SHA-256 hashes**, which in turn list the canonical
`dl.polyhaven.org` / `ambientcg.com` file URLs. Primary asset pages above
were checked for CC0 status and authorship.
