/* Deterministic Body Composition & MacroFactor-Style Adaptive TDEE Engine.
   Grounded in ICMR-NIN May 2024 Asian Indian BMI/Waist guidelines, Waist-to-Height Ratio,
   Mifflin-St Jeor starting estimates, and closed-loop 7-day trend-weight energy balance
   (deliberately ignoring inaccurate wrist wearable calorie-burn estimates). */

import { iso, plus } from './program.mjs'
import { series } from './measurements.mjs'

export function computeBMI(weightKg, heightCm) {
  if (!(weightKg > 0 && heightCm >= 90)) return null
  const hM = heightCm / 100
  const bmi = Number((weightKg / (hM * hM)).toFixed(1))
  const asianCategory =
    bmi < 18.5 ? 'Underweight' : bmi <= 23.0 ? 'Healthy (ICMR-NIN)' : bmi <= 27.5 ? 'Overweight (Asian)' : 'Obese (Asian)'
  const globalCategory =
    bmi < 18.5 ? 'Underweight' : bmi < 25.0 ? 'Healthy (WHO)' : bmi < 30.0 ? 'Overweight (WHO)' : 'Obese (WHO)'
  return {
    bmi,
    asianCategory,
    globalCategory,
    healthyMinKg: Number((18.5 * hM * hM).toFixed(1)),
    healthyMaxKg: Number((23.0 * hM * hM).toFixed(1)),
  }
}

export function computeWHtR(waistCm, heightCm, sex = 'unspecified') {
  if (!(waistCm > 0 && heightCm >= 90)) return null
  const ratio = Number((waistCm / heightCm).toFixed(3))
  const status =
    ratio < 0.4 ? 'Lean / Low' : ratio < 0.5 ? 'Healthy (< 0.50)' : ratio < 0.6 ? 'Elevated visceral risk' : 'High visceral risk'
  const icmrLimit = sex === 'female' ? 80 : sex === 'male' ? 90 : null
  const waistNote = icmrLimit
    ? waistCm <= icmrLimit
      ? `Within ICMR-NIN waist guideline (<= ${icmrLimit} cm)`
      : `Above ICMR-NIN waist guideline (> ${icmrLimit} cm)`
    : 'Keep waist under half your height (< 0.50)'
  return { ratio, status, waistNote }
}

/**
 * Transparent starting calorie & protein targets (Day 1 to Day 13).
 * Protein anchored to realistic reference weight if BMI > 27.5 so Indian real-food targets stay achievable.
 */
export function startingTargets({
  weightKg,
  heightCm,
  age,
  sex = 'unspecified',
  trainingDays = 3,
  goal = 'maintain',
  proteinMode = 'strength',
} = {}) {
  if (![weightKg, heightCm, age].every(Number.isFinite) || weightKg <= 0 || heightCm < 90 || age < 20) return null
  const w = weightKg, h = heightCm, a = age
  const sexOffset = sex === 'male' ? 5 : sex === 'female' ? -161 : -78
  const bmr = 10 * w + 6.25 * h - 5 * a + sexOffset
  const mult = trainingDays >= 5 ? 1.52 : trainingDays >= 3 ? 1.42 : 1.3
  const maintenance = Math.round((bmr * mult) / 10) * 10
  const delta = goal === 'lose' ? -350 : goal === 'gain' ? 220 : 0
  const kcal = Math.max(1250, maintenance + delta)

  // Cap protein base weight at BMI 26 equivalent so high-BMI users get realistic food targets
  const maxRefWeight = 26.0 * (h / 100) * (h / 100)
  const proteinBaseKg = Math.min(w, Math.max(45, maxRefWeight))
  const perKg = proteinMode === 'icmr' ? 0.9 : proteinMode === 'active' ? 1.35 : 1.65
  const protein_g = Math.round(proteinBaseKg * perKg)

  return {
    kcal,
    maintenance,
    protein_g,
    fat_g: Math.round((kcal * 0.27) / 9),
    carbs_g: Math.max(60, Math.round((kcal - protein_g * 4 - Math.round((kcal * 0.27) / 9) * 9) / 4)),
    mode: 'starting',
  }
}

/**
 * MacroFactor-style closed-loop Adaptive TDEE computed strictly from logged intake + 7-day trend weight.
 * Never consumes error-prone wearable active calorie burn.
 */
