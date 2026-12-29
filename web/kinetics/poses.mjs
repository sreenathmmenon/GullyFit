// Local rig space in metres. +Y is vertical, +Z faces forward, and +X is the model's left.
import { Vector3 } from './three.core.min.js'
export const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
const X = v(1),
  Y = v(0, 1),
  Z = v(0, 0, 1)
export const add = (a, b, t = 1) => a.clone().addScaledVector(b, t)
export const sub = (a, b) => a.clone().sub(b)
const along = (a, b, t) => a.clone().lerp(b, t)
const clamp = (n) => Math.min(1, Math.max(0, n))
const ease = (n) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(n))
const pulse = (t) => ease(1 - Math.abs(t * 2 - 1))
export const guides = {
  squat: [54, 'Stand', 'Squat'],
  goblet: [55, 'Stand', 'Squat'],
  chair: [63, 'Sit', 'Stand'],
  push: [58, 'High plank', 'Lower'],
  knees: [58, 'Knees down', 'Lower'],
  wall: [76, 'Reach', 'Lower'],
  touch: [52, 'High plank', 'Tap', true],
  calf: [66, 'Heels down', 'Rise'],
  heel: [-59, 'Heel down', 'Rise'],
  march: [37, 'Stand', 'Lift', true],
  seated: [-51, 'Sit', 'Extend', true],
  rdl: [63, 'Stand', 'Hinge'],
  floor: [39, 'Lower', 'Press'],
  chest: [41, 'Set', 'Press'],
  split: [-57, 'Split stance', 'Lower'],
  reverse: [52, 'Stand', 'Step back', true],
  bridge: [64, 'Lie back', 'Lift'],
  bug: [50, 'Set', 'Reach', true],
  bird: [68, 'All fours', 'Reach', true],
  swim: [32, 'Lie forward', 'Lift'],
  taps: [57, 'Lie back', 'Reach', true],
  raise: [4, 'Side lying', 'Lift'],
  clams: [21, 'Heels together', 'Open'],
}
const thigh = 0.435,
  shin = 0.425,
  upper = 0.301,
  fore = 0.266
