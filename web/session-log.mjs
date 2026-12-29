import { iso, local, plus } from './program.mjs'
import { sports, clock, highlights } from './timed-data.mjs'
import { suffix } from './set-types.mjs'
import { logIndex, findSessions, defaults, alignSessions, changes } from './log-index.mjs'

const count = (n, s) => n.toLocaleString('en-IN') + ' ' + s + (n === 1 ? '' : 's')
const dateLabel = (day, opts = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  local(day).toLocaleDateString('en-GB', opts)
const total = (n) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
const weight = (s) =>
  (s.kg ? s.kg + ' kg × ' + s.reps : s.reps + ' reps') +
  suffix(s) +
  (s.rir == null ? '' : ' · ' + (s.rir === 5 ? '5+' : s.rir) + ' RIR')
const round = (s) =>
  [clock(s.seconds), s.meters != null ? s.meters + ' m' : '', s.kg != null ? s.kg + ' kg' : '']
    .filter(Boolean)
    .join(' · ')
const metrics = (r) =>
  r.timed
    ? [clock(r.summary.seconds), ...highlights(r.source.activity)]
    : [count(r.sets, 'set'), count(r.reps, 'rep'), r.total ? total(r.total) + ' kg × reps' : ''].filter(
        Boolean,
      )
const title = (r) => (r.timed ? sports[r.kind] : 'Strength')
const more = 12

// Search and the two picked sessions live only in this view. Rebuild results
// from the current profile after returning from the timed editor or recap.
export function sessionLog({ state, ui, page, ex, b, esc, ic, open }) {
  const index = logIndex(state.workouts, state.timed_sessions, ex)
  const lookup = new Map(index.map((r) => [r.key, r]))
  const moves = new Map()
  for (const r of index) for (const block of r.blocks || []) moves.set(block.id, block.name)
  const kinds = new Set(index.filter((r) => r.timed).map((r) => r.kind))
  const f = (ui.filters ??= defaults())
  ui.limit ??= more
  if (!lookup.has(ui.first)) ui.first = ''
  ui.expand ??= matchMedia('(min-width:781px)').matches
  const today = iso(Date.now())
  const option = (k, label, current) =>
    `<option value="${esc(k)}" ${k === current ? 'selected' : ''}>${esc(label)}</option>`
  const field = (k, label, hint, mode = 'numeric') =>
    `<label>${label}<input data-f="${k}" type="text" inputmode="${mode}" maxlength="12" placeholder="${hint}" autocomplete="off" value="${esc(f[k])}"></label>`
  const day = (k, label) =>
    `<label>${label}<input type="date" data-f="${k}" value="${esc(f[k])}"></label>`
  const filters = () => `<div class="slRange">${day('from', 'From')}${day('to', 'Through')}</div>
    <div class="slQuick">${[7, 28, 84].map((n) => `<button type="button" data-span="${n}">${n} days</button>`).join('')}</div>
    <div class="slExtra" ${f.type === 'strength' ? '' : 'hidden'} data-part="strength">
    <label>Exercise<select data-f="move">${option('', 'All exercises', f.move)}${[...moves]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([id, name]) => option(id, name, f.move))
      .join('')}</select></label>
    <div class="slRange">${field('kg', 'Exact kg', 'Any', 'decimal')}${field('reps', 'Min reps', 'Any')}</div>
    <label>Set type<select data-f="tag">${[
      ['', 'All work sets'],
      ['normal', 'Normal'],
      ['drop', 'Drop'],
      ['failure', 'Failure'],
    ]
      .map(([k, v]) => option(k, v, f.tag))
      .join('')}</select></label>
    <p>Weight, reps and set type apply to the same working set. Enter 0 kg for no external load.</p></div>
    <div class="slExtra" ${f.type === 'timed' ? '' : 'hidden'} data-part="timed">
    <label>Activity<select data-f="sport">${option('', 'All timed activities', f.sport)}${[...kinds].map((k) => option(k, sports[k], f.sport)).join('')}</select></label>
    <div class="slRange">${field('minutes', 'Min minutes', 'Any', 'decimal')}${field('distance', 'Min metres', 'Any')}</div><p>Distance uses recorded metres only.</p></div>
    <div class="slExtra" ${f.type === 'all' ? '' : 'hidden'} data-part="all"><p>Choose Strength to filter sets or Timed to filter distance and duration.</p></div>`
  page(
    'progress',
    `<div id="slPage"><div class="slTop">${b('progress', ic('back') + ' Progress', 'link')}${b('calendar', ic('calendar') + ' Calendar', 'link')}</div>
 <h1>Training log</h1>
 <div class="slLayout"><aside>
 <div class="slSearch">${ic('find')}<input aria-label="Search training log" type="search" data-f="query" autocomplete="off" spellcheck="false" maxlength="120" value="${esc(f.query)}" placeholder="Exercise, session or note"></div>
 <div class="slTypes" role="group" aria-label="Activity type">${['all', 'strength', 'timed'].map((k, i) => `<button data-type="${k}" aria-pressed="${f.type === k}">${['All', 'Strength', 'Timed'][i]}</button>`).join('')}</div>
 <div class="slTools"><button id="slToggle" aria-controls="slFilters" aria-expanded="${!!ui.expand}">${ic('tune')} <span>Filters</span>${ic('down')}</button><button id="slClear" class="link">Reset</button></div>
 <section id="slFilters">${filters()}</section>
 </aside>
 <section class="slMain"><div id="slPick" role="status"></div>
 <div class="slSort"><strong id="slCount" role="status"></strong>
 <select data-f="order" aria-label="Sort sessions">${option('new', 'Newest first', f.order)}${option('old', 'Oldest first', f.order)}</select></div>
 <div id="slList"></div></section></div><div id="slComparison" hidden></div></div>`,
  )
  const root = document.getElementById('slPage'),
    one = (s) => root.querySelector(s),
    all = (s) => root.querySelectorAll(s)
  const list = one('#slList'),
    compare = one('#slComparison')
  let results = []
  function note(text) {
    return text ? `<p class="slNote" dir="auto">${esc(text)}</p>` : ''
  }
  function details({ row, hits }) {
    const data = row.source
    if (row.timed)
      return (
        note(data.activity.note) +
        data.activity.rounds
          .map(
            (r, i) =>
              `<div class="slRound"><span>Round ${i + 1}</span><strong>${round(r)}</strong></div>`,
          )
          .join('')
      )
    return (
      note(data.note) +
      row.blocks
        .map(
          (block) =>
            `<section><h4>${esc(block.name)}</h4>${note(block.e.memo)}<div class="slSets">${block.e.logs.map((s, i) => `<span class="${hits.get(block)?.includes(s) ? 'slHit' : ''}"><small>${i + 1}</small>${weight(s)}</span>`).join('')}</div></section>`,
        )
        .join('')
    )
  }
  function card(result, i) {
    const { row: r, hits } = result
    const picked = lookup.get(ui.first),
      selected = picked === r
    const names = hits ? [...hits.keys()] : []
    const preview = names.length
      ? names
          .slice(0, 3)
          .map((x) => esc(x.name))
          .join(' · ') + (names.length > 3 ? ' +' + (names.length - 3) : '')
      : count(r.source.activity.rounds.length, 'round')
    const activeSet = f.type === 'strength' && (f.kg || f.reps || f.tag || f.move)
    const desc = activeSet ? esc(names[0].name) + ' · ' + weight(hits.get(names[0])[0]) : preview
    const what = esc(r.title) + ' on ' + dateLabel(r.day)
    return `<article class="slItem ${r.timed ? 'slTimed' : ''} ${selected ? 'slSelected' : ''}" data-index="${i}">
  <div class="slInfo"><time datetime="${r.day}"><small>${dateLabel(r.day, { weekday: 'short' })}</small><strong>${+r.day.slice(-2)}</strong></time>
  <div><small class="slKind">${ic(r.timed ? 'clock' : 'dumb')}${title(r)}${!r.timed && r.source.effort ? ' · ' + esc(r.source.effort) : ''}</small>
  <h3 dir="auto">${esc(r.title)}</h3><p>${desc}</p>
  <div class="slMetrics">${metrics(r)
    .map((m) => `<span>${m}</span>`)
    .join('')}</div></div></div>
  <div class="slActions">
  <button data-view="${i}" aria-expanded="${ui.expanded.has(r.key)}" aria-controls="slDetail${i}">${r.timed ? 'Rounds' : 'Sets'} ${ic('down')}</button>
  <button data-compare="${i}" aria-pressed="${selected}" aria-label="${selected ? 'Unselect' : 'Compare'} ${what}" ${picked && picked.kind !== r.kind ? 'disabled' : ''}>${ic(selected ? 'tick' : 'bars')} ${selected ? 'Selected' : 'Compare'}</button>
  <button data-open="${i}" aria-label="Open ${what}">Open ${ic('next')}</button></div>
  <div id="slDetail${i}" class="slDetails" ${ui.expanded.has(r.key) ? '' : 'hidden'}>${ui.expanded.has(r.key) ? details(result) : ''}</div></article>`
  }
  function append(start) {
    const end = Math.min(ui.limit, results.length)
    let html = ''
    for (let i = start; i < end; i++) {
      const day = results[i].row.day
      if (!i || results[i - 1].row.day.slice(0, 7) !== day.slice(0, 7))
        html += `<h2>${dateLabel(day, { month: 'long', year: 'numeric' })}</h2>`
      html += card(results[i], i)
    }
    if (end < results.length)
      html += `<button class="ghost wide" id="slMore">More sessions · ${results.length - end} left</button>`
    list.insertAdjacentHTML('beforeend', html)
  }
  function redraw(reset = false) {
    if (reset) {
      ui.limit = more
      ui.expanded.clear()
    }
    const picked = lookup.get(ui.first)
    one('#slPick').innerHTML = picked
      ? `<div><small>Compare with another ${picked.timed ? sports[picked.kind].toLowerCase() + ' session' : 'strength session'}</small><b>${esc(picked.title)} · ${dateLabel(picked.day)}</b></div><button class="icon" id="slCancel" aria-label="Cancel comparison">${ic('x')}</button>`
      : ''
    for (const el of all('[data-type]'))
      el.setAttribute('aria-pressed', String(f.type === el.dataset.type))
    for (const el of all('[data-part]')) el.hidden = el.dataset.part !== f.type
    const filters = [
      'from',
      'to',
      ...{ all: [], timed: ['sport', 'distance', 'minutes'], strength: ['move', 'tag', 'kg', 'reps'] }[
        f.type
      ],
    ]
    const n = filters.filter((k) => f[k]).length
    one('#slToggle span').textContent = 'Filters' + (n ? ' · ' + n : '')
    for (const el of all('[data-span]'))
      el.setAttribute(
        'aria-pressed',
        String(f.from === plus(today, 1 - Number(el.dataset.span)) && f.to === today),
      )
    list.innerHTML = ''
    let error = ''
    try {
      results = findSessions(index, f)
    } catch (e) {
      results = []
      error = e.message
    }
    one('#slCount').textContent = error
      ? 'Check filters'
      : count(results.length, 'session') +
        ' · ' +
        count(new Set(results.map((x) => x.row.day)).size, 'day')
    if (results.length) append(0)
    else
      list.innerHTML = `<section class="slBlank"><h2>${error ? esc(error) : 'No matching sessions'}</h2><p>${error ? 'Check the values under Filters.' : 'Try another exercise, activity or date range.'}</p><button class="ghost" data-reset>Clear filters</button></section>`
  }

  function showPair(second, i) {
    const pairData = alignSessions(lookup.get(ui.first), second)
    const { a, b: other, pairs } = pairData
    const diff = changes(pairData)
    let delta = ''
    if (diff) {
      const value = a.timed ? diff.seconds : diff.reps
      const amount = a.timed ? clock(Math.abs(value)) : count(Math.abs(value), 'rep')
      const subject = a.timed
        ? 'Same activity, distance and load per round'
        : count(diff.matches, 'matching set') + ' · Same set number, weight, type and recorded RIR'
      delta = `<div class="slDifference"><strong>${value > 0 ? '+' : value < 0 ? '−' : ''}${amount}</strong><span>${subject}</span></div>`
    }
    ui.y = window.scrollY
    ui.back = i
    const single = (r) =>
      `<div><small>${dateLabel(r.day)}</small><h3>${esc(r.title)}</h3>${metrics(r)
        .map((m) => `<span>${m}</span>`)
        .join('')}</div>`
    const cell = (s) =>
      s
        ? `<div>${a.timed ? round(s) : weight(s)}</div>`
        : '<div class="slAbsent" aria-label="Not recorded">—</div>'
    const notePair = (x, y) =>
      x || y
        ? `<div class="slSide">${note(x) || '<span></span>'}${note(y) || '<span></span>'}</div>`
        : ''
    const side = (pair) => {
      if (a.timed)
        return `<section><h3>${pair.name}</h3><div class="slSide">${cell(pair.left)}${cell(pair.right)}</div></section>`
      const x = pair.left?.logs || [],
        y = pair.right?.logs || []
      const rows = Array.from(
        { length: Math.max(x.length, y.length) },
        (_, j) => `<div class="slSide">${cell(x[j])}${cell(y[j])}</div>`,
      ).join('')
      return `<section><h3>${esc(pair.name)}</h3>${rows}${notePair(pair.left?.memo, pair.right?.memo)}</section>`
    }
    const leftNote = a.timed ? a.source.activity.note : a.source.note
    const rightNote = other.timed ? other.source.activity.note : other.source.note
    compare.innerHTML = `<button class="link" id="slReturn">${ic('back')} Back to results</button>
  <h2>Compare sessions</h2><div class="slSide slColumns">${single(a)}${single(other)}</div>
  ${delta}<p>${a.timed ? 'Rounds follow the order you logged them.' : 'Working sets appear in order for each exercise. Repeated blocks stay separate.'} A dash means no entry.</p>
  ${notePair(leftNote, rightNote)}<div class="slPair">${pairs.map(side).join('')}</div>
  <button class="ghost wide" id="slDone">Finish comparing</button>`
    for (const el of all('.slLayout,.slTop,h1')) el.hidden = true
    compare.hidden = false
    one('#slReturn').focus({ preventScroll: true })
    scrollTo(0, 0)
  }
  function focusResult(selector, y) {
    const el = one(selector)
    if (el) el.focus({ preventScroll: true })
    scrollTo(0, y)
    if (el && (el.getBoundingClientRect().top < 0 || el.getBoundingClientRect().bottom > innerHeight))
      el.scrollIntoView({ block: 'center' })
  }
  function fields() {
    for (const el of all('[data-f]')) el.value = f[el.dataset.f]
  }
  function change(e) {
    const k = e.target.dataset.f
    if (!k || f[k] === e.target.value) return
    f[k] = e.target.value
    redraw(true)
  }
  root.oninput = change
  root.onchange = change
  root.onclick = (e) => {
    const btn = e.target.closest('button')
    if (!btn || btn.disabled || btn.dataset.do) return
    const data = btn.dataset
    if (btn.id === 'slToggle') {
      ui.expand = !ui.expand
      btn.setAttribute('aria-expanded', String(ui.expand))
    } else if (btn.id === 'slClear' || data.reset != null) {
      ui.first = ''
      Object.assign(f, defaults())
      fields()
      redraw(true)
      one('[data-f="query"]').focus()
    } else if (data.span) {
      f.from = plus(today, 1 - Number(data.span))
      f.to = today
      fields()
      redraw(true)
    } else if (data.type) {
      f.type = data.type
      if (ui.first && f.type !== 'all' && lookup.get(ui.first).timed !== (f.type === 'timed'))
        ui.first = ''
      redraw(true)
    } else if (btn.id === 'slMore') {
      const start = ui.limit
      ui.limit += more
      btn.remove()
      append(start)
      one(`[data-view="${start}"]`)?.focus()
    } else if (data.view != null) {
      const result = results[+data.view],
        key = result.row.key
      const show = !ui.expanded.has(key)
      if (show) ui.expanded.add(key)
      else ui.expanded.delete(key)
      btn.setAttribute('aria-expanded', String(show))
      const part = one('#slDetail' + data.view)
      part.innerHTML = show ? details(result) : ''
      part.hidden = !show
    } else if (data.open != null) {
      ui.anchor = results[+data.open].row.key
      ui.y = window.scrollY
      open(results[+data.open].row)
    } else if (data.compare != null) {
      const r = results[+data.compare].row
      if (ui.first && ui.first !== r.key) {
        showPair(r, +data.compare)
        return
      }
      ui.first = ui.first ? '' : r.key
      const y = window.scrollY,
        top = btn.getBoundingClientRect().top
      redraw()
      const selector = `[data-compare="${data.compare}"]`
      focusResult(selector, y + one(selector).getBoundingClientRect().top - top)
    } else if (btn.id === 'slCancel') {
      ui.first = ''
      redraw()
      one('[data-f="query"]').focus()
    } else if (btn.id === 'slReturn' || btn.id === 'slDone') {
      compare.hidden = true
      compare.innerHTML = ''
      for (const el of all('.slLayout,.slTop,h1')) el.hidden = false
      if (btn.id === 'slDone') {
        ui.first = ''
        redraw()
      }
      focusResult(`[data-compare="${ui.back}"]`, ui.y)
    }
  }
  ui.expanded ??= new Set()
  redraw()
  if (ui.anchor) {
    const i = results.findIndex((x) => x.row.key === ui.anchor)
    if (i >= ui.limit) {
      const start = ui.limit
      ui.limit = Math.ceil((i + 1) / more) * more
      one('#slMore')?.remove()
      append(start)
    }
    if (i !== -1) focusResult(`[data-open="${i}"]`, ui.y)
    else one('[data-f="query"]').focus()
    ui.anchor = ''
  }
}
