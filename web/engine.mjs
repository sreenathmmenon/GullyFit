// Project mirrored landmarks into the same crop as object-fit: cover.
export function project(p, videoAspect, displayAspect) {
  const xs = Math.max(videoAspect / displayAspect, 1),
    ys = Math.max(displayAspect / videoAspect, 1)
  return { x: 0.5 + (0.5 - p.x) * xs, y: 0.5 + (p.y - 0.5) * ys, vis: p.visibility ?? 1 }
}
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
export function visible(p) {
  return p && p.vis >= 0.52 && p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1
}
export function frame(poses, va, da) {
  if (poses.length !== 1) return null
  const [l, r, a, b] = [11, 12, 15, 16].map((i) => project(poses[0][i], va, da))
  if (![l, r, a, b].every(visible)) return null
  return { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2, span: Math.abs(r.x - l.x), hands: [a, b] }
}
export function neutral(f, cal) {
  return f.hands.every((p) => Math.abs(p.x - cal.x) < Math.max(cal.span * 0.9, 0.12) && p.y > cal.y - 0.015)
}
export function reach(f, cal, key) {
  const hands = [...f.hands],
    min = Math.max(0.13, cal.span * 0.82)
  if (key === 'L') return hands.find((p) => p.x < cal.x - min)
  if (key === 'R') return hands.find((p) => p.x > cal.x + min)
  return hands.find((p) => p.y < cal.y - 0.1 && Math.abs(p.x - cal.x) < min)
}
export class Detector {
  constructor(target, radius, aspect, ms, start) {
    this.target = target
    this.radius = radius
    this.aspect = aspect
    this.start = start
    this.ms = ms
    this.since = [null, null]
    this.armed = [false, false]
    this.trace = []
    this.last = null
  }
  step(f, t) {
    if (this.result) return this.result
    if (this.last !== null && t <= this.last) return
    if (!f || t - (this.last ?? this.start) > 350) return (this.result = 'lost')
    // A long gap inside the target is not proof the wrist held its position.
    if (this.last !== null && t - this.last > 175) this.since = [null, null]
    this.last = t
    if (t - this.start > this.ms) return (this.result = 'missed')
    const d = f.hands.map((p) => Math.hypot((p.x - this.target.x) * this.aspect, p.y - this.target.y))
    const near = f.hands[d[0] <= d[1] ? 0 : 1]
    if (!this.sample || t - this.sample > 60) {
      this.trace.push([+near.x.toFixed(3), +near.y.toFixed(3)])
      this.sample = t
      if (this.trace.length > 60) this.trace.shift()
    }
    for (let i = 0; i < 2; i++) {
      if (d[i] > this.radius * 1.13) this.armed[i] = true
      if (this.armed[i] && d[i] <= this.radius) {
        this.since[i] ??= t
        if (t - this.since[i] >= 60) {
          const hit = f.hands[i]
          // Always include the deciding wrist in the replay, even between sample ticks.
          this.trace.push([+hit.x.toFixed(3), +hit.y.toFixed(3)])
          if (this.trace.length > 60) this.trace.shift()
          return (this.result = 'caught')
        }
      } else this.since[i] = null
    }
  }
}
export function suggest(run, s) {
  const hits = run.events.filter((e) => e.result === 'caught').length
  const missed = run.events.filter((e) => e.result === 'missed').map((e) => e.cue)
  if (run.feedback.effort === 'Too hard')
    return {
      text: 'You marked this one too hard. Try the same pattern with an extra second per target, or finish here.',
      targets: s.targets,
    }
  const top = [...new Set(missed)].sort(
    (a, b) => missed.filter((k) => k === b).length - missed.filter((k) => k === a).length,
  )[0]
  if (!top)
    return {
      text: 'You landed every target. Try the same pace again or set a new challenge.',
      targets: s.targets,
    }
  const count = missed.filter((k) => k === top).length,
    others = ['L', 'R', 'H'].filter((k) => k !== top)
  return {
    text:
      'You missed ' +
      count +
      ' ' +
      { L: 'left', R: 'right', H: 'high' }[top] +
      ' target' +
      (count === 1 ? '' : 's') +
      '. Try three spaced attempts with a longer window.',
    targets: [top, others[0], top, others[1], top, others[0]],
  }
}

// Only a complete, scored over can have a match ending.
export function ending(plan, attempt) {
  if (plan.mode !== 'play' || attempt.kind !== 'match' || !attempt.ended || attempt.events.length !== 6)
    return 'done'
  const hits = attempt.events.filter((e) => e.result === 'caught').length
  if (hits === plan.win && attempt.events.at(-1).result === 'caught') return 'decider'
  if (hits >= plan.win) return 'won'
  if (hits === plan.win - 1) return 'close'
  return 'done'
}

// A stable hold needs distinct, closely spaced observations of the same joint.
export class Hold {
  constructor() {
    this.clear()
  }
  clear() {
    this.samples = []
    this.progress = 0
  }
  read(point, t, duration, subject = 0, tolerance = 0.045) {
    const samples = this.samples
    if (!point) {
      this.clear()
      return null
    }
    const last = samples.at(-1)
    if (last && t <= last.t) return null
    if (last && (subject !== last.subject || t - last.t > 260 || distance(point, samples[0]) > tolerance))
      this.clear()
    this.samples.push({ x: point.x, y: point.y, t, subject })
    this.progress = Math.min(1, (t - this.samples[0].t) / duration)
    if (this.samples.length < 3 || this.progress < 1) return null
    const median = (k) =>
      this.samples.map((p) => p[k]).sort((a, b) => a - b)[Math.floor(this.samples.length / 2)]
    return { x: median('x'), y: median('y') }
  }
}

// Keep coaching hints separate from detection. Never guess where an occluded hand is.
export function frameHint(poses, aspect) {
  if (poses.length > 1) return 'One player at a time'
  if (!poses.length) return 'Step into view · face the camera'
  const joints = [11, 12, 15, 16].map((i) => project(poses[0][i], aspect, 1))
  if (joints.some((p) => p.x <= 0 || p.x >= 1 || p.y <= 0 || p.y >= 1))
    return 'Step back · keep both wrists inside the square'
  if (joints.slice(0, 2).some((p) => !visible(p))) return 'Turn towards the camera'
  return 'Show both wrists · keep hands apart'
}
