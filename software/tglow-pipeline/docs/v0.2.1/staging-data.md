# Staging data

`run_pipeline` reads its images from `rn_image_dir` (default
`../results/images`), in which every field is one OME-TIFF:

```text
<rn_image_dir>/<plate>/<row>/<col>/<field>.ome.tiff
```

The row is a letter and the column a number without padding, for example
`images/P1/A/1/1.ome.tiff`. Each file holds all channels and planes of the
field as a **CZYX** array (channels, Z planes, Y, X).

There are three ways to get your images into this layout:

- **Option A:** use the `stage` workflow to convert a Revity/PerkinElmer
  (Opera Phenix or Operetta) export.
- **Option B:** use the `stage` workflow to convert a folder of Nikon ND2
  files.
- **Option C:** convert the images yourself.

A single `stage` run can mix PerkinElmer and Nikon plates. At startup it
checks that every plate in the manifest has exactly one source and that the
file or folder exists (skip with `rn_skip_checks`).

## Option A: staging a Phenix or Operetta export

The `stage` workflow reads the export's index file and writes one OME-TIFF
per field, with the channel names and pixel sizes in the OME metadata.

### Inputs

Staging uses only the `plate` and `index_xml` columns of the
[main manifest](manifests-and-configuration.md#main-manifest). `index_xml` is
the path to the `Index.xml` (Phenix) or `Index.idx.xml` (Operetta) of the
export; the file may have another name, such as `P1_Index.xml`. The raw images
are read from the same folder. You can already fill in the other columns;
they are used by `run_pipeline`.

Wells in the blacklist (`rn_blacklist`) are skipped. `rn_wells` is not
used by staging. To stage only some wells, pass your own well manifests with
`rn_manifest_well`, a comma-separated list of files (see
[Parameters](parameters.md#pipeline)).

### Running

```bash
nextflow run </path/to/main.nf> \
  -profile lsf \
  -w ../workdir \
  -resume \
  --workflow stage \
  --rn_manifest inputs/manifest.tsv \
  --rn_image_dir ../results/images
```

Or with the runner script: `tglow-pipeline stage -c my_run.config`.

Staging runs three steps: `prepare_manifest` parses the index file of each
plate, `parse_fieldmatrix` records the field layout, and `fetch_raw`
converts the images of each well (resource label `st_label`).

### Output

For each plate in `rn_image_dir`:

| File | Contents |
|---|---|
| `<row>/<col>/<field>.ome.tiff` | The images, as CZYX OME-TIFFs. |
| `<row>/<col>/CHECKSUMS.txt` | MD5 checksums of the images of the well. |
| `manifest.tsv` | Index of the wells of the plate, used by `run_pipeline`. |
| `Index.xml` / `Index.idx.xml` | A copy of the original index file, renamed to `Index.xml` (Phenix) or `Index.idx.xml` (Operetta). |
| `Index.json` | The index file converted to JSON, for easier parsing. |
| `acquisition_info.txt` | A readable summary of the acquisition: channels, objective, pixel sizes, plate and timings. |
| `field_matrices/` | How the fields are laid out spatially in a well. |

Plates are named after the `plate` column of the manifest, not the name in
the index file. The original name is kept in `Index.json`.

### Tips

- Stage into a separate folder from the raw export.
- The OME-TIFF layout is usually 1.5 to 2 times smaller than the raw
  export, and has far fewer files, which works on most filesystems.
- Test on a single plate first (a manifest with one row), to check the
  output and estimate how long staging will take and how much space it needs.
- Staging is IO-heavy. The `lsf` profile limits the number of concurrent
  jobs to 40. Set `executor.queueSize` in your config to change this.

## Option B: staging a Nikon ND2 export

The `stage` workflow can also read Nikon ND2 files, one file per well, with
the fields of the well stored as XY points named `<well>_<NNNN>` (for example
`F10_0000`).

### Inputs

Add the optional `nd2_dir` column to the
[main manifest](manifests-and-configuration.md#main-manifest). For a Nikon
plate, set `nd2_dir` to the folder with the plate's ND2 files and `index_xml`
to `none`. For PerkinElmer plates in the same manifest, set `nd2_dir` to
`none`:

```text
plate	index_xml	ff_channels	cp_nucl_channel	cp_cell_channel	dc_psfs	mask_channels	nd2_dir
P1	/path/to/P1/Images/Index.xml	0	0	1	none	0	none
N1	none	0	0	1	none	none	/path/to/NikonExports/N1
```

`nd2_dir` can also be a glob, such as `/path/to/NikonExports/N1/*_plate1.nd2`.
All files of a plate must have the same channels, image size, number of Z
planes and pixel size, and each well may appear in only one file. Staging
stops with an error if not, or if a file can't be read (for example an
incomplete copy).

Channels are numbered in the order they are stored in the ND2 files. Check
the plate's `acquisition_info.txt` after staging, which lists them as
`ch0 - <name>`, `ch1 - <name>`, and so on, and use these numbers in the rest
of the manifest.

ND2 files whose points don't name a well, such as PSF bead stacks, are given
pseudowells `A01`, `A02`, ... in file order. Staging logs a warning, and
writes which file got which pseudowell to the plate's `pseudowells.tsv`.

ND2 files store no flatfields, so `ff_mode = "PE"` can't be used for Nikon
plates; use `POLY` or `BASICPY`.

### Running

Run `stage` as in Option A. For Nikon plates, `prepare_manifest_nd2` reads
the metadata of the ND2 files (not the pixel data, so this is quick),
`parse_fieldmatrix` records the field layout, and `fetch_raw_nd2` splits each
well's file into one OME-TIFF per field. Fields are read one at a time, so
memory use stays at about one field. Point grids on the Nikon are often a
few µm off exact positions; field positions within 10% of the image width are
placed in the same row or column of the field matrix.

### Output

The same as for Option A, except that there is no copy of an index XML.
Instead, each plate folder also has:

| File | Contents |
|---|---|
| `nd2_metadata.json` | The full metadata of every ND2 file of the plate. |
| `pseudowells.tsv` | The ND2 files that were given a pseudowell, and which. Only a header when there are none. |

The last column of the plate's `manifest.tsv` is the ND2 file of each well.

## Option C: staging images yourself

If your images don't come from a Phenix, Operetta or Nikon, convert them yourself
into the layout above and point `rn_image_dir` to it. Then start directly
with `run_pipeline`.

Requirements:

- One OME-TIFF per field, at `<plate>/<row>/<col>/<field>.ome.tiff`. The
  `.ome.tif` extension also works.
- The image is a **CZYX** array, as 16-bit unsigned integers. 2D images have a Z size of 1.
- Every field of a plate has the same channels in the same order.
- Include the channel names and physical pixel sizes in the OME metadata when possible.

You don't need to create the `manifest.tsv` of each plate: if it is missing,
the pipeline indexes the folder structure itself. This index is stored
permanently in the plate folder, so if you add wells to a plate later, delete
`<plate>/manifest.tsv` to have them picked up. The pipeline warns when it
finds wells with images on disk that are missing from this index.

In the main manifest, set `index_xml` to `none` for these plates, unless you
use `ff_mode = "PE"`, which needs the Revity/PerkinElmer XML.

The pipeline uses [bioio](https://github.com/bioio-devs/bioio) to read and
write images. You can use it to write compatible files:

```python
import os
import numpy as np
from bioio_ome_tiff.writers import OmeTiffWriter
from bioio_base.types import PhysicalPixelSizes

# Image data for one field: (C, Z, Y, X)
data = np.zeros((4, 7, 1024, 1024), dtype="uint16")

out_path = "images/my_plate/A/1/1.ome.tiff"
os.makedirs(os.path.dirname(out_path), exist_ok=True)

OmeTiffWriter.save(
    data,
    out_path,
    dim_order="CZYX",
    channel_names=["DAPI", "FITC", "TRITC", "Cy5"],
    # Pixel sizes in microns, in Z, Y, X order
    physical_pixel_sizes=PhysicalPixelSizes(0.5, 0.149, 0.149),
)
```

Alternatively, the `AICSImageWriter` class in
[tglow-core](https://trynkalab.github.io/software/tglow-core/) writes stacks
straight into the plate/row/col/field layout.
