export type MapPlace = { id: string; name: string; latitude: number; longitude: number };
export type NearbyMapProps = { latitude: number; longitude: number; places: MapPlace[]; onSelect: (id: string) => void };

export function createNearbyMapDocument(latitude: number, longitude: number, places: MapPlace[]): string {
  // Escape HTML-significant characters before embedding data from an external source in a script.
  const data = JSON.stringify({ latitude, longitude, places }).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" /><meta name="referrer" content="origin" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="anonymous" />
  <style>html,body,#map{height:100%;margin:0} .pick{background:#007aff;color:white;border:0;border-radius:8px;padding:8px 12px;margin-top:7px;font-weight:600;cursor:pointer} .error{position:absolute;z-index:1000;top:8px;left:8px;background:white;padding:8px;border-radius:6px;font:13px sans-serif}</style></head><body>
  <div id="map"></div><div id="error" class="error" hidden>Map could not load. Please use the list below.</div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="anonymous"></script><script>
  (function(){if(!window.L){document.getElementById('error').hidden=false;return;}var data=${data};
  var map=L.map('map').setView([data.latitude,data.longitude],15);
  var tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,referrerPolicy:'origin',attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'});
  tiles.on('tileerror',function(){document.getElementById('error').hidden=false;});tiles.addTo(map);
  L.circleMarker([data.latitude,data.longitude],{radius:7,color:'#fff',weight:2,fillColor:'#007aff',fillOpacity:1}).addTo(map).bindPopup('Your approximate location');
  data.places.forEach(function(place){var marker=L.circleMarker([place.latitude,place.longitude],{radius:8,color:'#fff',weight:2,fillColor:'#e66040',fillOpacity:1}).addTo(map);
    var content=document.createElement('div');var title=document.createElement('strong');title.textContent=place.name;content.appendChild(title);
    var button=document.createElement('button');button.className='pick';button.textContent='Select restaurant';button.onclick=function(){var message=JSON.stringify({type:'nearby-place',id:place.id});if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(message);}else{window.parent.postMessage(message,'*');}};content.appendChild(document.createElement('br'));content.appendChild(button);marker.bindPopup(content);});
  })();</script></body></html>`;
}

