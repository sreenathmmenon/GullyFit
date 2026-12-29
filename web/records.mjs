import { suffix } from './set-types.mjs'
// Every score is supported by N logged working sets in ONE completed workout.
// The Nth highest qualifying load is the largest minimum those sets share.
const sequence = (length) => Array.from({ length }, (_, i) => i + 1)
const qty = (n, noun) => n + ' ' + noun + (n === 1 ? '' : 's')
const date = (t) =>
  new Date(t * 1000).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
const round = (n) => +n.toFixed(6)

export function liftSessions(history, id) {
  const rows = []
  for (const w of history) {
    if (!w.finished || w.template) continue
    const sets = w.exercises.filter((x) => x.id === id).flatMap((x) => x.logs)
    if (!sets.length) continue
    rows.push({
      id: w.id,
      time: w.updated,
      sets: sets.map(({ kg, reps, source, kind }, i) => ({
        ...(kind ? { kind } : {}),
        kg,
        reps,
        imported: source === 'import',
        number: i + 1,
      })),
    })
  }
  return rows.sort((a, b) => b.time - a.time || a.id.localeCompare(b.id))
}
export function scoreSessions(rows, { count, reps, body }) {
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > 15 ||
    !Number.isInteger(reps) ||
    reps < 1 ||
    reps > 500
  )
    throw Error('Check the number of sets and reps.')
  const results = []
  for (const row of rows) {
    const eligible = row.sets.filter((x) => (body ? x.kg === 0 : x.kg > 0))
    if (!eligible.length) continue
    const sorted = eligible
      .filter((x) => body || x.reps >= reps)
      .sort((a, b) => b.kg - a.kg || b.reps - a.reps || a.number - b.number)
    const used = sorted.slice(0, count)
    const value = used.length === count ? (body ? used.at(-1).reps : used.at(-1).kg) : null
    results.push({ ...row, eligible, used, value })
  }
  const ranked = results
    .filter((x) => x.value != null)
    .sort((a, b) => b.value - a.value || a.time - b.time || a.id.localeCompare(b.id))
  const best = ranked[0]
  const before = best && ranked.find((x) => x.time < best.time)
  const ties = best ? ranked.filter((x) => x.value === best.value).length : 0
  return { results, best, before, ties }
}
export function recordGap(row, count, kg, reps) {
  const available = row.eligible
    .filter((s) => s.kg >= kg)
    .sort((a, b) => b.reps - a.reps)
    .slice(0, count)
  const matched = available.filter((x) => x.reps >= reps).length
  const short =
    available.length < count ? null : available.reduce((n, s) => n + Math.max(0, reps - s.reps), 0)
  return { matched, short }
}
function easiest(rows, body, limit = 3) {
  const groups = rows.map((row) =>
    row.sets
      .filter((s) => (body ? s.kg === 0 : s.kg > 0))
      .map((s) => s.reps)
      .sort((a, b) => b - a),
  )
  const count = Math.min(limit, Math.max(1, ...groups.map((g) => g.length)))
  return { count, reps: Math.min(8, Math.max(1, ...groups.map((g) => g[count - 1] || 0))) }
}
const setText = (s) => (s.kg ? s.kg + ' kg × ' : '') + qty(s.reps, 'rep')
const unit = (value, body) => (body ? qty(value, 'rep') : value + ' kg')
function rule(count, reps, body) {
  return qty(count, 'set') + (body ? ' · Bodyweight' : ' · ' + reps + '+ reps each')
}
function proof(row, esc, ic, session) {
  const used = new Set(row.used.map((s) => s.number))
  return `<div class="rbEvidence">
 <div class="rbHeading"><b>${date(row.time)}</b>${session ? '' : `<button type="button" class="link" data-do="summary:${esc(row.id)}">Workout ${ic('next')}</button>`}</div>
 <div class="rbChips">${row.sets.map((s) => `<span class="${used.has(s.number) ? 'rbUsed' : ''}"><small>Set ${s.number}</small> ${setText(s)}${suffix(s)}${s.imported ? ' · Imported' : ''}</span>`).join('')}</div>
 </div>`
}
function chartBars(list, selected, body) {
  const max = Math.max(1, ...list.map((x) => x.value || 0))
  return list
    .map(
      (x, i) =>
        `<button type="button" data-bar="${i}" aria-pressed="${selected.id === x.id}" aria-label="${date(x.time)} · ${x.value === null ? 'Unmatched' : unit(x.value, body)}"><i style="height:${x.value == null ? 4 : Math.max(9, (100 * x.value) / max)}%" class="${x.value == null ? 'rbMiss' : ''}"></i></button>`,
    )
    .join('')
}
function jump(row, goal, count, kg, reps, body) {
  if (row.id === goal.id) return 'Record set in this workout'
  const gap = recordGap(row, count, kg, reps)
  if (gap.matched === count) return 'Matched the record'
  if (gap.short !== null) return qty(gap.short, 'rep') + ' short across ' + qty(count, 'set')
  return (
    gap.matched +
    ' / ' +
    count +
    ' sets reached ' +
    (body ? qty(reps, 'rep') : kg + ' kg × ' + reps)
  )
}

