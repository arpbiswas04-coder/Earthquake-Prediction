"""Check the public files independently of the training code."""
import gzip
import hashlib
import json
from pathlib import Path

root = Path(__file__).resolve().parent / "public/data"
def read(key):
    raw = (root/key).read_bytes()
    assert gzip.decompress((root/(key+".gz")).read_bytes()) == raw
    if key != "manifest.json":
        assert hashlib.sha256(raw).hexdigest() == manifest["assets"][key]["sha256"]
    return json.loads(raw)

def check_layer(layer):
    p,ids = layer["probability"],layer["top5"]
    assert len(p)==16200 and all(0<=x<=1 for x in p)
    assert len(set(ids))==len(ids)==810 and min(ids)>=0 and max(ids)<16200
    assert [p[i] for i in ids]==sorted(p,reverse=True)[:810]

manifest = read("manifest.json")
assert all(len(v)==16200 for v in read("grid.json").values())
for key in ["boundaries.geojson","segments.geojson"]:
    assert read(key)["features"]
for info in manifest["forecast"]:
    check_layer(read(f"forecast/{info['year']}.json"))
seen = set()
metrics = {a["year"]:a for a in read("metrics.json")["annual"]}
for summary in read("timeline.json"):
    year = summary["year"]
    counts = [0]*16200
    events = read(f"events/{year}.json")["rows"]
    assert len(events)==summary["m5"]
    for event,time,lat,lon,depth,mag,place,cell in events:
        assert event not in seen and int(time[:4])==year
        seen.add(event)
        assert cell==min(89,int((lat+90)//2))*180+int((lon+180)//2)%180
        counts[cell]+=int(mag>=5.5)
    assert sum(counts)==summary["m55"]
    if year in metrics:
        layers = read(f"backtest/{year}.json")
        assert layers["observedCounts"]==counts
        for name in ["Historical","V2","V3"]:
            check_layer(layers[name])
            assert sum(counts[i]>0 for i in layers[name]["top5"])==metrics[year][name]["hits"]
assert len(seen)==manifest["events"]
print(len(seen),"unique events verified.",sum(v["gzipBytes"] for v in manifest["assets"].values()),"compressed bytes")

