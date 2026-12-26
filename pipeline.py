"""Build V3 static data from the frozen research catalog plus annual USGS updates."""
import argparse
import datetime as dt
import gzip
import os
from pathlib import Path
import tempfile
import urllib.request

os.environ.setdefault("OMP_NUM_THREADS", "4")
import joblib
import numpy as np
import pandas as pd
from scipy.spatial import cKDTree
from scipy.sparse import csr_matrix
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import roc_auc_score, average_precision_score, brier_score_loss

os.chdir(Path(__file__).resolve().parent)
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--until", type=dt.date.fromisoformat, default=dt.date(2026,12,26),
                    help="Exclusive UTC cutoff. Missing annual snapshots are downloaded.")
until = parser.parse_args().until
if not dt.date(2026,1,1) <= until <= dt.datetime.now(dt.timezone.utc).date():
    parser.error("Use a UTC cutoff from 2026-01-01 through today")
current = until.year
partial = until > dt.date(current,1,1)
api = "https://earthquake.usgs.gov/fdsnws/event/1/query"
sources = {}

def read_events(path, start, stop):
    if not path.exists() and start.year >= 2026:
        url = (f"{api}?format=csv&starttime={start}&endtime={stop}"
               "&minmagnitude=5&eventtype=earthquake&orderby=time-asc")
        with urllib.request.urlopen(url,timeout=90) as response:
            raw = response.read()
        if not raw.startswith(b"time,latitude,longitude,"):
            raise ValueError(f"Unexpected catalog for {start}")
        path.write_bytes(raw)
    sources[path.name] = hashlib.sha256(path.read_bytes()).hexdigest()
    frame = pd.read_csv(path)
    times = pd.to_datetime(frame.time,utc=True,format="ISO8601")
    frame["year"] = times.dt.year
    return frame[(times>=pd.Timestamp(start,tz="UTC")) & (times<pd.Timestamp(stop,tz="UTC"))]

import hashlib
frames = []
for t in range(1990,2026,10):
    for prefix in ("","small-"):
        frames.append(read_events(Path(f"data/{prefix}{t}.csv"),dt.date(t,1,1),
                                  dt.date(min(t+10,2026),1,1)))
for t in range(2026,current+int(partial)):
    end = min(until,dt.date(t+1,1,1))
    frames.append(read_events(Path(f"data/events-{end}.csv"),dt.date(t,1,1),end))
