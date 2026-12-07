import { safetyColor } from "./MapComponent";

function fmtDist(m) {
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
}

export default function RouteCard({ route, selected, onSelect }) {
  const score = route.safety_score;
  const color = safetyColor(score / 100);
  return (
    <button className={`route-card ${selected ? "route-card--selected" : ""}`} onClick={() => onSelect(route.id)}>
      <div className="route-card__score" style={{ borderColor: color, color }}>
        {score}
      </div>
      <div className="route-card__body">
        <div className="route-card__title">
          {route.label === "safest" && <span className="tag tag--safe">Safest</span>}
          {route.label === "fastest" && <span className="tag">Fastest</span>}
          <span>
            {Math.round(route.duration_s / 60)} min · {fmtDist(route.distance_m)}
          </span>
        </div>
        {selected && (
          <ul className="route-card__reasons">
            {route.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        )}
      </div>
    </button>
  );
}
