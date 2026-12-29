/* Interactive Front & Back Anatomical Muscle Balance & Weekly Volume Heatmap (MEV / MAV Science).
   Maps all 65 catalog movements to primary (1.0) and secondary (0.5) muscle credits over rolling 7 days. */

import * as tactile from './tactile.mjs'

export const MUSCLES = {
  chest: { label: 'Chest', mev: 6, mav: 14 },
  back: { label: 'Back', mev: 8, mav: 16 },
  shoulders: { label: 'Shoulders', mev: 6, mav: 14 },
  quads: { label: 'Quads', mev: 6, mav: 14 },
  hamstrings: { label: 'Hamstrings', mev: 6, mav: 12 },
  glutes: { label: 'Glutes', mev: 6, mav: 14 },
  core: { label: 'Core', mev: 4, mav: 12 },
  biceps: { label: 'Biceps', mev: 4, mav: 12 },
  triceps: { label: 'Triceps', mev: 4, mav: 12 },
  calves: { label: 'Calves', mev: 4, mav: 12 },
}

// Primary (1.0) and secondary (0.5) muscle credit map across all 65 built-in exercises
export const MOVE_MUSCLES = {
  bench: { chest: 1, triceps: 0.5, shoulders: 0.5 },
  dbench: { chest: 1, triceps: 0.5, shoulders: 0.5 },
  incline: { chest: 1, shoulders: 0.5, triceps: 0.5 },
  inc: { chest: 1, shoulders: 0.5, triceps: 0.5 },
  chest: { chest: 1, triceps: 0.5 },
  floor: { chest: 1, triceps: 0.5 },
  fly: { chest: 1 },
  dip: { chest: 1, triceps: 1, shoulders: 0.5 },
  push: { chest: 1, triceps: 0.5, core: 0.5 },
  knees: { chest: 1, triceps: 0.5 },
  wall: { chest: 1, shoulders: 0.5 },
  bbrow: { back: 1, biceps: 0.5, hamstrings: 0.5 },
  row: { back: 1, biceps: 0.5 },
  cable: { back: 1, biceps: 0.5 },
  lat: { back: 1, biceps: 0.5 },
  pull: { back: 1, biceps: 0.5, core: 0.5 },
  pullover: { back: 1, chest: 0.5 },
  shrug: { back: 1, shoulders: 0.5 },
  swim: { back: 1, shoulders: 0.5 },
  dead: { back: 1, hamstrings: 1, glutes: 1 },
  sumo: { glutes: 1, quads: 0.5, hamstrings: 1, back: 0.5 },
  ohp: { shoulders: 1, triceps: 0.5, core: 0.5 },
  press: { shoulders: 1, triceps: 0.5 },
  machine: { shoulders: 1, triceps: 0.5 },
  side: { shoulders: 1 },
  face: { shoulders: 1, back: 0.5 },
  reversefly: { shoulders: 1, back: 0.5 },
  front: { quads: 1, glutes: 0.5, core: 0.5 },
  zpress: { quads: 1, glutes: 0.5, core: 0.5 },
  goblet: { quads: 1, glutes: 0.5 },
  hack: { quads: 1, glutes: 0.5 },
  leg: { quads: 1, glutes: 0.5 },
  squat: { quads: 1, glutes: 0.5 },
  chair: { quads: 1, glutes: 0.5 },
  seated: { quads: 1 },
  march: { quads: 0.5, core: 0.5 },
  lunge: { quads: 1, glutes: 1 },
  reverse: { quads: 1, glutes: 1 },
  split: { quads: 1, glutes: 1 },
  walk: { quads: 1, glutes: 1 },
  adduct: { quads: 0.5, glutes: 0.5 },
  rdl: { hamstrings: 1, glutes: 1, back: 0.5 },
  hinge: { hamstrings: 1, glutes: 1 },
  ham: { hamstrings: 1 },
  hip: { glutes: 1, hamstrings: 0.5 },
  bridge: { glutes: 1, hamstrings: 0.5 },
  abduct: { glutes: 1 },
  clams: { glutes: 1 },
  raise: { glutes: 1 },
  calf: { calves: 1 },
  calfm: { calves: 1 },
  heel: { calves: 1 },
  curl: { biceps: 1 },
  curlbar: { biceps: 1 },
  hammer: { biceps: 1 },
  hang: { biceps: 1 },
  preach: { biceps: 1 },
  ez: { triceps: 1 },
  pushdown: { triceps: 1 },
  tri: { triceps: 1 },
  kick: { triceps: 1 },
  bird: { core: 1, back: 0.5 },
  bug: { core: 1 },
  taps: { core: 1 },
  touch: { core: 1, shoulders: 0.5 },
}