events = pd.concat(frames,ignore_index=True).sort_values("time")
assert events.id.is_unique and events.type.eq("earthquake").all()
assert events.latitude.between(-90,90).all() and events.longitude.between(-180,180).all()
assert events.mag.ge(5).all() and events.depth.notna().all()
assert set(events.year)==set(range(1990,current+int(partial)))
q = events[events.mag>=5.5]
s = events[events.mag<5.5]
# V3 feature definitions
lon, lat = np.meshgrid(np.arange(-179,180,2), np.arange(-89,90,2))
lon, lat = lon.ravel(), lat.ravel()
n = len(lat)
row = np.minimum(89, ((q.latitude+90)//2).astype(int))
col = ((q.longitude+180)//2).astype(int) % 180
counts = np.zeros((current-1990+int(partial),n))
np.add.at(counts, (q.year-1990, row*180+col), 1)
assert counts.sum() == len(q)
area = np.cos(np.radians(lat))  # proportional to spherical cell area
print(f'{n:,} cells, {(counts>0).mean():.2%} of cell-years positive')
def grid(df, values, op=np.add, fill=0):
    i = np.minimum(89, ((df.latitude+90)//2).astype(int))
    j = ((df.longitude+180)//2).astype(int)%180
    out = np.full_like(counts,fill)
    op.at(out,(df.year-1990,i*180+j),values)
    return out

minor = grid(s,1)
assert minor.sum()==len(s) and np.array_equal(grid(q,1), counts)
peak = grid(q,q.mag,np.maximum)
deep = grid(q,q.depth>=70)
dates = pd.to_datetime(q.time,utc=True,format='ISO8601')
last = grid(q,(dates-pd.Timestamp('1990-01-01',tz='UTC')).dt.days,np.maximum,-1)
x, y = np.radians([lon,lat])
xyz = np.column_stack([np.cos(y)*np.cos(x), np.cos(y)*np.sin(x), np.sin(y)])
tree = cKDTree(xyz)
def neighbourhood(km):
    groups = tree.query_ball_tree(tree, 2*np.sin(km/(2*6371)))
    sizes = np.array(list(map(len,groups)))
    return csr_matrix((np.repeat(1/sizes,sizes), np.concatenate(groups),
                       np.r_[0,sizes.cumsum()]), shape=(n,n))

means = {r: neighbourhood(r) for r in (250,700)}

def snapshot(t):
    k = t-1990
    big, little = counts[:k], minor[:k]
    active = (big>0).mean(0)
    recent = last[:k].max(0)
    today = (pd.Timestamp(t,1,1)-pd.Timestamp(1990,1,1)).days
    f = pd.DataFrame(dict(history=active, small=little.mean(0),
        small_active=(little>0).mean(0), large=big.mean(0),
        peak_mag=peak[:k].max(0), deep_rate=deep[:k].mean(0),
        days_since=np.where(recent<0,np.nan,today-recent),
        previous=big[-1], small_previous=little[-1],
        five=big[-5:].mean(0), acceleration=little[-5:].mean(0)-little[:-5].mean(0)))
    for radius,w in means.items():
        f[f'active_{radius}'] = w @ active
        f[f'small_{radius}'] = w @ f.small.values
    return f


import json, hashlib
def plate_file(name, digest):
    path = Path('data') / f'PB2002_{name}.json'
    raw = path.read_bytes()
    assert hashlib.sha256(raw).hexdigest() == digest
    return json.loads(raw)['features']

steps = plate_file('steps','528fdeb1d57eb3d4c6e730951eabc6fd7da9dbc5fc7038b9f19100c52b986c9a'.replace(' ',''))
lines = plate_file('boundaries','42b3e0876a7e40f133e958ba7ab85f8851b5c693a046fbc3b138e7751863d92a')
classes = {'subduction':['SUB'], 'convergence':['CCB','OCB'],
           'transform':['CTF','OTF'], 'spreading_rift':['OSR','CRB']}
assert {s['properties']['STEPCLASS'] for s in steps} == set(sum(classes.values(),[]))

def distance(types):
    vertices = np.concatenate([s['geometry']['coordinates'] for s in steps
                               if s['properties']['STEPCLASS'] in types])
    a,b = np.radians(vertices.T)
    points = np.column_stack([np.cos(b)*np.cos(a),np.cos(b)*np.sin(a),np.sin(b)])
    chord = cKDTree(points).query(xyz)[0]
    return 12742*np.arcsin(chord/2)

geo = pd.DataFrame({name+'_km':distance(types) for name,types in classes.items()})
geo['boundary_km'] = geo.min(axis=1)
assert geo.shape==(n,5) and np.isfinite(geo.values).all()


def features(t):
    return pd.concat([snapshot(t),geo],axis=1)

def fit(x,y):
    return HistGradientBoostingClassifier(max_iter=100,learning_rate=.06,
        max_leaf_nodes=9,min_samples_leaf=100,early_stopping=False,
        random_state=42).fit(x,y)

X = pd.concat([features(t) for t in range(2000,current)],ignore_index=True)
Y = (counts[10:current-1990]>0).ravel()
assert X.shape==(len(Y),20)
model = fit(X,Y)
print("Fitted through",current-1,flush=True)
root = Path("public/data")
root.mkdir(parents=True,exist_ok=True)
assets = {}
stage = tempfile.TemporaryDirectory(dir=root)
dest = Path(stage.name)

def emit(key,obj):
    raw = json.dumps(obj,ensure_ascii=False,allow_nan=False,separators=(",",":")).encode()
    path = dest/key
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_bytes(raw)
    packed = gzip.compress(raw,compresslevel=6,mtime=0)
    Path(str(path)+".gz").write_bytes(packed)
    assert json.loads(gzip.decompress(packed)) == json.loads(raw)
    assets[key] = dict(bytes=len(raw),gzipBytes=len(packed),sha256=hashlib.sha256(raw).hexdigest())

def rank(p,rng):
    assert p.shape==(n,) and np.isfinite(p).all() and p.min()>=0 and p.max()<=1
    return np.lexsort((rng.random(n),-p))[:810]

def layer(p,ids):
    return dict(probability=p.round(9).tolist(),top5=ids.tolist())

forecast = []
for t in range(current,current+1+int(partial)):
    p = model.predict_proba(features(t))[:,1]
    ids = rank(p,np.random.default_rng(42))
    meta = dict(year=t,trainingThrough=current-1,
                status="provisional" if t>current else "reconstructed",
                inputsBefore=str(until if t>current else dt.date(t,1,1)))
    forecast.append(meta)
    emit(f"forecast/{t}.json",dict(**meta,**layer(p,ids)))

emit("grid.json",dict(lat=lat.tolist(),lon=lon.tolist(),**geo.round(2).to_dict("list")))
emit("boundaries.geojson",dict(type="FeatureCollection",features=lines))
# Keep the original classified polylines, omitting unrelated attributes.
for step in steps:
    props = step["properties"]
    step["properties"] = dict(kind=props["STEPCLASS"],plates=props["PLATEBOUND"])
emit("segments.geojson",dict(type="FeatureCollection",features=steps))

events["cell"] = np.minimum(89,((events.latitude+90)//2).astype(int))*180+((events.longitude+180)//2).astype(int)%180
columns = ["id","time","latitude","longitude","depth","mag","place","cell"]
timeline = []
for t,group in events.groupby("year"):
    records = json.loads(group[columns].to_json(orient="values"))
    emit(f"events/{t}.json",dict(year=t,columns=columns,rows=records))
    actual = counts[t-1990].astype(int)
    assert np.array_equal(np.bincount(group.loc[group.mag>=5.5,"cell"],minlength=n),actual)
    timeline.append(dict(year=t,partial=t==current,m5=len(group),m55=int(actual.sum()),
        maxMag=float(group.mag.max()),affected=int((actual>0).sum())))
emit("timeline.json",timeline)

def metrics(y,p,ids):
    hits = int(y[ids].sum())
    return dict(hits=hits,recall=hits/int(y.sum()),precision=hits/len(ids),
                surface=float(area[ids].sum()/area.sum()),brier=brier_score_loss(y,p),
                ap=average_precision_score(y,p),auc=roc_auc_score(y,p))

names = ["Historical","V2","V3"]
rng = {name:np.random.default_rng(42) for name in names}
scores = {name:[] for name in names}
annual = []
for start in range(2014,current,2):
    cut = (start-2000)*n
    models = {name:fit(X.iloc[:cut,:width],Y[:cut]) for name,width in zip(names[1:],(15,20))}
    for t in range(start,min(current,start+2)):
        offset = (t-2000)*n
        x,y = X.iloc[offset:offset+n],Y[offset:offset+n]
        row = dict(year=t,trainedThrough=start-1,affected=int(y.sum()))
        output = dict(year=t,observedCounts=counts[t-1990].astype(int).tolist())
        for name in names:
            p = x.history.values if name=="Historical" else models[name].predict_proba(x.iloc[:,:models[name].n_features_in_])[:,1]
            ids = rank(p,rng[name])
            row[name] = metrics(y,p,ids)
            output[name] = layer(p,ids)
            scores[name].append(p)
        annual.append(row)
        emit(f"backtest/{t}.json",output)
    print("Scored block",start,flush=True)

reference = {}
truth = (counts[24:36]>0).ravel()
for name,expected in zip(names,[2527,2543,2554]):
    p = np.concatenate(scores[name][:12])
    hits = sum(r[name]["hits"] for r in annual[:12])
    assert hits==expected and truth.sum()==3125,(name,hits)
    reference[name] = dict(hits=hits,recall=hits/3125,precision=hits/(12*810),
        brier=brier_score_loss(truth,p),ap=average_precision_score(truth,p),auc=roc_auc_score(truth,p))
emit("metrics.json",dict(annual=annual,reference2014to2025=reference))
manifest = dict(schema=1,model="V3",target="At least one M5.5+ earthquake per cell per calendar year",
    cutoffExclusive=str(until),events=len(events),years=[1990,timeline[-1]["year"]],
    grid=dict(rows=90,columns=180,degrees=2),forecast=forecast,backtest=[2014,current-1],
    sources=dict(events=api,plates="https://github.com/fraxen/tectonicplates",
        credit="Peter Bird, Hugo Ahlenius / Nordpil, ODC Attribution 1.0",
        license="https://opendatacommons.org/licenses/by/1-0/"),
    inputHashes=sources,assets=assets)
emit("manifest.json",manifest)
Path("models").mkdir(exist_ok=True)
artifact = Path(f"models/v3-through-{current-1}.joblib")
joblib.dump(model,artifact,compress=3)
assert np.array_equal(joblib.load(artifact).predict_proba(features(current)),model.predict_proba(features(current)))
for key in assets:
    (root/key).parent.mkdir(exist_ok=True)
    for suffix in ("",".gz"):
        (dest/(key+suffix)).replace(root/(key+suffix))
stage.cleanup()
print("Published",len(assets),"datasets,",len(events),"events",reference)

