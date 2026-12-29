import { iso, local, plus } from './program.mjs'

export const labels = {
  weight: 'Bodyweight',
  waist: 'Waist',
  hips: 'Hips',
  chest: 'Chest',
  shoulders: 'Shoulders',
  neck: 'Neck',
  leftArm: 'Left arm',
  rightArm: 'Right arm',
  leftForearm: 'Left forearm',
  rightForearm: 'Right forearm',
  leftThigh: 'Left thigh',
  rightThigh: 'Right thigh',
  leftCalf: 'Left calf',
  rightCalf: 'Right calf',
}
const units = { kg: 1, lb: 0.45359237, cm: 1, in: 2.54 }
const pair = (k) => (k === 'weight' ? ['kg', 'lb'] : ['cm', 'in'])
const fmt = (n) => Number(n.toFixed(2)).toLocaleString('en-IN', { maximumFractionDigits: 2 })
const delta = (n) => (Math.abs(n) < 0.005 ? '0' : (n > 0 ? '+' : '') + fmt(n))
const ratioChange = (n) => (Math.abs(n) < 0.0005 ? '0.000' : (n > 0 ? '+' : '') + n.toFixed(3))
const pretty = (d, year = true) =>
  local(d).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(year ? { year: 'numeric' } : {}),
  })
const dayNum = (d) => Date.parse(d + 'T00:00:00Z') / 86400000
export function convert(r, unit) {
  if (
    !r ||
    !Object.hasOwn(units, r.unit) ||
    !Object.hasOwn(units, unit) ||
    pair('weight').includes(r.unit) !== pair('weight').includes(unit)
  )
    throw Error('Check units.')
  return r.unit === unit ? r.amount : (r.amount * units[r.unit]) / units[unit]
}
export function series(rows, key, unit, { end = iso(Date.now()), days = 0 } = {}) {
  const start = days ? plus(end, 1 - days) : ''
  const valid = rows
    .filter((r) => r.day <= end && r.values[key])
    .sort((a, b) => a.day.localeCompare(b.day))
  let left = 0,
    total = 0
  return valid
    .map((r, i) => {
      const n = dayNum(r.day)
      const value = convert(r.values[key], unit)
      total += value
      while (dayNum(valid[left].day) < n - 6) total -= convert(valid[left++].values[key], unit)
      return { day: r.day, value, mean: total / (i - left + 1), count: i - left + 1, n }
    })
    .filter((p) => p.day >= start)
}
// The same date, movement and exact rep count must match. Only external working weights count.
export function strength(rows, workouts, end = iso(Date.now())) {
  const mass = new Map(
    rows
      .filter((r) => r.day <= end && r.values.weight)
      .map((r) => [r.day, convert(r.values.weight, 'kg')]),
  )
  const pairs = new Map()
  for (const w of workouts) {
    if (!w.finished || w.template) continue
    const day = iso(w.updated * 1000)
    const kg = mass.get(day)
    if (!kg) continue
    for (const e of w.exercises)
      for (const set of e.logs) {
        if (!(set.kg > 0 && set.reps > 0)) continue
        const token = e.id + ':' + set.reps
        if (!pairs.has(token)) pairs.set(token, { id: e.id, reps: set.reps, byDate: new Map() })
        const byDate = pairs.get(token).byDate
        if ((byDate.get(day)?.load ?? 0) < set.kg)
          byDate.set(day, {
            day,
            kg,
            load: set.kg,
            ratio: set.kg / kg,
            workout: w.id,
            title: w.title,
          })
      }
  }
  return [...pairs.values()]
    .map(({ id, reps, byDate }) => ({
      id,
      reps,
      points: [...byDate.values()].sort((a, b) => b.day.localeCompare(a.day)),
    }))
    .sort(
      (a, b) => b.points.length - a.points.length || b.points[0].day.localeCompare(a.points[0].day),
    )
}
export function measurementEntry(rows, b, ic) {
  return b(
    'measurements',
    '<span><b>Body measurements</b><small>' +
      (rows.length
        ? 'Last entry · ' + pretty(rows[0].day)
        : 'Track bodyweight, tape measurements and strength') +
      '</small></span>' +
      ic('next'),
    'vwEntry msEntry',
  )
}
const opt = (key, label, selected) =>
  `<option value="${key}" ${selected === key ? 'selected' : ''}>${label}</option>`
