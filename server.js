const express = require("express");
const path = require("path");
const https = require("https");
const { createClient } = require("@supabase/supabase-js");

const app = express();
const PORT = process.env.PORT || 3000;
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

app.use(express.json({ limit: "32kb" }));
app.use(express.static(path.join(__dirname, "public")));

const AREAS = [
  { name: "Makati CBD", city: "Makati", demand: 1.18, lat: 14.5547, lon: 121.0244, pickup: 1.1 },
  { name: "BGC / Bonifacio Global City", city: "Taguig", demand: 1.2, lat: 14.5509, lon: 121.05, pickup: 1.12 },
  { name: "Ortigas Center", city: "Pasig", demand: 1.12, lat: 14.5866, lon: 121.0614, pickup: 1.1 },
  { name: "Quezon City – Cubao", city: "Quezon City", demand: 1.08, lat: 14.619, lon: 121.0567, pickup: 1.08 },
  { name: "Quezon City – Tomas Morato", city: "Quezon City", demand: 1.03, lat: 14.6328, lon: 121.0359, pickup: 1.05 },
  { name: "Quezon City – Commonwealth", city: "Quezon City", demand: 1.0, lat: 14.676, lon: 121.0437, pickup: 1.12 },
  { name: "Manila – Ermita / Malate", city: "Manila", demand: 1.06, lat: 14.5764, lon: 120.985, pickup: 1.1 },
  { name: "Manila – Binondo", city: "Manila", demand: 1.0, lat: 14.5995, lon: 120.974, pickup: 1.16 },
  { name: "Pasay – MOA", city: "Pasay", demand: 1.18, lat: 14.5351, lon: 120.982, pickup: 1.16 },
  { name: "NAIA Terminals", city: "Pasay", demand: 1.25, lat: 14.5086, lon: 121.0198, pickup: 1.28 },
  { name: "Parañaque – BF Homes", city: "Parañaque", demand: 0.96, lat: 14.445, lon: 120.992, pickup: 1.16 },
  { name: "Las Piñas – Alabang-Zapote Road", city: "Las Piñas", demand: 0.94, lat: 14.445, lon: 120.983, pickup: 1.18 },
  { name: "Alabang Town Center", city: "Muntinlupa", demand: 1.05, lat: 14.4235, lon: 121.0335, pickup: 1.12 },
  { name: "Mandaluyong – Shaw", city: "Mandaluyong", demand: 1.1, lat: 14.5818, lon: 121.0485, pickup: 1.12 },
  { name: "San Juan – Greenhills", city: "San Juan", demand: 1.02, lat: 14.6008, lon: 121.0485, pickup: 1.08 },
  { name: "Marikina – Riverbanks", city: "Marikina", demand: 0.92, lat: 14.6335, lon: 121.0995, pickup: 1.15 },
  { name: "Pasig – Kapitolyo", city: "Pasig", demand: 1.0, lat: 14.571, lon: 121.061, pickup: 1.1 },
  { name: "Valenzuela – Town Center", city: "Valenzuela", demand: 0.88, lat: 14.7, lon: 120.983, pickup: 1.2 },
  { name: "Caloocan – Monumento", city: "Caloocan", demand: 1.0, lat: 14.6549, lon: 120.983, pickup: 1.18 },
  { name: "Navotas – City Hall", city: "Navotas", demand: 0.82, lat: 14.6667, lon: 120.9417, pickup: 1.22 },
  { name: "Malabon – Bayan", city: "Malabon", demand: 0.86, lat: 14.6625, lon: 120.957, pickup: 1.2 },
  { name: "Taguig – Market! Market!", city: "Taguig", demand: 1.15, lat: 14.5491, lon: 121.055, pickup: 1.12 },
  { name: "Pateros – Town Proper", city: "Pateros", demand: 0.82, lat: 14.545, lon: 121.068, pickup: 1.18 }
];

