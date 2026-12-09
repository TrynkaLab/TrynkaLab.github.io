# Guided example

> This assumes you have installed the pipeline and that Nextflow is available
> on your `PATH`. If you haven't, follow the [installation](installation.md)
> instructions first.

## Nextflow version

We recommend Nextflow **26.11.0-edge or later**. It fixes a bug where
`nextflow clean` could break caching for restarted tasks (see
[Cleaning up old runs](cleaning-data.md)). The pipeline also runs with
Nextflow 26.04 onwards, which we have tested.

To use a specific version without changing your installation, set
`NXF_VER` before launching. Nextflow downloads that version on first use:

```bash
export NXF_VER=26.11.0-edge
```

## Performing a test run

Create a new folder and download the example data:

```bash
mkdir tglow_example
cd tglow_example

# Download the example data from BioStudies
# https://www.ebi.ac.uk/biostudies/studies/S-BSST2652
wget https://ftp.ebi.ac.uk/pub/databases/biostudies/S-BSST/652/S-BSST2652/Files/TEST_DATA/v0.2.1.zip

# Unzip it
unzip v0.2.1.zip

# cd into the example scripts folder
cd pipeline_testdata/scripts

# Make sure the script is executable
chmod 750 run_pipeline.sh
```

::: warning Use the v0.2.1 test data
The older `pipeline_testdata_v1.zip` belongs to v0.0.1-beta. It uses
1-indexed channels and parameter names that v0.2.0 rejects, so it will not
run with this version.
:::

Open `run_pipeline.sh` and set `NF_FILE` to the path of the pipeline's
`main.nf`. If you set up a cluster profile during installation, set
`PROFILE` to that profile. By default the example runs locally. Save the
file, then run the pipeline:

```bash
./run_pipeline.sh
```

If all is well, the run completes. When you move on to your own data, start
with a test run on a few wells (`rn_wells`) to check that everything works
before starting a full run. You can also test individual steps by switching
`ff_run`, `dc_run`, `cp_run` and `cpr_run` on or off (see
[Running the pipeline](running.md#switching-steps-on-and-off)).

## Evaluate the results

Next, evaluate the results and diagnose any issues. The basic checklist:

1. Open the QC report, `results/rr__qc/qc_report.html`. It summarises the
   flatfields, registration, intensities, scaling and debris, and flags
   problem wells (see [QC report](qc-report.md)).
2. Check that the flatfields look sensible (`results/flatfields/`, and the
   Flatfields tab of the report).
3. Check that deconvolution worked as intended, if you enabled it (the
   Deconvolution tab of the report).
4. Check that the masks fit the data well.

For the masks, and for a closer look at the rest, download the processed
images (`results/rr__processed_images/`) and masks of your test wells and
inspect them in an image viewer such as Napari. See
[Understanding output](understanding-output.md) for what each folder holds.

Once you have identified areas for improvement, update the config file and
run the example again.

## Re-running

The pipeline caches results in two ways (see
[Re-running and caching](running.md#re-running-and-caching)):

- **Permanent cache (`storeDir`):** the staged images, `flatfields/`,
  `registration/`, `masks/` and the deconvolved images. If their output
  exists, the pipeline reuses it, even when parameters change. Rename or
  remove the folder to force a re-run.
- **Tracked results (`rr__` folders):** finalize and everything after it.
  These re-run automatically with `-resume` when their inputs or parameters
  change, so you don't need to move them.

For example, to re-run flatfield estimation:

```bash
cd ../results

# Moving the output forces a re-run
mv flatfields flatfields_v1
```

Then run `./run_pipeline.sh` again. With the default local profile, finalize
and the later steps pick up the new flatfields. With the `lsf` profiles they
don't, so run once without `-resume` (see
[Known issues](known-issues.md#new-flatfields-are-not-picked-up-with--resume)).

This split was a deliberate design choice: it protects the expensive steps
from accidental re-runs and gives you fine-grained control over them. See the
[FAQ](faq.md) for more details.

## Editing the configuration

You can update the configuration through `inputs/example.config`, or by
creating your own config file. Below are a few examples of how changing
parameters affects a run.

Remember that only the `storeDir` steps above need managing by hand. If you
change a setting for one of them, for example the Cellpose settings, rename
or remove its output folder (here `masks/`). The `rr__` results downstream
update by themselves on the next run.

### Updating flatfields

The example has too few images for a reliable flatfield estimate, except for
channel 2, which looks decent even with just four images. This is the 375 nm
channel, where the flatfield is strong. You can edit the manifest and set
`ff_channels` to `2`, so the pipeline skips flatfield estimation for the
other channels. Then move `flatfields/` aside and re-run as described above.

Channel numbers are 0-indexed in v0.2.0, so the first channel is `0` (see
[Manifests and configuration](manifests-and-configuration.md)).

### Specifying wells to skip

By default the blacklist is disabled (`rn_blacklist = null`). To re-run
without well D15 of the second plate, set
`rn_blacklist = 'inputs/blacklist.tsv'`. This removes the well from the
jobs to run and from the images sampled for flatfield estimation. You can add
as many plate and well combinations as you want (see
[Blacklist](manifests-and-configuration.md#blacklist)).

> The pipeline does not remove existing results for wells you blacklist
> later, but it will not re-run tasks for these wells. Remove those results
> from the results folder yourself.

### Specifying wells to run

To run only specific wells, use `rn_wells`, which takes a comma-separated
list of wells and selects them on every plate. For example,
`rn_wells = 'D15,B04,C12'` runs only these three wells on all plates. To skip
a whole plate, remove it from the manifest.

### Tweaking Cellpose

The Cellpose settings will likely need some tweaking for your images. The main
Cellpose settings are exposed as parameters starting with `cp_` (see
[Parameters](parameters.md)), and the
[Cellpose documentation](https://cellpose.readthedocs.io/) explains what they
do. In rough order of importance:

1. Make sure the cell and nucleus sizes (`cp_cell_size`, `cp_nucl_size`) are
   appropriate. They are set in pixels.
2. Update the probability thresholds (`cp_cell_prob_threshold`,
   `cp_nucl_prob_threshold`).
3. Update the flow thresholds (`cp_cell_flow_thresh`, `cp_nucl_flow_thresh`).
4. Update `cp_min_cell_area` and `cp_min_nucl_area` if the defaults don't
   work.

`cp_downsample` automatically adjusts the cell and nucleus sizes and the
minimum areas, so set those in terms of the original image dimensions.

Masks are a permanent cache, so rename or remove `results/masks/` before
re-running with new Cellpose settings.

To evaluate the fit, inspect the masks with the images in Napari, or compare
them with a manually drawn gold-standard mask. The pipeline doesn't have a
built-in option for validating segmentation.
