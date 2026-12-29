import { iso, local, plus, build, queue } from './program.mjs'
export const monday = (date) => plus(date, -((local(date).getDay() + 6) % 7))
const groupsOf = (ex) => [...new Set(Object.values(ex).map((m) => m[1]))].sort()
const stamp = (d) => local(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const dayName = (d) =>
  local(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const sets = (n) => n + (n === 1 ? ' set' : ' sets')
export function weeklyChoices(weekly, start) {
  return weekly?.weeks.findLast((item) => item.since <= start)?.sets ?? {}
}

// Use local workout dates. Keep completed, in-progress and future programmed work distinct.
export function weeklyReport(state, ex, when = iso(Date.now()), today = iso(Date.now())) {
  const start = monday(when),
    end = plus(start, 6),
    now = monday(today),
    targets = weeklyChoices(state.weekly, start)
  const groups = groupsOf(ex).map((name) => ({
    name,
    goal: targets[name] || 0,
    count: 0,
    planned: 0,
    previous: 0,
    days: [0, 0, 0, 0, 0, 0, 0],
    entries: [],
    upcoming: [],
  }))
  const byName = new Map(groups.map((g) => [g.name, g]))
  const dates = Array.from({ length: 7 }, (_, i) => plus(start, i))
  let drafts = 0,
    unresolved = 0
  const complete = []
  const previousStart = plus(start, -7)
  const previousEnd = plus(end < today ? end : today, -7)
  let previousLogged = false
  for (const w of state.workouts) {
    if (w.template) continue
    if (!w.finished) {
      drafts++
      continue
    }
    const date = iso(w.updated * 1000),
      i = dates.indexOf(date)
    if (date <= today) complete.push(w)
    if (date >= previousStart && date <= previousEnd) {
      previousLogged = true
      for (const e of w.exercises) {
        const group = byName.get(ex[e.id]?.[1])
        if (group) group.previous += e.logs.length
      }
    }
    if (i < 0 || date > today) continue
    for (const e of w.exercises) {
      const group = byName.get(ex[e.id]?.[1])
      if (!group || !e.logs.length) continue
      group.count += e.logs.length
      group.days[i] += e.logs.length
      group.entries.push({
        date,
        id: w.id,
        title: w.title,
        move: e.id,
        sets: e.logs.length,
        reps: e.logs.reduce((s, r) => s + r.reps, 0),
      })
    }
  }
  // An active workout can change both the program queue and the remaining targets.
  if (start === now && state.program && !drafts) {
    const program = state.program,
      q = queue(program, state.workouts, today)
    for (let i = q.done; i < q.length && q.dates[i] <= end; i++) {
      const date = q.dates[i]
      if (date < today) continue
      let plan
      try {
        plan = build(program, i, complete, ex, { date })
      } catch {
        unresolved++
        continue
      }
      if (plan.blocked || plan.tooShort || !plan.lines.length) {
        unresolved++
        continue
      }
      for (const [move, n] of plan.lines) {
        const g = byName.get(ex[move][1])
        g.planned += n
        g.upcoming.push({ date, slot: i, title: plan.title, move, sets: n })
      }
    }
  }
  for (const g of groups) {
    g.entries.sort((a, b) => b.date.localeCompare(a.date))
    g.open = Math.max(0, g.goal - g.count - g.planned)
    g.met = g.goal > 0 && g.count >= g.goal
  }
  const tracked = groups.filter((g) => g.goal)
  const remaining = tracked
    .filter((g) => g.open)
    .sort((a, b) => b.open / b.goal - a.open / a.goal || b.open - a.open)
  const limits =
    start !== now || drafts || unresolved
      ? {}
      : Object.fromEntries(remaining.map((g) => [g.name, g.open]))
  return {
    groups,
    previousLogged,
    previousStart,
    previousEnd,
    dates,
    start,
    end,
    today,
    current: now === start,
    drafts,
    unresolved,
    limits,
    tracked: tracked.length,
    met: tracked.filter((g) => g.met).length,
    total: groups.reduce((a, g) => a + g.count, 0),
    planned: groups.reduce((a, g) => a + g.planned, 0),
  }
}

export function weekEntry(state, ex, b, ic, home = false) {
  const goals = weeklyChoices(state.weekly, monday(iso(Date.now())))
  if (!Object.keys(goals).length)
    return home
      ? ''
      : b(
          'volumeWeek',
          '<span><b>Weekly sets</b><small>Compare muscle groups and set your own targets</small></span>' +
            ic('next'),
          'vwEntry',
        )
  const report = weeklyReport(state, ex)
  return b(
    'volumeWeek',
    `<span><b>Weekly sets</b><small>${report.met} of ${report.tracked} targets reached · ${report.total} logged</small></span><span class="vwPips">${report.groups
      .filter((g) => g.goal)
      .map((g) => `<i style="--n:${Math.min(100, (100 * g.count) / g.goal)}%"></i>`)
      .join('')}</span>${ic('next')}`,
    'vwEntry',
  )
}

export function reviewTotals(report, language) {
  return {
    sets: report.total,
    days: report.dates.filter((_, i) => report.groups.some(g => g.days[i] > 0)).length,
    previous: report.previousLogged ? report.groups.reduce((sum, g) => sum + g.previous, 0) : null,
    planned: report.planned,
    language,
  }
}

export function weeklyView({ lang, requestReview, state, ex, page, esc, ic, b, pop, save, compose }) {
  const $ = (id) => document.getElementById(id)
  const today = iso(Date.now()),
    current = monday(today)
  let active = current,
    report,
    selected = ''
  const earliest = [
    current,
    ...(state.weekly?.weeks.map((w) => w.since) || []),
    ...state.workouts.filter((w) => w.finished).map((w) => monday(iso(w.updated * 1000))),
  ].sort()[0]
  const activeGroups = () => report.groups.filter((g) => g.goal || g.count || g.planned)
  const colors = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
  function row(g) {
    const status = !g.goal
      ? ''
      : g.met
        ? 'Reached'
        : g.open === 0
          ? 'In plan'
          : sets(g.open) +
            (report.current && !report.drafts && !report.unresolved ? ' open' : ' short')
    return `<button class="vwRow" data-group="${esc(g.name)}" aria-expanded="${g.name === selected}" aria-label="${esc(g.name)} · ${sets(g.count)} logged${g.goal ? ', target ' + g.goal : ''}${g.planned ? ', ' + g.planned + ' planned' : ''}">
 <span><b>${esc(g.name)}</b>${status ? `<small class="${g.met ? 'vwMet' : ''}">${status}</small>` : ''}</span>
 <span class="vwCells">${g.days.map((n, i) => `<span class="${n ? 'vwFilled' : report.dates[i] > today ? 'vwFuture' : ''}" ${n > 99 ? 'data-long' : ''} style="--power:${Math.min(1, 0.24 + n * 0.14)}">${n || '·'}</span>`).join('')}</span>
 <span class="vwQty"><b>${g.count}${g.goal ? ' / ' + g.goal : ''}</b>${g.planned ? '<small>+' + g.planned + ' planned</small>' : ''}</span>${ic('down')}</button>`
  }
  function details(g) {
    const items = (arr, planned) =>
      arr
        .map((r) =>
          b(
            planned ? 'program' : 'summary:' + r.id,
            `<span>${esc(ex[r.move][0])}<small>${dayName(r.date)} · ${esc(r.title)}</small></span><span>${sets(r.sets)}${planned ? '' : ' · ' + r.reps + ' reps'}</span>${ic('next')}`,
            'vwEvidence',
          ),
        )
        .join('')
    return `<div class="vwDetails">
 ${report.previousLogged ? `<p>${sets(g.count)} · ${sets(g.previous)} over the same days the week before (${stamp(report.previousStart)}–${stamp(report.previousEnd)})</p>` : ''}
 ${g.entries.length ? items(g.entries, false) : '<p>No finished sets this week.</p>'}
 ${g.upcoming.length ? '<h4>Scheduled in your program</h4>' + items(g.upcoming, true) : ''}
 <div class="vwLinks">${b('weekTrends:' + g.name, 'Weekly trends', 'link')}${report.limits[g.name] ? `<button class="link" data-only="${esc(g.name)}">Plan for ${esc(g.name)} ${ic('next')}</button>` : ''}</div></div>`
  }
  function draw() {
    report = weeklyReport(state, ex, active, today)
    const {
      dates,
      start,
      end,
      total,
      tracked,
      met,
      planned,
      current: isCurrent,
      limits,
      drafts,
      unresolved,
    } = report
    const groups = activeGroups().sort(
      (a, b) => Number(!!b.goal) - Number(!!a.goal) || b.count - a.count || b.planned - a.planned,
    )
    const counts = isCurrent && total && requestReview ? reviewTotals(report, lang) : null
    const gaps = Object.values(limits).reduce((a, v) => a + v, 0)
    page(
      'volumeWeek',
      `<div class="vwTop"><div>${b('progress', '← Progress', 'link')}<h1>Weekly sets</h1></div>
 ${isCurrent ? `<button class="ghost" id="vwEdit">${ic('pencil')} ${tracked ? 'Edit targets' : 'Set weekly targets'}</button>` : '<button class="ghost" id="vwNow">This week</button>'}</div>
 <div class="vwGrid"><section class="box vwTable">
 <div class="vwRange"><button id="vwBack" aria-label="Previous week" ${start <= earliest ? 'disabled' : ''}>${ic('back')}</button>
 <h2>${stamp(start)} – ${stamp(end)} ${end.slice(0, 4)}</h2>
 <button id="vwAhead" aria-label="Next week" ${isCurrent ? 'disabled' : ''}>${ic('next')}</button></div>
 ${
   groups.length
     ? `<div class="vwLabels"><span>Muscle</span><span class="vwCells">${dates.map((d, i) => `<span class="${d === today ? 'vwToday' : ''}">${colors[i]}<b>${local(d).getDate()}</b></span>`).join('')}</span><span>Sets</span><span></span></div>
 <div id="vwList"></div>`
     : '<p>You have no targets or completed sets for this week.</p>'
 }
 <small>Tap a muscle group to see its workouts. Each set counts once by primary muscle. Warm-ups and unfinished sessions stay out.</small></section>
 <aside class="box vwAside"><div class="kicker">${isCurrent ? 'This week' : 'Week in review'}</div>
 <div class="vwFigure"><strong>${total}</strong> working ${total === 1 ? 'set' : 'sets'}</div>
 ${
   tracked
     ? `<h3>${met} of ${tracked} targets reached</h3><div class="vwMeters">${report.groups
         .filter((g) => g.goal)
         .map(
           (g) =>
             `<button data-meter="${esc(g.name)}"><span>${esc(g.name)}<b>${g.count} / ${g.goal}</b></span><i><em style="width:${Math.min(100, (100 * g.count) / g.goal)}%"></em><em style="width:${Math.min(Math.max(0, 100 - (100 * g.count) / g.goal), (100 * g.planned) / g.goal)}%"></em></i></button>`,
         )
         .join('')}</div>`
     : isCurrent
       ? '<p>Choose the muscle groups and weekly set counts you want to track.</p>'
       : '<p>No targets were set for this week.</p>'
 }
 ${planned ? `<p class="vwForecast">${sets(planned)} planned across your program this week. Planned sets can change and do not count as completed.</p>` : ''}
 ${!isCurrent ? '' : drafts ? '<p>Finish or discard active workouts to see what’s still open.</p>' + b('today', 'Return to Today', 'link') : unresolved ? '<p>Check your program equipment and time before planning more work.</p>' : gaps ? `<p>${sets(gaps)} outside your current schedule. Choose what fits today or leave them open.</p><button class="primary wide" id="vwPlan">Preview a session ${ic('next')}</button>` : tracked ? `<p>${met === tracked ? 'You reached every target this week.' : 'Your program covers the remaining targets.'}</p>` : ''}
 ${isCurrent && state.program ? b('program', 'View program ' + ic('next'), 'link') : ''}
 ${counts ? `<div class="vwReview">
 <h3>What changed this week?</h3>
 <p>${sets(counts.sets)} over ${counts.days} ${counts.days === 1 ? 'day' : 'days'} · ${sets(counts.planned)} planned<br>${counts.previous === null ? 'No matching days logged last week' : sets(counts.previous) + ' on the same days last week'}</p>
 <small>Send these totals and your language to Sarvam Cowork for a review. Your exercises and notes stay here.</small>
 <button type="button" class="ghost wide" id="vwReview">Review my week</button>
 <p role="status" id="vwResult"></p></div>` : ''}
 </aside></div>`,
    )
    const review = $('vwReview')
    if (review) review.onclick = async () => {
      const result = $('vwResult')
      if (iso(Date.now()) !== today) {
        result.textContent = 'Reopen Weekly sets to refresh today’s totals.'
        return
      }
      if (!navigator.onLine) {
        result.textContent = 'Reconnect for a review. You can still check your sets here.'
        return
      }
      review.disabled = true
      result.textContent = 'Reviewing your sets…'
      try {
        const { text } = await requestReview(counts)
        if (!result.isConnected) return
        result.lang = lang === 'od-IN' ? 'or-IN' : lang
        result.textContent = text
        review.hidden = true
      } catch (error) {
        if (!result.isConnected) return
        result.textContent = error.message || 'Review unavailable. Try again later.'
        review.disabled = false
      }
    }
    function list() {
      if (!$('vwList')) return
      $('vwList').innerHTML = groups
        .map((g) => row(g) + (g.name === selected ? details(g) : ''))
        .join('')
      for (const btn of $('vwList').querySelectorAll('[data-group]'))
        btn.onclick = () => {
          selected = btn.dataset.group === selected ? '' : btn.dataset.group
          const group = btn.dataset.group
          list()
          document.querySelector(`[data-group="${group}"]`).focus({ preventScroll: true })
        }
      for (const btn of $('vwList').querySelectorAll('[data-only]'))
        btn.onclick = () => open({ [btn.dataset.only]: limits[btn.dataset.only] })
    }
    function open(limits) {
      if (monday(iso(Date.now())) !== active) {
        pop('New week', '<p>Reopen Weekly sets for this week’s totals.</p>')
        return
      }
      compose(limits, report.start)
    }
    list()
    for (const btn of document.querySelectorAll('[data-meter]'))
      btn.onclick = () => {
        selected = btn.dataset.meter
        list()
        const target = document.querySelector(`[data-group="${selected}"]`)
        target.focus({ preventScroll: true })
        target.scrollIntoView({ block: 'center' })
      }
    const navigate = (d) => {
      active = d
      selected = ''
      draw()
    }
    $('vwBack').onclick = () => navigate(plus(start, -7))
    $('vwAhead').onclick = () => navigate(plus(start, 7))
    if ($('vwNow')) $('vwNow').onclick = () => navigate(current)
    if ($('vwEdit')) $('vwEdit').onclick = edit
    if ($('vwPlan')) $('vwPlan').onclick = () => open(limits)
  }
  function edit() {
    const original = state.weekly
    const names = groupsOf(ex)
    pop(
      'Weekly targets',
      `<p>Set your own weekly goal for each muscle group you want to track. Leave a field blank to stop tracking it. Targets repeat from ${stamp(active)} until you change them.</p>
 <div id="vwFields">${names.map((name, i) => `<label>${esc(name)}<input inputmode="numeric" type="number" min="1" max="300" step="1" id="vwCount${i}" value="${weeklyChoices(original, active)[name] || ''}" placeholder="—"></label>`).join('')}</div>
 <div class="vwLinks"><button id="vwClear" class="link">Clear fields</button><button id="vwSave" class="primary">Save targets</button></div>`,
    )
    const submit = $('vwSave')
    $('vwClear').onclick = () => {
      for (const k of $('vwFields').querySelectorAll('input')) k.value = ''
    }
    submit.onclick = async () => {
      const counts = {}
      for (const [i, name] of names.entries()) {
        const input = $('vwCount' + i)
        if (!input.reportValidity()) return
        if (input.value) counts[name] = Number(input.value)
      }
      if (monday(iso(Date.now())) !== active) {
        $('err').textContent = 'A new week started. Reopen Weekly sets.'
        return
      }
      if (!original && !Object.keys(counts).length) {
        $('err').textContent = 'Enter at least one target.'
        return
      }
      submit.disabled = true
      $('vwFields').inert = true
      $('vwClear').disabled = true
      try {
        const result = await save({
          since: active,
          sets: counts,
          revision: original?.revision ?? null,
        })
        state.weekly = result
        if (submit.isConnected) draw()
      } catch (e) {
        if (submit.isConnected) {
          $('err').textContent = e.message
          submit.disabled = false
          $('vwFields').inert = false
          $('vwClear').disabled = false
        }
      }
    }
  }
  draw()
}
