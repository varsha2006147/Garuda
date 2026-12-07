// Helpers that turn a scored route + the live GPS position into what the navigation screens show.

const WALK_MPS = 1.3;

export function distanceM(a, b) {
  const R = 6371000;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function scoreColor(score10) {
  if (score10 >= 7) return "#1d9e75";
  if (score10 >= 4.5) return "#ffb800";
  return "#e53935";
}

export function fmtDist(m) {
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`;
}

export function routeTags(r) {
  const tags = [`${Math.round(r.busy_fraction * 100)}% busy`, `${r.open_places_nearby} open places`];
  if (r.police_nearby) tags.push(`${r.police_nearby} police nearby`);
  if (r.lit_fraction > 0) tags.push(`${Math.round(r.lit_fraction * 100)}% lit`);
  if (r.label === "fastest") tags.unshift("Fastest");
  return tags;
}

export function routeRisk(r) {
  return r.longest_quiet_stretch_m >= 80 ? `One quiet stretch — ${Math.round(r.longest_quiet_stretch_m)} m` : null;
}

/**
 * Where am I on the route, how far is left, and what's coming up?
 * Returns null when there is no route or position.
 */
export function progressOn(route, pos) {
  if (!route || !pos) return null;
  const g = route.geometry;
  const here = [pos.lat, pos.lng];
  let best = 0;
  let bestD = Infinity;
  g.forEach((p, i) => {
    const d = distanceM(p, here);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  let remaining = 0;
  for (let i = best; i < g.length - 1; i++) remaining += distanceM(g[i], g[i + 1]);
  const total = route.distance_m || 1;

  // Safety of the segment we're on and the next quiet one ahead
  let current = null;
  let quietAhead = null;
  for (const seg of route.segments) {
    const segIdxDist = distanceM(seg.coords[0], g[best]); // straight-line approximation
    const mine = seg.coords.some((c) => distanceM(c, here) < 60);
    if (mine && !current) current = seg;
    if (current && seg !== current && seg.safety < 0.35 && !quietAhead) {
      quietAhead = { seg, inM: Math.max(0, segIdxDist) };
    }
  }
  return {
    offRouteM: bestD,
    remainingM: remaining,
    // scale the router's own walking time, so this matches the route card
    remainingMin: Math.max(1, Math.round(((route.duration_s || remaining / WALK_MPS) * (remaining / total)) / 60)),
    fractionDone: Math.min(1, Math.max(0, 1 - remaining / total)),
    current,
    quietAhead,
    arrived: remaining < 40,
  };
}

export function guidance(prog) {
  if (!prog) return { title: "Waiting for GPS…", note: "Keep this screen open while you walk." };
  if (prog.arrived) return { title: "You've arrived", note: "Tap ✓ to tell your contacts you reached safely." };
  if (prog.offRouteM > 80) return { title: "You're off the safe route", note: `About ${fmtDist(prog.offRouteM)} away — head back to the green line.` };
  if (prog.quietAhead && prog.quietAhead.inM < 400)
    return { title: "Stay on the highlighted route", note: `Quiet stretch in about ${fmtDist(prog.quietAhead.inM)} — stay alert or open Companion.` };
  if (prog.current && prog.current.safety < 0.35) return { title: "Quiet stretch now", note: "Keep moving towards the busier street ahead." };
  return { title: "Stay on the highlighted route", note: "Busy, open places around you." };
}
