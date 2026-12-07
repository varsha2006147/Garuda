import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { SOSRecorder } from "./components/Audiorecorder";
import CompanionMode from "./components/CompanionMode";
import EmergencyContactsSetup from "./components/EmergencyContactsSetup";
import LiveNavigation from "./components/LiveNavigation";
import OnboardingStep2 from "./components/OnboardingStep2";
import PersonalProfileSetup from "./components/PersonalProfileSetup";
import PreJourneySetup from "./components/PreJourneySetup";
import RouteSelection from "./components/RouteSelection";
import SOSTriggered from "./components/SOSTriggered";
import SplashScreen from "./components/SplashScreen";
import Track from "./pages/Track";
import { api, getSavedUser, getToken } from "./services/api";
import { getPosition, LiveTracker, readBattery } from "./utils/tracker";

const GarudaContext = createContext(null);
export const useGaruda = () => useContext(GarudaContext);

function GarudaProvider({ children }) {
  const [user, setUser] = useState(getSavedUser());
  const [contacts, setContacts] = useState([]);
  const [position, setPosition] = useState(null);
  const [active, setActive] = useState(null); // live tracking session (trip or SOS)
  const [link, setLink] = useState({ online: true, sentAt: null, battery: null });
  const [error, setError] = useState("");

  // Journey planning state shared by the "Before you leave" → route → navigation screens
  const [dest, setDest] = useState(null); // {lat,lng,label}
  const [plan, setPlan] = useState(null); // backend RouteResponse
  const [selectedId, setSelectedId] = useState(null);
  const [prefs, setPrefs] = useState({ share: true, audio: false });

  const [rec, setRec] = useState({}); // audio recorder status
  const tracker = useRef(null);
  const recorder = useRef(null);
  const navigate = useNavigate();
  const navRef = useRef(navigate);
  navRef.current = navigate;

  const stopTracker = () => {
    tracker.current?.stop();
    tracker.current = null;
  };

  const startRecording = useCallback((sessionId) => {
    if (recorder.current) return;
    recorder.current = new SOSRecorder(sessionId, setRec);
    recorder.current.start();
  }, []);

  const stopRecording = useCallback(() => {
    recorder.current?.stop();
    recorder.current = null;
  }, []);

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

  // Show the user's position even when not tracking.
  useEffect(() => {
    if (!navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (p) => setPosition({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy_m: p.coords.accuracy }),
      () => {},
      { enableHighAccuracy: true, maximumAge: 10000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  // On load / sign-in: refresh contacts and resume an SOS or trip that was running before a reload.
  const userId = user?.id;
  useEffect(() => {
    if (!getToken()) return;
    api.contacts().then(setContacts).catch(() => {});
    api
      .active()
      .then((s) => {
        if (s && !tracker.current) {
          startTracker(s);
          if (s.mode === "sos") {
            startRecording(s.id);
            navRef.current("/sos");
          }
        }
      })
      .catch(() => {});
  }, [userId, startTracker, startRecording]);

  useEffect(
    () => () => {
      stopTracker();
      recorder.current?.stop();
    },
    []
  );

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
      stopRecording(); // a trip recording (if any) belongs to the old session
      startTracker(s);
      startRecording(s.id);
      return s;
    } catch (e) {
      setError(e.status === 400 ? "No emergency contacts yet — SOS can't alert anyone. Call 112." : `Couldn't reach the Garuda server (${e.message}). Call 112 now.`);
      return null;
    }
  };

  const startTrip = async () => {
    setError("");
    const [fix, battery] = await Promise.all([currentFix(), readBattery()]);
    const s = await api.startTrip({
      start: fix ? { lat: fix.lat, lng: fix.lng } : null,
      destination: dest ? { lat: dest.lat, lng: dest.lng } : null,
      destination_label: dest ? dest.label.split(",")[0] : "",
      battery_pct: battery.battery_pct ?? null,
    });
    startTracker(s);
    if (prefs.audio) startRecording(s.id);
    return s;
  };

  const endSession = async () => {
    stopRecording();
    if (!active) return;
    await api.endSession(active.id).catch(() => {});
    stopTracker();
    setActive(null);
  };

  const value = {
    user, setUser, contacts, setContacts, position, active, link, error, setError, rec,
    dest, setDest, plan, setPlan, selectedId, setSelectedId, prefs, setPrefs,
    triggerSOS, startTrip, endSession,
  };
  return <GarudaContext.Provider value={value}>{children}</GarudaContext.Provider>;
}

function RequireUser({ children }) {
  return getToken() ? children : <Navigate to="/welcome" replace />;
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
              <div className="App">
                <Routes>
                  <Route path="/welcome" element={<SplashScreen />} />
                  <Route path="/onboarding" element={<OnboardingStep2 />} />
                  <Route path="/setup/profile" element={<PersonalProfileSetup />} />
                  <Route path="/setup/contacts" element={<RequireUser><EmergencyContactsSetup /></RequireUser>} />
                  <Route path="/" element={<RequireUser><PreJourneySetup /></RequireUser>} />
                  <Route path="/routes" element={<RequireUser><RouteSelection /></RequireUser>} />
                  <Route path="/navigate" element={<RequireUser><LiveNavigation /></RequireUser>} />
                  <Route path="/companion" element={<RequireUser><CompanionMode /></RequireUser>} />
                  <Route path="/sos" element={<RequireUser><SOSTriggered /></RequireUser>} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </div>
            </GarudaProvider>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
