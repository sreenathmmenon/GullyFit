/* Deterministic Gym Strength Intelligence Engine:
   - Double-Progression Auto-Coach (plate/dumbbell-aware, readiness & joint-comfort aware, zero LLM hallucination)
   - 1-Tap Plate-Rounded Warm-Up Pyramid Auto-Calculator */

const BAR_MIN_KG = 20

export function stepForGear(gear = '', unit = 'kg') {
  const g = String(gear || '').toLowerCase()
  if (g.includes('bodyweight') || g.includes('chair') || g.includes('pull-up') || g.includes('parallel')) {
    return 0
  }
  if (unit === 'lb') return 5
  if (g.includes('dumbbell')) return 2
  return 2.5
}

export function roundToStep(val, step) {
  if (!step || step <= 0) return Math.round(val * 2) / 2
  return Math.max(step, Math.round(val / step) * step)
}

export function recentLiftPerformance(moveId, history = []) {
  for (const w of [...history].sort((a, b) => (b.updated || 0) - (a.updated || 0))) {
    if (!w?.finished || w.template) continue
    const row = (w.exercises || []).find((e) => e.id === moveId && e.logs?.length)
    if (!row) continue
    const workSets = row.logs.filter((s) => (s.reps || 0) > 0 && !s.warmup && (!s.kind || s.kind === "normal"))
    if (!workSets.length) return null
    const maxKg = Math.max(...workSets.map((s) => Number(s.kg || 0)))
    const minReps = Math.min(...workSets.map((s) => Number(s.reps || 0)))
    const maxReps = Math.max(...workSets.map((s) => Number(s.reps || 0)))
    const rirs = workSets.map((s) => s.rir).filter((r) => typeof r === 'number' && Number.isFinite(r))
    const avgRir = rirs.length ? rirs.reduce((a, b) => a + b, 0) / rirs.length : null
    return {
      workoutId: w.id,
      updated: w.updated,
      effort: w.effort || '',
      setsCount: workSets.length,
      maxKg,
      minKg: Math.min(...workSets.map(s => Number(s.kg || 0))),
      special: row.logs.some(s => ['drop', 'failure'].includes(s.kind)),
      minReps,
      maxReps,
      avgRir,
      workSets,
    }
  }
  return null
}

/**
 * Computes a calm, inspectable double-progression suggestion for the active exercise.
 * Returns null if no prior completed history exists for this movement.
 */
