import { tier } from "../utils/journey";

/**
 * A route drawn as a straight line diagram, like a railway line map:
 * start on the left, destination on the right, each ~200 m stretch lit or dark.
 * `progress` (0..1) places a "you are here" marker.
 */
export default function RouteStrip({ route, progress }) {
  const segs = route.segments;
  const quiet = segs.filter((s) => tier(s.safety) === "quiet").length;
  const label = `Route diagram: ${segs.length - quiet} of ${segs.length} stretches have people around`;
  return (
    <div className="strip" role="img" aria-label={label}>
      <span className="strip__end" />
      {segs.map((s, i) => (
        <span key={i} className={`strip__seg strip__seg--${tier(s.safety)}`} />
      ))}
      <span className="strip__end strip__end--dest" />
      {progress != null && <span className="strip__you" style={{ left: `calc(6px + (100% - 12px) * ${Math.min(1, Math.max(0, progress))})` }} />}
    </div>
  );
}

export function StripLegend() {
  return (
    <div className="legend" aria-hidden="true">
      <span><i className="strip__seg--busy" /> Busy</span>
      <span><i className="strip__seg--some" /> Some people</span>
      <span><i className="strip__seg--quiet" /> Quiet</span>
    </div>
  );
}
