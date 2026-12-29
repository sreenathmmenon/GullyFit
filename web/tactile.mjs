/* Tactile Instrument Physics: zero-dependency Web Audio micro-sounds & gentle haptics.
   Inspired by Things 3 and Teenage Engineering; muteable in one tap and safe in headless envs. */

let ctx = null

export function tactileEnabled() {
  try {
    return localStorage.getItem('gfTactile') !== 'off'
  } catch {
    return true
  }
}

export function setTactileEnabled(on) {
  try {
    localStorage.setItem('gfTactile', on ? 'on' : 'off')
  } catch {}
}

function audio() {
  if (!tactileEnabled()) return null
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext
  if (!AC) return null
  if (!ctx) {
    try {
      ctx = new AC()
    } catch {
      return null
    }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

function pulse(pattern) {
  if (!tactileEnabled()) return
  try {
    navigator?.vibrate?.(pattern)
  } catch {}
}

function tone(freq, duration, { type = 'sine', gain = 0.045, delay = 0, endFreq = null } = {}) {
  const ac = audio()
  if (!ac) return
  try {
    const t0 = ac.currentTime + delay
    const osc = ac.createOscillator()
    const amp = ac.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t0)
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration)
    amp.gain.setValueAtTime(0.0001, t0)
    amp.gain.linearRampToValueAtTime(gain, t0 + 0.008)
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
    osc.connect(amp).connect(ac.destination)
    osc.start(t0)
    osc.stop(t0 + duration + 0.02)
  } catch {}
}

// Crisp 12ms mechanical detent for Watch HUD steppers & pill toggles
export function tick() {
  pulse(8)
  tone(640, 0.028, { type: 'triangle', gain: 0.032, endFreq: 420 })
}

// Weighted lock-in tone for confirming a working set or checking off a habit
export function confirm() {
  pulse([10, 24, 14])
  tone(520, 0.075, { type: 'sine', gain: 0.05 })
  tone(780, 0.11, { type: 'sine', gain: 0.045, delay: 0.055 })
}

// Warm resonant double chime when rest countdown finishes
export function ready() {
  pulse([18, 40, 18])
  tone(440, 0.16, { type: 'sine', gain: 0.06 })
  tone(660, 0.22, { type: 'sine', gain: 0.055, delay: 0.14 })
}

// Calm 3-note harmonic Peak-End completion triad for Session Stamp
export function stamp() {
  pulse([14, 30, 22])
  tone(440, 0.18, { type: 'sine', gain: 0.055 })
  tone(554.37, 0.2, { type: 'sine', gain: 0.05, delay: 0.09 })
  tone(659.25, 0.34, { type: 'sine', gain: 0.055, delay: 0.18 })
}
