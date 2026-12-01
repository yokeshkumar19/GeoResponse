import { Compass, Crosshair, Layers } from 'lucide-react';

export function SectorMapPlaceholder() {
  return (
    <section className="rounded-lg border border-slate-200 bg-white shadow-2xs overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2">
          <Crosshair className="h-4 w-4 text-slate-600" />
          <h2 className="text-sm font-semibold text-slate-900">
            Geospatial Operations Viewport
          </h2>
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] text-slate-500">
          <span>CRS: EPSG:4326</span>
          <span className="hidden sm:inline text-slate-300">|</span>
          <span className="hidden sm:inline">AOI: Unassigned</span>
        </div>
      </div>

      <div className="bg-geo-grid relative flex min-h-[320px] sm:min-h-[380px] items-center justify-center p-6">
        {/* Corner coordinate ticks */}
        <div className="pointer-events-none absolute top-3 left-3 font-mono text-[10px] text-slate-400">
          LAT --.----° / LON ---.----°
        </div>
        <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-1 rounded border border-slate-200/80 bg-white/90 px-2 py-1 font-mono text-[10px] text-slate-500">
          <Compass className="h-3 w-3 text-slate-600" />
          <span>N</span>
        </div>

        {/* Honest empty state */}
        <div className="max-w-md rounded-lg border border-slate-200 bg-white/95 p-5 text-center shadow-xs backdrop-blur-xs">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-600">
            <Layers className="h-5 w-5" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-slate-900">
            No Area of Interest (AOI) Loaded
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Geospatial base layers, satellite imagery feeds, and disaster perimeter
            overlays will render here once data ingestion is connected.
          </p>
          <div className="mt-3 inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] text-slate-600">
            Status: Awaiting GIS / Imagery Integration
          </div>
        </div>

        {/* Bottom scale reference */}
        <div className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-2 rounded border border-slate-200/80 bg-white/90 px-2 py-1 font-mono text-[10px] text-slate-500">
          <span className="inline-block h-1.5 w-10 border-b border-l border-r border-slate-400" />
          <span>Scale: —</span>
        </div>
      </div>
    </section>
  );
}
