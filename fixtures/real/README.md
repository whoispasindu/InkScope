# Real test data

Downloaded on 31 December 2026 and kept exactly as published, apart from the two renamed files and the two combined files noted below. We use these to check importing, graphs and analysis in each of our four fields.

| Folder | What it is | Licence | Source |
| --- | --- | --- | --- |
| `materials/` | Tensile tests of five rubber-like materials at three speeds. One Excel file with five sheets. | CC0 | Hatami, Kent, Whyte and Bilston, [10.5061/dryad.kd51c5bbw](https://doi.org/10.5061/dryad.kd51c5bbw) |
| `chemistry/` | Raman, infrared, absorption and X-ray diffraction data for Rb2CuCl4(H2O)2 | CC BY 4.0 | Rodriguez, Aguado, Valiente and Gómez, [10.5281/zenodo.17044130](https://doi.org/10.5281/zenodo.17044130) |
| `biology/` | Body measurements of 344 penguins from three species | CC0 | Horst, Hill and Gorman, [10.5281/zenodo.3960218](https://doi.org/10.5281/zenodo.3960218) |
| `physics/` | The first gravitational-wave signal, GW150914: the published figure and its data | Figure CC BY 3.0, data CC BY 4.0 | LIGO Scientific Collaboration and Virgo Collaboration, [10.1103/PhysRevLett.116.061102](https://doi.org/10.1103/PhysRevLett.116.061102), [LIGO-G1600204](https://dcc.ligo.org/LIGO-G1600204/public) |

**CC BY files must keep the credits above** wherever we share them, including in example projects.

- The chemistry `Readme.txt` says CC0, but its Zenodo page says CC BY 4.0. We follow the stricter one.
- The physics files came from the LIGO document page above, which names no licence. The [GW150914 page of GWOSC](https://gwosc.org/events/GW150914/), the official open data site, lists files with the same names for the same figure, and GWOSC states [CC BY 4.0](https://gwosc.org/acknowledgement/) for its data. We follow that licence. Checked on 31 December 2026; the files themselves could not be compared, because the site did not answer.
- Combined by us: `physics/gw150914-h1.csv` and `gw150914-l1.csv` hold the published columns of one detector side by side, with column names and nine digits. No value is calculated. A test compares them with the published files. The example project opens these two.
- Renamed: `rubber.xlsx` had a very long name, and `original-figure.pdf` was `Fig1_Split_v17.pdf`.

## What each one tests

| Data | Good for testing |
| --- | --- |
| Materials | Excel sheets, long column names, X and Y columns in pairs of different lengths |
| Chemistry | Decimal commas, semicolons, comment lines, two header lines, numbers such as `3,000744e+003`, peaks and baselines |
| Biology | Text columns, missing values written as `NA`, comparing groups. Two penguins have no body mass; the mean of the other 342 is 4,201.75 g. |
| Physics | Files without headers, aligned panels, shared axes, shaded bands |

## The figure to remake at Release 0.1

Remake the **upper six panels** of `physics/original-figure.pdf`. A quick Matplotlib version confirmed that the files contain everything needed. The colored panels at the bottom are a heatmap, which is planned for later, and their data is not included.

In the reconstruction files, columns 2 and 3 are the edges of the shaded band.

## Other test data

| File | What it is |
| --- | --- |
| `../sleep.csv` | Extra hours of sleep of ten patients with two drugs, from Cushny and Peebles (1905). Student used it in 1908 for the paired t-test. R has the same numbers as `sleep`. |
| `../misra1a.csv` | The Misra1a reference data for curve fits, from NIST |
| `../r/` | The results of R 4.6.2 for the tests between groups, and the script that makes them. R is needed only to make them again. |
| `../projects/0.1.0/`, `0.2.0/` | Projects that these versions saved, and what each version read, calculated and drew from its own. Made up, with no real data. Never change these files. |
