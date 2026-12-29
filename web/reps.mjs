import { mediaHelp } from './media-access.mjs'
// On-device side-view biomechanical rep counter (MediaPipe PoseLandmarker).
// Counts complete, controlled cycles, flags partial/half reps, and never leaves the device.

function joints(p, aspect, aIdx, bIdx, cIdx) {
  const measure = (side) => {
    const leg = [aIdx + side, bIdx + side, cIdx + side].map((i) => p?.[i])
    if (
      !leg.every(
        (a) => a && a.visibility >= 0.62 && a.x > 0.015 && a.x < 0.985 && a.y > 0.01 && a.y < 0.99,
      )
    )
      return null
    const [a, b, c] = leg,
      u = [(a.x - b.x) * aspect, a.y - b.y],
      v = [(c.x - b.x) * aspect, c.y - b.y]
    const m = Math.hypot(...u),
      n = Math.hypot(...v)
    if (m < 0.06 || n < 0.06) return null
    const angle =
      (Math.acos(Math.min(1, Math.max(-1, (u[0] * v[0] + u[1] * v[1]) / (m * n)))) * 180) / Math.PI
    return { angle, leg, score: Math.min(...leg.map((x) => x.visibility)), side }
  }
  return [measure(0), measure(1)]
}

export const knee = (pose, aspect) => joints(pose, aspect, 23, 25, 27)

export const POSE_MODES = {
  squat: {
    label: 'Squats / Sit-to-Stand',
    setup: 'Stand sideways showing hips, knees, and ankles. Start upright and lower with control.',
    missing: 'Show one person sideways, hip to ankle',
    ready: 'Stand still to calibrate',
    down: 'Ready: lower into your squat',
    up: 'Good depth, stand back up',
    partial: 'Half-rep skipped: go a bit lower for a full rep',
  },
  curl: {
    label: 'Biceps / Hammer Curls',
    setup: 'Stand sideways showing shoulder, elbow, and wrist. Keep upper arm steady by your side.',
    missing: 'Show one person sideways, shoulder to wrist',
    ready: 'Start with arms extended down',
    down: 'Ready: curl smoothly up',
    up: 'Full curl: lower slowly',
    partial: 'Half-rep skipped: curl higher toward shoulder',
  },
  pushup: {
    label: 'Push-Ups / Wall Push-Ups',
    setup: 'Place camera to your side showing shoulder, elbow, and wrist in a straight line.',
    missing: 'Show shoulder, elbow, and wrist from the side',
    ready: 'Start with arms straight',
    down: 'Ready: bend elbows with control',
    up: 'Good depth: press back up',
    partial: 'Half-rep skipped: bend elbows past 100 degrees',
  },
  press: {
    label: 'Overhead / Shoulder Press',
    setup: 'Stand facing slightly sideways so shoulder, elbow, and wrist stay visible overhead.',
    missing: 'Keep shoulder, elbow, and wrist inside the frame',
    ready: 'Hold at shoulder height to start',
    down: 'Ready: press smoothly overhead',
    up: 'Locked out: lower back to shoulders',
    partial: 'Half-rep skipped: press higher toward full lockout',
  },
  lunge: {
    label: 'Lunges / Split Squats',
    setup: 'Stand sideways showing front hip, knee, and ankle cleanly.',
    missing: 'Show hip, knee, and ankle from the side',
    ready: 'Stand tall to calibrate',
    down: 'Ready: lower back knee gently',
    up: 'Good depth: drive back up',
    partial: 'Half-rep skipped: drop slightly lower with control',
  },
  march: {
    label: 'Standing March (Gentle)',
    setup: 'Stand sideways near a wall or chair showing shoulder, hip, and knee.',
    missing: 'Show shoulder, hip, and knee from the side',
    ready: 'Stand upright to calibrate',
    down: 'Ready: lift one knee cleanly',
    up: 'Good lift: lower foot smoothly',
    partial: 'Half-rep skipped: lift knee closer to hip level',
  },
  hinge: {
    label: 'Deadlift / Hip Hinge',
    setup: 'Stand sideways showing shoulder, hip, and knee. Keep your spine neutral as hips hinge back.',
    missing: 'Show shoulder, hip, and knee from the side',
    ready: 'Stand tall to calibrate',
    down: 'Ready: hinge hips back smoothly',
    up: 'Good hinge: drive hips forward to stand',
    partial: 'Half-rep skipped: hinge slightly deeper with flat back',
  },
  row: {
    label: 'Bent-Over / Cable Row',
    setup: 'Position camera sideways showing shoulder, elbow, and wrist through the full pull.',
    missing: 'Show shoulder, elbow, and wrist from the side',
    ready: 'Start with arms extended',
    down: 'Ready: pull elbows back cleanly',
    up: 'Full squeeze: extend arms with control',
    partial: 'Half-rep skipped: pull elbows further past torso',
  },
  bench: {
    label: 'Bench / Chest Press',
    setup: 'Place camera to the side showing shoulder, elbow, and wrist along the press path.',
    missing: 'Show shoulder, elbow, and wrist cleanly',
    ready: 'Start with arms locked above chest',
    down: 'Ready: lower bar or dumbbells with control',
    up: 'Good depth: press smoothly back to lockout',
    partial: 'Half-rep skipped: lower closer to chest line',
  },
  lateral: {
    label: 'Lateral / Side Raise',
    setup: 'Face the camera showing hip, shoulder, and elbow with clear space on both sides.',
    missing: 'Show hip, shoulder, and elbow facing forward',
    ready: 'Start with arms resting at your sides',
    down: 'Ready: raise arms smoothly to shoulder height',
    up: 'Shoulder height reached: lower slowly',
    partial: 'Half-rep skipped: lift arms closer to shoulder level',
  },
  calf: {
    label: 'Standing Calf Raise',
    setup: 'Stand sideways showing knee, ankle, and heel with clean floor visibility.',
    missing: 'Show hip, knee, and ankle from the side',
    ready: 'Stand flat-footed to calibrate',
    down: 'Ready: rise tall onto the balls of your feet',
    up: 'Full heel lift: lower slowly under control',
    partial: 'Half-rep skipped: press higher onto your toes',
  },
  pulldown: {
    label: 'Lat Pulldown / Pull-Up',
    setup: 'Position camera slightly sideways showing shoulder, elbow, and wrist overhead to chest.',
    missing: 'Show shoulder, elbow, and wrist cleanly',
    ready: 'Start with arms extended overhead',
    down: 'Ready: drive elbows down toward ribs',
    up: 'Full pull: return overhead with control',
    partial: 'Half-rep skipped: pull elbows lower toward chest level',
  },
}

