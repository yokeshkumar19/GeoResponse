import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type {
  GeoreferenceResponse,
  ObjectCategoryGroup,
} from '../../types/system';

interface GeoreferenceMapProps {
  result: GeoreferenceResponse | null;
}

function makeDotIcon(color: string, size = 14): L.DivIcon {
  return L.divIcon({
    className: 'georesponse-georef-pin',
    html: `
      <div style="
        width: ${size}px;
        height: ${size}px;
        border-radius: 9999px;
        background: ${color};
        border: 2.5px solid #ffffff;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.45);
      "></div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function makeCategoryIcon(group: ObjectCategoryGroup): L.DivIcon {
  const styles: Record<
    ObjectCategoryGroup,
    { bg: string; radius: string; letter: string; rotate?: string }
  > = {
    person: { bg: '#0284c7', radius: '9999px', letter: 'P' },
    vehicle: { bg: '#059669', radius: '4px', letter: 'V' },
    building: { bg: '#ea580c', radius: '3px', letter: 'B', rotate: '45deg' },
    other: { bg: '#475569', radius: '9999px', letter: 'O' },
  };
  const cfg = styles[group];
  const transform = cfg.rotate ? `transform: rotate(${cfg.rotate});` : '';
  const innerTransform = cfg.rotate ? `transform: rotate(-${cfg.rotate});` : '';

  return L.divIcon({
    className: `georesponse-obj-pin-${group}`,
    html: `
      <div style="
        width: 22px;
        height: 22px;
        border-radius: ${cfg.radius};
        background: ${cfg.bg};
        border: 2px solid #ffffff;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.45);
        display: flex;
        align-items: center;
        justify-content: center;
        color: #ffffff;
        font-family: ui-monospace, monospace;
        font-size: 10px;
        font-weight: 700;
        ${transform}
      "><span style="${innerTransform}">${cfg.letter}</span></div>
    `,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

export function GeoreferenceMap({ result }: GeoreferenceMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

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

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    if (!result) return;

    const boundsPoints: L.LatLngExpression[] = [];

    // 1. User-Selected Area Boundary (visually separate dashed amber boundary)
    if (
      result.map_context_latitude !== null &&
      result.map_context_longitude !== null
    ) {
      const ctxLatLng: [number, number] = [
        result.map_context_latitude,
        result.map_context_longitude,
      ];
      boundsPoints.push(ctxLatLng);

      L.circle(ctxLatLng, {
        radius: 150,
        color: '#d97706',
        weight: 2,
        dashArray: '6 5',
        fillColor: '#d97706',
        fillOpacity: 0.06,
        interactive: false,
      }).addTo(group);

      L.marker(ctxLatLng, { icon: makeDotIcon('#d97706', 12) })
        .bindPopup(
          `<strong>Selected Area Boundary Center</strong><br/>Approximate user-selected context (not object position)<br/>${ctxLatLng[0].toFixed(6)}, ${ctxLatLng[1].toFixed(6)}`,
        )
        .addTo(group);
    }

    // 2. EXIF Image Camera Position (Indigo/Slate pin + uncertainty circle)
    if (result.image_latitude !== null && result.image_longitude !== null) {
      const imgLatLng: [number, number] = [
        result.image_latitude,
        result.image_longitude,
      ];
      boundsPoints.push(imgLatLng);

      const unc = result.image_uncertainty_meters ?? 15;
      L.circle(imgLatLng, {
        radius: unc,
        color: '#334155',
        weight: 1.5,
        dashArray: '3 3',
        fillColor: '#64748b',
        fillOpacity: 0.08,
        interactive: false,
      }).addTo(group);

      L.marker(imgLatLng, { icon: makeDotIcon('#0f172a', 14) })
        .bindPopup(
          `<strong>EXIF Camera Position</strong><br/>Coordinates: ${imgLatLng[0].toFixed(6)}, ${imgLatLng[1].toFixed(6)}<br/>Uncertainty: &plusmn;${unc} m`,
        )
        .addTo(group);
    }

    // 3. Individual Georeferenced Object Markers (distinct by category)
    for (const obj of result.objects) {
      if (obj.is_projected && obj.latitude !== null && obj.longitude !== null) {
        const objLatLng: [number, number] = [obj.latitude, obj.longitude];
        boundsPoints.push(objLatLng);

        const uncText =
          obj.uncertainty_meters !== null
            ? `&plusmn;${obj.uncertainty_meters} m`
            : 'Unvalidated';

        L.marker(objLatLng, { icon: makeCategoryIcon(obj.category_group) })
          .bindPopup(
            `<div style="font-size:12px;line-height:1.45;">
              <div><strong>#${obj.object_index} ${obj.label}</strong> (${obj.category_group})</div>
              <div>Confidence: <strong>${(obj.confidence * 100).toFixed(1)}%</strong></div>
              <div>Coordinates: <code>${objLatLng[0].toFixed(6)}, ${objLatLng[1].toFixed(6)}</code></div>
              <div>Method: ${obj.georeferencing_method}</div>
              <div>Est. Uncertainty: <strong>${uncText}</strong></div>
            </div>`,
          )
          .addTo(group);
      }
    }

    if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 17, { animate: true });
    } else if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [45, 45], maxZoom: 18 });
    }
  }, [result]);

  return (
    <section className="rounded-lg border border-slate-200 bg-white shadow-2xs overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <h3 className="text-sm font-semibold text-slate-900">
          Georeferenced Spatial Output (OpenStreetMap)
        </h3>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-600" />
            Boundary
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-900" />
            Camera GPS
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-600" />
            Person (P)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" />
            Vehicle (V)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rotate-45 rounded-xs bg-orange-600" />
            Building (B)
          </span>
        </div>
      </div>

      <div
        ref={containerRef}
        className="h-80 w-full sm:h-96 z-0 bg-slate-100"
        aria-label="Georeferencing results map"
      />
    </section>
  );
}
