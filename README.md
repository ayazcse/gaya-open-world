# GAYA OPEN WORLD

A browser-first 3D digital twin and open-world exploration project focused on Gaya, Bihar.

## Current milestone: geospatial foundation

- MapLibre GL browser map
- Real geographic basemap from OpenFreeMap
- 3D building extrusion where source vector data provides building geometry/heights
- Quick camera navigation for Gaya, Kareemganj, New Kareemganj and Aliganj
- Responsive map UI

## Run locally

```bash
npm install
npm run dev
```

## Accuracy policy

The basemap and building footprints are community geographic data, not a ground survey. Building heights, footprints and coverage can be incomplete or approximate. The project must not label an unverified house/building as an exact reconstruction. Higher-detail neighbourhood modelling will require imagery with suitable licensing, field references, and/or photogrammetry.

## Planned milestones

1. Validate neighbourhood geography and source coverage.
2. Add curated local building/road data with source and confidence metadata.
3. Add detailed 3D assets and photorealistic materials.
4. Add player movement, vehicle controls and interactions.
5. Add traffic, pedestrians, time-of-day and weather simulation.

## Data attribution

The initial basemap is provided by OpenFreeMap and uses OpenStreetMap-derived data. Keep attribution visible in the map interface and comply with the relevant data/style terms.