export function fallbackMuscleCredit(move) {
  const g = String(move?.[1] || '').toLowerCase()
  if (g.includes('chest')) return { chest: 1, triceps: 0.5 }
  if (g.includes('back')) return { back: 1, biceps: 0.5 }
  if (g.includes('shoulder')) return { shoulders: 1 }
  if (g.includes('hamstring')) return { hamstrings: 1 }
  if (g.includes('glute')) return { glutes: 1 }
  if (g.includes('calf') || g.includes('calves')) return { calves: 1 }
  if (g.includes('core')) return { core: 1 }
  if (g.includes('arm')) return { biceps: 0.5, triceps: 0.5 }
  if (g.includes('leg')) return { quads: 1, glutes: 0.5 }
  return { core: 0.5 }
}

export function volumeBand(sets, def) {
  if (sets <= 0) return 'untrained'
  if (sets < def.mev) return 'maintaining'
  if (sets <= def.mav) return 'optimal'
  return 'high'
}

export function computeMuscleVolume(workouts = [], ex = {}, { nowMs = Date.now(), days = 7 } = {}) {
  const cutoffSec = Math.floor(nowMs / 1000) - days * 86400
  const out = {}
  for (const [k, def] of Object.entries(MUSCLES)) {
    out[k] = { key: k, ...def, sets: 0, lastUpdated: 0, hoursSince: null, band: 'untrained', moves: new Set() }
  }

  for (const w of workouts) {
    if (!w?.finished || w.template) continue
    if ((w.updated || 0) < cutoffSec) continue
    for (const e of w.exercises || []) {
      const n = (e.logs || []).length
      if (!n) continue
      const map = MOVE_MUSCLES[e.id] || fallbackMuscleCredit(ex[e.id])
      for (const [m, mult] of Object.entries(map)) {
        if (!out[m]) continue
        out[m].sets = Math.round((out[m].sets + n * mult) * 10) / 10
        if (w.updated > out[m].lastUpdated) out[m].lastUpdated = w.updated
        out[m].moves.add(ex[e.id]?.[0] || e.id)
      }
    }
  }

  for (const m of Object.values(out)) {
    m.band = volumeBand(m.sets, m)
    m.hoursSince = m.lastUpdated ? Math.max(0, Math.round((nowMs / 1000 - m.lastUpdated) / 3600)) : null
    m.moveList = [...m.moves]
    delete m.moves
  }
  return out
}

function bandFill(band) {
  if (band === 'optimal') return 'var(--mm-opt)'
  if (band === 'high') return 'var(--mm-high)'
  if (band === 'maintaining') return 'var(--mm-mid)'
  return 'var(--mm-zero)'
}

