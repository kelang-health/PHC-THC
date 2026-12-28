// One loader for the map library (Leaflet) for every screen that draws a map.
// A failed or very slow load is not remembered: the next call asks again, so a map works once the network is back.
// It asks the other address then, because a browser joins a second request for the same address to one that hangs.
// First our own copy (nothing else to reach), then unpkg. The page's security policy allows styles and pins from these two only.
const PLACES=[new URL('./vendor/leaflet-1.9.4/leaflet',import.meta.url).href,'https://unpkg.com/leaflet@1.9.4/dist/leaflet'],WAIT_MS=12000;
let pending=null,place=0;
function addStyle(){
 if(document.querySelector('link[data-phc-leaflet]'))return;
 const link=document.createElement('link');link.rel='stylesheet';link.href=PLACES[place]+'.css';link.dataset.phcLeaflet='1';
 link.onerror=()=>link.remove();document.head.append(link);
}
export function loadMapLibrary(){
 addStyle();
 if(window.L?.map)return Promise.resolve(window.L);
 return pending??=new Promise((resolve,reject)=>{
  const script=document.createElement('script');let timer=null;
  const fail=()=>{
   clearTimeout(timer);script.onload=script.onerror=null;script.remove();
   const link=document.querySelector('link[data-phc-leaflet]');if(link&&!link.sheet)link.remove();
   place=(place+1)%PLACES.length;reject(new Error('โหลดแผนที่ไม่สำเร็จ'));
  };
  timer=setTimeout(fail,WAIT_MS);
  script.src=PLACES[place]+'.js';script.async=true;script.onerror=fail;
  script.onload=()=>{if(!window.L?.map)return fail();clearTimeout(timer);
   // Left alone, Leaflet reads this from its style sheet, and gets it wrong for good when the sheet comes later than the first pin.
   window.L.Icon.Default.imagePath=new URL('images/',script.src).href;resolve(window.L);};
  document.head.append(script);
 }).finally(()=>{pending=null;});
}