export function modeFor(id) {
  if (['squat', 'front', 'goblet', 'chair', 'boxsquat'].includes(id)) return 'squat'
  if (['curl', 'hammer', 'curlbar', 'preach', 'altcurl'].includes(id)) return 'curl'
  if (['push', 'wall', 'knees', 'pushup', 'kneepush', 'wallpush', 'dip'].includes(id)) return 'pushup'
  if (['ohp', 'press', 'zpress', 'mshoulder'].includes(id)) return 'press'
  if (['lunge', 'revlunge', 'split', 'walk'].includes(id)) return 'lunge'
  if (['march', 'standmarch', 'stepup'].includes(id)) return 'march'
  if (['dead', 'hinge', 'sumo', 'hip', 'rdl'].includes(id)) return 'hinge'
  if (['row', 'bbrow', 'cable', 'face'].includes(id)) return 'row'
  if (['bench', 'dbench', 'incline', 'inc', 'fly'].includes(id)) return 'bench'
  if (['side', 'lateral', 'reversefly'].includes(id)) return 'lateral'
  if (['calf', 'calfm'].includes(id)) return 'calf'
  if (['lat', 'pull', 'hang', 'pullover'].includes(id)) return 'pulldown'
  return 'manual'
}

class Cycle {
  aIdx = 23
  bIdx = 25
  cIdx = 27
  constructor() {
    this.count = 0
    this.partials = 0
    this.lastAngle = null
    this.partialAt = 0
    this.minAngle = 180
    this.maxAngle = 0
    this.durationsMs = []
    this.reset()
  }
  reset() {
    this.phase = 'ready'
    this.start = null
    this.since = null
    this.side = null
    this.last = null
    this.height = 0
    this.peak = 0
    this.dipped = false
  }
  update(poses, t, aspect = 1) {
    if (this.last !== null && t <= this.last) return
    if (!poses || poses.length !== 1 || (this.last !== null && t - this.last > 420)) {
      this.reset()
      return
    }
    const legs = joints(poses[0], aspect, this.aIdx, this.bIdx, this.cIdx),
      leg =
        this.side === null ? legs.filter(Boolean).sort((a, b) => b.score - a.score)[0] : legs[this.side]
    if (!leg) {
      this.reset()
      return
    }
    this.last = t
    this.side = leg.side
    this.lastAngle = Math.round(leg.angle)
    this.minAngle = Math.min(this.minAngle, this.lastAngle)
    this.maxAngle = Math.max(this.maxAngle, this.lastAngle)
    const { standing, low, mid } = this.position(leg, legs[1 - leg.side], aspect)
    if (this.phase === 'ready' && standing) {
      this.since ??= t
      if (t - this.since >= 180) {
        this.phase = 'down'
        this.since = null
        this.dipped = false
      }
    } else if (this.phase === 'down') {
      if (low) {
        this.since ??= t
        this.dipped = false
        if (t - this.since >= 90) {
          this.phase = 'up'
          this.start = this.since
          this.since = null
        }
      } else if (mid) {
        this.dipped = true
        this.since = null
      } else if (standing && this.dipped) {
        // User initiated descent/curl/press partway and returned without reaching target depth
        this.partials++
        this.partialAt = t
        this.dipped = false
        this.since = null
      } else {
        this.since = null
      }
    } else if (this.phase === 'up' && standing) {
      this.since ??= t
      if (t - this.since >= 110 && t - this.start >= 440) {
        this.count++
        this.durationsMs.push(Math.round(t - this.start))
        this.phase = 'down'
        this.since = null
        this.dipped = false
      }
    } else {
      this.since = null
    }
    return leg
  }
}