export function suggestProgression({
  moveId,
  move,
  targetReps = 8,
  targetSets = 3,
  history = [],
  readiness = '',
  discomfortLog = {},
  unit = 'kg',
  available = () => true,
}) {
  const last = recentLiftPerformance(moveId, history)
  if (!last) return null

  const gear = move?.[2] || ''
  const stepKg = stepForGear(gear, unit) / (unit === 'lb' ? 2.20462262 : 1)
  const label = kg => (unit === 'lb' ? +(kg * 2.20462262).toFixed(1) : +kg.toFixed(2)) + ' ' + unit
  const weighted = stepKg > 0 && last.maxKg > 0

  // Check if recent discomfort was recorded on a workout containing this movement
  const recentPain = Object.values(discomfortLog || {}).some(
    (entry) => entry?.level === 'pain' && (!entry.stamp || Date.now() - entry.stamp <= 14 * 86400000) && Array.isArray(entry.exerciseIds) && entry.exerciseIds.includes(moveId),
  )
  if (recentPain) {
    const lightKg = weighted ? Math.min(last.minKg, +roundToStep(last.minKg * 0.9, stepKg).toFixed(2)) : 0
    return {
      kind: 'protect',
      badge: 'Joint guard',
      headline: weighted ? `Ease load to ${label(lightKg)} · ${targetReps} reps` : `Keep reps light · ${Math.max(5, targetReps - 2)} reps`,
      detail: 'Joint discomfort was noted recently. Keep form smooth or swap to a gentler variation.',
      applyKg: lightKg,
      applyReps: weighted ? targetReps : Math.max(5, targetReps - 2),
    }
  }

  // Respect Tired or Sore readiness check-in
  if (readiness === 'tired' || readiness === 'sore') {
    const lightKg = weighted ? Math.min(last.minKg, +roundToStep(last.minKg * 0.9, stepKg).toFixed(2)) : 0
    return {
      kind: 'deload',
      badge: 'Readiness aware',
      headline: weighted ? `Technique day · ${label(lightKg)} × ${targetReps}` : `Easy rhythm · ${Math.max(5, targetReps - 1)} reps`,
      detail: `You marked "${readiness}" today. Trim ~10% load to protect recovery and keep momentum.`,
      applyKg: lightKg,
      applyReps: weighted ? targetReps : Math.max(5, targetReps - 1),
    }
  }

  const allHit = !last.special && last.minKg === last.maxKg &&
    last.minReps >= targetReps && last.setsCount >= targetSets
  const comfortableRir = last.effort !== 'Hard' &&
    last.workSets.every(s => Number.isFinite(s.rir) && s.rir >= 2)

  if (weighted && allHit && comfortableRir) {
    const nextKg = Math.round((last.maxKg + stepKg) * 100) / 100
    if (!available(nextKg) || nextKg > 1500) return {
      kind: 'consolidate', badge: 'Rack check', headline: 'Repeat ' + label(last.maxKg),
      detail: 'The next increment is unavailable. Review the available equipment first.',
      applyKg: available(last.maxKg) ? last.maxKg : null, applyReps: targetReps,
    }
    return {
      kind: 'load_up',
      badge: 'Double progression',
      headline: `Ready for ${label(nextKg)} × ${targetReps} (+${label(stepKg)})`,
      detail: `Last time you hit all sets at ${label(last.maxKg)}${last.avgRir != null ? ` (~${Math.round(last.avgRir)} RIR)` : ''}. Check the increment against your equipment.`,
      applyKg: nextKg,
      applyReps: targetReps,
    }
  }

  if (allHit && comfortableRir) {
    const nextReps = targetReps + 1
    return {
      kind: 'reps_up',
      badge: 'Build reps first',
      headline: weighted ? `Aim for ${label(last.maxKg)} × ${nextReps} (+1 rep)` : `Aim for ${nextReps} reps (+1 rep)`,
      detail: 'You hit target reps last session. Add 1 crisp rep per set before increasing weight.',
      applyKg: last.maxKg,
      applyReps: nextReps,
    }
  }

  return {
    kind: 'consolidate',
    badge: 'Steady build',
    headline: weighted ? `Repeat ${label(last.minKg)} · up to ${targetReps} reps` : `Build smoothly toward ${targetReps} reps`,
    detail: `${last.setsCount} working sets · ${last.minReps}–${last.maxReps} reps${weighted ? ' · ' + label(last.minKg) + (last.minKg !== last.maxKg ? '–' + label(last.maxKg) : '') : ''}. Keep the effort comfortable.`,
    applyKg: last.minKg,
    applyReps: Math.min(last.minReps, targetReps),
  }
}

/**
 * Generates 2 to 3 realistic plate-rounded warm-up ramp sets for a weighted working set.
 */
export function buildWarmupPyramid({ workingKg, gear = '' }) {
  const work = Number(workingKg || 0)
  const step = stepForGear(gear, 'kg')
  if (step <= 0 || work < 20) return []

  const isBarbell = String(gear || '').toLowerCase().includes('barbell')
  const raw =
    work >= 45
      ? [
          { pct: 0.5, reps: 6 },
          { pct: 0.72, reps: 4 },
          { pct: 0.86, reps: 2 },
        ]
      : [
          { pct: 0.55, reps: 6 },
          { pct: 0.8, reps: 3 },
        ]

  const out = []
  let prev = 0
  for (const r of raw) {
    let kg = roundToStep(work * r.pct, step)
    if (isBarbell && work > BAR_MIN_KG) kg = Math.max(BAR_MIN_KG, kg)
    if (kg >= work) kg = Math.max(step, work - step)
    if (kg <= prev || kg <= 0 || kg >= work) continue
    prev = kg
    out.push({ kg, reps: r.reps, pct: Math.round((kg / work) * 100) })
  }
  return out
}