export function openRecords({ history, move, ex, esc, ic, pop, goals, editor, session = false }) {
  const ids = [
    ...new Set(history.flatMap((w) => w.exercises.filter((x) => x.logs.length).map((x) => x.id))),
  ]
  if (!ids.length) return
  pop(
    'Strength records',
    `<div id="recordBook"><div class="rbFilters">
 <label>Exercise<select id="rbMove">${ids.map((id) => `<option value="${esc(id)}">${esc(ex[id][0])}</option>`).join('')}</select></label>
 <label id="rbLoadLabel">Load<select id="rbLoad"><option value="kg">Weighted</option><option value="body">Bodyweight</option></select></label>
 <label>Sets<select id="rbCount">${sequence(15)
   .map((x) => `<option>${x}</option>`)
   .join('')}</select></label>
 <label id="rbRepsLabel">Min reps<input type="number" id="rbReps" min="1" max="500" step="1" inputmode="numeric" required></label>
 </div><div id="rbOutput" aria-live="polite"></div></div>`,
  )
  const $ = (id) => document.getElementById(id)
  const root = $('recordBook'),
    out = $('rbOutput'),
    picker = $('rbMove')
  let rows, body
  const visible = 10
  const [exercise, sets, threshold, mode] = String(move ?? '').split(',')
  picker.value = ids.includes(exercise) ? exercise : ids[0]
  function choose() {
    rows = liftSessions(history, picker.value)
    const kinds = new Set(rows.flatMap((x) => x.sets.map((s) => (s.kg ? 'kg' : 'body'))))
    $('rbLoadLabel').hidden = kinds.size < 2
    $('rbLoad').value = rows[0].sets[0].kg ? 'kg' : 'body'
    init()
  }
  function init() {
    body = $('rbLoad').value === 'body'
    $('rbRepsLabel').hidden = body
    const defaults = easiest(rows, body)
    $('rbCount').value = defaults.count
    $('rbReps').value = defaults.reps
    root.classList.toggle('rbMixed', !$('rbLoadLabel').hidden)
    root.classList.toggle('rbBody', body)
    render()
  }
  function render() {
    if (!$('rbReps').validity.valid) {
      out.innerHTML = '<p>Choose 1 to 500 whole reps per set.</p>'
      return
    }
    const id = picker.value,
      count = +$('rbCount').value,
      min = +$('rbReps').value
    const { results, best, before, ties } = scoreSessions(rows, { count, reps: min, body })
    const label = rule(count, min, body)
    const pick = body ? count : min
    const choices = body ? [1, 2, 3, 4, 5, 6] : [1, 3, 5, 8, 10, 12]
    if (!choices.includes(pick)) {
      choices[choices.length - 1] = pick
      choices.sort((a, b) => a - b)
    }
    const chips = `<div class="rbQuick" role="group" aria-label="${body ? 'Sets' : 'Minimum reps'}">${choices
      .map((x) => {
        const result = scoreSessions(rows, {
          count: body ? x : count,
          reps: body ? 1 : x,
          body,
        }).best
        return `<button type="button" aria-pressed="${x === pick}" data-reps="${x}"><span>${body ? qty(x, 'set') : x + '+ reps'}</span><b>${result ? unit(result.value, body) : '—'}</b></button>`
      })
      .join('')}</div>`
    const explanation = body
      ? `Most reps reached in each of ${qty(count, 'bodyweight set')} in one workout. Added weight is excluded.`
      : `Highest load reached on ${qty(count, 'set')} of ${min} or more reps in one workout. Heavier sets count.`
    if (!best) {
      const most = Math.max(0, ...results.map((x) => x.used.length))
      out.innerHTML =
        chips +
        `<section class="rbEmpty"><h3>No match yet</h3><p>${most ? `Your closest workout had ${qty(most, 'qualifying set')}.` : 'No working set reached that rep count.'}</p><button class="ghost" id="rbShow">Show a recorded result</button></section><p>${explanation}</p>`
      $('rbShow').onclick = init
      return
    }
    const reps = body ? best.value : min,
      kg = body ? 0 : best.value
    const diff = before ? round(best.value - before.value) : 0
    const latest = results[0]
    const existing = goals.some((g) => g.move === id)
    out.innerHTML =
      chips +
      `<section class="rbHero"><div><span>All-time best</span>
  <strong>${unit(best.value, body)}</strong><b>${label}</b></div>
  <div class="rbMeta">${before ? `<b>+${unit(diff, body)}</b><span>from ${unit(before.value, body)}</span>` : '<b>First result</b>'}<small>${ties > 1 ? qty(ties, 'workout') + ' at this best' : date(best.time)}</small></div></section>
  ${latest.id === best.id ? '' : `<div class="rbLast"><small>Latest · ${date(latest.time)}</small><b>${jump(latest, best, count, kg, reps, body)}</b></div>`}
  <div class="rbActions">${session ? '' : `<button type="button" class="primary" id="rbGoal">${existing ? 'View current goal' : 'Set a goal'}</button>`}<button class="ghost" type="button" id="rbCard">Save record card</button></div>
  <div class="rbCompare"><div class="rbPanel"><div class="rbHeading"><h3>Best workout</h3>${ties > 1 ? '<small>First achieved</small>' : ''}</div>${proof(best, esc, ic, session)}
  ${before ? `<details><summary>Previous best · ${unit(before.value, body)}</summary>${proof(before, esc, ic, session)}</details>` : ''}
  </div><div class="rbPanel" id="rbHistory"></div></div>
  <p>${explanation} Highlighted sets qualify. Only completed workouts count, including imports. Warm-ups are excluded.</p>`
    if (!session) $('rbGoal').onclick = () => editor(id, { kg, reps, sets: count })
    $('rbCard').onclick = () => card({ title: ex[id][0], body, best, before, label })
    const history = $('rbHistory')
    function draw(index = 0) {
      const first = Math.max(0, index - visible + 1)
      const list = results.slice(first, first + visible).reverse()
      const item = results[index]
      history.innerHTML = `<div class="rbHeading"><h3>${index === 0 ? 'Latest workout' : 'Workout history'}</h3>
    <b>${item.value === null ? 'No match' : unit(item.value, body)}</b></div>
    <div class="rbChart">${chartBars(list, item, body)}</div>
    <div class="rbEnds"><small>${date(list[0].time)}</small>${list.length > 1 ? `<small>${date(results[first].time)}</small>` : ''}</div>
    <div class="rbGap">${jump(item, best, count, kg, reps, body)}</div>
    ${proof(item, esc, ic, session)}
    <div class="rbNav"><button id="rbOlder" class="link" ${index === results.length - 1 ? 'disabled' : ''}>${ic('back')} Older</button><small>${results.length - index} of ${results.length}</small><button id="rbNewer" class="link" ${index === 0 ? 'disabled' : ''}>Newer ${ic('next')}</button></div>`
      function change(i) {
        draw(i)
        const active = history.querySelector('button[aria-pressed=true]')
        active.focus({ preventScroll: true })
        active.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }
      history
        .querySelectorAll('[data-bar]')
        .forEach(
          (button) =>
            (button.onclick = () => change(first + list.length - 1 - Number(button.dataset.bar))),
        )
      $('rbOlder').onclick = () => change(index + 1)
      $('rbNewer').onclick = () => change(index - 1)
      const chart = history.querySelector('.rbChart')
      chart.scrollLeft = chart.scrollWidth
    }
    draw()
  }
  out.onclick = (e) => {
    const r = e.target.closest('[data-reps]')
    if (!r) return
    $(body ? 'rbCount' : 'rbReps').value = r.dataset.reps
    render()
    out.querySelector('[aria-pressed=true][data-reps]')?.focus({ preventScroll: true })
  }
  picker.onchange = choose
  $('rbLoad').onchange = init
  $('rbCount').onchange = render
  $('rbReps').oninput = render
  choose()
  if (sets && threshold && picker.value === exercise) {
    $('rbLoad').value = mode === '1' ? 'body' : 'kg'
    init()
    $('rbCount').value = sets
    $('rbReps').value = threshold
    render()
  }
}