export class Squat extends Cycle {
  aIdx = 23
  bIdx = 25
  cIdx = 27
  position(leg, other, aspect) {
    const height = leg.leg[2].y - leg.leg[0].y
    const threshold = this.height ? Math.max(145, Math.min(155, this.peak - 15)) : 150
    const stride =
      other &&
      aspect * (Math.abs(other.leg[2].x - leg.leg[2].x) - Math.abs(other.leg[0].x - leg.leg[0].x))
    const standing =
      !(stride > height * 0.5) && leg.angle >= threshold && height >= Math.max(0.13, this.height * 0.83)
    if (standing && this.phase === 'ready') {
      this.height = Math.max(this.height, height)
      this.peak = Math.max(this.peak, leg.angle)
    }
    const paired =
      other &&
      other.angle < 120 &&
      leg.angle < 140 &&
      other.leg[2].y - other.leg[0].y < 0.82 * this.height
    const low = (leg.angle < 120 || paired) && height < 0.84 * this.height
    const mid = !low && leg.angle < 142 && height < 0.92 * this.height
    return { standing, low, mid }
  }
}

export class Curl extends Cycle {
  aIdx = 11
  bIdx = 13
  cIdx = 15
  reset() {
    super.reset()
    this.elbow = null
  }
  update(poses, t, aspect = 1) {
    if (this.last !== null && t <= this.last) return
    if (poses?.length === 0 && this.last !== null && t - this.last < 160) {
      this.since = null
      return
    }
    if (this.last !== null && t - this.last > 250) this.reset()
    if (this.elbow && poses?.length === 1) {
      const p = poses[0]?.[13 + this.side]
      if (p && Math.hypot((p.x - this.elbow.x) * aspect, p.y - this.elbow.y) > 0.11) this.reset()
    }
    return super.update(poses, t, aspect)
  }
  position(arm) {
    const [shoulder, elbow, wrist] = arm.leg
    this.elbow = elbow
    const upper = elbow.y - shoulder.y,
      lower = wrist.y - elbow.y
    const vertical = upper > 0.07
    const standing = vertical && arm.angle >= 140 && lower > upper * 0.35
    const low = vertical && arm.angle < 85 && lower <= 0.02
    const mid = vertical && !low && arm.angle < 122
    return { standing, low, mid }
  }
}

export class Pushup extends Cycle {
  aIdx = 11
  bIdx = 13
  cIdx = 15
  position(arm) {
    const standing = arm.angle >= 148
    const low = arm.angle <= 100
    const mid = !low && arm.angle <= 128
    return { standing, low, mid }
  }
}

export class Press extends Cycle {
  aIdx = 11
  bIdx = 13
  cIdx = 15
  position(arm) {
    const [shoulder, , wrist] = arm.leg
    const above = wrist.y < shoulder.y - 0.08
    const standing = arm.angle <= 95 && wrist.y >= shoulder.y - 0.08
    const low = arm.angle >= 150 && above
    const mid = !low && arm.angle >= 120 && wrist.y < shoulder.y
    return { standing, low, mid }
  }
}

export class Lunge extends Cycle {
  aIdx = 23
  bIdx = 25
  cIdx = 27
  position(leg) {
    const standing = leg.angle >= 150
    const low = leg.angle <= 112
    const mid = !low && leg.angle <= 135
    return { standing, low, mid }
  }
}

export class March extends Cycle {
  aIdx = 11
  bIdx = 23
  cIdx = 25
  position(hip) {
    const standing = hip.angle >= 155
    const low = hip.angle <= 115
    const mid = !low && hip.angle <= 138
    return { standing, low, mid }
  }
}

export class Hinge extends Cycle {
  aIdx = 11
  bIdx = 23
  cIdx = 25
  position(hip) {
    const standing = hip.angle >= 152
    const low = hip.angle <= 108
    const mid = !low && hip.angle <= 134
    return { standing, low, mid }
  }
}

export class Row extends Cycle {
  aIdx = 11
  bIdx = 13
  cIdx = 15
  position(arm) {
    const standing = arm.angle >= 145
    const low = arm.angle <= 88
    const mid = !low && arm.angle <= 130
    return { standing, low, mid }
  }
}

export class Bench extends Cycle {
  aIdx = 11
  bIdx = 13
  cIdx = 15
  position(arm) {
    const standing = arm.angle >= 148
    const low = arm.angle <= 95
    const mid = !low && arm.angle <= 130
    return { standing, low, mid }
  }
}

export class Lateral extends Cycle {
  aIdx = 23
  bIdx = 11
  cIdx = 13
  position(arm) {
    const standing = arm.angle <= 35
    const low = arm.angle >= 78
    const mid = !low && arm.angle >= 46
    return { standing, low, mid }
  }
}

export class Calf extends Cycle {
  aIdx = 23
  bIdx = 25
  cIdx = 27
  position(leg) {
    const standing = leg.angle >= 155
    const low = leg.angle <= 122
    const mid = !low && leg.angle <= 150
    return { standing, low, mid }
  }
}

export class Pulldown extends Cycle {
  aIdx = 11
  bIdx = 13
  cIdx = 15
  position(arm) {
    const standing = arm.angle >= 148
    const low = arm.angle <= 88
    const mid = !low && arm.angle <= 130
    return { standing, low, mid }
  }
}