export function adaptiveTDEE({ measurements = [], nutritionLogs = [], today = iso(Date.now()), windowDays = 21 } = {}) {
  const start = plus(today, -(windowDays - 1))
  const weightSeries = series(measurements, 'weight', 'kg', { end: today, days: windowDays + 7 })
  const recentWeights = weightSeries.filter((p) => p.day >= start)

  const dailyKcal = new Map()
  for (const m of nutritionLogs) {
    if (m.day >= start && m.day <= today && m.kcal > 0) {
      dailyKcal.set(m.day, (dailyKcal.get(m.day) || 0) + Number(m.kcal))
    }
  }
  const loggedDays = [...dailyKcal.values()]
  const ready = loggedDays.length >= 10 && recentWeights.length >= 4
  if (!ready) {
    return {
      ready: false,
      daysLogged: loggedDays.length,
      weighIns: recentWeights.length,
      needDays: Math.max(0, 10 - loggedDays.length),
      needWeights: Math.max(0, 4 - recentWeights.length),
    }
  }
  const avgIntake = loggedDays.reduce((a, b) => a + b, 0) / loggedDays.length
  const first = recentWeights[0]
  const last = recentWeights[recentWeights.length - 1]
  const spanDays = Math.max(7, last.n - first.n)
  const weeklyDeltaKg = ((last.mean - first.mean) / spanDays) * 7
  // Clamp extreme water swings to +-1.2 kg/week for stability
  const clampedDelta = Math.max(-1.2, Math.min(1.2, weeklyDeltaKg))
  const rawTdee = avgIntake - (clampedDelta * 7700) / 7
  const tdee = Math.round(Math.max(1200, Math.min(4800, rawTdee)) / 10) * 10
  return {
    ready: true,
    tdee,
    avgIntake: Math.round(avgIntake),
    weeklyDeltaKg: Number(weeklyDeltaKg.toFixed(2)),
    daysLogged: loggedDays.length,
    weighIns: recentWeights.length,
  }
}

const DIET_ALLOW = {
  jain: new Set(['jain']),
  vegan: new Set(['vegan', 'jain']),
  veg: new Set(['veg', 'vegan', 'jain']),
  egg: new Set(['egg', 'veg', 'vegan', 'jain']),
  nonveg: new Set(['nonveg', 'egg', 'veg', 'vegan', 'jain']),
}

export function foodAllowedForDiet(food, diet = 'veg') {
  const allowed = DIET_ALLOW[diet] || DIET_ALLOW.veg
  if (diet === 'vegan' && food.cat === 'dairy') return false
  if (diet === 'vegan' && /paneer|ghee|curd|milk|whey|egg|chicken|fish|prawn/i.test(food.name)) return false
  return allowed.has(food.diet || 'veg')
}

export function proteinSuggestions(gapGrams, diet = 'veg', foods = []) {
  if (!(gapGrams > 6)) return []
  return foods
    .filter((f) => foodAllowedForDiet(f, diet) && f.protein_g >= 6 && f.id !== 'whey_scoop')
    .sort((a, b) => b.protein_g / Math.max(1, b.kcal) - a.protein_g / Math.max(1, a.kcal))
    .slice(0, 3)
    .map((f) => ({
      id: f.id,
      name: f.name,
      unit: f.unit,
      protein_g: f.protein_g,
      kcal: f.kcal,
    }))
}

// Compute from persisted inputs so every screen uses the same opt-in and date.
export function nutritionTargets(state, today) {
  const prof = state.nutrition_profile
  if (!prof?.targets_enabled || !prof.birth_year || !prof.height_cm) return null
  const age = Number(today.slice(0, 4)) - prof.birth_year
  if (!(age >= 20)) return null
  const weightKg = series(state.measurements || [], 'weight', 'kg', { end: today, days: 90 }).at(-1)?.mean
  if (!(weightKg > 0)) return null
  const trainGoal = state.program?.days?.length || 3
  const baseTargets = startingTargets({
    weightKg,
    heightCm: prof.height_cm,
    age,
    sex: prof.sex,
    trainingDays: trainGoal,
    goal: prof.goal,
    proteinMode: prof.protein_mode,
  })
  if (!baseTargets) return null
  const adaptive = adaptiveTDEE({
    measurements: state.measurements || [],
    nutritionLogs: state.nutrition_logs || [],
    today,
  })
  const goalDelta = prof.goal === 'lose' ? -350 : prof.goal === 'gain' ? 220 : 0
  const targetKcal =
    prof.target_kcal || (adaptive.ready ? Math.max(1250, adaptive.tdee + goalDelta) : baseTargets.kcal)
  const targetProtein = prof.target_protein_g || baseTargets.protein_g
  return { age, weightKg, adaptive, kcal: targetKcal, protein_g: targetProtein }
}
