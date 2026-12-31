export default async function handler(req, res) {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return res.status(400).json({ error: "Invalid map coordinates." });
  }
  const query = '[out:json][timeout:25];(way["building"](around:650,' + lat + ',' + lng + ');way["highway"](around:650,' + lat + ',' + lng + '););out body geom;';
  const endpoints = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.nchc.org.tw/api/interpreter"
  ];
  let lastError = "No map server responded.";
  for (const endpoint of endpoints) {
    try {
      const upstream = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
          "user-agent": "GayaOpenWorld/1.0 (public OSM data viewer)"
        },
        body: "data=" + encodeURIComponent(query),
        signal: AbortSignal.timeout(25000)
      });
      if (!upstream.ok) {
        lastError = "Map provider returned HTTP " + upstream.status;
        continue;
      }
      const data = await upstream.json();
      if (!Array.isArray(data.elements)) {
        lastError = "Map provider returned an invalid response.";
        continue;
      }
      res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
      return res.status(200).json(data);
    } catch (error) {
      lastError = error && error.name === "TimeoutError" ? "Map provider timed out." : "Could not connect to map provider.";
    }
  }
  return res.status(502).json({ error: lastError + " Please retry shortly." });
}