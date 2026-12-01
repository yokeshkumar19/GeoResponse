import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, RotateCcw } from 'lucide-react';
import type { SelectedLocation } from '../../types/system';

interface LocationPickerMapProps {
  value: SelectedLocation | null;
  onChange: (location: SelectedLocation | null) => void;
}

const DEFAULT_CENTER: [number, number] = [20.0, 0.0];
const DEFAULT_ZOOM = 2;
const SELECTED_ZOOM = 12;

function createPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'georesponse-map-pin',
    html: `
      <div style="
        width: 22px;
        height: 22px;
        border-radius: 9999px;
        background: #0284c7;
        border: 3px solid #ffffff;
        box-shadow: 0 2px 8px rgba(15, 23, 42, 0.45);
        cursor: grab;
      "></div>
    `,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

export function LocationPickerMap({ value, onChange }: LocationPickerMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);

  onChangeRef.current = onChange;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      worldCopyJump: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (event: L.LeafletMouseEvent) => {
      const lat = Number(event.latlng.lat.toFixed(6));
      const lng = Number(event.latlng.lng.toFixed(6));
      onChangeRef.current({
        latitude: lat,
        longitude: lng,
        source: 'map_click',
      });
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  // Sync marker position with selected coordinates
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!value) {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      return;
    }

    const latLng: [number, number] = [value.latitude, value.longitude];

    if (!markerRef.current) {
      const marker = L.marker(latLng, {
        draggable: true,
        icon: createPinIcon(),
      }).addTo(map);

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        onChangeRef.current({
          latitude: Number(pos.lat.toFixed(6)),
          longitude: Number(pos.lng.toFixed(6)),
          source: 'map_click',
        });
      });

      markerRef.current = marker;

      if (map.getZoom() < 6) {
        map.setView(latLng, SELECTED_ZOOM, { animate: true });
      }
    } else {
      markerRef.current.setLatLng(latLng);
      if (value.source === 'manual_entry') {
        map.setView(latLng, Math.max(map.getZoom(), SELECTED_ZOOM), {
          animate: true,
        });
      }
    }
  }, [value]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
          <MapPin className="h-3.5 w-3.5 text-sky-600" />
          <span>Click map to set approximate location (drag marker to adjust)</span>
        </div>
        {value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            <RotateCcw className="h-3 w-3" />
            Clear Location
          </button>
        )}
      </div>

      <div className="relative overflow-hidden rounded-md border border-slate-200 bg-slate-100">
        <div
          ref={containerRef}
          className="h-72 w-full sm:h-80 z-0"
          aria-label="OpenStreetMap interactive location picker"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
        {value ? (
          <>
            <div className="font-mono text-slate-800">
              LAT <span className="font-semibold">{value.latitude.toFixed(6)}</span>
              <span className="mx-2 text-slate-300">|</span>
              LON <span className="font-semibold">{value.longitude.toFixed(6)}</span>
            </div>
            <span className="text-[11px] text-amber-700">
              Approximate user-selected location (not drone georeferencing)
            </span>
          </>
        ) : (
          <span className="text-slate-500">
            No location selected. Click anywhere on the map or use optional manual GPS below.
          </span>
        )}
      </div>
    </div>
  );
}
