# Atlas of Computational Art (1963–1973)

From 1963 to 1973 the magazine *Computers and Automation* published a computer art section every August. Some of the works came from artists who are well known today. Others came from people that current archives barely mention. This atlas collects those works and shows how they connect through shared people, institutions and equipment, as a contribution to scholarship on the history of the computational image.

The project was started in 2026 at Carnegie Mellon University.

## What the atlas shows

The atlas is a single interactive page: a slowly drifting force-directed network drawn with [D3](https://d3js.org/).

- **Artworks** appear as image tiles. There are 132 works from the 1963, 1965, 1966, 1968, 1969, 1970, 1972 and 1973 issues.
- **People, institutions and equipment** appear as small dots. A dot's size shows how many works it connects to. A person drawn as a **hollow ring** was searched for and found in none of the four reference archives.
- **Click an artwork** to highlight its creators, institution, equipment and every other work that shares them. A side panel shows the caption, page number, institution type and the connected works.
- **Click a person** to see all of their works in the magazine and whether they appear today in the V&A, compArt, Ragnar Digital, the Digital Art Museum, Wikipedia and Wikidata.
- Drag artworks to move them, scroll to zoom, and click the background or press `Esc` to clear the selection. The menu button at the top left lists contributors and data sources.

## Running it locally

The site is static, with no build step. `data.js` and the images are loaded with relative paths, so serve the folder with a local web server:

```bash
python -m http.server 8000
```

Then open <http://localhost:8000>. D3 v7 is loaded from a CDN, so you need an internet connection.

## Project structure

| Path | Purpose |
| --- | --- |
| `index.html` | Page layout, styles, intro screen and contributors panel |
| `atlas.js` | Builds the network from the data and handles drawing, layout and the side panels |
| `data.js` | Generated data (`window.ATLAS_DATA`). Do not edit by hand. |
| `Data_revised.xlsx` | The team spreadsheet the data is built from |
| `make_data.py` | Converts the spreadsheet into `data.js` |
| `optimize_images.py` | Resizes and compresses the scans in `images_original/` into `images/` |
| `images_original/` | Full-resolution scans cropped from the magazine |
| `images/` | Web-sized JPEGs (at most 600 px wide) that the atlas uses |

## Updating the data

The source of truth is the spreadsheet. It has four tabs:

| Tab | Contents |
| --- | --- |
| **Entries** | One row per artwork: `entry_id`, year, page, title, caption, cover, institution, equipment, `equipment_std`, coding language and notes |
| **Credits** | One row per person credited on an entry: `entry_id`, name, `role_printed`, role and `person_id` |
| **People** | One row per person: name variants, record counts for each archive (`vam_records`, `compart_records`, `ragnar_digital_records`, `dam_records`), Wikipedia and Wikidata |
| **Institutions** | The standardized institution name, every printed form of it (separated by `;`) and its type (military/government, corporate, university-science, university-art or independent) |

To rebuild the data:

```bash
pip install pandas openpyxl
python make_data.py "Data_revised.xlsx"
```

The script writes `data.js` and prints a warning for each problem it finds, such as a missing image, an institution that is not in the Institutions tab, a credit pointing to an unknown entry, or people whose archives have not been checked yet.

Along the way it also:

- converts ALL-CAPS titles to title case and keeps the printed form in `title_printed`;
- maps each printed institution name to its standardized name;
- uses `equipment_std` for the equipment links when it is filled in, and otherwise splits the printed equipment text;
- publishes only the public archive fields for each person. Gender and research notes stay in the spreadsheet.

In the archive columns, a blank cell means "not checked yet" and `0` means "checked and not found". The atlas displays these two cases differently.

## Adding images

Each image is named after its entry ID, in the form `CA-<year>-p<page>-<nn>`, for example `CA-1968-p14-01`.

1. Put the full-resolution scan in `images_original/`. JPG, PNG, TIFF and WebP all work.
2. Run the optimizer, which needs Pillow (`pip install pillow`):

   ```bash
   python optimize_images.py
   ```

3. Rerun `make_data.py` so each entry points to its new file.

If an image is missing, the atlas draws a generated line figure in its place instead of leaving an empty tile.

## Contributors

- **Elizabeth McCaffrey**, MS Computational Design: project lead and web design
- **Victoria Bello**, PhD Computational Cultural Studies: data and image collection
- **Ellie Lee**, Department of English: data and image assistant
- **Jeremiah Cochran**, Department of Engineering: archival research

## Sources

- **Bitsavers magazine archive**: high-quality scans of the *Computers and Automation* issues.
- **[Ragnar Digital](https://www.ragnardigital.art/)**, **[Digital Art Museum](https://dam.org/museum/)**, **[compArt Bremen](http://dada.compart-bremen.de/browse/artwork)** and the **[V&A Museum](https://www.vam.ac.uk/collections/digital-art-design)**: used to research each artist's wider body of work, and important resources for documenting computer art.