export function muscleMapHTML({ workouts, ex, esc, selected = 'chest' }) {
  const vol = computeMuscleVolume(workouts, ex)
  const cur = vol[selected] || vol.chest
  const neglected = Object.values(vol).filter((m) => m.band === 'untrained').slice(0, 4)
  const f = (k) => bandFill(vol[k].band)

  const bandLabels = {
    untrained: '0 sets this week · Ready to train',
    maintaining: `Maintaining (target ${cur.mev} to ${cur.mav} sets/wk for growth)`,
    optimal: `Optimal growth zone (${cur.mev} to ${cur.mav} sets/wk)`,
    high: `High volume (${cur.sets} sets/wk · monitor recovery)`,
  }

  return `<section class="mmCard" id="mmCard" aria-label="Weekly muscle balance and recovery heatmap">
    <div class="between">
      <div>
        <span class="gfTickHead" style="--tick-color:var(--domain-kinetic)">7-Day Muscle Balance</span>
        <h3>Muscle balance &amp; recovery map</h3>
      </div>
      <div class="mmLegend" aria-hidden="true">
        <span><i style="background:var(--mm-zero)"></i>0</span>
        <span><i style="background:var(--mm-mid)"></i>Maint</span>
        <span><i style="background:var(--mm-opt)"></i>Optimal</span>
        <span><i style="background:var(--mm-high)"></i>High</span>
      </div>
    </div>

    <div class="mmBodyGrid">
      <figure class="mmFig">
        <svg viewBox="0 0 120 220" role="img" aria-label="Front anatomical muscle heatmap">
          <!-- Sculpted Head & Neck -->
          <ellipse cx="60" cy="19" rx="11.5" ry="13" class="mmBase"/>
          <path d="M52 31 Q60 35 68 31 L69 40 L51 40 Z" class="mmBase"/>
          <!-- Deltoids / Shoulders -->
          <path d="M27 48 C27 40 35 37 42 40 L40 55 C34 57 27 54 27 48 Z" fill="${f('shoulders')}" data-mm="shoulders" class="mmPart"/>
          <path d="M93 48 C93 40 85 37 78 40 L80 55 C86 57 93 54 93 48 Z" fill="${f('shoulders')}" data-mm="shoulders" class="mmPart"/>
          <!-- Pectorals / Chest -->
          <path d="M41 42 Q50 40 59 44 L59 64 Q49 66 40 60 Z" fill="${f('chest')}" data-mm="chest" class="mmPart"/>
          <path d="M79 42 Q70 40 61 44 L61 64 Q71 66 80 60 Z" fill="${f('chest')}" data-mm="chest" class="mmPart"/>
          <!-- Biceps -->
          <path d="M26 57 L36 58 L33 88 L23 86 Z" fill="${f('biceps')}" data-mm="biceps" class="mmPart"/>
          <path d="M94 57 L84 58 L87 88 L97 86 Z" fill="${f('biceps')}" data-mm="biceps" class="mmPart"/>
          <!-- Forearms -->
          <path d="M23 90 L32 91 L28 122 L20 120 Z" class="mmBase"/>
          <path d="M97 90 L88 91 L92 122 L100 120 Z" class="mmBase"/>
          <!-- Core / Abdominals -->
          <path d="M44 67 Q60 69 76 67 L73 108 Q60 112 47 108 Z" fill="${f('core')}" data-mm="core" class="mmPart"/>
          <!-- Quadriceps -->
          <path d="M41 112 L58 114 L56 164 L41 162 Z" fill="${f('quads')}" data-mm="quads" class="mmPart"/>
          <path d="M79 112 L62 114 L64 164 L79 162 Z" fill="${f('quads')}" data-mm="quads" class="mmPart"/>
          <!-- Calves / Lower Legs -->
          <path d="M42 168 L55 168 L52 208 L43 208 Z" fill="${f('calves')}" data-mm="calves" class="mmPart"/>
          <path d="M78 168 L65 168 L68 208 L77 208 Z" fill="${f('calves')}" data-mm="calves" class="mmPart"/>
        </svg>
        <figcaption>Front</figcaption>
      </figure>

      <figure class="mmFig">
        <svg viewBox="0 0 120 220" role="img" aria-label="Back anatomical muscle heatmap">
          <ellipse cx="60" cy="19" rx="11.5" ry="13" class="mmBase"/>
          <path d="M52 31 Q60 35 68 31 L69 40 L51 40 Z" class="mmBase"/>
          <!-- Rear Deltoids -->
          <path d="M27 48 C27 40 35 37 42 40 L40 55 C34 57 27 54 27 48 Z" fill="${f('shoulders')}" data-mm="shoulders" class="mmPart"/>
          <path d="M93 48 C93 40 85 37 78 40 L80 55 C86 57 93 54 93 48 Z" fill="${f('shoulders')}" data-mm="shoulders" class="mmPart"/>
          <!-- Upper & Mid Back (Traps + Lats V-Taper) -->
          <path d="M42 41 L60 37 L78 41 L81 66 L72 104 L48 104 L39 66 Z" fill="${f('back')}" data-mm="back" class="mmPart"/>
          <!-- Triceps -->
          <path d="M26 57 L36 58 L33 88 L23 86 Z" fill="${f('triceps')}" data-mm="triceps" class="mmPart"/>
          <path d="M94 57 L84 58 L87 88 L97 86 Z" fill="${f('triceps')}" data-mm="triceps" class="mmPart"/>
          <!-- Forearms -->
          <path d="M23 90 L32 91 L28 122 L20 120 Z" class="mmBase"/>
          <path d="M97 90 L88 91 L92 122 L100 120 Z" class="mmBase"/>
          <!-- Glutes -->
          <path d="M41 107 Q60 105 79 107 C82 122 76 132 61 131 L60 124 L59 131 C44 132 38 122 41 107 Z" fill="${f('glutes')}" data-mm="glutes" class="mmPart"/>
          <!-- Hamstrings -->
          <path d="M41 133 L57 134 L55 166 L42 165 Z" fill="${f('hamstrings')}" data-mm="hamstrings" class="mmPart"/>
          <path d="M79 133 L63 134 L65 166 L78 165 Z" fill="${f('hamstrings')}" data-mm="hamstrings" class="mmPart"/>
          <!-- Calves -->
          <path d="M42 170 L55 170 L52 208 L43 208 Z" fill="${f('calves')}" data-mm="calves" class="mmPart"/>
          <path d="M78 170 L65 170 L68 208 L77 208 Z" fill="${f('calves')}" data-mm="calves" class="mmPart"/>
        </svg>
        <figcaption>Back</figcaption>
      </figure>
    </div>

    <div class="mmChips" role="group" aria-label="Muscle groups">
      ${Object.values(vol)
        .map(
          (m) => `<button type="button" class="mmChip ${m.key === cur.key ? 'on' : ''}" data-mm="${m.key}">
            <i style="background:${bandFill(m.band)}"></i>${esc(m.label)} <b>${m.sets}</b>
          </button>`,
        )
        .join('')}
    </div>

    <div class="mmDetail" id="mmDetail">
      <div>
        <strong>${esc(cur.label)} · ${cur.sets} sets (7d)</strong>
        <small>${esc(bandLabels[cur.band])}${cur.hoursSince != null ? ` · Last trained ${cur.hoursSince < 24 ? cur.hoursSince + 'h ago' : Math.round(cur.hoursSince / 24) + 'd ago'}` : ''}</small>
        ${cur.moveList.length ? `<small>Recent lifts: ${esc(cur.moveList.slice(0, 4).join(', '))}</small>` : ''}
      </div>
      <button type="button" class="ghost" data-do="moves">Explore moves</button>
    </div>

    ${
      neglected.length
        ? `<small class="mmHint">Ready &amp; fresh to train next: <b>${esc(neglected.map((m) => m.label).join(', '))}</b>.</small>`
        : ''
    }
  </section>`
}

export function bindMuscleMap({ workouts, ex, esc }) {
  const card = document.getElementById('mmCard')
  if (!card) return
  card.onclick = (e) => {
    const hit = e.target.closest('[data-mm]')
    if (!hit) return
    const key = hit.dataset.mm
    if (!MUSCLES[key]) return
    tactile.tick()
    card.outerHTML = muscleMapHTML({ workouts, ex, esc, selected: key })
    bindMuscleMap({ workouts, ex, esc })
  }
}
