import { scriptMatch, aliasId } from './lift-languages.mjs'
// A pair is stored only on the leading exercise, immediately before its partner.
export function partner(rows, i) {
  return rows[i]?.paired ? i + 1 : i > 0 && rows[i - 1]?.paired ? i - 1 : -1
}
export const open = (x) => x.logs.length < x.sets
export function following(rows, i) {
  const other = partner(rows, i)
  const again = open(rows[i])
  if (other !== -1 && open(rows[other])) {
    return { index: other, transition: other > i }
  }
  if (again) return { index: i, transition: false }
  const remaining = rows.findIndex((r, k) => k > i && open(r))
  return { index: remaining === -1 ? rows.findIndex(open) : remaining, transition: false }
}
export function link(rows, first, second) {
  if (
    !rows[first] ||
    !rows[second] ||
    first === second ||
    partner(rows, first) >= 0 ||
    partner(rows, second) >= 0
  )
    throw Error('Choose two unpaired exercises.')
  const current = rows[first]
  const [other] = rows.splice(second, 1)
  const idx = rows.indexOf(current)
  rows.splice(idx + 1, 0, other)
  current.paired = true
  return idx
}
export function unlink(rows, i) {
  const mate = partner(rows, i)
  if (mate >= 0) rows[Math.min(i, mate)].paired = false
}
export function shift(rows, i, direction) {
  const other = partner(rows, i)
  const n = other >= 0 ? 2 : 1
  const a = other >= 0 ? Math.min(other, i) : i
  const neighbor = direction < 0 ? a - 1 : a + n
  if (!rows[neighbor]) return i
  const offset = direction * (partner(rows, neighbor) === -1 ? 1 : 2)
  const group = rows.splice(a, n)
  rows.splice(a + offset, 0, ...group)
  return i + offset
}
export function replaceRemaining(rows, i, id) {
  const old = rows[i]
  if (!old.logs.length && old.warmups?.length)
    throw Error(
      'This exercise has saved warm-ups. Add the other exercise separately or remove those warm-ups first.',
    )
  if (!open(old) || old.id === id) throw Error('Choose another exercise with sets remaining.')
  const change = {
    id,
    logs: [],
    sets: old.sets - old.logs.length,
    target: old.target,
    rest: old.rest ?? null,
  }
  if (!old.logs.length) {
    rows[i] = { ...change, paired: !!old.paired }
    return i
  }
  if (rows.length >= 20) throw Error('Keep up to 20 exercises per workout.')
  // Keep the original completed work and pair the replacement in its place.
  const before = partner(rows, i) === i - 1 && i > 0
  old.sets = old.logs.length
  if (old.steps) old.steps = old.steps.slice(0, old.sets)
  change.paired = !!old.paired
  old.paired = false
  const where = before ? i : i + 1
  rows.splice(where, 0, change)
  return where
}
export function dropRemaining(rows, i) {
  if (!rows[i].logs.length && rows[i].warmups?.length)
    throw Error('Remove the saved warm-ups before deleting this exercise.')
  if (rows.length === 1 && !rows[i].logs.length) throw Error('A workout needs at least one exercise.')
  unlink(rows, i)
  if (rows[i].logs.length) {
    rows[i].sets = rows[i].logs.length
    if (rows[i].steps) rows[i].steps = rows[i].steps.slice(0, rows[i].sets)
  } else rows.splice(i, 1)
  const k = rows.findIndex((e, k) => k >= i && open(e))
  return k >= 0 ? k : Math.max(0, rows.findIndex(open))
}
const patterns = [
  'squat goblet leg front hack zpress chair',
  'split lunge walk reverse',
  'bench push incline dbench inc floor chest wall knees',
  'lat pull',
  'cable row bbrow',
  'press machine ohp',
  'hip bridge',
  'dead sumo hinge rdl',
  'curl hammer hang curlbar preach',
  'ez tri kick pushdown',
  'face reversefly swim',
  'calf heel calfm',
  'raise clams abduct',
  'bug bird taps',
  'leg seated',
  'dip push bench',
  'pullover lat',
].map((s) => s.split(' '))
export function matching(catalog, rows, i, query = '', kit = '', excluded = []) {
  const current = rows[i]?.id
  const related = patterns.filter((p) => p.includes(current)).flat()
  const exactLift = aliasId(query)
  const words = query.toLowerCase().trim().split(/\s+/)
  return Object.entries(catalog)
    .filter(
      ([id, [name, group, equipment]]) =>
        id !== current &&
        (!kit || kit === equipment) &&
        !excluded.includes(id) &&
        (exactLift
          ? exactLift === id || name === query.trim()
          : words.every((w) => [name, group, equipment].join(' ').toLowerCase().includes(w) || scriptMatch(id, w))),
    )
    .map(([id, m]) => {
      const inPlan = rows.some((x) => x.id === id)
      const type = related.includes(id) ? 0 : m[1] === catalog[current]?.[1] ? 1 : 2
      return { id, name: m[0], group: m[1], gear: m[2], inPlan, type }
    })
    .sort(
      (a, b) => a.type - b.type || Number(a.inPlan) - Number(b.inPlan) || a.name.localeCompare(b.name),
    )
}
export function sessionMillis(saved, version, now) {
  if (!saved || saved.version !== version || !Number.isInteger(saved.seconds) ||
      !Number.isFinite(saved.at) || !Number.isFinite(now)) return null
  const ms = saved.remainder
  const remainder = Number.isInteger(ms) && ms >= 0 && ms < 1000 ? ms : 0
  const gap = Math.floor(now - saved.at)
  // Recover a short running gap only. Time away after exit or long interruptions is excluded.
  const active = saved.running && gap >= 0 && gap < 90000 ? gap : 0
  return Math.min(86400000, Math.max(0, saved.seconds * 1000 + remainder + active))
}
export function sessionClock(saved, version, now) {
  const ms = sessionMillis(saved,version,now)
  return ms == null ? null : Math.floor(ms/1000)
}
export function repHistory(history, id) {
  const sessions = []
  for (const w of history) {
    if (!w.finished) continue
    const sets = w.exercises.filter((x) => x.id === id).flatMap((x) => x.logs)
    if (!sets.length) continue
    sessions.push({
      time: w.updated,
      sets,
      volume: +sets.reduce((n, s) => n + s.reps * s.kg, 0).toFixed(2),
      reps: sets.reduce((n, s) => n + s.reps, 0),
      load: Math.max(...sets.map((s) => s.kg)),
      longest: Math.max(...sets.map((s) => s.reps)),
    })
  }
  return sessions
}

