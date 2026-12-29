/* 100% In-Memory 30-Day Sample History Preview Overlay.
   Lets any first-time visitor or reviewer see GullyFit's Daily Seal, 66-Day Living Rhythm Tapestry,
   12-Week Banyan Growth Rings, 7-Day Muscle Balance Map, Weekly Summary, and Indian Fuel alive
   without writing a single byte to the user's real SQLite database. */

import { iso, plus } from './program.mjs'

let backup = null
let active = false

export function isDemoPreview() {
  return active
}

function makeWorkout(day, title, exercises, seconds = 1800) {
  const ts = Math.floor(new Date(day + 'T07:45:00').getTime() / 1000)
  return {
    id: 'demo-' + day,
    title,
    finished: true,
    template: false,
    created: ts,
    updated: ts + seconds,
    seconds,
    rest: 75,
    note: 'Sample 30-day preview workout',
    exercises,
  }
}

export function enterDemoPreview(state, today = iso(Date.now())) {
  if (active) return state
  backup = {
    workouts: state.workouts,
    timed_sessions: state.timed_sessions,
    checkins: state.checkins,
    resolution: state.resolution,
    weekly_brief: state.weekly_brief,
    nutrition_logs: state.nutrition_logs,
    biometrics: state.biometrics,
  }

  const startDay = plus(today, -29)
  const demoWorkouts = []
  const demoCheckins = []
  const demoTimed = []

  const fullOffsets = [-29, -27, -25, -22, -20, -18, -15, -13, -10, -8, -6, -4, -2, -1]
  const floorOffsets = [-11, -3]
  const restOffsets = { [-16]: 'travelling', [-9]: 'festival', [-5]: 'recovering' }

  fullOffsets.forEach((off, idx) => {
    const d = plus(today, off)
    const progression = Math.floor(idx / 3) * 2.5
    if (idx % 3 === 0) {
      demoWorkouts.push(
        makeWorkout(d, 'Full body strength', [
          { id: 'squat', target: '3x10', logs: [{ kg: 50 + progression, reps: 10, rir: 2 }, { kg: 50 + progression, reps: 10, rir: 2 }, { kg: 50 + progression, reps: 10, rir: 2 }] },
          { id: 'bench', target: '3x8', logs: [{ kg: 45 + progression, reps: 8, rir: 2 }, { kg: 45 + progression, reps: 8, rir: 2 }, { kg: 45 + progression, reps: 8, rir: 2 }] },
          { id: 'row', target: '3x10', logs: [{ kg: 35 + progression, reps: 10, rir: 2 }, { kg: 35 + progression, reps: 10, rir: 2 }, { kg: 35 + progression, reps: 10, rir: 1 }] },
          { id: 'calf', target: '2x12', logs: [{ kg: 0, reps: 12 }, { kg: 0, reps: 12 }] },
        ]),
      )
    } else if (idx % 3 === 1) {
      demoWorkouts.push(
        makeWorkout(d, 'Upper body power', [
          { id: 'ohp', target: '3x8', logs: [{ kg: 30 + progression, reps: 8, rir: 2 }, { kg: 30 + progression, reps: 8, rir: 2 }, { kg: 30 + progression, reps: 8, rir: 1 }] },
          { id: 'lat', target: '3x10', logs: [{ kg: 40 + progression, reps: 10, rir: 2 }, { kg: 40 + progression, reps: 10, rir: 2 }, { kg: 40 + progression, reps: 10, rir: 2 }] },
          { id: 'curl', target: '3x10', logs: [{ kg: 10, reps: 10, rir: 2 }, { kg: 10, reps: 10, rir: 2 }, { kg: 10, reps: 10, rir: 2 }] },
          { id: 'pushdown', target: '3x12', logs: [{ kg: 15, reps: 12, rir: 2 }, { kg: 15, reps: 12, rir: 2 }, { kg: 15, reps: 12, rir: 2 }] },
        ]),
      )
    } else {
      demoWorkouts.push(
        makeWorkout(d, 'Leg day & core', [
          { id: 'dead', target: '3x5', logs: [{ kg: 70 + progression, reps: 5, rir: 2 }, { kg: 70 + progression, reps: 5, rir: 2 }, { kg: 70 + progression, reps: 5, rir: 2 }] },
          { id: 'lunge', target: '3x10', logs: [{ kg: 12, reps: 10, rir: 2 }, { kg: 12, reps: 10, rir: 2 }, { kg: 12, reps: 10, rir: 2 }] },
          { id: 'ham', target: '3x10', logs: [{ kg: 30, reps: 10, rir: 2 }, { kg: 30, reps: 10, rir: 2 }, { kg: 30, reps: 10, rir: 2 }] },
          { id: 'bug', target: '2x10', logs: [{ kg: 0, reps: 10 }, { kg: 0, reps: 10 }] },
        ]),
      )
    }
  })

  floorOffsets.forEach((off) => {
    const d = plus(today, off)
    demoWorkouts.push(
      makeWorkout(d, '10-Min Floor Rescue', [
        { id: 'chair', target: '2x10', logs: [{ kg: 0, reps: 10 }, { kg: 0, reps: 10 }] },
        { id: 'wall', target: '2x10', logs: [{ kg: 0, reps: 10 }, { kg: 0, reps: 10 }] },
      ], 600),
    )
  })

  for (let off = -29; off <= 0; off++) {
    const d = plus(today, off)
    if (restOffsets[off]) {
      demoCheckins.push({
        day: d,
        readiness: 'sore',
        life_status: restOffsets[off],
        rest_day: true,
        habits: ['walk', 'water', 'sleep'],
      })
    } else if (off === 0) {
      demoCheckins.push({
        day: d,
        readiness: 'fresh',
        life_status: 'normal',
        rest_day: false,
        habits: ['walk', 'mobility', 'water', 'sleep'],
      })
    } else if (off % 4 !== 0) {
      demoCheckins.push({
        day: d,
        readiness: off % 3 === 0 ? 'steady' : 'fresh',
        life_status: 'normal',
        rest_day: false,
        habits: ['walk', 'mobility', 'water', 'sleep', 'protein'],
      })
    }
  }

  demoTimed.push({
    id: 'demo-walk-today',
    activity: {
      day: today,
      title: '10-Min Post-Meal Walk',
      rounds: [{ seconds: 620 }],
    },
  })

  state.workouts = demoWorkouts.reverse()
  state.timed_sessions = demoTimed
  state.checkins = demoCheckins
  state.resolution = {
    active: true,
    title: 'Build steady strength for 66 days',
    start_day: startDay,
    target_days_per_week: 4,
    cue_anchor: 'Right after morning filter coffee',
    obstacle: 'work_late',
    floor_minutes: 10,
    reminder_time: '07:30',
    temptation_bundle: 'Favorite cricket podcast',
  }
  state.weekly_brief = {
    window: `${plus(today, -6)} to ${today}`,
    training_days: 4,
    sessions: 4,
    total_sets: 42,
    insights: [
      '4 active days this week, matching your 4 days/week target with 42 confirmed sets.',
      'Bench press and Barbell squat hit all target sets at RIR 2: ready for +2.5 kg next session.',
      'Your 10-minute Floor Rescue kept momentum alive on a busy midweek day.',
    ],
    recommendation: 'Keep your 4-day rhythm and add +2.5 kg on Squat and Bench press this week.',
  }
  state.nutrition_logs = [
    {
      id: 'demo-m1',
      day: today,
      meal: 'breakfast',
      kcal: 376,
      protein_g: 18.4,
      items: [
        { name: 'Kerala Puttu (Rice & Coconut)', qty: 1 },
        { name: 'Kerala Kadala Curry (Black Chana)', qty: 1 },
        { name: 'Boiled Whole Egg', qty: 2 },
      ],
    },
    {
      id: 'demo-m2',
      day: today,
      meal: 'lunch',
      kcal: 540,
      protein_g: 39.5,
      items: [
        { name: 'Phulka / Chapati (Whole Wheat)', qty: 2 },
        { name: 'Toor / Arhar Dal (Home Tadka)', qty: 1 },
        { name: 'Grilled / Boiled Chicken Breast', qty: 1 },
      ],
    },
  ]
  state.biometrics = [
    { day: today, source: 'health_connect', steps: 8420, sleep_minutes: 455, resting_hr: 58, hrv_ms: 56 },
    { day: plus(today, -1), source: 'apple_watch', steps: 9150, sleep_minutes: 440, resting_hr: 57, hrv_ms: 59 },
  ]
  active = true
  return state
}

export function exitDemoPreview(state) {
  if (!active || !backup) return state
  state.workouts = backup.workouts
  state.timed_sessions = backup.timed_sessions
  state.checkins = backup.checkins
  state.resolution = backup.resolution
  state.weekly_brief = backup.weekly_brief
  state.nutrition_logs = backup.nutrition_logs
  state.biometrics = backup.biometrics
  backup = null
  active = false
  return state
}