function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }
function estimate(input, reportFactor = 1) {
  const date = new Date(input.datetime);
  if (Number.isNaN(date.getTime())) throw new Error("Please provide a valid booking date and time.");
  const hour = date.getHours();
  const day = date.getDay();
  const area = AREAS.find(a => a.name === input.pickup);
  if (!area) throw new Error("Please select a valid pickup area.");

  // Baseline is a transparent heuristic, not a live dispatch feed.
  let base = 5.5;
  let demand = area.demand;
  if (hour >= 6 && hour < 9) { base += 2.2; demand *= 1.13; }
  else if (hour >= 9 && hour < 11) { base += 0.8; }
  else if (hour >= 11 && hour < 16) { base += 0.2; }
  else if (hour >= 16 && hour < 20) { base += 3.0; demand *= 1.2; }
  else if (hour >= 20 && hour < 23) { base += 0.8; }
  else { base += 1.4; demand *= 1.08; }

  if (day === 5) { // Friday
    if (hour >= 16 && hour < 20) { base += 2.0; demand *= 1.12; }
    else demand *= 1.04;
  }
  if (day === 0 || day === 6) { base -= 0.8; demand *= 0.9; }

  const weather = input.weather || "normal";
  if (weather === "rain") { base += 3.0; demand *= 1.18; }
  if (weather === "heavy_rain") { base += 6.0; demand *= 1.35; }
  if (weather === "event") { base += 2.5; demand *= 1.15; }
  if (weather === "holiday") { base += 1.2; demand *= 1.08; }

  demand *= reportFactor;
  const low = Math.round(clamp(base * demand * 0.62, 2, 30));
  const high = Math.round(clamp(base * demand * 1.42 + 2, low + 2, 45));
  const confidence = reportFactor === 1 ? "Low–moderate" : "Moderate (community reports available)";
  let level = "Low";
  if (high >= 12) level = "Moderate";
  if (high >= 19) level = "High";
  if (high >= 28) level = "Very high";

  const pickupMinutes = Math.round((4 + (area.pickup * (hour >= 16 && hour < 20 ? 5 : hour >= 6 && hour < 9 ? 3 : 1))) * (weather === "rain" ? 1.25 : weather === "heavy_rain" ? 1.6 : 1));
  return {
    pickup: area.name, city: area.city, datetime: date.toISOString(),
    waitMin: low, waitMax: high, pickupMin: pickupMinutes,
    demandLevel: level, confidence,
    note: "Estimate only. Actual driver acceptance and pickup time depend on live driver supply, platform dispatch, exact pin, traffic, and local conditions.",
    factors: { day: date.toLocaleDateString("en-PH", { weekday: "long" }), hour, weather }
  };
}

app.get("/api/health", (_req, res) => res.json({ ok: true, app: "Cyxhunter TNVS Pulse", version: "4.2.0", supabase: !!supabase }));
app.get("/api/areas", (_req, res) => res.json(AREAS));


// OSRM road-network routing between representative area centroids.
const ROUTING_BASE_URL = (process.env.ROUTING_BASE_URL || "https://router.project-osrm.org").replace(/\/$/, "");
const FARE_BASE = Number(process.env.FARE_BASE_PHP || 65);
const FARE_PER_KM = Number(process.env.FARE_PER_KM_PHP || 25);
const FARE_PER_MIN = Number(process.env.FARE_PER_MIN_PHP || 2);
const FARE_MINIMUM = Number(process.env.FARE_MINIMUM_PHP || 65);
const DISTANCE_BUFFER_KM = Number(process.env.DISTANCE_BUFFER_KM || 3);
async function getRoadRoute(originName, destinationName) {
  const origin=AREAS.find(a=>a.name===originName), destination=AREAS.find(a=>a.name===destinationName);
  if(!origin || !destination) throw new Error("Choose valid pickup and destination areas.");
  if(originName===destinationName) throw new Error("Pickup and destination must be different.");
  const url=`${ROUTING_BASE_URL}/route/v1/driving/${origin.lon},${origin.lat};${destination.lon},${destination.lat}?overview=full&geometries=geojson&alternatives=true&steps=false`;
  // Use Node's https client rather than global fetch. This avoids undici
  // fetch transport failures on some hosted Node runtimes and gives clearer errors.
  const data = await new Promise((resolve, reject) => {
    const request = https.get(url, {
      headers: { "User-Agent": "Cyxhunter-TNVS-Pulse/4.2", "Accept": "application/json" },
      timeout: 15000
    }, response => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", chunk => { body += chunk; });
      response.on("end", () => {
        if (response.statusCode < 200 || response.statusCode >= 300) {
          return reject(new Error(`Road routing service returned HTTP ${response.statusCode}.`));
        }
        try { resolve(JSON.parse(body)); }
        catch { reject(new Error("Road routing service returned invalid JSON.")); }
      });
    });
    request.on("timeout", () => request.destroy(new Error("Road routing request timed out after 15 seconds.")));
    request.on("error", error => reject(new Error(`Road routing connection failed: ${error.code || error.message}`)));
  });
  if(data.code!=="Ok" || !data.routes?.length) throw new Error("No drivable road route was found.");
  const route=data.routes.slice().sort((a,b)=>a.duration-b.duration)[0];
  return {distanceKm:Math.round(route.distance/100)/10,baseDurationMin:Math.max(1,Math.round(route.duration/60)),routeGeometry:route.geometry};
}

app.post("/api/route",async(req,res)=>{try{const route=await getRoadRoute(req.body.pickup,req.body.destination);res.json({...route,distanceType:"OSRM road-network route",accuracyNote:"Representative area-centroid route, not exact street-address routing."});}catch(e){res.status(400).json({error:e.message});}});