const opts = (keys, active) => keys.map((k) => opt(k, labels[k] || k, active)).join('')
const summary = (r) =>
  Object.entries(r.values)
    .map(([k, v]) => labels[k] + ' ' + fmt(v.amount) + ' ' + v.unit)
    .join(' · ')
const fields = Object.keys(labels)
const defaultKey = (rows) => fields.find((k) => rows.some((r) => r.values[k])) || 'weight'

export function openMeasurements({
  state,
  ex,
  page,
  pop,
  close,
  b,
  ic,
  esc,
  notice,
  action,
  save,
}) {
  const today = iso(Date.now())
  const get = (id) => document.getElementById(id)
  const rows = () => state.measurements
  const fromWorkout = state.workouts.find((w) => w.finished && w.id === action)
  const origin = fromWorkout ? iso(fromWorkout.updated * 1000) : ''
  let field = defaultKey(rows()),
    days = origin && origin < plus(today, -27) ? 0 : 28,
    selected = origin,
    lift = '',
    limit = 10
  const preferred = (k) => rows().find((r) => r.values[k])?.values[k].unit
  const display = {
    weight: preferred('weight') || 'kg',
    tape:
      rows()
        .flatMap((r) => Object.values(r.values))
        .find((v) => pair('waist').includes(v.unit))?.unit || 'cm',
  }
  const kind = (k) => (k === 'weight' ? 'weight' : 'tape')
  const byDay = (d) => rows().find((r) => r.day === d)
  const unitFor = (k) => display[kind(k)]
  const scale = `<svg viewBox="0 0 44 44" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="36" height="36" rx="9"/><path d="M10 15q12-12 24 0l-5 8q-7-6-14 0zM22 20l4-7" stroke-linecap="round"/></svg>`
  function render() {
    page(
      'progress',
      `<div id="msRoot"><button class="link" data-do="progress">← Progress</button><div class="msTop"><h1>Body measurements</h1><button class="primary" id="msAdd">${ic('plus')} Log measurements</button></div>
 <div id="msColumns"><div class="msLeft"><section class="box" id="msGraph"></section><section class="box" id="msRelative"></section></div>
 <aside><section class="box" id="msHistory"></section><div class="msPrivate">${ic('lock')}<span>Stored in this training profile and its backups. Measurements stay out of Sarvam requests and workout CSVs.</span></div></aside></div></div>`,
    )
    get('msAdd').onclick = () => editor(today)
    graph()
    relative()
    history()
  }
  function graph() {
    const panel = get('msGraph')
    if (!rows().length) {
      panel.innerHTML = `<div class="msEmpty">${scale}<h2>Start with one number</h2><p>Log your weight or a tape measurement. Add another date to see the change.</p><small>Choose kg or lb for weight and cm or inches for the tape. Every field is optional.</small></div>`
      return
    }
    const unit = unitFor(field)
    const points = series(rows(), field, unit, { days, end: today })
    const keys = fields.filter((k) => rows().some((r) => r.values[k]))
    panel.innerHTML = `<div class="msPair"><select id="msMetric" aria-label="Measurement">${opts(keys, field)}</select><select id="msDisplay" aria-label="Display unit">${opts(pair(field), unit)}</select></div>
 <div id="msRanges" aria-label="Chart period">${[
   [28, '4 weeks'],
   [84, '12 weeks'],
   [365, '1 year'],
   [0, 'All'],
 ]
   .map(([d, label]) => `<button data-span="${d}" aria-pressed="${d === days}">${label}</button>`)
   .join('')}</div>
 <div id="msPlot"></div>`
    get('msMetric').onchange = (e) => {
      field = e.target.value
      selected = ''
      graph()
    }
    get('msDisplay').onchange = (e) => {
      display[kind(field)] = e.target.value
      graph()
    }
    get('msRanges').onclick = (e) => {
      const x = e.target.closest('[data-span]')
      if (x) {
        days = Number(x.dataset.span)
        selected = ''
        graph()
      }
    }
    const plot = get('msPlot')
    if (!points.length) {
      plot.innerHTML = `<p>No ${labels[field].toLowerCase()} entries in this period.</p><button id="msAll" class="link">Show all dates</button>`
      get('msAll').onclick = () => {
        days = 0
        graph()
      }
      return
    }
    const first = points[0],
      last = points.at(-1)
    let index = points.findIndex((p) => p.day === selected)
    if (index < 0) index = points.length - 1
    const max = Math.max(...points.map((p) => p.value)),
      min = Math.min(...points.map((p) => p.value))
    const x = (p) => (points.length === 1 ? 50 : 3 + (94 * (p.n - first.n)) / (last.n - first.n))
    const y = (p) => (max === min ? 50 : 89 - (78 * (p.value - min)) / (max - min))
    const path = points.map((p) => x(p).toFixed(3) + ',' + y(p).toFixed(3)).join(' ')
    const dates =
      points.length === 1
        ? pretty(last.day)
        : pretty(first.day, first.day.slice(0, 4) !== last.day.slice(0, 4)) +
          ' – ' +
          pretty(last.day)
    plot.innerHTML = `<div class="msReadout"><div><small>Latest · ${pretty(last.day, false)}</small><strong>${fmt(last.value)} <i>${unit}</i></strong></div><div><small>${points.length > 1 ? 'Since ' + pretty(first.day, first.day.slice(0, 4) !== last.day.slice(0, 4)) : 'Change'}</small><b>${points.length > 1 ? delta(last.value - first.value) + ' ' + unit : '—'}</b></div></div>
 <div class="msStage"><div id="msTrack" aria-hidden="true"><svg preserveAspectRatio="none" viewBox="0 0 100 100">
 <defs><linearGradient id="msShade" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#c0fa56" stop-opacity=".27"/><stop offset="1" stop-color="#c0fa56" stop-opacity="0"/></linearGradient></defs>
 ${[11, 50, 89].map((y) => `<path vector-effect="non-scaling-stroke" stroke="#3b4048" stroke-dasharray="3 5" d="M0 ${y}H100"/>`).join('')}
 ${points.length > 1 ? `<polygon fill="url(#msShade)" points="3,100 ${path} 97,100"/><polyline points="${path}" stroke="#c0fa56" fill="none" stroke-linejoin="round" stroke-width="2.5" vector-effect="non-scaling-stroke"/>` : ''}</svg>
 ${points.length <= 64 ? points.map((p) => `<i style="left:${x(p)}%;top:${y(p)}%"></i>`).join('') : ''}
 <span id="msCursor"><i></i></span></div>
 <div class="msAxis">${min === max ? `<span>${fmt(max)}</span>` : `<span>${fmt(max)}</span><span>${fmt(min)}</span>`}</div></div>
 <div class="msDates"><small>${dates}</small><small>${points.length} ${points.length === 1 ? 'day' : 'days'} logged</small></div>
 <div class="msBrowse"><button id="msPrev" aria-label="Previous reading">‹</button><button id="msPoint" aria-live="polite"></button><button id="msNext" aria-label="Next reading">›</button></div>
 <small id="msMean"></small>`
    function show(i) {
      index = i
      const p = points[i]
      selected = p.day
      const cursor = get('msCursor')
      cursor.style.left = x(p) + '%'
      cursor.firstElementChild.style.top = y(p) + '%'
      get('msPoint').innerHTML =
        `<span>${pretty(p.day)} · <b>${fmt(p.value)} ${unit}</b></span>${ic('pencil')}`
      get('msPoint').setAttribute(
        'aria-label',
        'Edit ' + pretty(p.day) + ' · ' + fmt(p.value) + ' ' + unit,
      )
      get('msPrev').disabled = i === 0
      get('msNext').disabled = i === points.length - 1
      get('msMean').textContent =
        field === 'weight' && p.count > 1
          ? '7-day average ending ' +
            pretty(p.day, false) +
            ' · ' +
            fmt(p.mean) +
            ' ' +
            unit +
            ' from ' +
            p.count +
            ' entries'
          : points.length === 1
            ? 'Add another date to compare.'
            : 'Select a point or use the arrows to review a date.'
    }
    show(index)
    get('msPrev').onclick = () => show(index - 1)
    get('msNext').onclick = () => show(index + 1)
    get('msPoint').onclick = () => editor(selected)
    const track = get('msTrack')
    function scrub(e) {
      const rect = track.getBoundingClientRect(),
        u = ((e.clientX - rect.left) / rect.width) * 100
      let best = 0
      for (let i = 1; i < points.length; i++)
        if (Math.abs(x(points[i]) - u) < Math.abs(x(points[best]) - u)) best = i
      if (best !== index) show(best)
    }
    track.onpointerdown = (e) => {
      track.setPointerCapture(e.pointerId)
      scrub(e)
    }
    track.onpointermove = (e) => {
      if (track.hasPointerCapture(e.pointerId)) scrub(e)
    }
  }

  function relative() {
    const panel = get('msRelative')
    const groups = strength(rows(), state.workouts, today)
    const title = `<div class="msTitle">${ic('dumb')}<h2>Strength by bodyweight</h2></div>`
    const info =
      'Heaviest external load for this rep count divided by bodyweight on the same date. Warm-ups and bodyweight-only sets are excluded.'
    if (!groups.length) {
      panel.innerHTML =
        title +
        `<p>Log your weight on a day you lift with an external load. Repeat the same exercise and rep count on another weigh-in day to compare.</p>`
      const dates = [
        ...new Set(
          state.workouts
            .filter(
              (w) =>
                w.finished && !w.template && w.exercises.some((e) => e.logs.some((s) => s.kg > 0)),
            )
            .map((w) => iso(w.updated * 1000)),
        ),
      ]
        .filter((day) => day <= today && !byDay(day)?.values.weight)
        .sort()
        .reverse()
      if (dates.length) {
        const prompt = document.createElement('button')
        prompt.className = 'link'
        prompt.textContent = 'Add weight for ' + pretty(dates[0])
        prompt.onclick = () => editor(dates[0])
        panel.append(prompt)
      }
      return
    }
    const token = (g) => g.id + ':' + g.reps
    const active =
      groups.find((g) => token(g) === lift) ||
      (fromWorkout &&
        groups.find(
          (g) =>
            g.points.some((p) => p.day === origin) &&
            fromWorkout.exercises.some(
              (e) => e.id === g.id && e.logs.some((s) => s.kg > 0 && s.reps === g.reps),
            ),
        )) ||
      groups[0]
    const points = active.points
    const line = (p) =>
      `<div class="msLift" ${origin === p.day ? 'data-origin="true"' : ''}><div><b>${pretty(p.day)}</b><small>${fmt(p.load)} kg ÷ ${fmt(p.kg)} kg</small></div><strong>${p.ratio.toFixed(3)}×</strong>${b('summary:' + p.workout, ic('next'), 'ghost', 'aria-label="Open workout from ' + pretty(p.day) + '"')}</div>`
    panel.innerHTML =
      title +
      `<select id="msLift" aria-label="Lift and rep count">${groups.map((g) => opt(token(g), esc(ex[g.id][0]) + ' · ' + g.reps + (g.reps === 1 ? ' rep' : ' reps'), token(active))).join('')}</select>
 <small>${info}</small><div id="msLiftList">${points.slice(0, 2).map(line).join('')}</div>
 ${points.length < 2 ? '<p>One matching date so far.</p>' : `<p>${ratioChange(points[0].ratio - points[1].ratio)}× since ${pretty(points[1].day)}</p>`}
 ${points.length > 2 ? `<details><summary>Show ${points.length - 2} earlier ${points.length === 3 ? 'date' : 'dates'}</summary>${points.slice(2).map(line).join('')}</details>` : ''}`
    get('msLift').onchange = (e) => {
      lift = e.target.value
      relative()
      get('msLift').focus({ preventScroll: true })
    }
  }
  function history() {
    const panel = get('msHistory')
    panel.innerHTML = `<div class="between"><h2>Entries</h2><span>${rows().length}</span></div>
 ${
   rows()
     .slice(0, limit)
     .map(
       (row) =>
         `<button class="msDate" data-date="${row.day}"><span><b>${pretty(row.day)}</b><small>${summary(row)}</small></span>${ic('pencil')}</button>`,
     )
     .join('') || '<p>Saved entries appear here. You can edit or delete a date at any time.</p>'
 }
 ${rows().length > limit ? '<button class="link" id="msMore">Show earlier entries</button>' : ''}`
    for (const btn of panel.querySelectorAll('[data-date]'))
      btn.onclick = () => editor(btn.dataset.date)
    if (get('msMore'))
      get('msMore').onclick = () => {
        limit += 20
        history()
      }
  }
  function editor(day) {
    const prior = byDay(day)
    const current = prior?.values || {}
    const originals = new Map(Object.entries(current))
    const extra = fields.slice(5)
    const units = {
      weight: current.weight?.unit || display.weight,
      tape:
        Object.values(current).find((v) => v.unit === 'in' || v.unit === 'cm')?.unit ||
        display.tape,
    }
    const section = kind
    const row = (k) =>
      `<label>${labels[k]}<span><input type="text" inputmode="decimal" data-key="${k}" aria-label="${labels[k]}" autocomplete="off" maxlength="20" placeholder="—"><em>${units[section(k)]}</em></span></label>`
    const chooser = (id, k) =>
      `<select aria-label="${id === 'weight' ? 'Weight' : 'Tape'} unit" id="ms-${id}">${opts(pair(k), units[id])}</select>`
    pop(
      prior ? 'Edit measurements' : 'Log measurements',
      `<form id="msForm" autocomplete="off">
 <label>Entry date<input type="date" min="1970-01-01" max="${today}" id="msDay" value="${day}" required ></label><small id="msDateInfo">${prior ? 'Editing this date. Clear a number to remove it.' : 'Use any fields you need.'}</small>
 <div id="msDateActions" hidden><button type="button" class="link" id="msOpen">Open saved entry</button></div>
 <div class="msWeight">${row('weight')}${chooser('weight', 'weight')}</div>
 <div class="msTape"><h3>Tape measurements</h3>${chooser('tape', 'waist')}</div>
 <div class="msFields">${fields.slice(1, 5).map(row).join('')}</div>
 <details ${extra.some((k) => current[k]) ? 'open' : ''}><summary>Neck, arms and legs</summary><div class="msFields">${extra.map(row).join('')}</div></details>
 <div class="msEnd"><div id="msError" role="alert"></div>
 <button type="submit" class="primary wide" id="msSave">${prior ? 'Save changes' : 'Save measurements'}</button>
 ${prior ? '<button type="button" class="link" id="msRemove">Delete entry</button>' : ''}</div></form>`,
    )
    const currentRoot = get('msRoot')
    const form = get('msForm'),
      date = get('msDay')
    const inputs = [...form.querySelectorAll('[data-key]')]
    const error = (msg) => {
      get('msError').textContent = msg
    }
    const refresh = (el) => {
      const key = el.dataset.key,
        unit = units[section(key)],
        reading = originals.get(key)
      el.value = reading ? String(Number(convert(reading, unit).toFixed(2))) : ''
      el.nextElementSibling.textContent = unit
    }
    const parse = (el, unit) => {
      const key = el.dataset.key,
        raw = el.value.trim().replace(',', '.')
      if (!raw) return null
      if (!/^(?:\d{1,3}(?:\.\d{1,2})?|\.\d{1,2})$/.test(raw) || Number(raw) <= 0)
        throw Error(labels[key] + ' needs a number from 0.01 to 999.99.')
      return { amount: Number(raw), unit }
    }
    let retry = null,
      dirty = false,
      pending = false,
      confirm = false
    const reset = () => {
      confirm = false
      if (get('msRemove')) get('msRemove').textContent = 'Delete entry'
      error('')
    }
    for (const el of inputs) {
      refresh(el)
      el.oninput = () => {
        dirty = true
        originals.delete(el.dataset.key)
        reset()
      }
    }
    for (const group of ['weight', 'tape']) {
      const control = get('ms-' + group)
      control.onchange = () => {
        reset()
        const related = inputs.filter((el) => section(el.dataset.key) === group)
        try {
          for (const el of related) {
            const key = el.dataset.key
            const r = originals.get(key) || parse(el, units[group])
            if (!r) continue
            if (convert(r, control.value) > 999.994 || convert(r, control.value) < 0.005)
              throw Error('Keep the original unit for ' + labels[key].toLowerCase() + '.')
            originals.set(key, r)
          }
          units[group] = control.value
          related.forEach(refresh)
        } catch (e) {
          control.value = units[group]
          error(e.message)
        }
      }
    }
    date.onchange = () => {
      reset()
      const exists = byDay(date.value)
      if (!dirty && date.value !== day && date.validity.valid && (prior || exists))
        return editor(date.value)
      const blocked = (date.value !== day && !!exists) || !!(prior && date.value !== day)
      get('msSave').disabled = blocked
      get('msDateActions').hidden = !blocked
      get('msDateInfo').textContent = blocked
        ? 'This would replace your current edits. Go back to the original date or open the selected date.'
        : date.value === day && prior
          ? 'Editing this date. Clear a number to remove it.'
          : 'Use any fields you need.'
      get('msOpen').textContent = exists
        ? 'Discard edits and open saved entry'
        : 'Discard edits and switch date'
      if (get('msRemove')) get('msRemove').hidden = blocked
    }
    get('msOpen').onclick = () => editor(date.value)
    async function commit(remove) {
      if (pending) return
      const values = {}
      const d = date.value
      try {
        if (!date.validity.valid || d > today || d < '1970-01-01' || (prior && d !== day))
          throw Error('Choose a valid date.')
        if (byDay(d) !== prior)
          throw Error('This date already has measurements. Open that entry to edit.')
        if (!remove) {
          for (const el of inputs) {
            const k = el.dataset.key
            const r = originals.get(k) || parse(el, units[section(k)])
            if (r) values[k] = r
          }
          if (!Object.keys(values).length)
            throw Error(
              prior
                ? 'Use Delete entry to clear the whole date.'
                : 'Enter at least one measurement.',
            )
        }
        pending = true
        form.inert = true
        // On a lost response, retry this exact edit using its original revision.
        const body = JSON.stringify([d, values])
        const revision =
          retry?.body === body ? retry.revision : crypto.randomUUID().replaceAll('-', '')
        retry = { body, revision }
        await save({
          day: d,
          revision,
          base: prior?.revision ?? null,
          profile: state.profile,
          values,
        })
        if (currentRoot !== get('msRoot')) return
        if (!remove) Object.assign(display, units)
        if (!values[field] && !remove) field = Object.keys(values)[0]
        if (!rows().some((r) => r.values[field])) field = defaultKey(rows())
        selected = remove ? '' : d
        if (!remove && days && d < plus(today, 1 - days)) days = 0
        if (form.isConnected) close()
        graph()
        relative()
        history()
        notice(remove ? 'Entry deleted' : 'Measurements saved')
      } catch (e) {
        const message = e.network
          ? 'Save unconfirmed. Reconnect and retry without changing the entry.'
          : e.message
        if (form.isConnected) error(message)
        else notice(message)
      } finally {
        pending = false
        form.inert = false
      }
    }
    form.onsubmit = (e) => {
      e.preventDefault()
      void commit(false)
    }
    if (get('msRemove'))
      get('msRemove').onclick = () => {
        if (confirm) return void commit(true)
        confirm = true
        get('msRemove').textContent = 'Confirm deletion'
        error('Delete all measurements for ' + pretty(day) + '?')
      }
  }
  render()
  if (origin && !byDay(origin)?.values.weight) editor(origin)
  else if (origin) {
    const mark = get('msRelative').querySelector('[data-origin]')
    const details = mark?.closest('details')
    if (details) details.open = true
    ;(mark || get('msRelative')).scrollIntoView({ block: 'center' })
  }
}
