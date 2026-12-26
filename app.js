import '@fontsource-variable/inter'
import './style.css'
import {globe} from './globe'
import {watchFeed} from './live'
import {Search} from 'lucide'
import {createIcons,Earth,Radar,ChartNoAxesCombined,Info,Plus,Minus,RotateCcw,Orbit,Play,Pause,SlidersHorizontal,Activity,Layers,MapPin,ChevronRight,ArrowDownWideNarrow,Clock,Target,Focus,CalendarDays,X,Maximize} from 'lucide'
const icons={Earth,Radar,ChartNoAxesCombined,Info,Plus,Minus,RotateCcw,Orbit,Play,Pause,SlidersHorizontal,Activity,Layers,MapPin,ChevronRight,ArrowDownWideNarrow,Clock,Target,Focus,CalendarDays,X,Maximize}
const $=s=>document.querySelector(s), icon=name=>`<i data-lucide="${name}"></i>`
const paint=()=>createIcons({icons:{...icons,Search}})
const pct=p=>(p*100).toFixed(2)+'%'
const coord=i=>Math.abs(grid.lat[i])+'°'+(grid.lat[i]<0?'S':'N')+'  '+Math.abs(grid.lon[i])+'°'+(grid.lon[i]<0?'W':'E')
const escape=s=>String(s??'Unnamed region').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const date=t=>new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})+' · '+t.slice(11,16)+' UTC'
const palette=['#f9d56a','#ff924d','#ff585d','#ea7dfb']
const color=m=>palette[Number(m>=6)+Number(m>=7)+Number(m>=8)]
const cache=new Map()
function get(key){
 if(!cache.has(key))cache.set(key,fetch('./data/'+key).then(r=>{if(!r.ok)throw Error(key);return r.json()}))
 return cache.get(key)
}
function fail(e){console.error(e);$('#error').hidden=false;$('#error').textContent='Could not display Quakes. Check WebGL and the local data files, then reload.'}
window.onunhandledrejection=e=>fail(e.reason)
window.onerror=(_,s,l,c,e)=>fail(e)
const stars=document.createElement('canvas')
$('#space').append(stars)
function sky(){
 const w=stars.width=innerWidth,h=stars.height=innerHeight,c=stars.getContext('2d')
 for(let i=0;i<w*h/660;i++){
   const s=Math.random()**5*1.4+.45
   c.fillStyle='rgba(193,220,255,'+(Math.random()*.65+.1)+')'
   c.fillRect(Math.random()*w,Math.random()*h,s,s)
 }
}
sky();window.addEventListener('resize',sky)
let mode='Explore',year=2026,min=5.5,events=true,borders=false,heat=true,model='V3',spin=false,sort='Recent',timer,speed=1,version=0
let manifest,grid,timeline,metrics,rows=[],layer,back,years=[],playing=false
let watcher, feed, failed=false, hours=24, liveMin=2.5, selected
const live=()=>mode==='Live'
const magnitude=()=>live()?liveMin:min
const earth=globe($('#view'),select,hover)
const compact=matchMedia('(max-width: 960px), (max-height: 620px)')
const drawers=[
 {side:'left',button:$('#filters'),panel:$('#left'),name:'map settings'},
 {side:'right',button:$('#jump'),panel:$('#results'),name:'results'}
]
function setDrawer({side,button,panel,name},open){
 document.body.classList.toggle(side+'-open',open)
 panel.inert=!open
 button.setAttribute('aria-expanded',String(open))
 button.title=(open?'Hide ':'Show ')+name
 button.setAttribute('aria-label',button.title)
}
function closeDrawers(){
 drawers.forEach(d=>setDrawer(d,false))
}
function layout(){
 drawers.forEach(d=>setDrawer(d,!compact.matches))
}
for(const drawer of drawers){
 drawer.button.onclick=()=>{
   const open=drawer.panel.inert
   if(compact.matches){closeDrawers();select()}
   setDrawer(drawer,open)
   if(open&&drawer.side==='right'&&!compact.matches)$('#search').focus({preventScroll:true})
 }
}
layout()
compact.addEventListener('change',layout)
$('#shade').onclick=closeDrawers
function hover(p,e){
 const tip=$('#tip')
 tip.hidden=true
 if(!p||(!p.id&&!layer)||$('#detail').hidden===false)return
 tip.textContent=p.id?'M'+p.mag.toFixed(1)+' · '+p.place:coord(p.cell)+' · '+pct(layer.probability[p.cell])
 tip.style.left=Math.min(innerWidth-244,e.clientX+14)+'px'
 tip.style.top=e.clientY+14+'px';tip.hidden=false
}
function select(p){
 selected=p
 const box=$('#detail')
 if(!p){box.hidden=true;return}
 const i=p.cell,ev=rows.filter(r=>r.cell===i)
 const summary=ev.length?ev.length+' events · Max M'+Math.max(...ev.map(r=>r.mag)).toFixed(1):'No matching events'
 box.innerHTML=`<button id="dismiss" aria-label="Close details">${icon('x')}</button><label>${p.id?'EARTHQUAKE · '+p.time.slice(0,4):'GRID CELL '+i}</label>
 ${live()&&p.id?'<a target="_blank" rel="noopener" href="https://earthquake.usgs.gov/earthquakes/eventpage/'+encodeURIComponent(p.id)+'">USGS event ↗</a>':''}
 <h3>${p.id?'M'+p.mag.toFixed(1)+' · '+escape(p.place):coord(i)}</h3>
 ${p.id?'<p>'+date(p.time)+' · '+p.depth.toFixed(1)+' km deep</p><p>'+p.lat.toFixed(3)+'°, '+p.lon.toFixed(3)+'°</p>':''}
 ${layer?'<p>Annual M5.5+ probability <b>'+pct(layer.probability[i])+'</b></p>':''}
 ${back?'<p>Observed M5.5+ events · '+back.observedCounts[i]+'</p>':!layer?'<p>'+summary+' in this cell</p>':''}
 <p>Nearest plate boundary · ${grid.boundary_km[i].toFixed(0)} km</p>
 <details><summary>Geological distances</summary>${['subduction','convergence','transform','spreading_rift'].map(k=>'<p>'+k.replace('_',' / ')+' · '+grid[k+'_km'][i].toFixed(0)+' km</p>').join('')}</details>`
 box.hidden=false;$('#dismiss').onclick=()=>select();paint()
}
function tool(id,name,title){return `<button id="${id}" title="${title}" aria-label="${title}">${icon(name)}</button>`}
$('#tools').innerHTML=tool('in','plus','Zoom in')+tool('out','minus','Zoom out')+tool('home','rotate-ccw','Reset view')+tool('spin','orbit','Auto-rotate')+tool('expand','maximize','Fullscreen')
$('#in').onclick=()=>earth.scale(1.25);$('#out').onclick=()=>earth.scale(.8)
$('#home').onclick=()=>{earth.reset();select()}
$('#spin').onclick=()=>{spin=!spin;earth.spin(spin);$('#spin').classList.toggle('on',spin)}
$('#expand').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
const toggle=(id,text,on,shape)=>`<button class="toggle" id="${id}" role="switch" aria-checked="${on}">${icon(shape)}${text}<em></em></button>`
function controls(){
 const explore=mode==='Explore'||live(),test=mode==='Backtest'
 $('#controls').innerHTML=`<h4>${icon('layers')}Map layers</h4>
 ${!explore?toggle('heat','Probability',heat,'radar'):''}
 ${mode!=='Forecast'?toggle('events',test?'Observed events':'Earthquakes',events,'activity'):''}
 ${toggle('borders','Plate boundaries',borders,'layers')}
 ${explore?`<div class="filter"><label>MIN. MAGNITUDE</label><div class="segments">${(live()?[-Infinity,2.5,4.5,5.5]:[5,5.5,6,7]).map(m=>`<button class="${magnitude()===m?'on':''}" data-min="${m}">${Number.isFinite(m)?m.toFixed(1)+'+':'All'}</button>`).join('')}</div></div>`:''}
 ${test?`<div class="filter"><label>MODEL</label><div class="segments">${['Historical','V2','V3'].map(m=>`<button data-model="${m}" class="${model===m?'on':''}">${m}</button>`).join('')}</div></div>`:''}`
 for(const key of ['heat','events','borders']){
  const btn=$('#'+key)
  if(btn)btn.onclick=()=>{if(key==='heat')heat=!heat;if(key==='events')events=!events;if(key==='borders')borders=!borders;controls();render()}
 }
 document.querySelectorAll('[data-min]').forEach(b=>b.onclick=()=>{if(live())liveMin=+b.dataset.min;else min=+b.dataset.min;controls();render()})
 document.querySelectorAll('[data-model]').forEach(b=>b.onclick=()=>{model=b.dataset.model;controls();render()})
 $('#legend').innerHTML=explore?`<label>MAGNITUDE</label><div>${palette.map((c,i)=>`<span><u style="background:${c}"></u>${['5–6','6–7','7–8','8+'][i]}</span>`).join('')}</div>`:
 '<label>ANNUAL PROBABILITY · M5.5+</label><div class="gradient"></div><div><span>0.5%</span><span>5%</span><span>15%</span><span>30%</span><span>50%+</span></div>'
 if(live())$('#legend span').lastChild.textContent='<6'
 paint()
}
function timelineUI(){
 const explore=mode==='Explore',forecast=mode==='Forecast'
 $('#axis').dataset.title=forecast?'Select forecast year':explore?'Annual earthquakes · M5.0+':'Cells with M5.5+ earthquakes'
 years=forecast?manifest.forecast.map(f=>f.year):explore?timeline.map(t=>t.year):metrics.annual.map(a=>a.year)
 $('#axis').innerHTML=years.map((y,i)=>{
  const t=timeline.find(t=>t.year===y)
  const v=forecast?100:explore?t.m5/32:t.affected/4
  const title=forecast?String(y):y+' · '+(explore?t.m5+' events':t.affected+' affected cells')+(t.partial?' (partial year)':'')
  return `<button title="${title}" aria-label="${title}" data-y="${y}"><i style="height:${Math.min(100,v)}%"></i><span>${forecast||i===0||i===years.length-1||y%5===0&&y<=years.at(-1)-3?y:''}</span></button>`
 }).join('')
 $('#axis').classList.toggle('forecast',forecast)
 document.querySelectorAll('[data-y]').forEach(b=>b.onclick=()=>{stop();year=+b.dataset.y;render()})
 $('#play').disabled=$('#speed').disabled=forecast
}
function stop(){clearTimeout(timer);playing=false;$('#play').innerHTML=icon('play');paint()}
async function advance(){
 year=years[(years.indexOf(year)+1)%years.length]
 await render()
 if(playing&&year===years.at(-1))stop()
 if(playing)timer=setTimeout(advance,1800/speed)
}
$('#play').onclick=()=>{if(playing)return stop();playing=true;$('#play').innerHTML=icon('pause');paint();advance()}
$('#speed').onclick=()=>{speed=speed===4?1:speed*2;$('#speed').textContent=speed+'×'}
function change(next){
 $('#jump span').textContent=['Live','Explore'].includes(next)?'Events':'Rankings'
 if(compact.matches)closeDrawers()
 $('#search').value=''
 $('#search').placeholder=['Live','Explore'].includes(next)?'Search locations':'Search coordinates or cell ID'
 document.body.dataset.mode=next
 watcher?.stop()
 feed=null;failed=false
 stop();mode=next;year=next==='Explore'?manifest.years[1]:next==='Forecast'?manifest.forecast.at(-1).year:manifest.backtest[1]
 events=true;heat=true
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('selected',b.dataset.mode===next))
 document.body.classList.toggle('live',live())
 controls()
 if(live()){
   sort='Recent'
   $('#axis').className=''
   $('#axis').innerHTML=[1,6,24].map(h=>`<button data-hours="${h}">${h}h</button>`).join('')+
     '<small id="status" role="status"></small><button id="refresh">Refresh</button>'
   document.querySelectorAll('[data-hours]').forEach(b=>b.onclick=()=>{hours=+b.dataset.hours;render()})
   $('#refresh').onclick=()=>{ $('#status').textContent='Checking USGS…';watcher.refresh() }
   watcher=watchFeed((data,error)=>{feed=data;failed=error;render(true)})
 }else timelineUI()
 render()
}