app.post("/api/estimate", async (req, res) => {
  try {
    let factor = 1;
    if (supabase) {
      const { data } = await supabase.from("booking_reports")
        .select("wait_minutes,created_at")
        .eq("pickup_area", req.body.pickup)
        .gte("created_at", new Date(Date.now() - 30 * 86400000).toISOString())
        .limit(100);
      if (data && data.length >= 5) {
        const avg = data.reduce((s, r) => s + Number(r.wait_minutes || 0), 0) / data.length;
        factor = clamp(avg / 8, 0.8, 1.6);
      }
    }
    const result=estimate(req.body,factor);
    if(!req.body.destination) throw new Error("Please select a destination to calculate road distance and fare.");
    const route=await getRoadRoute(req.body.pickup,req.body.destination);
    const hour=new Date(req.body.datetime).getHours();
    const trafficFactor=((hour>=7&&hour<9)||(hour>=17&&hour<20))?1.45:((hour>=6&&hour<11)||(hour>=16&&hour<21)?1.2:1.0);
    const weatherFactor=req.body.weather==="heavy_rain"?1.35:req.body.weather==="rain"?1.18:1.0;
    const BASE_TRIP_TIME_BUFFER_MINUTES = 16;
    const tripMinutes=Math.round(route.baseDurationMin*trafficFactor*weatherFactor) + BASE_TRIP_TIME_BUFFER_MINUTES;
    const fareMultiplier=req.body.weather==="heavy_rain"?1.15:req.body.weather==="rain"?1.08:1.0;
    const chargeableDistanceKm = route.distanceKm + DISTANCE_BUFFER_KM;
    const fareMid=Math.max(FARE_MINIMUM,(FARE_BASE+chargeableDistanceKm*FARE_PER_KM+tripMinutes*FARE_PER_MIN)*fareMultiplier);
    result.destination=req.body.destination;
    result.actualRoadDistanceKm=route.distanceKm;
    result.distanceBufferKm=DISTANCE_BUFFER_KM;
    result.distanceKm=chargeableDistanceKm;
    result.routeGeometry=route.routeGeometry;
    result.tripMinutesMin=Math.max(1,Math.round(tripMinutes*.85)); result.tripMinutesMax=Math.round(tripMinutes*1.2);
    result.fareMin=Math.round(fareMid*.85/5)*5; result.fareMax=Math.round(fareMid*1.15/5)*5;
    result.distanceNote="Road distance is calculated between representative pickup and destination area points, not exact street addresses.";
    result.fareDisclaimer="Indicative fare based on configurable sample assumptions, not an official TNVS quote. Actual provider rates, tolls and surge pricing may differ.";
    res.json(result);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post("/api/reports", async (req, res) => {
  const { pickup, waitMinutes, bookingOutcome, weather, comment, distanceKm, farePhp } = req.body;
  if (!AREAS.some(a => a.name === pickup)) return res.status(400).json({ error: "Invalid pickup area." });
  if (!Number.isInteger(waitMinutes) || waitMinutes < 0 || waitMinutes > 120) return res.status(400).json({ error: "Wait time must be between 0 and 120 minutes." });
  if (!supabase) return res.status(503).json({ error: "Community reports are not enabled yet. Add Supabase environment variables and run the SQL setup." });
  const { error } = await supabase.from("booking_reports").insert({
    pickup_area: pickup, wait_minutes: waitMinutes,
    booking_outcome: bookingOutcome || "booked",
    weather: weather || "unknown",
    distance_km: distanceKm === null || distanceKm === undefined ? null : Number(distanceKm),
    fare_php: farePhp === null || farePhp === undefined ? null : Number(farePhp),
    comment: String(comment || "").slice(0, 240)
  });
  if (error) return res.status(500).json({ error: "Unable to save report right now." });
  res.json({ ok: true, message: "Thank you. Your report helps improve local estimates." });
});

app.get("/api/reports/summary", async (req, res) => {
  if (!supabase) return res.json({ enabled: false, count: 0 });
  const area = String(req.query.pickup || "");
  let query = supabase.from("booking_reports").select("wait_minutes,created_at").gte("created_at", new Date(Date.now() - 30 * 86400000).toISOString()).limit(500);
  if (area && AREAS.some(a => a.name === area)) query = query.eq("pickup_area", area);
  const { data, error } = await query;
  if (error) return res.status(500).json({ error: "Unable to load community summary." });
  const values = (data || []).map(x => Number(x.wait_minutes)).filter(Number.isFinite);
  res.json({ enabled: true, count: values.length, average: values.length ? Math.round(values.reduce((a,b)=>a+b,0)/values.length*10)/10 : null });
});

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log(`Cyxhunter TNVS Pulse running on ${PORT}`));
