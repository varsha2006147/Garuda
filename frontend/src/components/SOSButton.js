import { useEffect, useRef, useState } from "react";

const HOLD_MS = 1500;

/**
 * Press and hold for 1.5 s to trigger, so it can't fire from a pocket tap.
 * size: "nav" (72px, live navigation), "compact" (top bars).
 */
export default function SOSButton({ onTrigger, disabled, compact }) {
  const [progress, setProgress] = useState(0);
  const start = useRef(null);
  const raf = useRef(null);

  const tick = () => {
    const p = Math.min(1, (performance.now() - start.current) / HOLD_MS);
    setProgress(p);
    if (p >= 1) {
      start.current = null;
      setProgress(0);
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
      onTrigger();
      return;
    }
    raf.current = requestAnimationFrame(tick);
  };

  const down = (e) => {
    if (disabled) return;
    e.preventDefault();
    start.current = performance.now();
    if (navigator.vibrate) navigator.vibrate(40);
    raf.current = requestAnimationFrame(tick);
  };

  const up = () => {
    cancelAnimationFrame(raf.current);
    start.current = null;
    setProgress(0);
  };

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  return (
    <button
      className={`sos-hold ${compact ? "sos-hold--compact" : ""}`}
      style={{ "--p": `${progress * 360}deg` }}
      onPointerDown={down}
      onPointerUp={up}
      onPointerLeave={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="Press and hold for SOS"
      title="Press and hold for SOS"
      disabled={disabled}
    >
      <span>SOS</span>
      {!compact && <small>{progress > 0 ? "keep holding" : "hold"}</small>}
    </button>
  );
}