$('#search').oninput=()=>list()
function list(){
 const ranked=mode!=='Explore'&&!live()
 if(ranked&&!layer)return
 const query=$('#search').value.trim().toLowerCase().replace(/[°\s]/g,'')
 const source=ranked?layer.top5.map(cell=>({cell,lat:grid.lat[cell],lon:grid.lon[cell]})):rows.slice().sort((a,b)=>sort==='Recent'?b.time.localeCompare(a.time):b.mag-a.mag)
 const items=source.filter(p=>!query||(ranked?coord(p.cell)+' cell '+p.cell:String(p.place)).toLowerCase().replace(/[°\s]/g,'').includes(query))
 $('#heading').innerHTML=`<h4>${ranked?'Top 5% of cells':'Earthquakes'} <small>${items.length}</small></h4>${ranked?'<small>Probability</small>':`<button id="sort" title="Sort by ${sort==='Recent'?'magnitude':'time'}">${sort==='Recent'?'Newest first':'Strongest'}${icon('arrow-down-wide-narrow')}</button>`}`
 if(!ranked)$('#sort').onclick=()=>{sort=sort==='Recent'?'Strongest':'Recent';list()}
 const el=$('#list')
 el.innerHTML=items.length?'':'<p class="empty">No matches. Try another search or adjust the filters.</p>';el.scrollTop=0
 let count=0
 function more(){
  const start=count
  el.insertAdjacentHTML('beforeend',items.slice(count,count+50).map((p,j)=>`<button class="row" data-index="${start+j}"><b style="--tone:${ranked?'#aecbff':color(p.mag)}">${ranked?pct(layer.probability[p.cell]):'M'+p.mag.toFixed(1)}</b><div><strong>${ranked?coord(p.cell):escape(p.place)}</strong><small>${ranked?'Cell '+p.cell+(back?' · '+back.observedCounts[p.cell]+' observed':''):date(p.time)+' · '+Math.round(p.depth)+' km deep'}</small></div></button>`).join(''))
  count+=50
 }
 more()
 el.onscroll=()=>{if(count<items.length&&el.scrollTop+el.clientHeight>=el.scrollHeight-140)more()}
 el.onclick=e=>{
  const b=e.target.closest('.row');if(!b)return
  const p=items[b.dataset.index];if(compact.matches)closeDrawers()
  if(spin)$('#spin').click()
  earth.center(p.lat,p.lon,p.id);select(p)
 }
 paint()
}
async function renderLive(refresh){
 const seq=++version
 const previous=refresh?selected:null
 const scroll=refresh?$('#list').scrollTop:0
 select();hover()
 layer=back=null
 const stale=failed||(feed&&Date.now()-feed.generated>300000)
 const state=stale?(feed?'Delayed':'Unavailable'):feed?'Live':'Connecting'
 $('#stamp').innerHTML='<label>USGS</label>'+state
 $('#stamp').classList.toggle('stale',!!stale)
 $('#status').textContent=feed?(stale?'Last feed · ':'Updated · ')+date(new Date(feed.generated).toISOString()):
   failed?'Connection failed · retrying':'Fetching earthquakes…'
 document.querySelectorAll('[data-hours]').forEach(b=>b.classList.toggle('on',+b.dataset.hours===hours))
 const cutoff=feed?.generated-hours*3600000
 rows=(feed?.rows??[]).filter(r=>r[5]>=liveMin&&Date.parse(r[1])>=cutoff)
   .map(([id,time,lat,lon,depth,mag,place,cell])=>({
     id,time,lat,lon,depth,mag,place,cell,color:color(mag),
     size:mag<2.5?1.6:mag<4.5?2.4:mag<5.5?3.2:mag<6?4:5
   }))
 earth.risk(null)
 earth.markers(events?rows.slice().sort((a,b)=>a.mag-b.mag):[])
 const peak=rows.length?'M'+Math.max(...rows.map(r=>r.mag)).toFixed(1):'—'
 $('#context').textContent=state+' · '+hours+'h · '+(events?(Number.isFinite(liveMin)?'M'+liveMin.toFixed(1)+'+':'All magnitudes'):'Events hidden')
 $('#summary').innerHTML=`<div class="eyebrow ${stale?'stale':''}"><i></i>USGS · ${state.toUpperCase()}</div>
   <h1>Recent quakes</h1><p>Past ${hours}h of feed · Checks every minute</p>
   <div class="stats"><div><b>${feed?rows.length:'—'}</b><small>Earthquakes</small></div>
   <div><b>${peak}</b><small>Strongest</small></div></div>`
 list()
 if(!rows.length)$('#list').innerHTML='<p class="empty">'+(feed?'No events match these filters.':failed?'USGS feed unavailable. Retrying automatically.':'Loading USGS feed…')+'</p>'
 $('#list').scrollTop=scroll
 if(previous)select(previous.id?rows.find(r=>r.id===previous.id):previous)
 const plates=borders?await get('boundaries.geojson'):null
 if(seq===version)earth.boundaries(plates)
}
async function render(refresh=false){
 if(live())return renderLive(refresh)
 const seq=++version,explore=mode==='Explore',test=mode==='Backtest'
 select();hover()
 $('#stamp').innerHTML='<label>'+(explore?'YEAR':test?'REPLAY':'FORECAST')+'</label>'+
   (explore||test?'<select aria-label="Select year">'+years.map(y=>`<option ${y===year?'selected':''}>${y}</option>`).join('')+'</select>':year)
 if(explore||test)$('#stamp select').onchange=e=>{stop();year=Number(e.target.value);render()}
 document.querySelectorAll('[data-y]').forEach(b=>b.classList.toggle('active',+b.dataset.y===year))
 const [data,prob,plates]=await Promise.all([
  mode==='Forecast'?null:get('events/'+year+'.json'),
  explore?null:get((test?'backtest':'forecast')+'/'+year+'.json'),
  borders?get('boundaries.geojson'):null])
 if(seq!==version)return
 back=test?prob:null;layer=test?back[model]:prob
 rows=(data?.rows??[]).filter(r=>r[5]>=(test?5.5:min)).map(([id,time,lat,lon,depth,mag,place,cell])=>({id,time,lat,lon,depth,mag,place,cell,color:color(mag),size:mag<5.5?1.35:mag<6?2:mag<7?3:mag<8?4.6:6}))
 earth.markers(events?rows.slice().sort((a,b)=>a.mag-b.mag):[])
 earth.risk(heat&&layer?layer.probability:null);earth.boundaries(plates)
 const t=timeline.find(t=>t.year===year),a=metrics.annual.find(a=>a.year===year)
 $('#context').textContent=explore
   ? (events?rows.length+' events · M'+min.toFixed(1)+'+':'Events hidden')+(t.partial?' · Partial year':'')
   : test?model+' · '+pct(a[model].recall)+' coverage':(prob.status==='provisional'?'Provisional':'Reconstructed')+' · M5.5+'
 const stats=explore?[[rows.length.toLocaleString('en-US'),'Earthquakes'],['M'+t.maxMag.toFixed(1),'Strongest']]:test?[[pct(a[model].recall),'Coverage'],[a[model].hits+'/'+a.affected,'Cells hit']]:[['16,200','Grid cells'],['M5.5+','Target']]
 $('#summary').innerHTML=`<div class="eyebrow"><i></i>${explore?'USGS CATALOG':test?'MODEL REPLAY · '+model:'V3 · '+prob.status.toUpperCase()}</div>
 <h1>${explore?'Global activity':test?'Model results':'Annual forecast'}</h1>
 <p>${explore?(t.partial?'Jan 1 – '+date(new Date(Date.parse(manifest.cutoffExclusive)-86400000).toISOString()).split(' ·')[0]+', '+year:'Jan 1 – Dec 31, '+year):test?'Share of affected cells captured in the top 5% in '+year+'.':'Chance of at least one M5.5+ earthquake per cell in '+year+'.'}</p>
 <div class="stats">${stats.map(([v,l])=>'<div><b>'+v+'</b><small>'+l+'</small></div>').join('')}</div>
 ${test?'<p>Precision '+pct(a[model].precision)+' · AUC '+a[model].auc.toFixed(3)+'</p>':explore?'':'<p>Data before '+prob.inputsBefore+'</p>'}`
 list()
}
$('#about').onclick=async()=>{
 $('#note').innerHTML=`<h2>About Quakes</h2><p>Drag the globe to rotate, scroll to zoom, or select a point or region for details. The timeline shows annual M5+ counts in Explore and affected cells in Backtest. Play advances one year at a time.</p>
 <p>Catalog snapshot through ${manifest.cutoffExclusive} (exclusive UTC). Forecasts estimate the chance of at least one M5.5+ event in a 2° cell during a calendar year. A provisional forecast uses incomplete inputs. Reconstructed forecasts were generated retrospectively. This is a research tool, not an earthquake alert service.</p>
 <h3>2014–2025 replay</h3><p>Coverage is the share of affected cells captured by the highest-ranked 5%. Precision is the share of selected cells that were affected.</p>
 ${Object.entries(metrics.reference2014to2025).map(([k,v])=>'<p>'+k+' · '+pct(v.recall)+' coverage · '+pct(v.precision)+' precision</p>').join('')}
 <p>The V3 gain over V2 disappears without 2020–21.</p>
 <h3>Plate boundaries</h3><div id="classes">Loading segment counts…</div>
 <p><a href="${manifest.sources.events.split('/query')[0]}">USGS</a> · <a href="${manifest.sources.plates}">PB2002, Peter Bird and Hugo Ahlenius / Nordpil</a> · <a href="${manifest.sources.license}">ODC Attribution 1.0</a></p>
 <p>Earth imagery via <a href="https://github.com/vasturiano/three-globe">three-globe</a> and <a href="https://threejs.org">Three.js</a>.</p>`
 $('dialog').showModal()
 const segments=await get('segments.geojson')
 $('#classes').textContent=Object.entries({'Subduction':['SUB'],'Convergence':['CCB','OCB'],'Transform':['CTF','OTF'],'Spreading and rift':['OSR','CRB']}).map(([name,c])=>name+' '+segments.features.filter(f=>c.includes(f.properties.kind)).length).join(' · ')
}
$('#close').onclick=()=>$('dialog').close()
document.onkeydown=e=>{if(e.key==='Escape'){select();if(compact.matches)closeDrawers()}}
async function init(){
 ;[manifest,timeline,grid,metrics]=await Promise.all(['manifest','timeline','grid','metrics'].map(k=>get(k+'.json')))
 $('#source').textContent='Data through '+new Date(Date.parse(manifest.cutoffExclusive)-86400000).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
 document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>change(b.dataset.mode))
 change('Explore')
}
init()