export function resizeSteps(steps, n, target) {
  if (!steps?.length) return []
  return Array.from({ length: n }, (_, i) => steps[i] ?? { reps: target, kg: null })
}
export function planFromSets(exercise, hard) {
  const sets = Math.max(1, exercise.logs.length - (hard ? 1 : 0))
  const steps = exercise.logs.slice(0, sets).map(({ reps }) => ({ reps, kg: null }))
  return { sets, target: steps[0].reps, steps, loads: exercise.logs.slice(0, sets).map((s) => s.kg) }
}
export function setPlanFields(id, n, r, opts, i, ex) {
  const name = ex[id][0]
  const varying = !!opts?.steps?.length
  const steps = varying ? opts.steps : []
  return (
    '<div class="setPlan" data-targets="' +
    i +
    '"><button type="button" class="link" data-split="' +
    i +
    '" aria-expanded="' +
    varying +
    '">' +
    (varying ? 'Use one rep target' : 'Plan each set') +
    '</button>' +
    (varying
      ? '<small>Enter total kg or leave blank to choose during training.</small>' +
        steps
          .map(
            ({ reps, kg }, j) =>
              '<div class="stepLine"><b>Set ' +
              (j + 1) +
              '</b><label>Reps<input type="number" min="1" max="500" aria-label="' +
              name +
              ' set ' +
              (j + 1) +
              ' reps" data-step="' +
              i +
              '-' +
              j +
              '-reps" value="' +
              (reps ?? '') +
              '"></label><label>Total kg<input type="number" min="0" max="1500" step=".01" placeholder="Optional" aria-label="' +
              name +
              ' set ' +
              (j + 1) +
              ' kg" data-step="' +
              i +
              '-' +
              j +
              '-kg" value="' +
              (kg ?? '') +
              '"></label></div>',
          )
          .join('') +
        (opts.loads?.length
          ? '<button type="button" class="link" data-weights="' +
            i +
            '">Use previous loads · ' +
            opts.loads.slice(0, n).join(' / ') +
            ' kg</button>'
          : '')
      : '') +
    '</div>'
  )
}

export function bindSetPlans(lines, root, ex) {
  const redraw = (i) => {
    const [id, n, r, opts] = lines[i]
    const box = root.querySelector('[data-targets="' + i + '"]')
    const base = root.querySelector('[data-line="' + i + '-2"]')
    base.disabled = !!opts?.steps?.length
    base.value = r
    box.outerHTML = setPlanFields(id, n, r, opts, i, ex)
  }
  root.onclick = (ev) => {
    const t = ev.target.closest('button')
    if (!t || (!t.hasAttribute('data-split') && !t.hasAttribute('data-weights'))) return
    const i = +(t.dataset.split ?? t.dataset.weights),
      line = lines[i]
    const opts = (line[3] ??= {})
    if (!Number.isInteger(line[1]) || line[1] < 1 || line[1] > 15)
      return root.querySelector('[data-line="' + i + '-1"]').focus()
    if (t.hasAttribute('data-weights')) {
      opts.steps.forEach((s, j) => {
        if (opts.loads[j] != null) s.kg = opts.loads[j]
      })
    } else if (opts.steps?.length) {
      line[2] = opts.steps[0].reps || line[2]
      opts.steps = []
    } else {
      opts.steps = Array.from({ length: line[1] }, () => ({ reps: line[2], kg: null }))
    }
    redraw(i)
    root.querySelector('[data-split="' + i + '"]').focus({ preventScroll: true })
  }
  root.oninput = (ev) => {
    const el = ev.target
    if (el.dataset.step) {
      const [i, j, field] = el.dataset.step.split('-')
      const line = lines[i]
      line[3].steps[j][field] = el.value === '' && !el.validity.badInput ? null : el.valueAsNumber
      if (j === '0' && field === 'reps' && el.value && el.validity.valid) {
        line[2] = el.valueAsNumber
        root.querySelector('[data-line="' + i + '-2"]').value = el.value
      }
    } else if (el.dataset.line) {
      const [i, j] = el.dataset.line.split('-')
      lines[i][j] = el.valueAsNumber
    }
  }
  root.onchange = (ev) => {
    const el = ev.target
    if (!el.dataset.line) return
    const [i, j] = el.dataset.line.split('-'),
      line = lines[i]
    if (j === '1' && el.value && el.validity.valid && line[3]?.steps?.length) {
      line[3].steps = resizeSteps(line[3].steps, line[1], line[2])
      redraw(i)
    }
  }
}
