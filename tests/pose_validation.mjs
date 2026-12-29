import test from 'node:test'
import assert from 'node:assert/strict'
import { newCounter, modeFor, computeFormReport, romPercent, synthPose, demoProgressAt, DEMO_SEGMENTS } from '../web/reps.mjs'

function pose3(aIdx, bIdx, cIdx, a, b, c) {
  const arr = Array.from({ length: 33 }, () => null)
  arr[aIdx] = { x: a[0], y: a[1], visibility: 0.95 }
  arr[bIdx] = { x: b[0], y: b[1], visibility: 0.95 }
  arr[cIdx] = { x: c[0], y: c[1], visibility: 0.95 }
  return [arr]
}

test('modeFor maps all 12 biomechanical movement families cleanly', () => {
  assert.equal(modeFor('squat'), 'squat')
  assert.equal(modeFor('chair'), 'squat')
  assert.equal(modeFor('curl'), 'curl')
  assert.equal(modeFor('pushup'), 'pushup')
  assert.equal(modeFor('wallpush'), 'pushup')
  assert.equal(modeFor('ohp'), 'press')
  assert.equal(modeFor('lunge'), 'lunge')
  assert.equal(modeFor('march'), 'march')
  assert.equal(modeFor('dead'), 'hinge')
  assert.equal(modeFor('bbrow'), 'row')
  assert.equal(modeFor('bench'), 'bench')
  assert.equal(modeFor('side'), 'lateral')
  assert.equal(modeFor('calf'), 'calf')
  assert.equal(modeFor('lat'), 'pulldown')
  assert.equal(modeFor('unknown_lift'), 'manual')
})

test('Pushup counter counts a full controlled cycle and flags a shallow half-rep', () => {
  const c = newCounter('pushup')
  // Straight arm (180 deg): shoulder (0.3,0.4), elbow (0.3,0.55), wrist (0.3,0.7)
  const straight = pose3(11, 13, 15, [0.3, 0.4], [0.3, 0.55], [0.3, 0.7])
  // Shallow bend (~120 deg): elbow out slightly -> partial only
  const shallow = pose3(11, 13, 15, [0.3, 0.4], [0.4, 0.52], [0.3, 0.7])
  // Full depth (~82 deg): shoulder (0.3,0.55), elbow (0.45,0.55), wrist (0.45,0.7)
  const deep = pose3(11, 13, 15, [0.3, 0.55], [0.45, 0.55], [0.45, 0.7])

  // Calibrate upright
  c.update(straight, 100)
  c.update(straight, 350)
  assert.equal(c.phase, 'down')

  // Half-rep dip then back straight -> must NOT count, must increment partials!
  c.update(shallow, 500)
  c.update(shallow, 620)
  c.update(straight, 780)
  assert.equal(c.count, 0)
  assert.equal(c.partials, 1)

  // Full rep: deep hold -> press up straight (realistic webcam frame steps <= 300ms)
  c.update(deep, 950)
  c.update(deep, 1100)
  assert.equal(c.phase, 'up')
  c.update(shallow, 1320)
  c.update(straight, 1520)
  c.update(straight, 1680)
  assert.equal(c.count, 1)
})

test('Lunge and March counters calibrate and count full cycles cleanly', () => {
  const lunge = newCounter('lunge')
  const tall = pose3(23, 25, 27, [0.5, 0.3], [0.5, 0.55], [0.5, 0.8])
  const low = pose3(23, 25, 27, [0.4, 0.55], [0.58, 0.58], [0.58, 0.8])
  lunge.update(tall, 100)
  lunge.update(tall, 350)
  lunge.update(low, 550)
  lunge.update(low, 700)
  lunge.update(low, 950)
  lunge.update(tall, 1150)
  lunge.update(tall, 1320)
  assert.equal(lunge.count, 1)

  const march = newCounter('march')
  const stand = pose3(11, 23, 25, [0.5, 0.25], [0.5, 0.55], [0.5, 0.8])
  const kneeUp = pose3(11, 23, 25, [0.5, 0.25], [0.5, 0.55], [0.72, 0.55])
  march.update(stand, 100)
  march.update(stand, 350)
  march.update(kneeUp, 550)
  march.update(kneeUp, 700)
  march.update(kneeUp, 950)
  march.update(stand, 1150)
  march.update(stand, 1320)
  assert.equal(march.count, 1)
})

test('computeFormReport scores depth, tempo, and half-rep penalties deterministically', () => {
  assert.equal(romPercent('squat', 165), 0)
  assert.equal(romPercent('squat', 95), 100)
  const clean = computeFormReport({
    mode: 'squat',
    reps: 5,
    partials: 0,
    minAngle: 92,
    maxAngle: 170,
    durationsMs: [1400, 1450, 1420, 1380, 1440],
  })
  assert.ok(clean.score >= 95, `expected >= 95, got ${clean.score}`)
  assert.equal(clean.cleanScore, 100)

  const mixed = computeFormReport({
    mode: 'squat',
    reps: 4,
    partials: 2,
    minAngle: 98,
    maxAngle: 170,
    durationsMs: [1200, 1500, 1400, 1300],
  })
  assert.ok(mixed.score < clean.score, 'half-reps must lower biomechanics form score')
  assert.ok(mixed.cue.includes('2 shallow half-reps'))
})

test('5-rep AI scan trajectory counts exactly 5 full reps and catches 1 half-rep across all 12 modes', () => {
  const totalDur = DEMO_SEGMENTS.reduce((s, x) => s + x.dur, 0)
  for (const mode of ['squat', 'curl', 'pushup', 'press', 'lunge', 'march', 'hinge', 'row', 'bench', 'lateral', 'calf', 'pulldown']) {
    const c = newCounter(mode)
    for (let t = 40; t <= totalDur; t += 40) {
      c.update(synthPose(mode, demoProgressAt(t), 16 / 9), 100 + t, 16 / 9)
    }
    assert.equal(c.count, 5, `${mode}: expected 5 full reps, got ${c.count}`)
    assert.equal(c.partials, 1, `${mode}: expected 1 caught half-rep, got ${c.partials}`)
  }
})
