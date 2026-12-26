const url = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson'

export function parseFeed(feed) {
  const generated = feed.metadata?.generated
  if (!Number.isFinite(generated) || !Array.isArray(feed.features)) throw Error('Invalid USGS feed')
  const events = new Map()
  for (const {id, properties: p, geometry} of feed.features) {
    if (!id || p?.type !== 'earthquake' || p.status === 'deleted') continue
    const [lon, lat, depth] = geometry?.coordinates ?? []
    if (![lon, lat, depth, p.mag, p.time].every(Number.isFinite) ||
        Math.abs(lat)>90 || Math.abs(lon)>180) continue
    const cell = Math.min(89, Math.floor((lat+90)/2))*180 + Math.floor((lon+180)/2)%180
    const previous = events.get(id)
    if (!previous || p.updated > previous.updated) {
      events.set(id, {updated:p.updated, row:[id,new Date(p.time).toISOString(),lat,lon,
        depth,p.mag,p.place || 'Unnamed region',cell]})
    }
  }
  return {generated,rows:Array.from(events.values(), e=>e.row)}
}

export function watchFeed(update) {
  let current, controller, interval, closed=false
  async function refresh() {
    if (closed || controller || document.hidden) return
    controller = new AbortController()
    const timeout = setTimeout(()=>controller.abort(),15000)
    try {
      const response = await fetch(url,{cache:'no-store',signal:controller.signal})
      if (!response.ok) throw Error('USGS unavailable')
      const next = parseFeed(await response.json())
      if (!current || next.generated >= current.generated) current = next
    } catch {
      if (!closed) update(current,true)
      return
    } finally {
      clearTimeout(timeout)
      controller=null
    }
    if (!closed) update(current,false)
  }
  interval=setInterval(refresh,60000)
  document.addEventListener('visibilitychange',refresh)
  window.addEventListener('online',refresh)
  refresh()
  return {refresh,stop(){
    closed=true
    clearInterval(interval)
    controller?.abort()
    document.removeEventListener('visibilitychange',refresh)
    window.removeEventListener('online',refresh)
  }}
}
