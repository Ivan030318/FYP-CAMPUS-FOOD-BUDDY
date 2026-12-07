import type { Point } from '../services/nearbyPlaces';

export type MapPlace = Point & { id: string; name: string };
export type MapState = 'ready' | 'unavailable';
export const NEARBY_MAP_HEIGHT = 295;
export type NearbyMapProps = Point & {
  places: MapPlace[];
  onSelect: (id: string) => void;
  onPin: (point: Point) => void;
  onState: (state: MapState) => void;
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
    html,body,#map{height:100%;margin:0;background:#eeece5}
    .pick{background:#a34a32;color:white;border:0;border-radius:8px;padding:9px 12px;margin-top:8px;font-weight:600;cursor:pointer}
    .leaflet-popup-content{font:14px system-ui,sans-serif}
  </style></head><body>
  <div id="map" aria-label="Nearby restaurants map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="anonymous"></script><script>
  (function(){
    function send(value){var message=JSON.stringify(value);if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(message);}else{window.parent.postMessage(message,'*');}}
    if(!window.L){send({type:'nearby-map',state:'unavailable'});return;}
    var data=${data}, loaded=false;
    var map=L.map('map',{scrollWheelZoom:false}).setView([data.latitude,data.longitude],16);
    var tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,referrerPolicy:'origin',attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'});
    var timeout=setTimeout(function(){if(!loaded)send({type:'nearby-map',state:'unavailable'});},7000);
    tiles.on('tileload',function(){if(!loaded){loaded=true;clearTimeout(timeout);send({type:'nearby-map',state:'ready'});}});
    tiles.addTo(map);
    L.circleMarker([data.latitude,data.longitude],{radius:7,color:'#fff',weight:2,fillColor:'#246daa',fillOpacity:1,bubblingMouseEvents:false}).addTo(map).bindPopup('Your approximate location');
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
        L.circleMarker([place.latitude,place.longitude],{radius:8,color:'#fff',weight:2,fillColor:'#a34a32',fillOpacity:1,bubblingMouseEvents:false}).addTo(restaurants)
          .bindPopup(action(place.name,'Choose restaurant',function(){send({type:'nearby-place',id:place.id});}));
      });
    };
    map.on('click',function(event){
      if(!loaded)return;
      var point=event.latlng;
      L.popup().setLatLng(point).setContent(action('Restaurant location','Use this point',function(){
        send({type:'nearby-pin',latitude:point.lat,longitude:point.lng});
      })).openOn(map);
    });
  })();</script></body></html>`;
}

