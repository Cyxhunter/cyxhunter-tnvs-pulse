const $ = id => document.getElementById(id);
let areas = [], map, routeLayer, pickupMarker, destinationMarker, lastEstimate = null;

function dateString(d=new Date()){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function fillAreas(){
  const opts=areas.map(a=>`<option value="${esc(a.name)}">${esc(a.name)} — ${esc(a.city)}</option>`).join("");
  $("pickup").innerHTML='<option value="">Choose pickup area</option>'+opts;
  $("destination").innerHTML='<option value="">Choose destination area</option>'+opts;
  $("reportPickup").innerHTML='<option value="">Choose pickup area</option>'+opts;
}
function initMap(){
  if(!window.L)return;
  map=L.map("map").setView([14.58,121.02],10);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
}
function showRoute(data){
  if(!map || !data.routeGeometry)return;
  if(routeLayer)map.removeLayer(routeLayer);
  if(pickupMarker)map.removeLayer(pickupMarker);
  if(destinationMarker)map.removeLayer(destinationMarker);
  const coords=data.routeGeometry.coordinates.map(c=>[c[1],c[0]]);
  routeLayer=L.polyline(coords,{color:"#08bde4",weight:5,opacity:.9}).addTo(map);
  pickupMarker=L.marker(coords[0]).addTo(map).bindPopup("Pickup: "+data.pickup);
  destinationMarker=L.marker(coords[coords.length-1]).addTo(map).bindPopup("Destination: "+data.destination);
  map.fitBounds(routeLayer.getBounds(),{padding:[25,25]});
}
async function init(){
  $("year").textContent=new Date().getFullYear();
  const now=new Date();$("date").value=dateString(now);$("time").value=`${String(now.getHours()).padStart(2,"0")}:${String(Math.ceil(now.getMinutes()/5)*5%60).padStart(2,"0")}`;
  initMap();
  try{const r=await fetch("/api/areas");areas=await r.json();fillAreas();}catch{$("pickup").innerHTML='<option value="">Unable to load areas. Refresh.</option>';}
  loadCommunitySummary();
}
async function loadCommunitySummary(){
  try{const r=await fetch("/api/reports/summary");const d=await r.json();$("communitySummary").textContent=d.enabled?`Last 30 days: ${d.count} reports${d.average!==null?` • average reported wait ${d.average} min`:""}.`:"Community reporting requires Supabase configuration.";}catch{$("communitySummary").textContent="Community summary is temporarily unavailable.";}
}
$("estimateForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const pickup=$("pickup").value,destination=$("destination").value;
  if(!pickup||!destination){alert("Please select both pickup and destination areas.");return;}
  const payload={pickup,destination,datetime:`${$("date").value}T${$("time").value}:00`,weather:$("weather").value};
  const btn=$("estimateButton");btn.disabled=true;btn.textContent="Calculating road route and estimate…";
  try{
    const response=await fetch("/api/estimate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const d=await response.json();if(!response.ok)throw new Error(d.error||"Unable to calculate estimate.");
    lastEstimate=d;
    $("emptyState").classList.add("hidden");$("result").classList.remove("hidden");
    $("resultStatus").textContent="ESTIMATE READY";$("resultStatus").classList.remove("muted");
    $("routeFrom").textContent=d.pickup;$("routeTo").textContent=d.destination;
    $("waitRange").textContent=`${d.waitMin}–${d.waitMax} min`;
    $("distanceKm").textContent=`${d.distanceKm.toFixed(1)} km`;
    $("fareRange").textContent=`₱${d.fareMin.toLocaleString("en-PH")}–₱${d.fareMax.toLocaleString("en-PH")}`;
    $("pickupTime").textContent=`${d.pickupMin} min`;
    $("tripTime").textContent=`${d.tripMinutesMin}–${d.tripMinutesMax} min`;
    $("demand").textContent=d.demandLevel;
    $("breakDistance").textContent=`${d.distanceKm.toFixed(1)} km`;
    $("breakDuration").textContent=`${d.tripMinutesMin}–${d.tripMinutesMax} min`;
    $("breakFare").textContent=`₱${d.fareMin.toLocaleString("en-PH")}–₱${d.fareMax.toLocaleString("en-PH")}`;
    $("estimateNote").textContent=`${d.note} ${d.distanceNote} ${d.fareDisclaimer}`;
    const hour=new Date(d.datetime).getHours();let title="Booking insight",tip="Actual driver supply may vary. Check the TNVS app before leaving and use a safe, clearly identifiable pickup point.";
    if(hour>=6&&hour<9){title="Morning rush-hour insight";tip="Morning demand is often elevated. Allow extra time and choose an accessible pickup point away from restricted curb lanes.";}
    else if(hour>=16&&hour<20){title="Evening rush-hour insight";tip="Evening congestion can increase pickup time. If flexible, consider leaving earlier or after the peak.";}
    if(payload.weather==="rain"||payload.weather==="heavy_rain"){title="Weather insight";tip="Rain can increase demand and make pickup access harder. Choose a covered, clearly identified pickup point.";}
    $("tipTitle").textContent=title;$("tipText").textContent=tip;
    showRoute(d);$("resultPanel").scrollIntoView({behavior:"smooth",block:"nearest"});
  }catch(err){alert(err.message);}
  finally{btn.disabled=false;btn.innerHTML='Estimate booking, distance & fare <span>→</span>';}
});
$("mapButton").addEventListener("click",()=> $("routeMap").scrollIntoView({behavior:"smooth"}));
$("shareButton").addEventListener("click",async()=>{
  if(!lastEstimate)return;
  const d=lastEstimate;
  const text=`Cyxhunter TNVS Pulse estimate\n${d.pickup} → ${d.destination}\nBooking wait: ${d.waitMin}–${d.waitMax} min\nRoad distance: ${d.distanceKm.toFixed(1)} km\nTrip time: ${d.tripMinutesMin}–${d.tripMinutesMax} min\nEstimated fare: ₱${d.fareMin}–₱${d.fareMax}\nEstimates only; actual TNVS rates and availability may vary.`;
  if(navigator.share){try{await navigator.share({title:"TNVS ride estimate",text});}catch{}}
  else{await navigator.clipboard.writeText(text);alert("Estimate copied to clipboard.");}
});
$("reportForm").addEventListener("submit",async e=>{
  e.preventDefault();const btn=e.submitter;btn.disabled=true;btn.textContent="Submitting…";
  const payload={pickup:$("reportPickup").value,waitMinutes:Number($("actualWait").value),distanceKm:$("actualDistance").value?Number($("actualDistance").value):null,farePhp:$("actualFare").value?Number($("actualFare").value):null,bookingOutcome:$("outcome").value,weather:$("weather").value};
  try{const r=await fetch("/api/reports",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not submit report.");$("reportMessage").textContent=d.message;$("reportMessage").style.color="#6de0a8";$("reportForm").reset();loadCommunitySummary();}
  catch(err){$("reportMessage").textContent=err.message;$("reportMessage").style.color="#ffad7a";}
  finally{btn.disabled=false;btn.textContent="Submit community report";}
});
init();