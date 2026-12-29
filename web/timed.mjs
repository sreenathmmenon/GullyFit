import {
  sports,
  distanceKind,
  loadKind,
  highlights,
  emptyRow,
  roundData,
  draftOf,
  validateActivity,
  clock,
  summary,
  elapsed,
  transition,
  timeline,
  compare,
} from './timed-data.mjs'
import { iso, local } from './program.mjs'
import {
  newSequence,
  validSequence,
  switcher,
  intervalPanel,
  buildSequence,
  loggedRounds,
} from './intervals.mjs'
import { speaker } from './pace.mjs'

const storage = (profile) => 'gf.live.timed.' + profile
const dayLabel = (day) =>
  local(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
function draft(profile) {
  try {
    const d = JSON.parse(sessionStorage.getItem(storage(profile)))
    if (
      !d ||
      typeof d.kind !== 'string' ||
      !Object.hasOwn(sports, d.kind) ||
      !['voice', 'tone', 'off'].includes(d.sound) ||
      !Array.isArray(d.rows) ||
      d.rows.length > 50 ||
      !d.rows.every(
        (r) => r && [r.time, r.weight, r.distance].every((v) => typeof v === 'string'),
      ) ||
      !['name', 'note', 'day', 'target'].every((f) => typeof d[f] === 'string') ||
      ![d.id, d.revision].every((t) => /^[a-f0-9]{32}$/.test(t))
    )
      return null
    if (
      d.sequence &&
      (!validSequence(d.sequence) ||
        d.base ||
        d.pending ||
        d.rows.length ||
        d.started !== null ||
        d.elapsed)
    )
      delete d.sequence
    return d
  } catch {
    return null
  }
}
const distance = (m) => (m >= 1000 ? m / 1000 + ' km' : m + ' m')
const duration = (n) =>
  n >= 3600
    ? Math.floor(n / 3600) + 'h ' + Math.floor((n % 3600) / 60) + 'm'
    : n >= 60
      ? Math.floor(n / 60) + 'm ' + (n % 60) + 's'
      : n + 's'
const names = (selected) =>
  Object.entries(sports)
    .map(
      ([id, text]) => `<option value="${id}" ${selected === id ? 'selected' : ''}>${text}</option>`,
    )
    .join('')
export function timedEntry({ state, b, ic, history = false }) {
  const d = draft(state.profile)
  const title = d ? (d.started != null ? 'Running timer' : 'Resume timed log') : 'Time & distance'
  const total = timeline(state.timed_sessions).total
  return b(
    'timed:' + (history ? 'history' : 'today'),
    ic('clock') +
      '<span><b>' +
      title +
      '</b><small>' +
      (total ? duration(total) + ' · Last 7 days' : 'Cardio, holds & carries') +
      '</small></span>',
    'tmLaunch',
  )
}

export function openTimed({ state, page, ic, esc, entry, save }) {
  const route = /^(week-|review-|log-)?(\d{4}-\d\d-\d\d)(?:~([a-f0-9]{32}))?$/.exec(entry)
  const origin =
    route &&
    iso(local(route[2])) === route[2] &&
    route[2] >= '1970-01-01' &&
    route[2] <= iso(Date.now())
      ? route[2]
      : ''
  const target =
    origin && state.timed_sessions.find((r) => r.id === route[3] && r.activity.day === origin)
  const review = origin && route[1] === 'review-'
  const fromLog = origin && route[1] === 'log-'
  const back = fromLog
    ? 'logBack'
    : review
      ? 'progress'
      : origin
        ? 'calendar:' + (route[1] || '') + origin
        : entry === 'history'
          ? 'progress'
          : 'today'
  page(
    'progress',
    `<div class="tmPage"><button class="link" data-do="${back}">${ic('back')} ${fromLog ? 'Training log' : origin && !review ? 'Calendar' : back === 'today' ? 'Today' : 'Progress'}</button>
 <div class="tmHeading"><h1>Time & distance</h1><span>${ic('clock')} Timed sessions</span></div>
 <p role="status" id="tmStatus"></p><div class="tmColumns">
 <section id="tmEditor" class="box"></section><aside id="tmHistory"></aside></div></div>`,
  )
  const get = (id) => document.getElementById('tm' + id)
  const editor = get('Editor'),
    history = get('History')
  let restored = draft(state.profile)
  if (
    restored &&
    state.timed_sessions.some((r) => r.id === restored.id && r.revision === restored.revision)
  ) {
    restored = null
    try {
      sessionStorage.removeItem(storage(state.profile))
    } catch {}
  }
  let d = restored || blank(),
    dirty = !!restored,
    filter = '',
    limit = 12,
    expanded = null,
    busy = false,
    pending = restored?.pending ?? null
  let panel,
    audio,
    spoken = '',
    lastCue = null,
    restStart = null,
    selectedDay = '',
    disposed = false,
    confirming = false
  function blank() {
    const next = draftOf()
    if (origin && !review) next.day = origin
    return next
  }
  if (target) {
    selectedDay = origin
    expanded = target.id
    limit = Math.max(12, state.timed_sessions.filter((r) => r.activity.day === origin).length)
  }
  const warn = (t) => {
    if (!disposed) get('Status').textContent = t
  }
  function keep() {
    dirty = true
    try {
      sessionStorage.setItem(storage(state.profile), JSON.stringify({ ...d, pending }))
    } catch {
      warn('Storage unavailable. Keep this page open until you save.')
    }
  }
  const fills = new Map()
  function reset() {
    fills.clear()
    d = blank()
    pending = null
    dirty = false
    restStart = null
    confirming = false
    audio?.stop()
    try {
      sessionStorage.removeItem(storage(state.profile))
    } catch {}
  }
  function metric(a) {
    const m = summary(a.rounds)
    return ['<b>' + clock(m.seconds) + '</b>', ...highlights(a)].join(' · ')
  }
  function intervalSummary(x) {
    return `<section class="ivHistory"><b>${Number(x.rounds)} × ${clock(x.work)} work${x.rest && x.rounds > 1 ? ' / ' + clock(x.rest) + ' rest' : ''}</b><small>${clock(x.prepare)} prep · ${x.recovery_ms > 0 && x.recovery_ms < 1000 ? '&lt;1s' : clock(Math.floor(x.recovery_ms / 1000))} rest on timer</small></section>`
  }
  function showHistory() {
    const { history: all, days, total } = timeline(state.timed_sessions, filter)
    const items = selectedDay ? all.filter((r) => r.activity.day === selectedDay) : all
    const activeDays = days.filter((x) => x.seconds).length
    const max = Math.max(1, ...days.map((d) => d.seconds))
    history.innerHTML = `<section class="box tmWeek"><div class="tmLine"><h2>Last 7 days</h2><select id="tmFilter" aria-label="Filter timed activities"><option value="">All activities</option>${names(filter)}</select></div>
  <strong>${duration(total)}</strong><small>Active time · ${activeDays} ${activeDays === 1 ? 'day' : 'days'}</small>
  <div class="tmBars">${days.map(({ day, seconds }) => `<button type="button" data-when="${day}" ${seconds ? '' : 'disabled'} aria-pressed="${day === selectedDay}" title="${day} · ${duration(seconds)}" aria-label="${day} · ${duration(seconds)}"><div><i style="height:${seconds ? Math.max(7, (seconds / max) * 100) : 0}%"></i></div>${local(day).toLocaleDateString('en-GB', { weekday: 'short' })}</button>`).join('')}</div>${selectedDay ? `<div class="tmLine"><b>${dayLabel(selectedDay)} · ${duration(items.reduce((sum, r) => sum + summary(r.activity.rounds).seconds, 0))}</b><button type="button" class="link" id="tmAll">All dates</button></div>` : ''}</section>
  <section class="box tmLog"><div class="tmLine"><h2>History</h2><small>${items.length} saved</small></div>${!items.length ? '<p>Saved rounds appear here with active time and pace when you include distance.</p>' : ''}
  ${items
    .slice(0, limit)
    .map((r) => {
      const a = r.activity
      const open = expanded === r.id
      const prior = open ? compare(r, state.timed_sessions) : null
      return `<article><button class="tmRow" type="button" data-show="${r.id}" aria-expanded="${open}"><span><small>${dayLabel(a.day)} · ${sports[a.kind]}</small><strong>${esc(a.name)}</strong><span>${metric(a)}</span></span>${ic('down')}</button>
     ${
       open
         ? `<div class="tmLogBody">${prior ? `<p>${prior.delta ? duration(Math.abs(prior.delta)) + (prior.delta > 0 ? ' longer' : ' shorter') : 'Same active time'} vs ${dayLabel(prior.day)} · matching rounds</p>` : ''}
     ${a.intervals ? intervalSummary(a.intervals) + '<button type="button" class="link" data-repeat-timer="' + r.id + '">Repeat intervals</button>' : ''}
     ${a.rounds.map((v, i) => `<div><small>${i + 1}</small><b>${clock(v.seconds)}</b><span>${[v.meters ? distance(v.meters) : '', v.kg ? v.kg + ' kg' : ''].filter(Boolean).join(' · ')}</span></div>`).join('')}
     ${a.note ? '<p>' + esc(a.note) + '</p>' : ''}
     <button type="button" class="link" data-edit="${r.id}">Edit session</button></div>`
         : ''
     }</article>`
    })
    .join(
      '',
    )}${items.length > limit ? '<button type="button" id="tmMore" class="link">Show more</button>' : ''}</section>`
    get('Filter').onchange = (e) => {
      filter = e.target.value
      selectedDay = ''
      limit = 12
      expanded = null
      showHistory()
    }
    if (get('More'))
      get('More').onclick = () => {
        limit += 12
        showHistory()
      }
  }
  function finishIntervals(rows, plan, done) {
    d.rows = rows
    d.target = ''
    d.intervals = {
      work: plan.work / 1000,
      rest: plan.rest / 1000,
      prepare: plan.prepare / 1000,
      rounds: plan.rounds,
      recovery_ms: plan.phases
        .filter((p) => p.key === 'rest')
        .reduce((sum, p) => sum + Math.max(0, Math.min(d.sequence.ms, p.end) - p.start), 0),
    }
    delete d.sequence
    d.reviewing = true
    confirming = false
    keep()
    draw()
    warn(
      done
        ? 'Intervals finished. Check each round before saving.'
        : 'Stopped early. Check the recorded work before saving.',
    )
    editor.scrollIntoView({ block: 'start' })
  }
  function draw() {
    panel?.dispose()
    panel = null
    editor.classList.remove('ivLive')
    if (d.sequence?.ms != null) {
      const plan = buildSequence(d.sequence.fields, d.sequence.cuts)
      if (d.sequence.ms >= plan.end)
        return finishIntervals(loggedRounds(plan, plan.end), plan, true)
    }

    const running = d.started !== null,
      paused = !running && d.elapsed > 0
    const meters = distanceKind(d.kind),
      kg = loadKind(d.kind)
    const locked = running || paused || d.rows.length > 0 || !!d.base
    editor.innerHTML = `<div class="tmLine"><h2>${d.base ? 'Edit session' : 'New session'}</h2>
   <input type="date" id="tmDay" aria-label="Activity date" min="1970-01-01" max="${iso(Date.now())}" value="${esc(d.day)}"></div>
   <div class="tmPick"><label>Activity<select id="tmKind" ${locked ? 'disabled' : ''}>${names(d.kind)}</select></label><label>Name<input id="tmName" maxlength="60" value="${esc(d.name)}"></label></div>
   ${
     d.base || d.reviewing
       ? d.reviewing
         ? '<div class="ivReview"><b>Review intervals</b><small>Only work time is included. Adjust or remove any round.</small></div>'
         : ''
       : d.sequence
         ? switcher(true) + '<section id="tmIntervals"></section>'
         : (locked ? '' : switcher(false)) +
           `<div class="tmFace">
    <svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="94"/><circle cx="100" cy="100" r="94" pathLength="100" id="tmRing"/></svg>
    <div><small id="tmPhase"></small><strong role="timer" id="tmClock"></strong><span id="tmTargetInfo"></span></div></div>
    <div class="tmMain">
      <button class="primary" id="tmStart">${running ? 'Pause' : paused ? 'Resume' : d.rows.length ? 'Start next round' : 'Start timer'}</button>
      ${running ? '<button class="ghost" id="tmSplit">Lap</button>' : ''}
      ${running || paused ? '<button class="ghost" id="tmStop">Stop</button>' : '<button class="ghost" id="tmManual">Enter time</button>'}
    </div>
    <div class="tmConfig"><label>Target · seconds<input id="tmTarget" inputmode="numeric" maxlength="5" placeholder="Open timer" value="${esc(d.target)}" ${running || paused ? 'disabled' : ''}></label>
     <label>Last 3 seconds<select id="tmSound"><option value="off">Silent</option><option value="voice">Spoken</option><option value="tone">Tones</option></select></label></div>
    <small id="tmTip"></small>
    ${paused ? '<button type="button" class="link" id="tmReset">Reset this timer</button>' : ''}`
   }
    ${d.intervals ? intervalSummary(d.intervals) : ''}
    <div class="tmRounds" ${!d.rows.length ? 'hidden' : ''}><div class="tmLine"><h3>Rounds · ${d.rows.length}</h3><button id="tmAdd" type="button" class="link" ${running || paused || d.rows.length >= 50 ? 'disabled' : ''}>+ Add round</button></div>
    <small>Active time · mm:ss or seconds. ${meters ? 'Enter measured distance in metres. ' : ''}${kg ? 'Use total added weight. ' : ''}Blank values stay unknown.</small>
    <div class="tmGrid" style="--tm-cols:${1 + Number(meters) + Number(kg)}">
    <span></span><label>Time</label>${meters ? '<label>Metres</label>' : ''}${kg ? '<label>Kg</label>' : ''}<span></span>
    ${d.rows
      .map((r, i) => {
        const field = (key, label, mode, example) =>
          `<input aria-label="${label} for round ${i + 1}" data-at="${i}" data-key="${key}" value="${esc(r[key])}" placeholder="${example}" inputmode="${mode}" maxlength="10" autocomplete="off">`
        return `<b>${i + 1}</b>${field('time', 'Time', 'text', '00:00')}${meters ? field('distance', 'Metres', 'numeric', '–') : ''}${kg ? field('weight', 'Kg', 'decimal', '–') : ''}<button type="button" class="link" data-remove="${i}" aria-label="Remove round ${i + 1}">${ic('x')}</button>${!i && (meters || kg) && d.rows.length > 1 && !running && !paused && !pending ? '<div id="tmFills"></div>' : ''}`
      })
      .join('')}</div><div id="tmSummary" role="status"></div>
    <label>Session note<textarea id="tmNote" maxlength="240" rows="2" placeholder="Optional">${esc(d.note)}</textarea></label></div>
    <small id="tmError" role="alert"></small>
    ${pending ? '<p>Confirmation pending. Retry this same change before editing again.</p>' : ''}
    <div class="tmBottom"><button type="button" class="primary wide" id="tmSave" ${(!d.rows.length || running || paused) && !pending ? 'disabled' : ''}>${pending ? 'Retry save' : d.base ? 'Save changes' : 'Save timed session'}</button>
    <div class="tmLine"><button type="button" class="link" id="tmDiscard">${d.base ? 'Cancel edit' : 'Discard draft'}</button>${d.base ? '<button type="button" class="link" id="tmDelete">Delete session</button>' : ''}</div></div>`
    if (d.sequence) {
      panel = intervalPanel({
        d,
        box: get('Intervals'),
        esc,
        keep,
        finish: finishIntervals,
        prime: sound,
        play: (number, end) => audio?.play(d.sound, number, end),
        quiet: () => audio?.stop(),
        error,
        warn,
      })
    } else if (!d.base && !d.reviewing) {
      if (d.rows.length >= 50) {
        get('Start').disabled = true
        get('Manual').disabled = true
      }
      get('Sound').value = d.sound
      get('Tip').textContent = running
        ? 'Lap continues timing. Stop adds the round for review.'
        : d.target
          ? 'The timer continues after the target. Tap Stop to review.'
          : 'Use Lap for continuous splits, or Stop between rounds to exclude rest.'
    }
    if (get('Target'))
      get('Target').onchange = () => {
        get('Tip').textContent = d.target
          ? 'The timer continues after the target. Tap Stop to review.'
          : 'Use Lap for continuous splits, or Stop between rounds to exclude rest.'
      }
    if (pending)
      for (const el of editor.querySelectorAll(
        'input,textarea,select,button:not(#tmSave):not(#tmDiscard)',
      ))
        el.disabled = true
    update()
    tick()
  }
  function fillOptions() {
    const root = get('Fills')
    if (!root) return
    const options = []
    for (const [key, unit] of [
      ['distance', 'm'],
      ['weight', 'kg'],
    ]) {
      const undo = fills.get(key)
      if (undo) {
        const count = d.rows.filter((r) => undo.rows.has(r) && r[key] === undo.value).length
        if (count) {
          options.push(
            `<button type="button" data-unfill="${key}">Undo ${unit} fill · ${count}</button>`,
          )
          continue
        }
        fills.delete(key)
      }
      const value = d.rows[0][key].trim()
      const count = d.rows.slice(1).filter((r) => !r[key].trim()).length
      if (!value || !count) continue
      try {
        roundData(d.kind, { ...emptyRow(), time: d.rows[0].time, [key]: value }, 1)
        options.push(
          `<button type="button" data-fill="${key}">Use ${esc(value)} ${unit} in ${count} blank ${count === 1 ? 'round' : 'rounds'}</button>`,
        )
      } catch {}
    }
    root.innerHTML = options.join('')
  }
  function fill(btn) {
    const key = btn.dataset.fill || btn.dataset.unfill
    if (!get('Fills') || !['distance', 'weight'].includes(key)) return
    const value = d.rows[0][key].trim()
    if (btn.dataset.fill) {
      try {
        roundData(d.kind, { ...emptyRow(), time: d.rows[0].time, [key]: value }, 1)
      } catch {
        return
      }
      if (!value) return
      const rows = new Set(d.rows.slice(1).filter((r) => !r[key].trim()))
      for (const r of rows) r[key] = value
      fills.set(key, { value, rows })
    } else {
      const undo = fills.get(key)
      if (!undo) return
      for (const r of d.rows) if (undo.rows.has(r) && r[key] === undo.value) r[key] = ''
      fills.delete(key)
    }
    confirming = false
    keep()
    draw()
    const selector = btn.dataset.fill ? 'data-unfill' : 'data-fill'
    get('Fills')
      ?.querySelector('[' + selector + '="' + key + '"]')
      ?.focus({ preventScroll: true })
  }
  function update() {
    fillOptions()
    if (!get('Summary') || !d.rows.length) return
    try {
      get('Summary').innerHTML = metric(validateActivity(d))
    } catch {
      get('Summary').textContent = 'Check your times and optional values.'
    }
  }
  function sound() {
    const lang = document.querySelector('#language').value
    if (!audio || spoken !== lang) {
      audio?.close()
      audio = speaker(lang, warn)
      spoken = lang
    }
    return audio.prime(d.sound)
  }
  function tick() {
    if (disposed) return
    if (panel) return panel.tick()
    if (!get('Clock')) return
    const now = Date.now(),
      ms = elapsed(d, now),
      target = /^[1-9]\d{0,4}$/.test(d.target) && Number(d.target) <= 86400 ? Number(d.target) : 0
    if (ms === null) {
      get('Clock').textContent = '—'
      get('Phase').textContent = 'Check clock'
      d.started = null
      d.elapsed = 0
      keep()
      draw()
      get('Error').textContent =
        'Clock changed or the session exceeded a day. Enter that round manually.'
      return
    }
    const active = d.started != null
    const left = target ? Math.ceil(target - ms / 1000) : null
    const mode = active ? 'Timing' : ms ? 'Paused' : restStart ? 'Resting' : 'Ready'
    get('Phase').textContent =
      d.rows.length >= 50 ? '50 rounds ready' : mode + ' · Round ' + (d.rows.length + 1)
    get('Clock').textContent = clock(Math.floor(ms / 1000))
    get('Clock').classList.toggle('tmLong', ms >= 3600000)
    get('TargetInfo').textContent =
      restStart && !ms && !active
        ? 'Rest ' + clock((now - restStart) / 1000)
        : target
          ? left > 0
            ? 'Target ' + clock(target)
            : 'Target reached'
          : 'Active time'
    get('Ring').style.strokeDasharray =
      (target ? Math.min(100, ms / 10 / target) : (ms % 60000) / 600) + ' 100'
    if (active && target && left !== lastCue && left >= 0 && left <= 3 && !document.hidden)
      audio?.play(d.sound, left, !left)
    lastCue = left
  }

  function error(msg) {
    if (disposed) return
    get('Error').textContent = msg
    get('Error').scrollIntoView({ block: 'nearest' })
  }
  function change(action) {
    try {
      if (action === 'start') {
        if ((d.target && !/^[1-9]\d{0,4}$/.test(d.target)) || Number(d.target) > 86400)
          throw Error('Use a target of 1–86,400 seconds or leave it blank.')
        if (d.target) void sound()
      }
      const now = Date.now()
      d = transition(d, action, now)
      restStart = action === 'stop' ? now : null
      if (action !== 'start') audio?.stop()
      lastCue = null
      confirming = false
      keep()
      draw()
      if (action === 'stop')
        editor
          .querySelector('[data-at="' + (d.rows.length - 1) + '"]')
          ?.scrollIntoView({ block: 'nearest' })
    } catch (e) {
      error(e.message)
    }
  }
  function confirm(btn, label) {
    if (confirming === btn) return true
    if (confirming?.isConnected) confirming.textContent = confirming.dataset.before
    confirming = btn
    btn.dataset.before = btn.textContent
    btn.textContent = label
    return false
  }
  async function commit(remove = false) {
    if (busy || disposed) return
    let command,
      confirmed = false
    try {
      if (!pending && (d.started != null || d.elapsed || d.sequence))
        throw Error('Stop the timer to review this round.')
      command = pending ?? {
        profile: state.profile,
        id: d.id,
        base: d.base,
        revision: d.revision,
        activity: remove ? null : validateActivity(d),
      }
      if (command.profile !== state.profile) throw Error('Profile changed. Reload to continue.')
      pending = command
      keep()
      busy = true
      editor.inert = true
      get('Save').textContent = 'Saving…'
      await save(command)
      confirmed = true
      const savedId = d.id
      const deleted = command.activity === null
      reset()
      if (disposed) return
      filter = ''
      selectedDay = origin && !deleted ? command.activity.day : ''
      expanded = deleted ? null : savedId
      limit = Math.max(
        12,
        timeline(state.timed_sessions).history.findIndex((r) => r.id === savedId) + 1,
      )
      draw()
      showHistory()
      warn(deleted ? 'Timed session removed.' : 'Timed session saved.')
      if (origin) {
        const returnLink = document.querySelector('.tmPage > [data-do]')
        if (!review && !fromLog)
          returnLink.dataset.do =
            'calendar:' + (route[1] || '') + (deleted ? origin : command.activity.day)
        const jump = returnLink.cloneNode(true)
        jump.textContent = fromLog
          ? 'Back to training log'
          : review
            ? 'Back to progress'
            : 'Back to calendar'
        get('Status').append(' ', jump)
      }
      if (!deleted)
        history.querySelector('[data-show="' + savedId + '"]')?.scrollIntoView({ block: 'nearest' })
    } catch (e) {
      if (confirmed) {
        warn('Saved. Reopen Time & distance to see this session.')
        return
      }
      if (!command) {
        error(e.message)
        return
      }
      if ((!e.network && (!e.status || e.status < 500)) || e.storage === 'browser') {
        pending = null
        keep()
      }
      if (!disposed) {
        draw()
        error(e.message)
      }
    } finally {
      busy = false
      editor.inert = false
    }
  }
  function adjust(e) {
    const el = e.target
    if (pending || busy) return
    if (el.dataset.at != null) {
      const r = d.rows[Number(el.dataset.at)]
      fills.get(el.dataset.key)?.rows.delete(r)
      r[el.dataset.key] = el.value
    } else if (el.id === 'tmKind') {
      if (d.name === sports[d.kind]) d.name = sports[el.value]
      d.kind = el.value
      if (d.kind === 'interval') d.sequence ??= newSequence()
      draw()
    } else if (el.id === 'tmSound') {
      d.sound = el.value
      audio?.stop()
      if (d.target || d.sequence) void sound()
    } else {
      const f = { tmNote: 'note', tmDay: 'day', tmName: 'name', tmTarget: 'target' }[el.id]
      if (!f) return
      d[f] = el.value
    }
    if (confirming?.isConnected) confirming.textContent = confirming.dataset.before
    confirming = false
    get('Error').textContent = ''
    keep()
    update()
  }
  editor.oninput = adjust
  editor.onclick = (e) => {
    const btn = e.target.closest('button')
    if (!btn || btn.disabled || busy) return
    if (btn.id === 'tmDiscard') {
      if ((dirty || pending) && !confirm(btn, pending ? 'Forget local retry?' : 'Discard changes?'))
        return
      reset()
      draw()
      warn('')
    } else if (btn.id === 'tmSave') void commit()
    else if (btn.id === 'tmDelete') {
      if (confirm(btn, 'Confirm delete')) void commit(true)
    } else if (pending) return
    else if (btn.dataset.fill || btn.dataset.unfill) fill(btn)
    else if (btn.id === 'tmAuto' || btn.id === 'tmOpen') {
      if (d.sequence?.ms != null || !!d.sequence === (btn.id === 'tmAuto')) return
      if (d.sequence) {
        d.previousFields = d.sequence.fields
        delete d.sequence
      } else {
        d.sequence = newSequence()
        if (d.previousFields && validSequence({ ...d.sequence, fields: d.previousFields }))
          d.sequence.fields = d.previousFields
      }
      keep()
      draw()
      get(d.sequence ? 'Auto' : 'Open').focus({ preventScroll: true })
    } else if (btn.id === 'tmStart') change(d.started === null ? 'start' : 'pause')
    else if (btn.id === 'tmSplit') change('split')
    else if (btn.id === 'tmStop') change('stop')
    else if (btn.id === 'tmReset') {
      if (confirm(btn, 'Clear elapsed time?')) change('reset')
    } else if (['tmAdd', 'tmManual'].includes(btn.id)) {
      if (d.rows.length >= 50) {
        error('Keep up to 50 rounds.')
        return
      }
      d.rows.push(emptyRow())
      keep()
      draw()
      editor.querySelector('[data-at="' + (d.rows.length - 1) + '"]')?.focus()
    } else if (btn.dataset.remove != null) {
      const i = Number(btn.dataset.remove)
      if (d.rows.length === 1 && d.base) {
        error('Edit the last round or delete the session.')
        return
      }
      if (Object.values(d.rows[i]).some(Boolean) && !confirm(btn, 'Sure?')) return
      d.rows.splice(i, 1)
      if (!d.rows.length) {
        delete d.reviewing
        delete d.intervals
      }
      keep()
      draw()
    }
  }
  history.onclick = (e) => {
    if (busy) return
    const btn = e.target.closest('button')
    if (!btn) return
    if (btn.dataset.when || btn.id === 'tmAll') {
      selectedDay = selectedDay === btn.dataset.when ? '' : btn.dataset.when || ''
      expanded = null
      limit = 12
      showHistory()
      if (selectedDay)
        history.querySelector('[data-when="' + selectedDay + '"]').focus({ preventScroll: true })
      else get('Filter').focus({ preventScroll: true })
      return
    }
    if (btn.dataset.show) {
      const id = btn.dataset.show
      expanded = expanded === id ? null : id
      showHistory()
      history.querySelector('[data-show="' + id + '"]').focus({ preventScroll: true })
    }
    if (btn.dataset.repeatTimer) {
      if (dirty || pending || d.sequence) {
        error('Save or discard your current entry first.')
        return
      }
      const a = state.timed_sessions.find((r) => r.id === btn.dataset.repeatTimer)?.activity
      if (!a?.intervals) return
      const sequence = newSequence()
      for (const k of Object.keys(sequence.fields)) sequence.fields[k] = String(a.intervals[k])
      d = { ...draftOf(), kind: a.kind, name: a.name, sequence }
      keep()
      draw()
      warn('Original timer ready for today. Check your settings before you start.')
      editor.scrollIntoView({ block: 'start' })
      return
    }
    if (btn.dataset.edit) {
      if (dirty || pending || d.sequence) {
        error('Save or discard the current entry before editing another session.')
        return
      }
      d = draftOf(state.timed_sessions.find((r) => r.id === btn.dataset.edit))
      draw()
      editor.scrollIntoView({ block: 'start' })
    }
  }
  showHistory()
  draw()
  const language = document.getElementById('language')
  const refresh = () => {
    if ((d.started !== null && d.target) || panel?.running()) void sound()
  }
  language.addEventListener('change', refresh)
  const interval = setInterval(tick, 150)
  if (restored)
    warn(
      origin && restored.day !== origin
        ? 'Your unfinished entry is dated ' +
            dayLabel(restored.day) +
            '. Save or discard it before starting another.'
        : restored.sequence?.ms != null
          ? 'Intervals paused. Resume when ready.'
          : 'Draft recovered in this tab. Check your rounds before saving.',
    )
  if (target) {
    const button = history.querySelector('[data-show="' + target.id + '"]')
    button?.focus({ preventScroll: true })
    button?.closest('article')?.scrollIntoView({ block: 'center' })
  }
  if (
    entry === 'history' &&
    !restored &&
    state.timed_sessions.length &&
    matchMedia('(max-width:760px)').matches
  )
    history.scrollIntoView({ block: 'start' })
  return () => {
    panel?.dispose()
    disposed = true
    audio?.close()
    clearInterval(interval)
    language.removeEventListener('change', refresh)
  }
}
