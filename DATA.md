# V3 static data

Run from the project directory with the existing environment. The notebooks are independent. No notebook execution or Python server is needed to display the outputs.

```powershell
.\venv\Scripts\python.exe pipeline.py
.\venv\Scripts\python.exe verify_data.py
```

The default reproduces the December 26, 2026 UTC snapshot, excluding that date. To advance the cutoff, pass --until YYYY-MM-DD to pipeline.py and rerun verification. Use 2027-01-01 after 2026 closes to include all 2026 labels and replace the provisional layer. Missing annual snapshots from 2026 onward are fetched from USGS and cached under data/events-{exclusiveEnd}.csv. Earlier catalogs and plate geometry stay frozen. Keep the original data directory. Normal Python execution is required since checks use assertions.

## Browser contract (schema 1)

Vite copies public/ into the build. Read ./data/manifest.json relative to the dashboard URL and load listed assets from ./data/. It records dates, sources, checksums and byte sizes. Cache by asset hash and revalidate the manifest. Deploy the verified directory as a unit. Serve plain JSON or configure gzip negotiation with Content-Encoding gzip and Vary Accept-Encoding. Browser fetch transparently decodes negotiated gzip.

1. Load grid.json and the selected forecast/{year}.json. Cell IDs are array indices 0–16199, ordered west to east then south to north. Centers are lon and lat in degrees with bounds ±1°. The five *_km arrays hold approximate distances to the nearest mapped boundary vertices.
2. probability[i] is a fraction for one or more M5.5+ events in that cell during the indicated calendar year. top5 lists 810 cell IDs in descending score order. Use these IDs to preserve ties. A reconstructed layer uses a full preceding year but was generated retrospectively. A provisional layer uses an incomplete final input year and the previous fitted model. Show inputsBefore (exclusive UTC) and status prominently. Neither is a live warning or a validated rolling 12-month forecast.
3. Load timeline.json for year summaries. m5 includes m55. Load events/{year}.json on demand. Each rows entry follows columns in order: USGS ID, UTC ISO time, latitude, longitude, depth in km, magnitude, nullable place and cell ID. Use text rendering for place names. Filter mag >= 5.5 for the target. Treat partial years separately.
4. Use boundaries.geojson for overview lines. Load segments.geojson for classified detail. Coordinates are longitude then latitude. kind codes SUB, CCB/OCB, CTF/OTF and CRB/OSR correspond to subduction, convergence, transform and rift/spreading. Credit Peter Bird and Hugo Ahlenius / Nordpil, [PB2002 conversion](https://github.com/fraxen/tectonicplates), [ODC Attribution 1.0](https://opendatacommons.org/licenses/by/1-0/). Earthquakes from the [USGS catalog](https://earthquake.usgs.gov/fdsnws/event/1/).
5. Load metrics.json for annual comparisons and pooled 2014–2025 results. For replay, backtest/{year}.json contains Historical, V2 and V3 layers with probability and top5, plus observedCounts per cell. Weights refit every two years and features update each January. Hits count affected cells selected. Recall divides hits by affected cells, precision by 810. Surface is the fraction of Earth selected. AP measures average precision, AUC measures ranking, and lower Brier scores indicate smaller probability errors. V3's gain over V2 disappears without 2020–2021. Avoid describing recall as prediction accuracy.

The fitted estimator stays outside public/ in models/. Only load locally trusted joblib artifacts. Publish no Python environment, raw inputs or model files.
