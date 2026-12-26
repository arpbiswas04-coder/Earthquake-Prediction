# Quakes

**[Open the live demo](https://arpbiswas04-coder.github.io/Earthquake-Prediction/)**

Explore historical earthquakes on a 3D globe, follow the latest USGS reports, and compare annual earthquake forecasts with what actually happened.

![Quakes Explore view with plate boundaries, earthquake markers, sliding panels and the annual timeline](docs/quakes-overview.jpg)

[Quick start](#quick-start) · [Screenshots](#screenshots) · [Architecture](#architecture) · [Project checklist](#project-checklist) · [Model results](#model-results) · [Python setup](#python-setup) · [Data formats](DATA.md)

> **Scope**  
> The model estimates the probability of at least one magnitude 5.5 or larger earthquake in a 2° × 2° cell during a calendar year. It cannot identify the exact time or location of the next earthquake. The live view displays reported events and does not provide early warnings.

Use the arrow tabs on each side to slide the filters and results in or out. Close both for a full-width globe. On small screens, tap **Filters** or **Events** and tap outside the panel to return to the map.

## Quick start

The repository includes the prepared datasets and globe textures. Running the dashboard requires Node.js and npm, with no Python server or API key. Use Node.js 24 and a browser with WebGL 2 enabled.

```sh
git clone https://github.com/arpbiswas04-coder/Earthquake-Prediction.git
cd Earthquake-Prediction
npm ci
npm run dev
```

Open the local URL printed by Vite, usually [localhost:5173](http://localhost:5173). On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`.

| View | What to try |
| --- | --- |
| Explore | Drag the globe, zoom in, toggle plate boundaries and filter by magnitude. Play the annual timeline or select an earthquake to inspect its location and depth. |
| Live | Choose the past 1, 6 or 24 hours. The browser checks the USGS feed once a minute while this view is visible. If fetching fails, the dashboard marks retained data as delayed and retries. |
| Forecast | Switch between reconstructed 2026 and provisional 2027 probabilities. Select a cell to inspect its probability and distance to plate boundaries. |
| Backtest | Compare historical frequency, V2 and V3 against observed M5.5+ events in each year from 2014 through 2025. |

The bundled catalog contains **63,080 M5+ events** from January 1990 through December 25, 2026 UTC. The provisional layer uses incomplete 2026 inputs. Live requires internet access and does not modify the saved catalog or retrain the model.

## Screenshots

| Full-width globe | Live USGS reports |
| --- | --- |
| [![Globe with both panels collapsed](docs/globe.jpg)](docs/globe.jpg) | [![Live reports with the 24-hour filter selected](docs/live.jpg)](docs/live.jpg) |
| **Annual probability map** | **Historical replay** |
| [![Provisional forecast for 2027](docs/forecast.jpg)](docs/forecast.jpg) | [![V3 forecast and observed earthquakes in 2025](docs/backtest.jpg)](docs/backtest.jpg) |

<details>
<summary>Mobile globe and searchable event drawer</summary>

<img src="docs/mobile.jpg" width="300" alt="Mobile globe with filter and event controls">
<img src="docs/drawer.jpg" width="300" alt="Mobile event search with magnitudes and depths">

</details>

Search by place in Explore or Live and by coordinates or cell ID in Forecast or Backtest. Search filters the list. Select a result to center the globe. Use the year selector for a specific year, the play button to advance through years, and the orbit button for automatic rotation.

## Architecture

```mermaid
flowchart LR
    subgraph Offline["Local Python workflow"]
        A["USGS catalog CSVs"] --> C["Feature engineering"]
        B["PB2002 plate geometry"] --> C
        C --> D["V3 training and backtesting"]
        D --> E["Saved estimator in models/"]
        D --> F["Annual probability layers and scores"]
        A --> G["Event timeline"]
        B --> H["Plate overlays"]
        F --> I["Verified assets in public/data/"]
        G --> I
        H --> I
    end
    subgraph Browser["Browser dashboard"]
        J["app.js · filters, timeline and details"] --> K["globe.js · Three.js and Canvas"]
        L["live.js · feed updates"] --> J
        M["Local Earth and cloud textures"] --> K
    end
    I --> J
    N["USGS daily GeoJSON feed"] --> L
```

The browser loads the manifest, grid and summary files first, then fetches the selected year and optional map layers on demand. The trained estimator stays outside the public directory. See [DATA.md](DATA.md) for the asset schema, units, checksums and refresh procedure.

## Forecasting workflow

```mermaid
flowchart TD
    A["Assign events to 16,200 cells"] --> B["Build each January snapshot from previous years"]
    B --> C["15 seismic features and 5 distances to plate boundaries"]
    C --> D["Train gradient boosting on earlier years"]
    D --> E["Score the next two years with annual input updates"]
    E --> F["Rank cells and select 810 per year"]
    F --> G["Compare with observed events and both controls"]
    G --> H{"Another evaluation block?"}
    H -->|Yes| I["Expand the training window by two years"]
    I --> D
    H -->|No| J["Refit V3 using all completed label years"]
    J --> K["Export forecasts and verify historical results"]
```

The first ten years provide historical context. The first evaluation fits on 2000–2013 and scores 2014–2015. The last fits through 2023 and scores 2024–2025. The bundled production estimator uses labels through 2025.

## Project checklist

The [V1 notebook](Earthquakes.ipynb) reproduces the original experiment. [V2](Earthquakes_V2.ipynb) and [V3](Earthquakes_V3.ipynb) extend it.

- [x] **Collect observations.** The 1990–2025 research catalog contains 17,693 M5.5+ events. The dashboard also includes smaller events and a partial 2026 snapshot.
- [x] **Build the grid.** Count events by year across 180 longitude columns and 90 latitude rows using pandas and NumPy.
- [x] **Build historical features.** Use the prior annual average, previous year and preceding five years, with neighbourhood averages at 250 and 700 km.
- [x] **Define the target.** Mark a cell positive if at least one M5.5+ earthquake occurs there during the target year.
- [x] **Train the original model.** Fit scikit-learn's HistGradientBoostingClassifier for 90 iterations on 2000–2014.
- [x] **Evaluate chronologically.** Validate on 2015–2017 and measure ROC-AUC and top-5% coverage on 2018–2025.
- [x] **Compare against history.** Estimate each cell's probability from the fraction of earlier years with a qualifying earthquake.
- [x] **Visualize the results.** Render probability cells, yearly observations, playback and rotation with Three.js and Canvas.

## Model results

### Original evaluation, 2018–2025

| Method | ROC-AUC | Affected cell-years captured | Top-5% coverage |
| --- | ---: | ---: | ---: |
| Historical frequency | 0.9467 | 1,711 of 2,114 | 80.94% |
| V1 boosting | 0.9708 | 1,670 of 2,114 | 79.00% |

V1 ranked cells better overall by ROC-AUC, but the historical baseline captured 41 more affected cell-years at the fixed cutoff of 810 cells per year.

### Walk-forward evaluation, 2014–2025

Each model selects the same number of cells each year. The 2014–2025 evaluation contained 3,125 affected cell-years. Multiple qualifying earthquakes in one cell during one year count as one hit.

| Model | Hits | Recall at top 5% | Precision at top 5% | ROC-AUC | Brier score ↓ |
| --- | ---: | ---: | ---: | ---: | ---: |
| Historical frequency | 2,527 | 80.86% | 26.00% | 0.9465 | 0.010779 |
| V2, retrained | 2,543 | 81.38% | 26.16% | 0.9745 | 0.010656 |
| V3, with geology | 2,554 | 81.73% | 26.28% | 0.9751 | 0.010643 |

**How to read the result.** V3 captured 81.73% of affected cell-years. Of all cells it selected, 26.28% experienced a qualifying earthquake. The grid cells vary in area with latitude, so the top 5% of cells cover about 6.68% of Earth's surface for V3.

The 11 additional hits over V2 disappear when the 2020–2021 block is removed. These retrospective results use a revised catalog and overlapping training periods. The gain may not persist on future data.

## Python setup

Only needed to run the notebooks or regenerate the data. On Windows, install [uv](https://docs.astral.sh/uv/) and run the following from the repository root in PowerShell.

```powershell
.\setup.ps1
.\lab.cmd
```

The setup script installs Python 3.12.15 and the pinned packages under `venv`. The launchers open JupyterLab with the corresponding notebook. Run cells in order.

| Notebook | Windows launcher | Experiment |
| --- | --- | --- |
| [V1](Earthquakes.ipynb) | `.\lab.cmd` | Comparing historical frequency, logistic regression and boosting |
| [V2](Earthquakes_V2.ipynb) | `.\lab-v2.cmd` | Adding smaller events, depth and recent activity |
| [V3](Earthquakes_V3.ipynb) | `.\lab-v3.cmd` | Adding geology and evaluating six consecutive two-year blocks |

The pinned Python environment targets Windows and includes `pywinpty`. The frontend can run independently of that environment.

## Regenerating and verifying data

With the Windows environment installed, run the following commands from the project root.

```powershell
.\venv\Scripts\python.exe pipeline.py
.\venv\Scripts\python.exe verify_data.py
```

The default build reproduces the bundled snapshot. To advance it, pass `--until YYYY-MM-DD` to `pipeline.py`. The cutoff is exclusive in UTC. Annual updates may require an internet connection. Rebuild the frontend after updating data. Only load model files from trusted sources.

## Building and testing the dashboard

```sh
npm run build
npm run preview
```

### Publishing to GitHub Pages

The [public dashboard](https://arpbiswas04-coder.github.io/Earthquake-Prediction/) uses relative asset paths. GitHub Pages serves the root of the `gh-pages` branch. The source stays on `main`. A push to `main` alone does not update the demo.

To publish from Windows, review your working tree, run `npm ci`, then run `.\publish-pages.ps1` with write access to the `origin` remote. The script builds the current local files and pushes only the static site to `gh-pages`. For a fork, choose **Settings → Pages → Deploy from a branch → gh-pages → / (root)** after the first publish.

### Testing in Chrome

With the preview server running, open a second PowerShell window. The smoke test uses locally installed Google Chrome and writes screenshots under the ignored `venv/` directory.

```powershell
New-Item -ItemType Directory -Force venv | Out-Null
node check.mjs http://127.0.0.1:4173/
$env:TEST_LIVE = '1'
node check.mjs http://127.0.0.1:4173/
```

Use the actual preview URL if Vite chose another port. The second run also exercises the external feed and simulates a failed refresh.

## Repository guide

| Path | Contents |
| --- | --- |
| `index.html`, `style.css`, `app.js` | Dashboard layout, controls and state |
| `globe.js`, `live.js` | Globe rendering and USGS feed handling |
| `data/` | Input earthquake catalogs and PB2002 map files |
| `models/` | Fitted V3 estimator |
| `public/data/`, `public/maps/` | Browser-ready datasets, compressed copies and textures |
| `pipeline.py`, `verify_data.py` | Training, export and independent verification |
| `requirements.txt`, `package-lock.json` | Python and frontend dependency versions |

Local environments, installed Node packages, notebook checkpoints and build output are excluded from Git.

## Data and imagery credits

- [USGS Earthquake Catalog](https://earthquake.usgs.gov/fdsnws/event/1/) and [USGS GeoJSON feeds](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php) for historical and recent reports.
- [PB2002 tectonic plates](https://github.com/fraxen/tectonicplates) by Peter Bird, with GIS conversion by Hugo Ahlenius, Nordpil. The collection is available under [ODC Attribution 1.0](https://opendatacommons.org/licenses/by/1-0/). This project derives boundary distances and simplified segment properties.
- [Blue Marble texture via three-globe](https://github.com/vasturiano/three-globe/tree/master/example/img) and [cloud texture via Three.js](https://github.com/mrdoob/three.js/tree/dev/examples/textures/planets).
