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


## Research sources added in preview 0.2

- Esri World Imagery raster layer can be toggled against the OpenFreeMap street basemap. Imagery age/resolution varies and must not be treated as live or street-level truth.
- Google Open Buildings V3 provides satellite-derived building polygons and confidence scores; it does not provide facade, floor count, signage, or interior detail.
- Gaya Ji & Bodhgaya Master Plan 2047 (draft) is a planning reference, not a house-by-house 3D survey.
- Bihar GIS exposes thematic layers including roads and a pole-location layer; availability and positional accuracy in each Gaya neighbourhood must be checked before using it as a local asset layer.

The current browser preview does not yet load the full 70,350-footprint dataset. The next data engineering step is to clip and convert the Gaya footprints to vector tiles, then add confidence-aware building geometry.


## Street-level reference links (preview 0.3)

The selected neighbourhood now opens external street-imagery viewers at its map coordinate:
- Google Maps Street View panorama intent
- Mapillary map viewer
- KartaView map viewer

These links are for visual inspection only. Provider coverage at each coordinate is not guaranteed. Google Maps imagery must remain within Google's permitted embedded/linked experience and must not be scraped, downloaded, traced, or used to derive this project's 3D models. Original or appropriately licensed imagery is required for reconstruction.


## Coordinate correction (preview 0.4)

The neighbourhood camera targets were corrected using publicly listed locality coordinates and a local Aliganj POI coordinate. These are locality/POI centers, not surveyed street addresses or parcel boundaries:
- Kareemganj: 24.79534, 84.98825 (public locality listing)
- New Kareemganj: 24.79472, 84.99056 (published neighbourhood coordinate)
- Aliganj: 24.79605, 84.98204 (local Aliganj POI listing)

Treat these as navigation anchors only. Road and building geometry still needs validation against authoritative GIS and field references.
