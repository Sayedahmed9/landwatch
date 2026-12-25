"use client";

import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import Link from "next/link";
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import type { Project } from "@/lib/types";

const pinIcon = (fill: string, ring = false) =>
  L.divIcon({
    className: "",
    html: ring
      ? `<svg width="32" height="40" viewBox="0 0 32 40" xmlns="http://www.w3.org/2000/svg">
          <circle cx="16" cy="14" r="13" fill="${fill}" fill-opacity="0.18"/>
          <path d="M16 2C10.5 2 6 6.5 6 12c0 7.5 10 18 10 18s10-10.5 10-18c0-5.5-4.5-10-10-10z" fill="${fill}" stroke="#fff" stroke-width="2"/>
          <circle cx="16" cy="12" r="3.8" fill="#fff"/>
        </svg>`
      : `<svg width="24" height="32" viewBox="0 0 24 32" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 0C5.4 0 0 5.4 0 12c0 9 12 20 12 20s12-11 12-20c0-6.6-5.4-12-12-12z" fill="${fill}" stroke="#fff" stroke-width="1.5"/>
          <circle cx="12" cy="12" r="4.2" fill="#fff"/>
        </svg>`,
    iconSize: ring ? [32, 40] : [24, 32],
    iconAnchor: ring ? [16, 30] : [12, 32],
    popupAnchor: [0, -28],
  });

const RISK_FILL: Record<string, string> = {
  Low: "#0d9488",
  Medium: "#d97706",
  High: "#ea580c",
  Critical: "#dc2626",
};

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(4)), Number(e.latlng.lng.toFixed(4)));
    },
  });
  return null;
}

function FlyToTarget({ target }: { target: { lat: number; lng: number; zoom?: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) {
      map.flyTo([target.lat, target.lng], target.zoom ?? 7, { duration: 0.9 });
    }
  }, [map, target]);
  return null;
}

export default function SiteMap({
  picked,
  onPick,
  existing,
  focusTarget = null,
}: {
  picked: { lat: number; lng: number } | null;
  onPick: (lat: number, lng: number) => void;
  existing: Project[];
  focusTarget?: { lat: number; lng: number; zoom?: number } | null;
}) {
  return (
    <MapContainer
      center={[21.5, 78.5]}
      zoom={5}
      scrollWheelZoom
      style={{ height: "100%", width: "100%" }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ClickHandler onPick={onPick} />
      <FlyToTarget target={focusTarget} />

      {existing
        .filter((p) => p.latitude != null && p.longitude != null)
        .map((p) => {
          const colour = RISK_FILL[p.prediction.risk_class] ?? "#64748b";
          return (
            <Marker
              key={p.project_id}
              position={[p.latitude as number, p.longitude as number]}
              icon={pinIcon(colour)}
            >
              <Popup>
                <div className="min-w-[180px] space-y-1.5 text-xs">
                  <p className="font-semibold text-slate-900">{p.name}</p>
                  <p className="text-slate-600">{p.location}</p>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                      style={{ backgroundColor: colour }}
                    >
                      {p.prediction.risk_class} · {Math.round(p.prediction.probability * 100)}%
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">Stage {p.current_stage}</span>
                  </div>
                  <Link
                    href={`/projects/${p.project_id}`}
                    className="mt-1 inline-block font-semibold text-slate-900 underline hover:text-amber-700"
                  >
                    Open project →
                  </Link>
                </div>
              </Popup>
            </Marker>
          );
        })}

      {picked && (
        <Marker
          position={[picked.lat, picked.lng]}
          icon={pinIcon("#0f172a", true)}
          title="Selected site"
        >
          <Popup>
            <div className="text-xs">
              <p className="font-semibold text-slate-900">Selected site</p>
              <p className="font-mono text-[11px] text-slate-600">
                {picked.lat}, {picked.lng}
              </p>
            </div>
          </Popup>
        </Marker>
      )}
    </MapContainer>
  );
}
