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

export function fmtDist(m) {
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`;
}

/** Plain-language facts for a route card, most important first. */
export function routeFacts(r) {
  const facts = [
    { text: `People around for ${Math.round(r.busy_fraction * 100)}% of the walk` },
    { text: `${r.open_places_nearby} shops and places open on the way` },
  ];
  if (r.police_nearby) facts.push({ text: `Passes ${r.police_nearby} police station${r.police_nearby === 1 ? '' : 's'}` });
  if (r.longest_quiet_stretch_m >= 80) facts.push({ text: `Longest quiet stretch is ${Math.round(r.longest_quiet_stretch_m)} m`, warn: true });
  else facts.push({ text: 'No long quiet stretches' });
  return facts;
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
  if (!prog) return { title: 'Finding you on the map', note: 'Keep this screen open while you walk.' };
  if (prog.arrived) return { title: "You're here", note: 'Tap "I\'ve reached" so your contacts know you are safe.' };
  if (prog.offRouteM > 80) return { title: 'Head back to the lit route', note: `You are about ${fmtDist(prog.offRouteM)} off it.` };
  if (prog.quietAhead && prog.quietAhead.inM < 400)
    return { title: `Quiet stretch in ${fmtDist(prog.quietAhead.inM)}`, note: 'Keep a steady pace, or open Companion to have someone with you.' };
  if (prog.current && prog.current.safety < 0.35) return { title: 'Quiet stretch now', note: 'The next busy street is just ahead.' };
  return { title: 'Stay on the lit route', note: 'People and open places around you.' };
}

/** Three tiers the whole UI speaks in: busy (lit), some people, quiet (dark). */
export function tier(safety) {
  if (safety >= 0.6) return 'busy';
  if (safety >= 0.35) return 'some';
  return 'quiet';
}

export const TIER_COLOR = { busy: '#ffc94d', some: '#b9862f', quiet: '#5a6190' };
export const TIER_LABEL = { busy: 'Busy, places open', some: 'Some people around', quiet: 'Quiet stretch' };
