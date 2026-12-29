import { queue, iso, plus, build, trainingDay } from './program.mjs'
import { adjust, earliest, ranges, calendarFile } from './schedule.mjs'

export function scheduleView({
  plan,
  history,
  ex,
  pop,
  esc,
  dateLabel,
  save,
  mode,
  slot,
  initial,
}) {
  const $ = (id) => document.getElementById(id)
  const today = iso(Date.now()),
    q = queue(plan, history, today)
  if (!q || q.finished || q.draft)
    throw Error('Finish or discard the active program session first.')
  const first = plan.start > today ? plan.start : today
  const day = initial && initial >= first ? initial : q.dates[q.done]
  let chosen = Number.isInteger(slot) && slot >= q.done && slot < q.length ? slot : q.done
  const done = history.filter((w) => w.finished)
  const make = (i, d) => build(plan, i, done, ex, { date: d })
  const setup = (i, d) => {
    const t = trainingDay(plan, i, d)
    return (t?.place || plan.equipment) + ' · ' + (t?.minutes || plan.minutes) + ' min'
  }
  const next = q.dates
    .slice(q.done)
    .map((d, i) => ({ day: d, slot: i + q.done, session: make(i + q.done, d) }))
  const options = next
    .map(
      ({ day, session, slot }) =>
        `<option value="${slot}" ${slot === chosen ? 'selected' : ''}>${slot + 1} · ${dateLabel(day)} · ${esc(session.title)}</option>`,
    )
    .join('')
  const off = ranges((plan.days_off || []).filter((d) => d >= first))
  const pins = (plan.bookings || []).filter((x) => x.slot >= q.done && x.day === q.dates[x.slot])
  if (plan.pointer === q.done && plan.move === q.dates[q.done])
    pins.push({ slot: q.done, day: plan.move })
  const span = (d) => dateLabel(d.start) + (d.end === d.start ? '' : ' – ' + dateLabel(d.end))
  const manage =
    off
      .map(
        (entry, n) =>
          `<button class="schException" data-off="${n}"><span>Away · ${span(entry)}</span><b>Remove</b></button>`,
      )
      .join('') +
    pins
      .map(
        (x) =>
          `<button class="schException" data-pin="${x.slot}"><span>Session ${x.slot + 1} · ${dateLabel(x.day)}</span><b>Reset</b></button>`,
      )
      .join('')
  pop(
    'Training dates',
    `<div id="sch">
 <div class="schTabs">${[
   ['move', 'Move day'],
   ['away', 'Time away'],
   ['export', 'Calendar'],
 ]
   .map(([key, name]) => `<button data-mode="${key}">${name}</button>`)
   .join('')}</div>
 <section data-pane="move"><label>Workout<select id="schSlot">${options}</select></label>
 <label>Training date<input type="date" id="moveDay" max="2099-12-31"></label><p id="movedKit"></p></section>
 <section data-pane="away"><p>Keep these days free. Your workouts stay in order, including the ones after your break.</p>
 <div class="schDates"><label>First day away<input type="date" min="${first}" max="${q.dates.at(-1)}" value="${day}" id="schFrom"></label>
 <label>Last day away<input type="date" min="${day}" max="2099-12-31" value="${day}" id="schTo"></label></div></section>
 <section data-pane="export">
 <p>Download upcoming sessions to import into a calendar. This file is a snapshot. Importing it again can create duplicates.</p>
 <label>Include<select id="schCount">${[...new Set([Math.min(plan.days.length, next.length), next.length])].map((n) => `<option value="${n}">${n === next.length ? 'All' : 'Next'} ${n} workout${n === 1 ? '' : 's'}</option>`).join('')}</select></label>
 <label>Event timing<select id="schTimeMode"><option value="day">All day · free</option><option value="time">Timed · busy</option></select></label>
 <label id="schAt" hidden>Local start time<input type="time" value="07:00" id="schTime"></label>
 <label class="schCheck"><input type="checkbox" id="schNames">Use workout titles</label>
 <small>Files include dates and optional times. The title defaults to “Workout”. Anyone with access to the file can read it.</small></section>
 <section data-pane="clear"><p id="schClear"></p></section>
 <div role="status" id="schEffect"></div>
 <button class="primary wide" id="schApply"></button>
 ${manage ? `<details id="schManage"><summary>Saved changes (${off.length + pins.length})</summary>${manage}<button id="schReset" class="link">Reset all dates</button></details>` : ''}
 </div>`,
  )
  let override,
    working = false,
    preview
  const row = ({ slot, before, after }) => {
    const current = make(slot, after),
      a = setup(slot, before),
      b = setup(slot, after)
    return `<li><div><strong>${slot + 1} · ${esc(current.title)}</strong>${current.blocked ? '<em>Review time or equipment before starting</em>' : ''}</div><div class="schNew"><s>${dateLabel(before)}</s> → ${dateLabel(after)}</div><small>${esc(a === b ? b : a + ' → ' + b)}</small></li>`
  }
  function resetDate() {
    chosen = Number($('schSlot').value)
    $('moveDay').min = earliest(plan, q, chosen, today)
    $('moveDay').value = q.dates[chosen]
  }
  function render() {
    if (working) return
    const effect = $('schEffect'),
      btn = $('schApply')
    $('err').textContent = ''
    btn.disabled = true
    preview = null
    $('movedKit').textContent = ''
    btn.textContent =
      mode === 'move' ? 'Save date' : mode === 'export' ? 'Download .ics' : 'Save schedule'
    try {
      if (mode === 'export') {
        const timed = $('schTimeMode').value === 'time'
        $('schAt').hidden = !timed
        const events = next.slice(0, Number($('schCount').value)).map(({ day, session }) => ({
          day,
          title: session.title,
          minutes: Math.max(1, Math.round(session.minutes)),
        }))
        const includeNames = $('schNames').checked,
          time = timed ? $('schTime').value : null
        if (timed && !time) throw Error('Choose a start time.')
        preview = { events, includeNames, time }
        effect.innerHTML = `<b>${events.length} event${events.length === 1 ? '' : 's'}</b><ol>${events.map((e) => `<li><strong>${includeNames ? esc(e.title) : 'Workout'}</strong><small>${dateLabel(e.day)}${time ? ' · ' + time + ' · ~' + e.minutes + ' min' : ''}</small></li>`).join('')}</ol>`
        btn.disabled = false
        return
      }
      const change =
        mode === 'clear'
          ? override
          : mode === 'move'
            ? { kind: 'move', slot: chosen, start: $('moveDay').value }
            : { kind: 'away', start: $('schFrom').value, end: $('schTo').value }
      const result = adjust(plan, history, today, change)
      if (mode === 'move')
        $('movedKit').textContent =
          setup(chosen, change.start) + ' available. Rest days use the original setup.'
      const { changes, after, released } = result
      const size = changes.length
      const identical =
        mode === 'move'
          ? change.start === q.dates[chosen]
          : mode === 'away' &&
            plan.days_off?.filter((d) => d >= first).length === result.plan.days_off.length
      effect.innerHTML = `<div class="schImpact"><strong>${size ? size + ' session' + (size === 1 ? '' : 's') + ' moved' : identical ? 'No change' : 'Workout dates unchanged'}</strong><small>Finish · ${q.dates.at(-1) !== after.dates.at(-1) ? dateLabel(q.dates.at(-1)) + ' → ' : ''}${dateLabel(after.dates.at(-1))}</small></div>${released.length ? `<p class="schCaution">Earlier date choices for session ${released.map((i) => i + 1).join(', ')} no longer fit. Saving releases those dates.</p>` : ''}${size ? `<ol>${changes.map(row).join('')}</ol>` : ''}`
      btn.disabled = !!identical
      preview = result.plan
    } catch (e) {
      effect.textContent = e.message
    }
  }
  function select(key, change, description) {
    if (working) return
    mode = key
    override = change
    for (const btn of $('sch').querySelectorAll('[data-mode]'))
      btn.setAttribute('aria-pressed', String(btn.dataset.mode === mode))
    for (const panel of $('sch').querySelectorAll('[data-pane]'))
      panel.hidden = panel.dataset.pane !== mode
    if (mode === 'clear') {
      $('schClear').textContent = description
      $('schManage').open = false
      $('sch').closest('dialog').scrollTop = 0
    }
    render()
  }
  $('sch').oninput = (e) => {
    if (e.target.id === 'schSlot') resetDate()
    if (e.target.id === 'schFrom') {
      $('schTo').min = e.target.value
      if ($('schTo').value < e.target.value) $('schTo').value = e.target.value
    }
    render()
  }
  $('sch').onclick = (e) => {
    const btn = e.target.closest('button')
    if (!btn || working) return
    const { mode: tab, off: n, pin } = btn.dataset
    if (tab) select(tab)
    if (n != null)
      select('clear', { kind: 'remove', ...off[n] }, 'Remove time away · ' + span(off[n]))
    if (pin != null)
      select(
        'clear',
        { kind: 'unpin', slot: +pin },
        'Return session ' + (+pin + 1) + ' to the regular schedule.',
      )
    if (btn.id === 'schReset')
      select(
        'clear',
        { kind: 'reset' },
        'Remove all upcoming breaks and one-off date changes. Completed workouts keep their dates.',
      )
  }
  $('schApply').onclick = async () => {
    if (working || !preview) return
    const err = $('err')
    try {
      if (mode === 'export') {
        const text = calendarFile({ ...preview, key: crypto.randomUUID() })
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }))
        a.download = 'Training.ics'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 30000)
        return
      }
      if (iso(Date.now()) !== today)
        throw Error('The day changed. Reopen Training dates to check the new schedule.')
      working = true
      for (const c of $('sch').querySelectorAll('input,select,button')) c.disabled = true
      await save(preview)
    } catch (e) {
      working = false
      if (!err.isConnected) return
      for (const c of $('sch').querySelectorAll('input,select,button')) c.disabled = false
      err.textContent = e.message
      err.scrollIntoView({ block: 'nearest' })
    }
  }
  resetDate()
  select(mode)
}
