import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import Home from "./pages/Home";
import Profile from "./pages/Profile";
import SOSPage from "./pages/SOSPage";
import Track from "./pages/Track";
import { api, getSavedUser, getToken } from "./services/api";
import { getPosition, LiveTracker, readBattery } from "./utils/tracker";

const GarudaContext = createContext(null);
export const useGaruda = () => useContext(GarudaContext);

function GarudaProvider({ children }) {
  const [user, setUser] = useState(getSavedUser());
  const [contacts, setContacts] = useState([]);
  const [position, setPosition] = useState(null);
  const [active, setActive] = useState(null); // tracking session
  const [link, setLink] = useState({ online: true, sentAt: null, battery: null });
  const [error, setError] = useState("");
  const tracker = useRef(null);
  const navigate = useNavigate();

  const stopTracker = () => {
    tracker.current?.stop();
    tracker.current = null;
  };

  const startTracker = useCallback((session) => {
    stopTracker();
    tracker.current = new LiveTracker(session, {
      onUpdate: (u) => {
        if (u.position) setPosition(u.position);
        if (u.ended) setActive(null);
        if (u.sentAt || u.online === false) setLink((l) => ({ ...l, ...u }));
      },
      onError: (e) => setError(e.message),
    });
    tracker.current.start();
    setActive(session);
  }, []);

  // Show the user's position on the map even when not tracking.
  useEffect(() => {
    if (!navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (p) => setPosition({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy_m: p.coords.accuracy }),
      () => {},
      { enableHighAccuracy: true, maximumAge: 10000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  // On load / sign-in: refresh contacts and resume any SOS/trip that was running before a reload.
  // (navigate is read through a ref: its identity changes on every route change, which
  // must not restart the tracker.)
  const navRef = useRef(navigate);
  navRef.current = navigate;
  const userId = user?.id;
  useEffect(() => {
    if (!getToken()) return;
    api.contacts().then(setContacts).catch(() => {});
    api
      .active()
      .then((s) => {
        if (s && !tracker.current) {
          startTracker(s);
          if (s.mode === "sos") navRef.current("/sos");
        }
      })
      .catch(() => {});
  }, [userId, startTracker]);

  useEffect(() => stopTracker, []);

  const currentFix = async () => {
    if (position) return position;
    try {
      return await getPosition({ timeout: 6000 });
    } catch {
      return null;
    }
  };

  const triggerSOS = async () => {
    setError("");
    navigate("/sos");
    const [fix, battery] = await Promise.all([currentFix(), readBattery()]);
    try {
      const s = await api.sos({ start: fix ? { lat: fix.lat, lng: fix.lng } : null, battery_pct: battery.battery_pct ?? null });
      startTracker(s);
      return s;
    } catch (e) {
      setError(e.status === 400 ? "Add an emergency contact first — SOS can't alert anyone yet." : `SOS server unreachable: ${e.message}. Call 112 now.`);
      return null;
    }
  };

  const startTrip = async (destination, label) => {
    setError("");
    const [fix, battery] = await Promise.all([currentFix(), readBattery()]);
    const s = await api.startTrip({
      start: fix ? { lat: fix.lat, lng: fix.lng } : null,
      destination,
      destination_label: label || "",
      battery_pct: battery.battery_pct ?? null,
    });
    startTracker(s);
    return s;
  };

  const endSession = async () => {
    if (!active) return;
    await api.endSession(active.id).catch(() => {});
    stopTracker();
    setActive(null);
  };

  const value = { user, setUser, contacts, setContacts, position, active, link, error, setError, triggerSOS, startTrip, endSession };
  return <GarudaContext.Provider value={value}>{children}</GarudaContext.Provider>;
}

function RequireUser({ children }) {
  return getToken() ? children : <Navigate to="/profile" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public page for emergency contacts — no login, no tracker */}
        <Route path="/track/:token" element={<Track />} />
        <Route
          path="*"
          element={
            <GarudaProvider>
              <Routes>
                <Route path="/profile" element={<Profile />} />
                <Route path="/sos" element={<RequireUser><SOSPage /></RequireUser>} />
                <Route path="/" element={<RequireUser><Home /></RequireUser>} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </GarudaProvider>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