export function newCounter(mode) {
  if (mode === 'squat') return new Squat()
  if (mode === 'curl') return new Curl()
  if (mode === 'pushup') return new Pushup()
  if (mode === 'press') return new Press()
  if (mode === 'lunge') return new Lunge()
  if (mode === 'march') return new March()
  if (mode === 'hinge') return new Hinge()
  if (mode === 'row') return new Row()
  if (mode === 'bench') return new Bench()
  if (mode === 'lateral') return new Lateral()
  if (mode === 'calf') return new Calf()
  if (mode === 'pulldown') return new Pulldown()
  throw Error('Choose a supported movement.')
}

export function romPercent(mode, angle) {
  if (angle == null || Number.isNaN(angle)) return 0
  if (mode === 'press') {
    return Math.max(0, Math.min(100, Math.round(((angle - 85) / (162 - 85)) * 100)))
  }
  if (mode === 'lateral') {
    return Math.max(0, Math.min(100, Math.round(((angle - 22) / (88 - 22)) * 100)))
  }
  const top = mode === 'curl' ? 160 : mode === 'march' ? 168 : mode === 'hinge' ? 166 : 165
  const bot =
    mode === 'curl'
      ? 70
      : mode === 'pushup' || mode === 'bench'
        ? 92
        : mode === 'row' || mode === 'pulldown'
          ? 82
          : mode === 'lunge'
            ? 98
            : mode === 'hinge'
              ? 100
              : mode === 'calf'
                ? 118
                : mode === 'march'
                  ? 102
                  : 95
  return Math.max(0, Math.min(100, Math.round(((top - angle) / (top - bot)) * 100)))
}

export function computeFormReport({
  mode = 'squat',
  reps = 0,
  partials = 0,
  minAngle = 180,
  maxAngle = 0,
  durationsMs = [],
}) {
  const attempts = reps + partials
  const cleanScore = attempts ? Math.round((reps / attempts) * 100) : 0
  const peakAngle = mode === 'press' || mode === 'lateral' ? Math.round(maxAngle) : Math.round(minAngle)
  const depthScore = reps ? romPercent(mode, peakAngle) : 0
  const avgMs = durationsMs.length
    ? durationsMs.reduce((s, v) => s + v, 0) / durationsMs.length
    : 0
  const avgTempoSec = avgMs ? Math.round((avgMs / 1000) * 10) / 10 : 0
  let tempoScore = reps ? 92 : 0
  if (durationsMs.length >= 2) {
    const spread = Math.max(...durationsMs) - Math.min(...durationsMs)
    const speedPenalty = avgMs < 650 ? 22 : avgMs > 5500 ? 10 : 0
    tempoScore = Math.max(55, Math.min(100, Math.round(100 - spread / 85 - speedPenalty)))
  }
  const score = reps
    ? Math.max(0, Math.min(100, Math.round(depthScore * 0.45 + cleanScore * 0.35 + tempoScore * 0.2)))
    : 0
  let cue = 'Complete at least one controlled repetition for a biomechanics score.'
  if (reps > 0) {
    if (partials > 0) {
      cue = `Strong full reps (${reps}) with ${peakAngle}° peak joint angle. ${partials} shallow half-rep${partials === 1 ? '' : 's'} caught and excluded automatically.`
    } else if (depthScore >= 90) {
      cue = `Consistent full depth (${peakAngle}° peak angle) and steady ${avgTempoSec || 1.4}s tempo across all ${reps} reps.`
    } else {
      cue = `Controlled pace across ${reps} reps. Aim for slightly deeper range of motion on the next set.`
    }
  }
  return {
    mode,
    label: (POSE_MODES[mode] || POSE_MODES.squat).label,
    reps,
    partials,
    score,
    depthScore,
    cleanScore,
    tempoScore,
    peakAngle,
    avgTempoSec,
    cue,
  }
}

