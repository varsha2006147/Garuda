import { useEffect } from "react";
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";

export function safetyColor(v) {
  if (v >= 0.6) return "#22c55e";
  if (v >= 0.35) return "#f59e0b";
  return "#ef4444";
}

function ClickHandler({ onClick }) {
  useMapEvents({ click: (e) => onClick?.({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function FitTo({ bounds, center, bottomPad = 40 }) {
  const map = useMap();
  const key = JSON.stringify(bounds || center);
  useEffect(() => {
    if (bounds && bounds.length >= 2) map.fitBounds(bounds, { paddingTopLeft: [30, 70], paddingBottomRight: [30, bottomPad], maxZoom: 17 });
    else if (center) map.setView([center.lat, center.lng], Math.max(map.getZoom(), 15));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}

/**
 * routes: scored routes from the backend; the selected one is drawn in safety-coloured segments.
 * path: [{lat,lng}] breadcrumb trail (tracking page).
 */
export default function MapComponent({ me, destination, routes = [], selectedId, path = [], onMapClick, fit, dimmed, bottomPad }) {
  const center = me || destination || { lat: 12.9716, lng: 77.5946 }; // Bengaluru fallback
  const selected = routes.find((r) => r.id === selectedId);
  const bounds = fit === "routes" && selected ? selected.geometry : fit === "path" && path.length > 1 ? path.map((p) => [p.lat, p.lng]) : null;

  return (
    <MapContainer center={[center.lat, center.lng]} zoom={15} className={`map ${dimmed ? "map--dim" : ""}`} zoomControl={false}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ClickHandler onClick={onMapClick} />
      <FitTo bounds={bounds} center={bounds ? null : center} bottomPad={bottomPad} />

      {routes
        .filter((r) => r.id !== selectedId)
        .map((r) => (
          <Polyline key={r.id} positions={r.geometry} pathOptions={{ color: "#64748b", weight: 5, opacity: 0.55, dashArray: "6 8" }} />
        ))}
      {selected && (
        <>
          <Polyline positions={selected.geometry} pathOptions={{ color: "#0f172a", weight: 10, opacity: 0.6 }} />
          {selected.segments.map((s, i) => (
            <Polyline key={i} positions={s.coords} pathOptions={{ color: safetyColor(s.safety), weight: 6, opacity: 0.95 }} />
          ))}
        </>
      )}

      {path.length > 1 && <Polyline positions={path.map((p) => [p.lat, p.lng])} pathOptions={{ color: "#a855f7", weight: 4 }} />}

      {destination && (
        <CircleMarker center={[destination.lat, destination.lng]} radius={9} pathOptions={{ color: "#fff", fillColor: "#0ea5e9", fillOpacity: 1, weight: 3 }}>
          <Tooltip direction="top">Destination</Tooltip>
        </CircleMarker>
      )}
      {me && (
        <>
          {me.accuracy_m && me.accuracy_m < 300 && (
            <CircleMarker center={[me.lat, me.lng]} radius={Math.min(40, me.accuracy_m / 3)} pathOptions={{ stroke: false, fillColor: "#3b82f6", fillOpacity: 0.15 }} />
          )}
          <CircleMarker center={[me.lat, me.lng]} radius={8} pathOptions={{ color: "#fff", fillColor: "#3b82f6", fillOpacity: 1, weight: 3 }} />
        </>
      )}
    </MapContainer>
  );
}
