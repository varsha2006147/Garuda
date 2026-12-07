import { api } from "../services/api";

const CLIP_MS = 15000;

/**
 * Records audio during an SOS in 15-second clips and uploads each one as soon as it
 * finishes, so evidence reaches the server even if the phone is snatched or switched off.
 */
export class SOSRecorder {
  constructor(sessionId, onStatus = () => {}) {
    this.sessionId = sessionId;
    this.onStatus = onStatus;
    this.stream = null;
    this.active = false;
    this.clips = 0;
  }

  async start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      this.onStatus({ supported: false });
      return;
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      this.onStatus({ supported: true, denied: true });
      return;
    }
    this.active = true;
    this.onStatus({ supported: true, recording: true, clips: 0 });
    this._next();
  }

  _next() {
    if (!this.active) return;
    const rec = new MediaRecorder(this.stream);
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = async () => {
      if (chunks.length) {
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        try {
          await api.uploadAudio(this.sessionId, blob);
          this.clips += 1;
          this.onStatus({ supported: true, recording: this.active, clips: this.clips });
        } catch {
          /* keep recording; a later clip may get through */
        }
      }
      this._next();
    };
    rec.start();
    this.timer = setTimeout(() => rec.state !== "inactive" && rec.stop(), CLIP_MS);
    this.current = rec;
  }

  stop() {
    this.active = false;
    clearTimeout(this.timer);
    if (this.current && this.current.state !== "inactive") this.current.stop();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.onStatus({ supported: true, recording: false, clips: this.clips });
  }
}