// A local image with a deliberately narrow input. Titles here are catalog names only.
// Neither workout names, notes, timestamps nor user identifiers are drawn by default.
async function card({ title, body, best, before, label }) {
  const root = document.getElementById('recordBook'),
    out = document.getElementById('rbOutput')
  out.hidden = true
  const panel = document.createElement('div')
  panel.id = 'rbPreview'
  panel.innerHTML = `<button class="link" type="button" id="rbReturn">← Back to records</button><div class="rbPreviewGrid">
 <canvas width="1080" height="1350" role="img" aria-label="Personal record card"></canvas>
 <div><h3>Save a record</h3><p>Only the details in the preview go into this image. Your notes and workout name stay private.</p>
 <label><input type="checkbox" id="rbDate"> Include workout date</label>
 ${before ? '<label><input type="checkbox" id="rbPrior" checked> Include previous best</label>' : ''}
 <button id="rbDownload" type="button" class="primary wide" disabled>Download PNG</button>
 <small role="status">Created on this device.</small></div></div>`
  root.querySelector('.rbFilters').hidden = true
  root.append(panel)
  const find = (id) => panel.querySelector('#' + id),
    canvas = panel.querySelector('canvas'),
    ctx = canvas.getContext('2d')
  const back = find('rbReturn')
  back.onclick = () => {
    panel.remove()
    root.querySelector('.rbFilters').hidden = false
    out.hidden = false
    root.querySelector('#rbCard').focus()
  }
  back.focus()
  await Promise.allSettled([
    document.fonts.load('italic 800 100px Barlow'),
    document.fonts.load('800 40px Manrope'),
  ])
  if (!panel.isConnected) return
  function paint() {
    const lime = '#c0fa56',
      ink = '#111415',
      paper = '#f8fbf5',
      muted = '#bdc4c3'
    const text = (str, y, size, color = paper, display = false, x = 76, width = 928) => {
      ctx.fillStyle = color
      ctx.font = display
        ? 'italic 800 ' + size + 'px Barlow, sans-serif'
        : '800 ' + size + 'px Manrope, sans-serif'
      ctx.fillText(str, x, y, width)
    }
    const includePrior = !!find('rbPrior')?.checked
    const includeDate = find('rbDate').checked
    ctx.fillStyle = ink
    ctx.fillRect(0, 0, 1080, 1350)
    ctx.save()
    ctx.translate(75, 79)
    ctx.scale(1.85, 1.85)
    ctx.fillStyle = lime
    ctx.fill(new Path2D('M12 1h25l-5 8H17l-9 16H0zM17 14h24L29 35H4l5-8h15l3-5H13z'))
    ctx.restore()
    text('GullyFit', 142, 80, paper, true, 165)
    text('PERSONAL BEST', 136, 32, lime, false, 728, 274)
    ctx.fillStyle = '#354043'
    ctx.fillRect(76, 203, 928, 2)
    text(title, 385, 82)
    text(unit(best.value, body).toUpperCase(), 646, 266, lime, true)
    text(label, 740, 49)
    const n = best.used.length
    const gap = 12,
      w = (928 - (n - 1) * gap) / n
    const evidence = best.used.slice().sort((a, b) => a.number - b.number)
    const values = evidence.map((s) => (body ? s.reps : s.kg))
    const maximum = Math.max(...values)
    for (let i = 0; i < n; i++) {
      const h = (128 * values[i]) / maximum,
        x = 76 + i * (w + gap)
      ctx.fillStyle = lime
      ctx.fillRect(x, 987 - h, w, h)
      if (n <= 6)
        text(
          body ? qty(values[i], 'rep') : values[i] + ' kg × ' + evidence[i].reps,
          1041,
          34,
          muted,
          false,
          x,
          w - 4,
        )
    }
    if (n > 6) text(qty(n, 'working set') + ' in one workout', 1041, 34, muted)
    const facts = []
    if (includePrior) facts.push('Previous best  ' + unit(before.value, body))
    if (includeDate) facts.push(date(best.time))
    if (best.used.some((x) => x.imported)) facts.push('Imported')
    text(facts.join('   ·   ') || 'Completed in one workout', 1199, 37)
    ctx.fillStyle = lime
    ctx.fillRect(0, 1298, 1080, 52)
    canvas.setAttribute('aria-label', [title, unit(best.value, body), label, ...facts].join(', '))
  }
  panel.onchange = paint
  paint()
  const download = find('rbDownload')
  download.disabled = false
  download.onclick = () => {
    download.disabled = true
    canvas.toBlob((blob) => {
      if (!panel.isConnected) return
      download.disabled = false
      const status = panel.querySelector('[role=status]')
      if (!blob) {
        status.textContent = 'Image unavailable. Please try again.'
        return
      }
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = 'GullyFit-record.png'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
      status.textContent = 'PNG requested. Check your downloads.'
    }, 'image/png')
  }
}

