import type { MapViewport, Point } from '../services/nearbyPlaces';

export type MapPlace = Point & { id: string; name: string; selected?: boolean };
export type MapState = 'ready' | 'unavailable';
export const NEARBY_MAP_HEIGHT = 295;
export type NearbyMapProps = Point & {
  places: MapPlace[];
  onSelect: (id: string) => void;
  onPin: (point: Point, venueName?: string) => void;
  preview?: Point | null;
  onState: (state: MapState) => void;
  onViewport: (viewport: MapViewport) => void;
};

export function handleMapMessage(message: string, props: NearbyMapProps): void {
  let data;
  try { data = JSON.parse(message); } catch { return; }
  if (!data || typeof data !== 'object') return;
  if (data.type === 'nearby-place' && typeof data.id === 'string' && props.places.some(place => place.id === data.id)) {
    props.onSelect(data.id);
  } else if (data.type === 'nearby-pin' && Number.isFinite(data.latitude) && Number.isFinite(data.longitude)
      && Math.abs(data.latitude) <= 90 && Math.abs(data.longitude) <= 180) {
    props.onPin({ latitude: data.latitude, longitude: data.longitude });
  } else if (data.type === 'nearby-map' && (data.state === 'ready' || data.state === 'unavailable')) {
    props.onState(data.state);
  } else if (data.type === 'nearby-viewport') {
    const { north, south, east, west } = data;
    if ([north, south, east, west].every(Number.isFinite) && south >= -90 && north <= 90
      && south <= north && west <= east && east - west <= 360 && Math.abs(east) <= 1080 && Math.abs(west) <= 1080) {
      props.onViewport({ north, south, east, west });
    }
  }
}

function mapJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

export function updateMapPlacesScript(places: MapPlace[]): string {
  return `window.setNearbyMapPlaces?.(${mapJson(places)}); true;`;
}

export function createNearbyMapDocument(latitude: number, longitude: number): string {
  const data = mapJson({ latitude, longitude });
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="referrer" content="origin" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="anonymous" />
  <style>
    html,body,#map{height:100%;margin:0;background:#ebeff7}
    .pick{background:#304ce8;color:white;border:0;border-radius:8px;padding:9px 12px;margin-top:8px;font-weight:600;cursor:pointer}
    .leaflet-popup-content{font:14px system-ui,sans-serif}
    .recenter{position:absolute;top:10px;right:10px;z-index:1000;width:44px;height:44px;display:grid;place-items:center;padding:0;border:1px solid #dae1ee;border-radius:10px;background:#fff;color:#304ce8;box-shadow:0 2px 5px #0002;cursor:pointer}
    .recenter[hidden]{display:none}
    .recenter:focus-visible{outline:2px solid #304ce8;outline-offset:2px}
    .recenter:active{background:#eaf3fc}
  </style></head><body>
  <div id="map" aria-label="Nearby restaurants map"></div>
  <button class="recenter" id="map-recenter" type="button" aria-label="Back to my location" title="Back to my location" hidden>
    <svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
      <circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2" fill="currentColor"/>
      <path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>
    </svg>
  </button>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="anonymous"></script><script>
  (function(){
    function send(value){var message=JSON.stringify(value);if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(message);}else{window.parent.postMessage(message,'*');}}
    if(!window.L){send({type:'nearby-map',state:'unavailable'});return;}
    var data=${data}, loaded=false, home=[data.latitude,data.longitude], homeZoom=16;
    var map=L.map('map',{scrollWheelZoom:false,minZoom:13,worldCopyJump:true}).setView(home,homeZoom);
    function reportViewport(){
      var b=map.getBounds();
      send({type:'nearby-viewport',north:b.getNorth(),south:b.getSouth(),east:b.getEast(),west:b.getWest()});
    }
    var recenter=document.getElementById('map-recenter');
    recenter.onclick=function(){map.closePopup();map.setView(home,homeZoom);};
    var tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,referrerPolicy:'origin',attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'});
    var timeout=setTimeout(function(){if(!loaded)send({type:'nearby-map',state:'unavailable'});},7000);
    tiles.on('tileload',function(){if(!loaded){loaded=true;recenter.hidden=false;clearTimeout(timeout);send({type:'nearby-map',state:'ready'});reportViewport();}});
    tiles.addTo(map);
    L.circleMarker([data.latitude,data.longitude],{radius:7,color:'#fff',weight:2,fillColor:'#121d41',fillOpacity:1,bubblingMouseEvents:false}).addTo(map).bindPopup('Your approximate location');
    function action(titleText, buttonText, onChoose) {
      var content=document.createElement('div');
      var title=document.createElement('strong');title.textContent=titleText;content.appendChild(title);
      var button=document.createElement('button');button.className='pick';button.textContent=buttonText;button.onclick=onChoose;
      content.appendChild(document.createElement('br'));content.appendChild(button);return content;
    }
    var restaurants=L.layerGroup().addTo(map);
    window.setNearbyMapPlaces=function(places){
      restaurants.clearLayers();
      places.forEach(function(place){
        var label=place.selected===undefined?'Choose restaurant':place.selected?'Remove from options':'Add to options';
        L.circleMarker([place.latitude,place.longitude],{radius:place.selected?10:8,color:'#fff',weight:2,fillColor:place.selected?'#006b60':'#304ce8',fillOpacity:1,bubblingMouseEvents:false}).addTo(restaurants)
          .bindPopup(action(place.name,label,function(){send({type:'nearby-place',id:place.id});}));
      });
    };
    map.on('click',function(event){
      if(!loaded)return;
      var point=event.latlng.wrap();
      send({type:'nearby-pin',latitude:point.lat,longitude:point.lng});
    });
    map.on('moveend',function(){if(loaded)reportViewport();});
  })();</script></body></html>`;
}