// Pole-vector inverse kinematics with a bounded reach and a fixed bend direction.
function bend(start, target, hint, a, b) {
  const line = sub(target, start)
  const distance = Math.max(Math.abs(a - b) + 0.0001, Math.min(a + b - 0.00001, line.length()))
  if (line.length() < 1e-8) line.copy(Y)
  line.normalize()
  let pole = add(hint, line, -hint.dot(line))
  if (pole.lengthSq() < 0.000001) pole = line.clone().cross(Math.abs(line.x) > 0.85 ? Y : X)
  const axial = (a * a - b * b + distance * distance) / (2 * distance)
  return [
    add(add(start, line, axial), pole.normalize(), Math.sqrt(Math.max(0, a * a - axial * axial))),
    add(start, line, distance),
  ]
}
function rotate(u, f, angle) {
  return add(u.clone().multiplyScalar(Math.cos(angle)), f, Math.sin(angle))
}
export function pose(move, progress) {
  const def = guides[move]
  if (!def) throw Error('Unsupported movement')
  const phase = clamp(progress),
    alt = def[3],
    side = phase < 0.5 ? 1 : -1
  const t = alt ? (phase * 2) % 1 : phase
  const p = pulse(t)
  let hip = v(0, 0.94),
    right = X.clone(),
    up = Y.clone(),
    face = Z.clone(),
    gaze = 0
  const params = { move, phase, p, side, alt, props: [], parts: [] }
  let leg, arm
  const orient = (angle, x = X) => {
    up = v(0, Math.cos(angle), Math.sin(angle))
    right = x.clone()
    face = right.clone().cross(up)
    gaze = -angle * 0.38
  }
  function placeLeg(h, knee, ankle, s, angle = 0, yaw = 0) {
    const front = v(s * Math.sin(yaw), 0, Math.cos(yaw))
    return { h, knee, ankle, sole: rotate(Y, front, angle), toe: rotate(front, Y, -angle) }
  }
  function legs(h, s, foot, angle = 0, hint = Z, yaw = 0) {
    const [k, a] = bend(h, foot, hint, thigh, shin)
    return placeLeg(h, k, a, s, angle, yaw)
  }
  function arms(sh, s, w, hint, tip) {
    const [elbow, wrist] = bend(sh, w, hint, upper, fore)
    return { sh, elbow, wrist, hand: add(wrist, (tip ?? sub(wrist, elbow)).normalize(), 0.085) }
  }
  function straightArm(sh, s, dir) {
    const elbow = add(sh, dir, upper)
    const wrist = add(elbow, dir, fore)
    return { sh, elbow, wrist, hand: add(wrist, dir, 0.085) }
  }
  leg = (h, s) => legs(h, s, v(0.123 * s, 0.09, 0), 0, v(0.16 * s, 0, 1), 0.1)
  arm = (sh, s) => arms(sh, s, add(sh, v(0.053 * s, -0.55, 0.069)), v(0.16 * s, -0.2, -1))
  if (['squat', 'goblet', 'chair'].includes(move)) {
    const chair = move === 'chair',
      d = chair ? 1 - p : p
    hip = v(0, 0.94 - (chair ? 0.383 : 0.424) * d, -(chair ? 0.4 : 0.29) * d)
    orient(chair ? 0.12 * d + 0.42 * Math.sin(d * Math.PI) : 0.56 * d)
    leg = (h, s) => legs(h, s, v(s * (chair ? 0.14 : 0.177), 0.09, 0), 0, v(s * 0.2, 0, 1), 0.15)
    arm = (sh, s) =>
      move === 'goblet'
        ? arms(
            sh,
            s,
            add(add(sh, right, -s * 0.104), v(0, -0.075, 0.195)),
            v(s * 0.28, -1, 0.1),
            v(0, 1, 0.28),
          )
        : straightArm(
            sh,
            s,
            v(0.045 * s, -Math.cos(0.14 + 1.4 * d), Math.sin(0.14 + 1.4 * d)).normalize(),
          )
    if (chair) params.props.push({ type: 'chair', z: -0.4 })
  } else if (['push', 'knees', 'touch'].includes(move)) {
    const knee = move === 'knees',
      d = move === 'touch' ? 0 : p
    const base = knee ? v(0, 0.069, -0.4) : v(0, 0.178, -0.827)
    const angle = Math.asin((0.602 - 0.39 * d - base.y) / ((knee ? thigh : shin + thigh) + 0.515))
    orient(Math.PI / 2 - angle)
    gaze = 0
    hip = add(base, up, knee ? thigh : shin + thigh)
    leg = (h, s) => {
      const k = add(h, up, -thigh)
      const a = knee ? add(k, v(0, 0.32, -0.94741754), shin) : add(k, up, -shin)
      return placeLeg(h, k, a, s, knee ? 1.65 : 1.54)
    }
    arm = (sh, s) => {
      const delta = move === 'touch' && s === side ? p : 0
      const w = v(s * 0.249, 0.045, knee ? 0.405 : 0.497)
      w.lerp(add(sh, v(-s * 0.273, -0.081, -0.035)), delta)
      w.y += Math.sin(delta * Math.PI) * 0.12
      return arms(sh, s, w, v(s * 0.71, 0, -1), rotate(Z, X, -s * delta * 1.57))
    }
  } else if (move === 'wall') {
    const a = 0.3 + 0.255 * p
    orient(a)
    gaze = -0.2
    hip = v(0, 0.09 + 0.855 * Math.cos(a), 0.855 * Math.sin(a))
    arm = (sh, s) => arms(sh, s, v(s * 0.223, 1.308, 0.918), v(s * 0.71, -1, -0.32), Y.clone())
    params.props.push({ type: 'wall', z: 0.948 })
  } else if (['calf', 'heel', 'march'].includes(move)) {
    const rise = move === 'march' ? 0 : p * 0.44
    const footHeight = 0.09 * Math.cos(rise) + 0.172 * Math.sin(rise)
    const footZ = 0.172 * (1 - Math.cos(rise)) + 0.09 * Math.sin(rise)
    hip = v(move === 'heel' ? 0.077 : 0, 0.85 + footHeight, footZ)
    leg = (h, s) => {
      if (move === 'heel' && s === -1) return legs(h, s, v(-0.11, 0.23, -0.139), 0.62)
      if (move === 'march') {
        const a = 0.149 + (s === side ? p * 1.1 : 0)
        const k = add(h, v(0, -Math.cos(a), Math.sin(a)), thigh)
        return placeLeg(h, k, add(k, v(0, -0.9885, -0.1512).normalize(), shin), s)
      }
      return legs(h, s, v((move === 'heel' ? 0.15 : 0.125) * s, footHeight, footZ), rise)
    }
    if (move !== 'march') {
      params.props.push({ type: 'rail', z: 0.507 })
      arm = (sh, s) => arms(sh, s, v(s * 0.208, 1.131, 0.466), v(0.31 * s, -1, -0.45), v(0, -0.7, 1))
    } else {
      params.props.push({ type: 'sideRail' })
      arm = (sh, s) =>
        s === -1
          ? arms(sh, s, v(-0.387, 1.128, 0.094), v(-1, 0, -1), v(-0.5, -1, 0))
          : straightArm(sh, s, v(0.15, -0.98, 0.09).normalize())
    }
  } else if (move === 'rdl') {
    hip = v(0, 0.94 - 0.112 * p, -0.283 * p)
    orient(p * 1.04)
    gaze = -0.08 * p
    arm = (sh, s) =>
      arms(sh, s, v(0.245 * s, sh.y - 0.553, 0.15 - 0.007 * p), v(s * 0.8, 0, -1), v(0, -1, 0.18))
  } else if (move === 'seated' || move === 'chest') {
    hip = v(0, 0.557, -0.39)
    params.props.push({ type: move === 'chest' ? 'machine' : 'chair', z: -0.39 })
    leg = (h, s) => {
      const k = add(h, v(0, -0.09655, 0.995328), thigh)
      const a = move === 'seated' && side === s ? p * 1.47 : 0
      return placeLeg(h, k, add(k, v(0, -Math.cos(a), Math.sin(a)), shin), s, -a)
    }
    arm = (sh, s) =>
      move === 'chest'
        ? arms(
            sh,
            s,
            add(sh, v(s * (0.118 - 0.08 * p), -0.071, 0.153 + 0.402 * p)),
            v(s, -0.77, -0.27),
            v(0, 0, 1),
          )
        : arms(sh, s, v(0.139 * s, 0.656, -0.184), v(s * 0.6, -0.24, -1), v(0, -0.32, 1))
  } else if (move === 'split' || move === 'reverse') {
    const split = move === 'split',
      step = split ? 1 : pulse(Math.min(1, Math.min(t, 1 - t) * 2.8) * 0.5)
    const low = split ? p : pulse(clamp((t - 0.245) / 0.51))
    const z = split ? 0.315 : 0
    hip = v(0, 0.94 - 0.055 * step - 0.31 * low, z - 0.305 * step)
    orient(0.09 * step + 0.1 * low)
    leg = (h, s) => {
      const rear = s === (split ? -1 : side)
      const r = rear ? step : 0,
        rot = r * 1.08
      return legs(
        h,
        s,
        v(
          s * 0.126,
          0.09 * Math.cos(rot) +
            0.172 * Math.sin(rot) +
            (!split && rear ? 0.06 * Math.sin(r * Math.PI) : 0),
          z - 0.754 * r,
        ),
        rot,
        v(0.088 * s, 0, 1),
      )
    }
    arm = (sh, s) => arms(sh, s, add(sh, v(-s * 0.125, -0.117, 0.195)), v(s * 0.42, -1, 0.09))
  } else if (['bug', 'floor', 'bridge', 'taps'].includes(move)) {
    const lift = move === 'bridge' ? 0.261 * p : 0
    hip = v(0, 0.11 + lift, 0)
    const dy = 0.011 - lift + (move === 'taps' ? 0.095 : 0)
    up = v(
      move === 'taps' ? 0.23 * p * side : 0,
      dy / 0.515,
      -Math.sqrt(1 - (dy / 0.515) ** 2),
    ).normalize()
    face = up.clone().cross(X).negate().normalize()
    if (move === 'taps') face = v(0, -up.z, up.y).normalize()
    right = up.clone().cross(face)
    gaze = move === 'bridge' ? 0.54 * p : move === 'taps' ? 0.37 : 0
    leg = (h, s) => {
      if (move === 'bug') {
        const a = s === side ? p : 0
        const k = add(h, v(0, Math.cos(a * 1.32), Math.sin(a * 1.32)), thigh)
        return placeLeg(h, k, add(k, Z, shin), s, -Math.PI / 2)
      }
      if (move === 'taps') return legs(h, s, v(s * 0.218, 0.09, 0.276), 0, v(0.085 * s, 1, 0))
      return legs(h, s, v(s * 0.145, 0.09, 0.527), 0, v(0.05 * s, 1, 0.03))
    }
    arm = (sh, s) => {
      if (move === 'floor')
        return arms(
          sh,
          s,
          add(sh, v(s * (0.26 - 0.19 * p), 0.215 + 0.338 * p, 0.13 - 0.12 * p)),
          v(s, -0.15, 0.67),
          v(0, 1, 0),
        )
      if (move === 'bug')
        return straightArm(
          sh,
          s,
          v(0, Math.cos(s === -side ? p * 1.59 : 0), -Math.sin(s === -side ? p * 1.59 : 0)),
        )
      if (move === 'taps') {
        const aim = 0.22 * s + (s === side ? 0.03 * p : 0.1 * p * side)
        return arms(
          sh,
          s,
          v(aim, 0.062, 0.032 + (s === side ? 0.115 : -0.087) * p),
          v(s, -0.22, -0.07),
          Z.clone(),
        )
      }
      return straightArm(sh, s, v(s * 0.16, -0.07, 0.973).normalize())
    }
  } else if (move === 'bird' || move === 'swim') {
    const bird = move === 'bird'
    hip = v(0, bird ? 0.502 : 0.111, 0)
    orient(bird ? 1.363 : 1.535)
    gaze = bird ? 0.065 : 0.08
    leg = (h, s) => {
      if (!bird) {
        const k = add(h, v(0, -0.075, -0.99718).normalize(), thigh)
        return placeLeg(h, k, add(k, Z, -shin), s, 2.93)
      }
      const d = s === -side ? p : 0
      const k = add(h, v(0, -Math.cos(d * 1.784), -Math.sin(d * 1.784)), thigh)
      return placeLeg(
        h,
        k,
        add(k, v(0, Math.sin(0.073 + 0.116 * d), -Math.cos(0.073 + 0.116 * d)), shin),
        s,
        2.95,
      )
    }
    arm = (sh, s) => {
      if (!bird)
        return arms(
          sh,
          s,
          add(sh, v(s * 0.329, -0.052 + 0.12 * p, 0.221)),
          v(s, 0.02, -1),
          v(0.07 * s, 0, 1),
        )
      const a = s === side ? p : 0
      const hand = straightArm(sh, s, v(0, -Math.cos(1.755 * a), Math.sin(1.755 * a)))
      hand.hand = add(hand.wrist, Z, 0.085)
      return hand
    }
  } else if (move === 'raise' || move === 'clams') {
    hip = v(0, 0.19)
    right = v(0.114, 0.99348, 0).normalize()
    up = v(-right.y, right.x, 0)
    face = Z.clone()
    leg = (h, s) => {
      if (move === 'raise') {
        const d = s === 1 ? p * 0.717 : 0
        const direction = v(Math.cos(d), Math.sin(d), 0)
        const k = add(h, direction, thigh)
        return {
          h,
          knee: k,
          ankle: add(k, direction, shin),
          sole: direction.clone().negate(),
          toe: Z.clone(),
        }
      }
      const k = add(h, v(0.793, 0, 0.609).normalize(), thigh)
      const ankle = add(k, v(0.81, -s * 0.112, -0.575).normalize(), shin)
      if (s === 1)
        k.sub(h)
          .applyAxisAngle(sub(ankle, h).normalize(), -p * 0.85)
          .add(h)
      return { h, knee: k, ankle, sole: v(-1), toe: Z.clone() }
    }
    arm = (sh, s) =>
      s === -1
        ? straightArm(sh, s, v(-0.996, 0.086, 0).normalize())
        : arms(sh, s, v(-0.27, 0.05, 0.226), v(0, 0, 1), X.clone())
  }
  const shoulder = add(hip, up, 0.515)
  for (const s of [-1, 1]) {
    const h = add(hip, right, s * 0.091),
      sh = add(shoulder, right, s * 0.176)
    params.parts.push({ s, ...leg(h, s), ...arm(sh, s) })
  }
  const neck = add(shoulder, up, 0.086)
  const headUp = rotate(up, face, gaze)
  const head = add(neck, headUp, 0.12)
  return { ...params, hip, shoulder, up, face, right, neck, head, headUp }
}
