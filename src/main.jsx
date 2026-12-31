import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import maplibregl from 'maplibre-gl';
import GameScene from './GameScene.jsx';
import { Crosshair, Layers3, MapPin, Navigation, RadioTower } from 'lucide-react';
import 'maplibre-gl/dist/maplibre-gl.css';
import './style.css';

const GAYA = { lng: 85.0002, lat: 24.7955 };
const AREA_COORDS = {
  Gaya: [85.0002, 24.7955],
  Kareemganj: [84.98825, 24.79534],
  'New Kareemganj': [84.99056, 24.79472],
  Aliganj: [84.98204, 24.79605]
};

function App() {
  const mapNode = useRef(null);
  const mapRef = useRef(null);
  const [status, setStatus] = useState('Loading city data');
  const [view, setView] = useState('3D');
  const [activeArea, setActiveArea] = useState('Gaya');
  const [mapReady, setMapReady] = useState(false);
  const [imagery, setImagery] = useState(false);
  const [osmLoaded, setOsmLoaded] = useState(false);
  const [loadingOsm, setLoadingOsm] = useState(false);
  const [osmCount, setOsmCount] = useState(0);
  const [mode, setMode] = useState('MAP');

  useEffect(() => {
    if (!mapNode.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapNode.current,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [GAYA.lng, GAYA.lat],
      zoom: 15.1,
      pitch: 62,
      bearing: -18,
      antialias: true,
      maxPitch: 85
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-left');

    map.on('load', () => {
      const style = map.getStyle();
      map.addSource('gaya-satellite-source', {
        type: 'raster',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
        tileSize: 256,
        attribution: 'Imagery © Esri, Maxar, Earthstar Geographics'
      });
      const firstSymbol = map.getStyle().layers?.find(layer => layer.type === 'symbol')?.id;
      map.addLayer({
        id: 'gaya-satellite-imagery',
        type: 'raster',
        source: 'gaya-satellite-source',
        layout: { visibility: 'none' },
        paint: { 'raster-opacity': 1, 'raster-fade-duration': 250 }
      }, firstSymbol);
      const sourceId = style.sources?.openmaptiles ? 'openmaptiles' : Object.keys(style.sources || {}).find(id => style.sources[id].type === 'vector');
      if (sourceId && !map.getLayer('gaya-3d-buildings')) {
        try {
          map.addLayer({
            id: 'gaya-3d-buildings',
            source: sourceId,
            'source-layer': 'building',
            type: 'fill-extrusion',
            minzoom: 13,
            filter: ['all', ['!=', ['get', 'hide_3d'], true]],
            paint: {
              'fill-extrusion-color': [
                'interpolate', ['linear'], ['coalesce', ['get', 'render_height'], ['get', 'height'], 8],
                0, '#9caaa9', 12, '#b5b8b2', 30, '#d2c6b2', 80, '#e0d2bb'
              ],
              'fill-extrusion-height': ['coalesce', ['get', 'render_height'], ['get', 'height'], 7],
              'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], ['get', 'min_height'], 0],
              'fill-extrusion-opacity': 0.88
            }
          });
        } catch (error) {
          console.warn('3D building layer unavailable in current tile style:', error);
        }
      }
      setStatus('Map loaded · building detail depends on available map data');
      setMapReady(true);
    });
    map.on('error', () => setStatus('Map service is responding; some tiles may still be loading'));
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  const loadOsmBuildings = async () => {
    const map = mapRef.current;
    if (!map || loadingOsm) return;
    setLoadingOsm(true);
    setStatus('Fetching OpenStreetMap building footprints…');
    const [lng, lat] = AREA_COORDS[activeArea];
    const radius = activeArea === 'Gaya' ? 1500 : 900;
    const query = '[out:json][timeout:35];way["building"](around:' + radius + ',' + lat + ',' + lng + ');out geom;';
    try {
      let response = null;
      for (const endpoint of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) {
        try { response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' }, body: 'data=' + encodeURIComponent(query), signal: AbortSignal.timeout(40000) }); if (response.ok) break; } catch (error) { response = null; }
      }
      if (!response || !response.ok) throw new Error('OpenStreetMap query service is temporarily unavailable.');
      const data = await response.json();
      const features = (data.elements || []).filter(el => el.type === 'way' && el.geometry && el.geometry.length >= 4 && el.geometry[0].lat === el.geometry[el.geometry.length - 1].lat && el.geometry[0].lon === el.geometry[el.geometry.length - 1].lon).map(el => {
        const tags = el.tags || {}; const levels = Number(tags['building:levels']); const height = Number.parseFloat(tags.height);
        const estimatedHeight = Number.isFinite(height) ? height : Number.isFinite(levels) && levels > 0 ? levels * 3.2 : 7;
        return { type: 'Feature', properties: { osm_id: el.id, building: tags.building || 'yes', height: estimatedHeight, levels: Number.isFinite(levels) ? levels : null, source: 'OpenStreetMap' }, geometry: { type: 'Polygon', coordinates: [el.geometry.map(p => [p.lon, p.lat])] } };
      });
      const geojson = { type: 'FeatureCollection', features };
      if (map.getSource('osm-local-buildings')) map.getSource('osm-local-buildings').setData(geojson);
      else {
        map.addSource('osm-local-buildings', { type: 'geojson', data: geojson });
        map.addLayer({ id: 'osm-local-buildings-3d', type: 'fill-extrusion', source: 'osm-local-buildings', paint: { 'fill-extrusion-color': '#c5b69c', 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 0.92 } });
        map.addLayer({ id: 'osm-local-buildings-outline', type: 'line', source: 'osm-local-buildings', paint: { 'line-color': '#ead7b8', 'line-width': 0.7, 'line-opacity': 0.8 } });
      }
      setOsmLoaded(true); setOsmCount(features.length);
      setStatus('Loaded ' + features.length.toLocaleString() + ' OSM building footprints · estimated heights where absent');
      if (features.length === 0) setStatus('No mapped building footprints returned for this search area.');
    } catch (error) { setStatus(error.message || 'Could not load OpenStreetMap buildings.'); }
    finally { setLoadingOsm(false); }
  };

  const flyTo = (area) => {
    setActiveArea(area);
    mapRef.current?.flyTo({ center: AREA_COORDS[area], zoom: area === 'Gaya' ? 14.8 : 17.0, pitch: 65, duration: 1600 });
  };

  const reset = () => {
    setActiveArea('Gaya');
    mapRef.current?.flyTo({ center: [GAYA.lng, GAYA.lat], zoom: 15.1, pitch: 62, bearing: -18, duration: 1400 });
  };

  const toggleImagery = () => {
    const next = !imagery;
    setImagery(next);
    const map = mapRef.current;
    if (map?.getLayer('gaya-satellite-imagery')) {
      map.setLayoutProperty('gaya-satellite-imagery', 'visibility', next ? 'visible' : 'none');
      const labels = map.getStyle().layers?.filter(layer => layer.type === 'symbol') || [];
      labels.forEach(layer => {
        if (map.getLayer(layer.id)) map.setLayoutProperty(layer.id, 'visibility', 'visible');
      });
    }
  };

  const [streetLng, streetLat] = AREA_COORDS[activeArea];
  const googleStreetView = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${streetLat},${streetLng}`;
  const mapillaryView = `https://www.mapillary.com/app/?lat=${streetLat}&lng=${streetLng}&z=17`;
  const kartaView = `https://kartaview.org/map/@${streetLat},${streetLng},17z`;

  const toggleView = () => {
    const next = view === '3D' ? 'Top' : '3D';
    setView(next);
    mapRef.current?.easeTo({ pitch: next === '3D' ? 62 : 0, duration: 900 });
  };

  return (
    <main className="app-shell">
      {mode === 'MAP' ? <div ref={mapNode} className="map-canvas" /> : <GameScene area={activeArea} />}
      <div className="map-vignette" />

      <header className="topbar">
        <a className="brand" href="#" aria-label="Gaya Open World home">
          <span className="brand-mark"><Layers3 size={19} /></span>
          <span><strong>GAYA</strong><small>OPEN WORLD</small></span>
        </a>
        <div className="top-status"><span className="live-dot" /> BROWSER DIGITAL TWIN <i /> EARLY ACCESS</div>
        <div className="top-actions"><button className="imagery-toggle" onClick={() => setMode(mode === "MAP" ? "WALK" : "MAP")}>{mode === "MAP" ? "ENTER WALK MODE" : "BACK TO MAP"}</button><button className={imagery ? "imagery-toggle active" : "imagery-toggle"} onClick={toggleImagery}><Layers3 size={14} /> {imagery ? "SATELLITE" : "STREET MAP"}</button><button className="icon-button" onClick={reset} title="Reset camera"><Crosshair size={18} /></button></div>
      </header>

      <aside className="side-panel">
        <div className="eyebrow">BIHAR, INDIA <span>•</span> 24.79° N / 85.00° E</div>
        <h1>Explore<br /><em>Gaya.</em></h1>
        <p className="intro">A living 3D map of the city. Built from real geographic data, with detail improving area by area.</p>
        <div className="panel-rule" />
        <div className="section-label">SELECT AREA</div>
        <div className="area-list">
          {['Gaya', 'Kareemganj', 'New Kareemganj', 'Aliganj'].map((area) => (
            <button key={area} className={activeArea === area ? 'area active' : 'area'} onClick={() => flyTo(area)}>
              <MapPin size={15} /><span>{area}</span><b>↗</b>
            </button>
          ))}
        </div>
        <div className="panel-rule" />
        <div className="section-label">LOCAL BUILDING DATA</div>
        <button className="load-data-button" onClick={loadOsmBuildings} disabled={loadingOsm}><Layers3 size={14} /> {loadingOsm ? "LOADING OPEN DATA…" : osmLoaded ? "REFRESH OSM BUILDINGS" : "LOAD REAL OSM BUILDING FOOTPRINTS"}</button>
        <div className="data-note">{osmLoaded ? `${osmCount.toLocaleString()} mapped footprints loaded for the selected area. Missing heights are illustrative estimates, not surveyed measurements.` : "Fetches mapped building outlines around the selected neighbourhood from OpenStreetMap. Coverage varies by street."}</div>
        <div className="section-label">PROJECT STATUS</div>
        <div className="status-line"><span className={mapReady ? 'status-indicator ready' : 'status-indicator'} />{status}</div>
        <div className="data-note">Building footprints are mapped geometry, not verified 3D house models. Satellite imagery is a visual reference; its capture date and resolution vary by tile.</div>
        <div className="section-label source-label">STREET-LEVEL INSPECTION · {activeArea.toUpperCase()}</div>
        <div className="street-links">
          <a href={googleStreetView} target="_blank" rel="noreferrer"><span>Google Street View</span><b>OPEN ↗</b></a>
          <a href={mapillaryView} target="_blank" rel="noreferrer"><span>Mapillary imagery</span><b>CHECK ↗</b></a>
          <a href={kartaView} target="_blank" rel="noreferrer"><span>KartaView imagery</span><b>CHECK ↗</b></a>
        </div>
        <div className="imagery-note">These open the selected area's external street-imagery viewers. Coverage is not guaranteed; an empty viewer means that provider has no imagery at that point.</div>
        <div className="section-label source-label">RESEARCH DATA</div>
        <div className="source-links"><a href="https://sites.research.google/open-buildings/" target="_blank" rel="noreferrer">Google Open Buildings ↗</a><a href="https://gmc.bihar.gov.in/Home/DownloadDocument/1" target="_blank" rel="noreferrer">Gaya Master Plan 2047 ↗</a><a href="https://gis.bihar.gov.in/DEPTS/IPRD.aspx" target="_blank" rel="noreferrer">Bihar GIS layers ↗</a></div>
        <div className="panel-footer"><RadioTower size={14} /> GEOGRAPHY FIRST · DETAIL NEXT</div>
      </aside>

      <div className="bottom-hud">
        <div className="location-chip"><Navigation size={14} /><span>{activeArea.toUpperCase()}</span></div>
        <div className="hud-center">3D CITY VIEW <span>—</span> {mapReady ? 'MAP ONLINE' : 'CONNECTING'}</div>
        <button className="view-toggle" onClick={toggleView}><Layers3 size={15} /> {view} VIEW</button>
      </div>
      <div className="build-note">GAYA OPEN WORLD <span>/</span> PLAYABLE WALK PROTOTYPE 0.5</div>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