// Report at most one improvement per movement. Compare like-for-like with strictly earlier workouts.
// A historical recap remembers what was a record that day, independent of subsequent workouts.
export function repeatedBests(work, history) {
  if (!work.finished || work.template) return []
  const found = []
  for (const id of new Set(work.exercises.filter((x) => x.logs.length > 0).map((x) => x.id))) {
    const current = liftSessions([work], id)[0]
    if (current.sets.length < 2) continue
    const earlier = liftSessions(
      history.filter((w) => w.id !== work.id && w.updated < work.updated),
      id,
    )
    if (!earlier.length) continue
    const candidates = []
    for (const body of [false, true]) {
      const matching = current.sets.filter((s) => (body ? s.kg === 0 : s.kg > 0))
      if (matching.length < 2) continue
      // Only a change at an observed rep count can change a load threshold.
      const cutoffs = body ? [1] : [...new Set(matching.map((s) => s.reps))]
      for (const reps of cutoffs) {
        const order = (row) =>
          row.sets
            .filter((s) => (body ? s.kg === 0 : s.kg > 0 && s.reps >= reps))
            .map((s) => (body ? s.reps : s.kg))
            .sort((a, b) => b - a)
        const now = order(current).slice(0, 15)
        if (now.length < 2) continue
        const prior = Array(now.length).fill(0)
        for (const row of earlier) {
          const values = order(row)
          for (let i = 1; i < Math.min(values.length, now.length); i++)
            prior[i] = Math.max(prior[i], values[i])
        }
        for (let i = 1; i < now.length; i++) {
          if (prior[i] > 0 && now[i] > prior[i])
            candidates.push({ id, body, count: i + 1, reps, prior: prior[i], now: now[i] })
        }
      }
    }
    const best = candidates.sort((a, b) => b.count - a.count || b.reps - a.reps)[0]
    if (best) found.push(best)
  }
  return found
}
export function recordHighlights(work, history, ex, b, esc, ic) {
  return repeatedBests(work, history)
    .map(({ id, body, count, reps, prior, now }) =>
      b(
        'records:' + [id, count, reps, body ? 1 : 0].join(','),
        `<span><small>Across sets · ${esc(ex[id][0])}</small><b>${unit(prior, body)} → ${unit(now, body)}</b><small>${rule(count, reps, body)}</small></span>${ic('next')}`,
        'rbHighlight',
      ),
    )
    .join('')
}
