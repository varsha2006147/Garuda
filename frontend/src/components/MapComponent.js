import { useEffect } from "react";
import { CircleMarker, MapContainer, Polyline, TileLayer, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { TIER_COLOR, tier } from "../utils/journey";

function ClickHandler({ onClick }) {
  useMapEvents({ click: (e) => onClick?.({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function FitTo({ bounds, center, bottomPad = 40 }) {
  const map = useMap();
  const key = JSON.stringify(bounds || center);
  useEffect(() => {
    if (bounds && bounds.length >= 2) map.fitBounds(bounds, { paddingTopLeft: [30, 80], paddingBottomRight: [30, bottomPad], maxZoom: 17 });
    else if (center) map.setView([center.lat, center.lng], Math.max(map.getZoom(), 15));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}

/**
 * Night map. The selected route is drawn the way a street looks at night:
 * busy stretches glow sodium-amber, quiet ones are dim and dashed.
 */
export default function MapComponent({ me, destination, routes = [], selectedId, path = [], onMapClick, fit, bottomPad }) {
  const center = me || destination || { lat: 12.9716, lng: 77.5946 }; // Bengaluru
  const selected = routes.find((r) => r.id === selectedId);
  const bounds = fit === "routes" && selected ? selected.geometry : fit === "path" && path.length > 1 ? path.map((p) => [p.lat, p.lng]) : null;

  return (
    <MapContainer center={[center.lat, center.lng]} zoom={15} className="map" zoomControl={false} attributionControl>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        subdomains="abcd"
      />
      <ClickHandler onClick={onMapClick} />
      <FitTo bounds={bounds} center={bounds ? null : center} bottomPad={bottomPad} />

      {routes
        .filter((r) => r.id !== selectedId)
        .map((r) => (
          <Polyline key={r.id} positions={r.geometry} pathOptions={{ color: "#a3a8c3", weight: 3, opacity: 0.35, dashArray: "2 8" }} />
        ))}

      {selected &&
        selected.segments.map((s, i) =>
          tier(s.safety) === "busy" ? (
            <Polyline key={`g${i}`} positions={s.coords} pathOptions={{ color: TIER_COLOR.busy, weight: 16, opacity: 0.18, lineCap: "round" }} />
          ) : null
        )}
      {selected &&
        selected.segments.map((s, i) => {
          const t = tier(s.safety);
          return (
            <Polyline
              key={i}
              positions={s.coords}
              pathOptions={{ color: TIER_COLOR[t], weight: t === "quiet" ? 4 : 6, opacity: 1, dashArray: t === "quiet" ? "6 8" : null, lineCap: "round" }}
            />
          );
        })}

      {path.length > 1 && <Polyline positions={path.map((p) => [p.lat, p.lng])} pathOptions={{ color: "#6aa8ff", weight: 4 }} />}

      {destination && (
        <CircleMarker center={[destination.lat, destination.lng]} radius={8} pathOptions={{ color: "#141414", weight: 3, fillColor: "#ffd21f", fillOpacity: 1 }} />
      )}
      {me && (
        <>
          {me.accuracy_m && me.accuracy_m < 300 && (
            <CircleMarker center={[me.lat, me.lng]} radius={Math.min(40, me.accuracy_m / 3)} pathOptions={{ stroke: false, fillColor: "#6aa8ff", fillOpacity: 0.15 }} />
          )}
          <CircleMarker center={[me.lat, me.lng]} radius={8} pathOptions={{ color: "#161a2e", weight: 3, fillColor: "#6aa8ff", fillOpacity: 1 }} />
        </>
      )}
    </MapContainer>
  );
}
