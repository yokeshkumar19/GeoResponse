import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { ChangeDetectionResponse } from '../../types/system';

interface ChangeDetectionMapProps {
  result: ChangeDetectionResponse;
  selectedRegionIdx: number | null;
}

export function ChangeDetectionMap({
  result,
  selectedRegionIdx,
}: ChangeDetectionMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const groupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [20, 0],
      zoom: 2,
      worldCopyJump: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    groupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      groupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = groupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    if (!result.georeferenced_changes_available) return;

    const boundsPoints: L.LatLngExpression[] = [];

    for (const region of result.regions) {
      if (!region.is_georeferenced) continue;
      const isSelected = selectedRegionIdx === region.region_index;

      if (region.polygon_coords && region.polygon_coords.length >= 3) {
        for (const pt of region.polygon_coords) {
          boundsPoints.push(pt);
        }
        L.polygon(region.polygon_coords, {
          color: isSelected ? '#0284c7' : '#dc2626',
          weight: isSelected ? 3 : 2,
          fillColor: isSelected ? '#0284c7' : '#dc2626',
          fillOpacity: isSelected ? 0.35 : 0.2,
        })
          .bindPopup(
            `<div style="font-size:12px;line-height:1.45;">
              <div><strong>Changed Region #${region.region_index}</strong></div>
              <div>Area: ${region.area_pct}% (${region.approximate_area_m2 ?? '—'} m&sup2;)</div>
              <div>Mean Diff: ${region.mean_intensity_diff}</div>
              <div>Center: <code>${region.latitude?.toFixed(6)}, ${region.longitude?.toFixed(6)}</code></div>
            </div>`,
          )
          .addTo(group);
      } else if (region.latitude !== null && region.longitude !== null) {
        const pt: [number, number] = [region.latitude, region.longitude];
        boundsPoints.push(pt);
        L.circleMarker(pt, {
          radius: isSelected ? 8 : 6,
          color: '#ffffff',
          weight: 2,
          fillColor: isSelected ? '#0284c7' : '#dc2626',
          fillOpacity: 0.9,
        })
          .bindPopup(`<strong>Changed Region #${region.region_index}</strong>`)
          .addTo(group);
      }
    }

    if (boundsPoints.length > 0) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [40, 40], maxZoom: 18 });
    }
  }, [result, selectedRegionIdx]);

  return (
    <section className="rounded-lg border border-slate-200 bg-white shadow-2xs overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <h3 className="text-sm font-semibold text-slate-900">
          Geographic Change Visualisation (OpenStreetMap)
        </h3>
        <span className="font-mono text-[11px] text-slate-500">
          {result.georeferenced_changes_available
            ? `${result.regions.length} projected regions`
            : 'Map projection unavailable'}
        </span>
      </div>

      {!result.georeferenced_changes_available ? (
        <div className="p-5 text-xs text-slate-600 bg-slate-50/70">
          {result.georeferencing_note}
        </div>
      ) : (
        <div
          ref={containerRef}
          className="h-72 w-full sm:h-80 z-0 bg-slate-100"
          aria-label="Georeferenced change detection map"
        />
      )}
    </section>
  );
}
