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
  tone('sawtooth', 1600, 180, 0.12, 0.06)
}

export function playTag() {
  tone('sine', 880, 880, 0.08, 0.12)
  tone('sine', 1320, 1320, 0.14, 0.12, 0.07)
}
