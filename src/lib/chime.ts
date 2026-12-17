/**
 * One shared AudioContext for the "your stop is next" chime. iPhone only lets a page play sound
 * after a tap, so `unlockAudio()` is called from the "Ride with me" tap; later chimes reuse it.
 */
let ctx: AudioContext | null = null;

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    try {
      ctx = new Ctx();
    } catch {
      return null;
    }
  }
  return ctx;
}

/** Call inside a tap handler: resumes audio and plays a silent blip so iOS allows sound later. */
export function unlockAudio() {
  const c = context();
  if (!c) return;
  void c.resume().catch(() => {});
  try {
    const src = c.createBufferSource();
    src.buffer = c.createBuffer(1, 1, 22050);
    src.connect(c.destination);
    src.start(0);
  } catch {
    // ignore
  }
}

/** A short two-note chime. Silent if audio was never unlocked or isn't supported. */
export function chime() {
  const c = context();
  if (!c) return;
  try {
    void c.resume().catch(() => {});
    [880, 660].forEach((f, i) => {
      const o = c.createOscillator();
      const g = c.createGain();
      const t0 = c.currentTime + i * 0.25;
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
      o.connect(g).connect(c.destination);
      o.start(t0);
      o.stop(t0 + 0.25);
    });
  } catch {
    // no sound is fine
  }
}