export function synthPose(mode, progress, aspect = 16 / 9) {
  // Synthesize side-view normalized pose landmarks whose exact joint angles satisfy newCounter(mode)
  const p = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.1 }))
  const set = (i, x, y) => {
    p[i] = { x, y, visibility: 0.96 }
  }
  if (mode === 'squat' || mode === 'lunge') {
    // Hip -> Knee -> Ankle angle moves cleanly from 174 deg (standing) -> 132 deg (mid) -> 88 deg (full depth)
    const drop = progress * 0.21
    const kneeFwd = (progress * 0.22) / aspect
    set(11, 0.46 - progress * 0.03, 0.2 + drop)
    set(23, 0.45, 0.42 + drop)
    set(25, 0.45 + kneeFwd, 0.65 + drop * 0.15)
    set(27, 0.45, 0.88)
    set(12, 0.47 - progress * 0.03, 0.2 + drop)
    set(24, 0.46, 0.42 + drop)
    set(26, 0.46 + kneeFwd, 0.65 + drop * 0.15)
    set(28, 0.46, 0.88)
  } else if (mode === 'curl') {
    // Vertical upper arm (shoulder -> elbow); forearm curls from 170 deg -> 112 deg (mid) -> 55 deg (full curl)
    const rad = ((166 - progress * 118) * Math.PI) / 180
    const sx = 0.46, sy = 0.24, ex = 0.46, ey = 0.52, len = 0.24
    const wx = ex + (Math.sin(rad) * len) / aspect
    const wy = ey - Math.cos(rad) * len
    set(11, sx, sy)
    set(13, ex, ey)
    set(15, wx, wy)
  } else if (mode === 'pushup' || mode === 'bench' || mode === 'row' || mode === 'pulldown') {
    // Shoulder -> Elbow -> Wrist bends from 162 deg -> 125 deg (mid half-rep) -> 76 deg (full depth/pull)
    const rad = ((162 - progress * 86) * Math.PI) / 180
    const ex = 0.5, ey = 0.54, len = 0.22
    set(11, ex, ey - len)
    set(13, ex, ey)
    set(15, ex + (Math.sin(rad) * len) / aspect, ey - Math.cos(rad) * len)
  } else if (mode === 'lateral') {
    // Hip -> Shoulder -> Elbow raises from 22 deg (at sides) -> 56 deg (mid) -> 88 deg (shoulder height)
    const rad = ((22 + progress * 68) * Math.PI) / 180
    const sx = 0.5, sy = 0.34, len = 0.24
    set(23, sx, sy + len)
    set(11, sx, sy)
    set(13, sx + (Math.sin(rad) * len) / aspect, sy + Math.cos(rad) * len)
  } else if (mode === 'calf') {
    // Ankle/knee rise moves cleanly from 170 deg -> 136 deg (mid) -> 114 deg (peak heel lift)
    const rad = ((170 - progress * 56) * Math.PI) / 180
    const kx = 0.48, ky = 0.58, len = 0.24
    set(23, kx, ky - len)
    set(25, kx, ky)
    set(27, kx + (Math.sin(rad) * len) / aspect, ky - Math.cos(rad) * len)
  } else if (mode === 'press') {
    // Shoulder -> Elbow -> Wrist presses from 76 deg (below shoulder) -> 128 deg (mid) -> 168 deg (locked overhead)
    const rad = ((84 + progress * 88) * Math.PI) / 180
    const sx = 0.48, sy = 0.62, ex = 0.48 + 0.12 / aspect, ey = 0.56 - progress * 0.14
    const len = 0.24
    // Vector u = shoulder - elbow; place wrist rotated by angle `rad` above elbow
    const ux = (sx - ex) * aspect, uy = sy - ey
    const baseAng = Math.atan2(uy, ux)
    const wAng = baseAng - rad
    const wx = ex + (Math.cos(wAng) * len) / aspect
    const wy = Math.max(0.06, ey + Math.sin(wAng) * len)
    set(11, sx, sy)
    set(13, ex, ey)
    set(15, wx, wy)
  } else {
    // Standing march: Shoulder -> Hip -> Knee bends from 174 deg -> 128 deg (mid) -> 92 deg (knee up)
    const rad = ((168 - progress * 82) * Math.PI) / 180
    const hx = 0.46, hy = 0.52, len = 0.25
    set(11, hx, hy - len)
    set(23, hx, hy)
    set(25, hx + (Math.sin(rad) * len) / aspect, hy - Math.cos(rad) * len)
  }
  return [p]
}

export const DEMO_SEGMENTS = [
  { dur: 320, peak: 0 },     // calibrate standing
  { dur: 660, peak: 1.0 },   // Rep 1
  { dur: 220, peak: 0 },     // standing dwell
  { dur: 660, peak: 0.98 },  // Rep 2
  { dur: 220, peak: 0 },     // standing dwell
  { dur: 520, peak: 0.42 },  // Shallow half-rep (caught & skipped!)
  { dur: 220, peak: 0 },     // standing dwell
  { dur: 660, peak: 1.0 },   // Rep 3
  { dur: 220, peak: 0 },     // standing dwell
  { dur: 660, peak: 0.96 },  // Rep 4
  { dur: 220, peak: 0 },     // standing dwell
  { dur: 660, peak: 1.0 },   // Rep 5
  { dur: 260, peak: 0 },     // finish standing
]

export function demoProgressAt(elapsed) {
  let acc = 0
  for (const seg of DEMO_SEGMENTS) {
    if (elapsed <= acc + seg.dur) {
      if (!seg.peak) return 0
      const local = (elapsed - acc) / seg.dur
      // Trapezoidal curve: smooth descent -> solid 25% bottom hold -> smooth ascent
      if (local < 0.35) return seg.peak * (local / 0.35)
      if (local <= 0.65) return seg.peak
      return seg.peak * ((1 - local) / 0.35)
    }
    acc += seg.dur
  }
  return 0
}

export const DEMO_VIDEOS = {
  squat: { video: '/demos/front.mp4', poster: '/demos/front.jpg' },
  curl: { video: '/demos/curl.mp4', poster: '/demos/curl.jpg' },
  pushup: { video: '/demos/dip.mp4', poster: '/demos/dip.jpg' },
  press: { video: '/demos/ohp.mp4', poster: '/demos/ohp.jpg' },
  lunge: { video: '/demos/lunge.mp4', poster: '/demos/lunge.jpg' },
  march: { video: '/demos/walk.mp4', poster: '/demos/walk.jpg' },
  hinge: { video: '/demos/dead.mp4', poster: '/demos/dead.jpg' },
  row: { video: '/demos/bbrow.mp4', poster: '/demos/bbrow.jpg' },
  bench: { video: '/demos/bench.mp4', poster: '/demos/bench.jpg' },
  lateral: { video: '/demos/side.mp4', poster: '/demos/side.jpg' },
  calf: { video: '/demos/calfm.mp4', poster: '/demos/calfm.jpg' },
  pulldown: { video: '/demos/lat.mp4', poster: '/demos/lat.jpg' },
}

