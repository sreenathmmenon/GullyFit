// All times are indices into the review's 10 Hz media clock. Never combine
// landmarks across people, body sides or missing portions of a recording.
const joints = [
  ['Elbow', 11, 13, 15],
  ['Shoulder', 23, 11, 13],
  ['Hip', 11, 23, 25],
  ['Knee', 23, 25, 27],
]
export const axes = joints.flatMap(([joint, a, b, c]) =>
  [0, 1].map((side) => ({
    label: (side ? 'Right ' : 'Left ') + joint.toLowerCase(),
    points: [a + side, b + side, c + side],
  })),
)
function sample(pose, aspect, axis) {
  const leg = axis.points.map((id) => pose[id])
  if (
    !leg.every((p) => p && p.visibility >= 0.55 && p.x > 0.01 && p.x < 0.99 && p.y > 0.01 && p.y < 0.99)
  )
    return null
  const [a, b, c] = leg
  const x1 = (a.x - b.x) * aspect,
    y1 = a.y - b.y,
    x2 = (c.x - b.x) * aspect,
    y2 = c.y - b.y
  const u = Math.hypot(x1, y1),
    v = Math.hypot(x2, y2)
  if (Math.min(u, v) < 0.045) return null
  const angle = (Math.acos(Math.max(-1, Math.min(1, (x1 * x2 + y1 * y2) / (u * v)))) * 180) / Math.PI
  return { angle, leg: leg.map((p) => [p.x, p.y]) }
}
export function motionFrame(poses, aspect) {
  if (
    !Array.isArray(poses) ||
    poses.length !== 1 ||
    !poses[0] ||
    !Number.isFinite(aspect) ||
    aspect <= 0
  )
    return { multiple: poses?.length > 1, tracks: [] }
  return { tracks: axes.map((axis) => sample(poses[0], aspect, axis)) }
}
const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
function smooth(values) {
  const median = values.map((v, i) =>
    v == null ? null : [values[i - 1] ?? v, v, values[i + 1] ?? v].sort((a, b) => a - b)[1],
  )
  return median.map((v, i) =>
    v == null ? null : ((median[i - 1] ?? v) + 2 * v + (median[i + 1] ?? v)) / 4,
  )
}
const minSpan = 42
const missing = (v) => v == null || !Number.isFinite(v)
const typical = (sorted, f) => sorted[Math.floor((sorted.length - 1) * f)]
// A repeated cycle has to leave one end of the range, visit the
// opposite end and return. A pause extends the boundary, never the count.
function cycles(values, start, turn) {
  const found = []
  const range = turn - start
  let a = null,
    peak = null,
    last = null
  for (let i = 0; i < values.length; i++) {
    if (missing(values[i])) {
      a = peak = last = null
      continue
    }
    const v = (values[i] - start) / range
    if (last !== null && Math.abs(values[i] - last) > 65) a = peak = null
    last = values[i]
    if (v <= 0.19) {
      if (peak !== null && i - peak >= 2 && peak - a >= 2 && i - a >= 7 && i - a <= 120) {
        found.push({ a, b: i, peak })
      }
      a = i
      peak = null
    } else if (a !== null && v >= 0.81 && (peak === null || (values[i] - values[peak]) / range > 0)) {
      peak = i
    }
  }
  return found
}
function suggest(values, sorted) {
  const low = typical(sorted, 0.1),
    high = typical(sorted, 0.9)
  if (sorted.length < 9 || high - low < minSpan) return []
  const positive = cycles(values, low, high),
    negative = cycles(values, high, low)
  if (positive.length !== negative.length)
    return positive.length > negative.length ? positive : negative
  return positive[0]?.a < negative[0]?.a ? positive : negative
}
// Suggest only relevant joint families for known lifts. A calf raise, shrug
// or alternating curl cannot be counted reliably from these eight angles.
const families = [
  ['curl hammer curlbar preach tri ez kick pushdown', [0]],
  [
    'push wall knees bench dbench chest inc incline floor press ohp machine dip pull lat cable row bbrow face',
    [0, 1],
  ],
  ['side fly reversefly pullover swim', [1]],
  ['hip hinge bridge rdl', [2]],
  ['squat goblet front zpress chair dead sumo leg hack ham seated split', [2, 3]],
]
export function motionTracks(frames, movement) {
  const allowed = movement
    ? (families.find(([names]) => names.split(' ').includes(movement))?.[1] ?? [])
    : [0, 1, 2, 3]
  return axes
    .map(({ label }, axis) => {
      const raw = frames.map((f) => f.tracks[axis]?.angle ?? null)
      const values = smooth(raw)
      const sorted = values.filter((v) => !missing(v)).sort((a, b) => a - b)
      const coverage = Math.floor((100 * sorted.length) / frames.length) || 0
      const hints =
        coverage < 60 || !allowed.includes(Math.floor(axis / 2))
          ? []
          : suggest(values, sorted).filter(({ a, b }) => {
              try {
                return matchReps(values, a, b).length >= 2
              } catch {
                return false
              }
            })
      const span = sorted.length ? typical(sorted, 0.9) - typical(sorted, 0.1) : 0
      const score =
        (hints.length ? 200 : 0) + Math.min(6, hints.length) * 45 + coverage + Math.min(100, span)
      return { label, axis, values, tracked: sorted.length, coverage, hints, score }
    })
    .sort((a, b) => b.score - a.score)
}
export function frameTime(i) {
  return +(i / 10 + 0.01).toFixed(2)
}
export function matchReps(values, a, b) {
  if (
    !Number.isInteger(a) ||
    !Number.isInteger(b) ||
    a < 0 ||
    b >= values.length ||
    b - a < 7 ||
    b - a > 120
  )
    throw Error('Choose one whole rep lasting 0.7 to 12 seconds.')
  const segment = values.slice(a, b + 1)
  if (segment.some(missing)) throw Error('Tracking drops out here. Choose a different rep or joint.')
  if (segment.some((v, i) => i > 0 && Math.abs(v - segment[i - 1]) > 65))
    throw Error('The angle jumps here. Try another rep.')
  const base = (values[a] + values[b]) / 2
  let peak = a
  for (let i = a + 1; i < b; i++)
    if (Math.abs(values[i] - base) > Math.abs(values[peak] - base)) peak = i
  const span = values[peak] - base
  if (Math.abs(span) < minSpan * 0.72) throw Error('Choose a joint that moves through a larger arc.')
  if (Math.abs(values[a] - values[b]) > Math.abs(span) * 0.36 || peak - a < 2 || b - peak < 2)
    throw Error('Set the finish where the joint returns to its starting position.')
  const normalized = segment.map((v) => (v - base) / span)
  if (Math.min(...normalized) < -0.42)
    throw Error('Choose one rep from one end of the movement to the other and back.')
  let turns = 0,
    armed = true
  for (const v of normalized) {
    if (v <= 0.3) armed = true
    if (armed && v >= 0.78) {
      armed = false
      turns++
    }
  }
  if (turns !== 1) throw Error('Choose a single rep between start and finish.')
  // Compare the outward and return paths separately. This allows two reps
  // with different lifting and lowering times to share a reference.
  const path = ({ a, peak, b }) =>
    Array.from({ length: 17 }, (_, n) => {
      const i = n <= 8 ? a + ((peak - a) * n) / 8 : peak + ((b - peak) * (n - 8)) / 8
      return clamp((values[Math.round(i)] - base) / (values[peak] - base), -0.3, 1.3)
    })
  const reference = { a, peak, b, reference: true }
  const template = path(reference)
  const other = cycles(values, base, values[peak]).filter((event) => {
    const { a: l, b: r, peak: p } = event
    if ((p >= a && p <= b) || (l < b - 2 && r > a + 2)) return false
    const ratio = (r - l) / (b - a)
    if (ratio < 0.46 || ratio > 2.3) return false
    const arc = (values[p] - base) / span
    if (arc < 0.81 || arc > 1.55) return false
    if (
      Math.abs(values[l] - base) > 0.4 * Math.abs(span) ||
      Math.abs(values[r] - base) > 0.4 * Math.abs(span)
    )
      return false
    const error =
      path(event).reduce((acc, v, i) => acc + Math.abs(v - template[i]), 0) / template.length
    return error < 0.28
  })
  return [reference, ...other].sort((x, y) => x.b - y.b)
}
