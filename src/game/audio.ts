// Tiny synthesized sound effects: no audio files needed.
let ctx: AudioContext | null = null
const ac = () => (ctx ??= new AudioContext())

function tone(type: OscillatorType, from: number, to: number, dur: number, vol: number, delay = 0) {
  const a = ac()
  const t = a.currentTime + delay
  const osc = a.createOscillator()
  const gain = a.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + dur)
  gain.gain.setValueAtTime(vol, t)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(gain).connect(a.destination)
  osc.start(t)
  osc.stop(t + dur)
}

/** Call from a tap/click: mobile browsers only allow audio after a user gesture. */
export function unlockAudio() {
  ac().resume().catch(() => {})
}

export function playZap() {
  tone('sawtooth', 1600, 180, 0.12, 0.05)
}

/** Two-note chime; climbs in pitch with the combo multiplier. */
export function playTag(multiplier = 1) {
  const base = 660 * Math.pow(1.12, multiplier - 1)
  tone('sine', base, base, 0.08, 0.12)
  tone('sine', base * 1.5, base * 1.5, 0.14, 0.12, 0.07)
}

export function playGold() {
  ;[880, 1100, 1320, 1760].forEach((f, i) => tone('triangle', f, f, 0.12, 0.1, i * 0.06))
}

/** Drone launching an orb: soft low "bloop". */
export function playOrb() {
  tone('sine', 320, 520, 0.18, 0.05)
}

/** Player tagged: descending buzz. */
export function playTagged() {
  tone('square', 440, 110, 0.35, 0.06)
}