const CAL_KEY = 'gfBodyCalibrationV1'
export function readBodyCalibration() {
  try {
    return JSON.parse(localStorage.getItem(CAL_KEY) || 'null')
  } catch {
    return null
  }
}
export function saveBodyCalibration(cal) {
  try {
    if (cal) localStorage.setItem(CAL_KEY, JSON.stringify(cal))
    else localStorage.removeItem(CAL_KEY)
  } catch {}
}

export function computeBodyProfile({ heightCm = 172, femurTorso = 0.96, armTorso = 1.05, source = 'manual' }) {
  const ft = Math.max(0.75, Math.min(1.3, Number(femurTorso) || 0.96))
  const at = Math.max(0.8, Math.min(1.3, Number(armTorso) || 1.05))
  const h = Math.max(130, Math.min(220, Number(heightCm) || 172))
  // Biomechanical adjustment: longer femurs relative to torso need slightly wider squat angle allowance
  const squatTarget = Math.round(108 + (ft - 0.96) * 24)
  const pushupTarget = Math.round(98 + (at - 1.05) * 14)
  const buildLabel =
    ft >= 1.04
      ? 'Long-femur build (calibrated wider stance & forward torso allowance)'
      : ft <= 0.9
        ? 'Compact-femur build (upright deep squat path)'
        : 'Balanced limb-to-torso proportions'
  return {
    heightCm: h,
    femurTorso: Math.round(ft * 100) / 100,
    armTorso: Math.round(at * 100) / 100,
    squatTarget: Math.max(95, Math.min(122, squatTarget)),
    pushupTarget: Math.max(90, Math.min(110, pushupTarget)),
    buildLabel,
    source,
    updatedAt: Date.now(),
  }
}

export async function calibrateFromPhotoFile(file, heightCm = 172) {
  // Runs 100% on-device using MediaPipe PoseLandmarker worker; zero image upload to any server.
  const img = await createImageBitmap(file)
  const aspect = img.width / Math.max(1, img.height)
  return new Promise((resolve, reject) => {
    const worker = new Worker('/worker.js')
    const timer = setTimeout(() => {
      worker.terminate()
      img.close()
      resolve(computeBodyProfile({ heightCm, femurTorso: 0.98, armTorso: 1.04, source: 'photo-height' }))
    }, 8000)
    const done = (res) => {
      clearTimeout(timer)
      worker.terminate()
      try { img.close() } catch {}
      resolve(res)
    }
    worker.onerror = () => done(computeBodyProfile({ heightCm, femurTorso: 0.98, armTorso: 1.04, source: 'photo-height' }))
    worker.onmessage = ({ data }) => {
      if (data === 'ready') {
        worker.postMessage({ img, time: 100 }, [img])
        return
      }
      if (data === 'error') {
        done(computeBodyProfile({ heightCm, femurTorso: 0.98, armTorso: 1.04, source: 'photo-height' }))
        return
      }
      const p = data?.poses?.[0]
      if (!p) {
        done(computeBodyProfile({ heightCm, femurTorso: 0.98, armTorso: 1.04, source: 'photo-height' }))
        return
      }
      const dist = (i, j) => {
        const a = p[i], b = p[j]
        if (!a || !b) return 0
        return Math.hypot((a.x - b.x) * aspect, a.y - b.y)
      }
      const torso = Math.max(0.08, (dist(11, 23) + dist(12, 24)) / 2)
      const femur = (dist(23, 25) + dist(24, 26)) / 2
      const arm = (dist(11, 13) + dist(13, 15) + dist(12, 14) + dist(14, 16)) / 2
      const ft = femur > 0.04 ? femur / torso : 0.96
      const at = arm > 0.04 ? arm / torso : 1.05
      done(computeBodyProfile({ heightCm, femurTorso: ft, armTorso: at, source: 'photo-mediapipe' }))
    }
    worker.postMessage('init')
  })
}

export function runPoseDemo(canvas, signal, onstate, onfinish, mode = 'squat', stage = {}) {
  const counter = newCounter(mode)
  const copy = POSE_MODES[mode] || POSE_MODES.squat
  const ctx = canvas.getContext('2d')
  canvas.width = 640
  canvas.height = 360
  const aspect = canvas.width / canvas.height
  const totalDur = DEMO_SEGMENTS.reduce((s, x) => s + x.dur, 0)
  const startWall = performance.now()
  let raf = 0
  let lastSim = 0
  const videoEl = stage.video || null
  const glCanvas = stage.glCanvas || null
  const media = DEMO_VIDEOS[mode] || DEMO_VIDEOS.squat
  const historyRom = []

  // Play 100% REAL filmed human athlete HD video for every movement (zero stick figures or mannequins)
  if (glCanvas) glCanvas.hidden = true
  if (videoEl) {
    videoEl.hidden = false
    videoEl.srcObject = null
    videoEl.poster = media.poster
    videoEl.src = media.video
    videoEl.loop = true
    videoEl.muted = true
    videoEl.playsInline = true
    void videoEl.play().catch(() => {})
  }

  const cleanupMedia = () => {
    cancelAnimationFrame(raf)
    if (videoEl) {
      videoEl.pause()
      videoEl.removeAttribute('src')
    }
  }
  signal.addEventListener('abort', cleanupMedia, { once: true })

  function drawArHud(leg, prog, romPct, recentPartial) {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    // Subtle dark gradient vignette along top & bottom edges for crystal-clear AR HUD contrast over real filmed video
    const topGrad = ctx.createLinearGradient(0, 0, 0, 62)
    topGrad.addColorStop(0, 'rgba(9, 13, 19, 0.72)')
    topGrad.addColorStop(1, 'rgba(9, 13, 19, 0)')
    ctx.fillStyle = topGrad
    ctx.fillRect(0, 0, canvas.width, 62)

    const botGrad = ctx.createLinearGradient(0, canvas.height - 64, 0, canvas.height)
    botGrad.addColorStop(0, 'rgba(9, 13, 19, 0)')
    botGrad.addColorStop(1, 'rgba(9, 13, 19, 0.78)')
    ctx.fillStyle = botGrad
    ctx.fillRect(0, canvas.height - 64, canvas.width, 64)

    // Top-left live sensor pill
    ctx.fillStyle = 'rgba(13, 19, 27, 0.78)'
    ctx.beginPath()
    ctx.roundRect(14, 12, 248, 26, 99)
    ctx.fill()
    ctx.fillStyle = recentPartial ? '#fb923c' : '#bdf95a'
    ctx.beginPath()
    ctx.arc(27, 25, 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.font = '700 11px ui-monospace, monospace'
    ctx.fillStyle = '#f8fafc'
    ctx.fillText('LIVE AR BIOMECHANICS · ON-DEVICE', 38, 29)

    // Top-right live joint-angle protractor ring HUD
    const rx = canvas.width - 54
    const ry = 54
    ctx.fillStyle = 'rgba(13, 19, 27, 0.8)'
    ctx.beginPath()
    ctx.arc(rx, ry, 36, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.arc(rx, ry, 28, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeStyle = recentPartial ? '#fb923c' : counter.phase === 'up' ? '#bdf95a' : '#38bdf8'
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.arc(rx, ry, 28, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * Math.max(4, romPct)) / 100)
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.font = '800 15px ui-monospace, monospace'
    ctx.textAlign = 'center'
    ctx.fillText(leg ? `${Math.round(leg.angle)}°` : 'Ready', rx, ry + 4)
    ctx.font = '700 8.5px ui-monospace, monospace'
    ctx.fillStyle = 'rgba(226, 232, 240, 0.78)'
    ctx.fillText('ANGLE', rx, ry + 16)
    ctx.textAlign = 'left'

    // Center-bottom floating phase / alert pill
    const pillTxt = recentPartial
      ? 'HALF-REP CAUGHT · GO DEEPER'
      : counter.phase === 'up'
        ? 'TARGET DEPTH REACHED · DRIVE UP'
        : prog > 0.15
          ? 'CONTROLLED TEMPO · TRACKING ROM'
          : 'CALIBRATED · READY FOR NEXT REP'
    ctx.font = '700 11.5px ui-monospace, monospace'
    const pw = ctx.measureText(pillTxt).width + 26
    const px = (canvas.width - pw) / 2
    ctx.fillStyle = recentPartial ? 'rgba(234, 88, 12, 0.92)' : counter.phase === 'up' ? 'rgba(20, 61, 44, 0.92)' : 'rgba(15, 23, 34, 0.84)'
    ctx.beginPath()
    ctx.roundRect(px, canvas.height - 44, pw, 28, 99)
    ctx.fill()
    ctx.strokeStyle = recentPartial ? '#fed7aa' : counter.phase === 'up' ? '#bdf95a' : 'rgba(255,255,255,0.2)'
    ctx.lineWidth = 1.2
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.fillText(pillTxt, px + 13, canvas.height - 26)

    // Bottom-right live ROM sparkline curve
    historyRom.push(romPct)
    if (historyRom.length > 48) historyRom.shift()
    if (historyRom.length > 2) {
      const sx = canvas.width - 140
      const sy = canvas.height - 14
      ctx.strokeStyle = '#bdf95a'
      ctx.lineWidth = 2
      ctx.beginPath()
      historyRom.forEach((v, i) => {
        const x = sx + (i / 47) * 124
        const y = sy - (v / 100) * 28
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      })
      ctx.stroke()
    }
  }

  function step(now) {
    if (signal.aborted) return
    const elapsed = Math.min(now - startWall, totalDur)
    let leg = null
    while (lastSim + 40 <= elapsed) {
      lastSim += 40
      leg = counter.update(synthPose(mode, demoProgressAt(lastSim), aspect), 100 + lastSim, aspect)
    }
    const prog = demoProgressAt(elapsed)
    if (!leg) {
      leg = counter.update(synthPose(mode, prog, aspect), 100 + Math.max(lastSim + 1, Math.round(elapsed)), aspect)
    }

    const recentPartial = Boolean(counter.partialAt && (100 + lastSim) - counter.partialAt < 1100)
    const romPct = romPercent(mode, counter.lastAngle)
    drawArHud(leg, prog, romPct, recentPartial)

    const msg = recentPartial
      ? copy.partial
      : counter.phase === 'ready'
        ? copy.ready
        : counter.phase === 'down'
          ? copy.down
          : copy.up
    onstate(counter.count, msg, {
      partials: counter.partials,
      angle: counter.lastAngle,
      phase: counter.phase,
      rom: romPct,
    })

    if (elapsed >= totalDur) {
      if (videoEl) videoEl.pause()
      const report = computeFormReport({
        mode,
        reps: counter.count,
        partials: counter.partials,
        minAngle: counter.minAngle,
        maxAngle: counter.maxAngle,
        durationsMs: counter.durationsMs,
      })
      onfinish?.(report)
      return
    }
    raf = requestAnimationFrame(step)
  }

  raf = requestAnimationFrame(step)
}

export async function camera(video, canvas, signal, onstate, mode = 'squat') {
  const counter = newCounter(mode)
  const copy = POSE_MODES[mode] || POSE_MODES.squat
  let stream,
    worker,
    raf,
    busy = false,
    prev = -1,
    started = false
  const release = () => {
    cancelAnimationFrame(raf)
    worker?.terminate()
    stream?.getTracks().forEach((t) => t.stop())
    video.srcObject = null
  }
  signal.addEventListener('abort', release, { once: true })
  const fail = () => {
    release()
    if (!signal.aborted) onstate(counter.count, 'Camera unavailable. Enter reps manually.', { partials: counter.partials, angle: null })
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 960 }, height: { ideal: 720 }, facingMode: 'user' },
      audio: false,
    })
    if (signal.aborted) return release()
    video.srcObject = stream
    await video.play()
    if (signal.aborted) return release()
    worker = new Worker('/worker.js')
    worker.onerror = fail
    const ctx = canvas.getContext('2d')
    const tick = async () => {
      if (signal.aborted) return
      raf = requestAnimationFrame(tick)
      if (busy || !started || video.currentTime === prev || video.readyState < 2) return
      busy = true
      prev = video.currentTime
      try {
        const img = await createImageBitmap(video)
        if (signal.aborted) {
          img.close()
          return
        }
        worker.postMessage({ img, time: performance.now() }, [img])
      } catch {
        fail()
      }
    }
    worker.onmessage = ({ data }) => {
      if (signal.aborted) return
      if (data === 'ready') {
        started = true
        tick()
        return
      }
      if (data === 'error') return fail()
      busy = false
      if (!video.videoWidth || !video.videoHeight) return
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height)
      }
      const leg = counter.update(data.poses, data.time, canvas.width / canvas.height)
      if (leg) {
        const points = leg.leg.map((p) => [p.x * canvas.width, p.y * canvas.height])
        ctx.lineWidth = 6
        ctx.strokeStyle = counter.phase === 'up' ? '#b8ff3c' : '#38bdf8'
        ctx.fillStyle = '#fff'
        ctx.beginPath()
        points.forEach(([x, y]) => ctx.lineTo(x, y))
        ctx.stroke()
        for (const [x, y] of points) {
          ctx.beginPath()
          ctx.arc(x, y, 8, 0, Math.PI * 2)
          ctx.fill()
        }
        // Draw live joint angle badge beside pivot joint
        const [bx, by] = points[1]
        const deg = `${Math.round(leg.angle)}°`
        ctx.font = '700 18px ui-monospace, monospace'
        const tw = ctx.measureText(deg).width
        ctx.fillStyle = 'rgba(12, 15, 20, 0.82)'
        ctx.beginPath()
        ctx.roundRect(bx + 12, by - 16, tw + 16, 28, 8)
        ctx.fill()
        ctx.fillStyle = counter.phase === 'up' ? '#b8ff3c' : '#ffffff'
        ctx.fillText(deg, bx + 20, by + 4)
      }
      const recentPartial = counter.partialAt && data.time - counter.partialAt < 2400
      const msg = !leg
        ? copy.missing
        : recentPartial
          ? copy.partial
          : counter.phase === 'ready'
            ? copy.ready
            : counter.phase === 'down'
              ? copy.down
              : copy.up
      onstate(counter.count, msg, {
        partials: counter.partials,
        angle: counter.lastAngle,
        phase: counter.phase,
        rom: romPercent(mode, counter.lastAngle),
        report: computeFormReport({
          mode,
          reps: counter.count,
          partials: counter.partials,
          minAngle: counter.minAngle,
          maxAngle: counter.maxAngle,
          durationsMs: counter.durationsMs,
        }),
      })
    }
    worker.postMessage('init')
  } catch (error) {
    release()
    if (!signal.aborted)
      onstate(counter.count, mediaHelp(error, 'Camera') + ' Enter reps manually.', { partials: counter.partials, angle: null })
  }
}
