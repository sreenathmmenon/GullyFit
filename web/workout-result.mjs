import { evidence } from './next-session.mjs'
import { setType } from './set-types.mjs'

const plural = (n, word) => n + ' ' + word + (Math.abs(n) === 1 ? '' : 's')
const signed = (n) => (n > 0 ? '+' : '') + plural(n, 'rep')
const load = (kg) => (kg ? kg + ' kg' : 'Bodyweight')
const date = (w) =>
  new Date(w.updated * 1000).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
const countReps = (logs) => logs.reduce((total, s) => total + s.reps, 0)
const reserve = (s) => (s?.rir == null ? '' : (s.rir === 5 ? '5+' : s.rir) + ' RIR')

// A target is only meaningful when the workout actually had a prescription.
// A drop set after the planned work must not appear as a missed strength target.
export function resultRows(work, history) {
  if (!work.finished || work.template) return []
  const planned =
    !work.exercises.some((e) => e.logs.some((s) => s.source === 'import')) &&
    !['freestyle', 'recorded'].includes(work.plan)
  return work.exercises.flatMap((e, slot) => {
    if (!e.logs.length && !e.warmups?.length) return []
    const signal = e.logs.length ? evidence(work, slot, history) : null
    const matches = signal?.matched.slice().reverse() || []
    const plan =
      planned && !e.logs.some(setType) && e.logs.length
        ? Array.from({ length: e.sets }, (_, i) => ({
            kg: e.steps?.[i]?.kg ?? null,
            reps: e.steps?.[i]?.reps ?? e.target,
          }))
        : null
    const loads = [...new Set(e.logs.map((s) => s.kg))]
    return [
      {
        slot,
        e,
        matches,
        plan,
        load: loads.length === 1 ? loads[0] : null,
        latest: signal?.latest?.day,
        ambiguous: signal && !signal.unique,
        reps: countReps(e.logs),
      },
    ]
  })
}

export function compareResult(row, key) {
  const againstPlan = key === 'plan' && row.plan
  const match = againstPlan ? null : row.matches.find((t) => t.day.id === key)
  const base = againstPlan || match?.row.logs || []
  const rows = Array.from({ length: Math.max(row.e.logs.length, base.length) }, (_, i) => {
    const now = row.e.logs[i],
      then = base[i]
    const diff = then && now ? now.reps - then.reps : null
    return {
      number: i + 1,
      then,
      now,
      diff,
      met: !!(againstPlan && then && now && diff >= 0 && (then.kg == null || now.kg >= then.kg)),
    }
  })
  const max = Math.max(1, ...rows.flatMap((r) => [r.now?.reps || 0, r.then?.reps || 0]))
  const change = match ? row.reps - countReps(base) : null
  const diffs = rows.filter((r) => r.diff != null && r.diff !== 0)
  let headline = ''
  if (againstPlan) {
    const met = rows.filter((r) => r.met).length
    headline =
      base.length === 1
        ? met
          ? 'Target met'
          : 'Below target'
        : met + ' of ' + base.length + ' targets met'
  } else if (match) {
    if (!diffs.length) headline = 'Same reps each set'
    else if (diffs.length === 1) headline = 'Set ' + diffs[0].number + ' · ' + signed(change)
    else headline = change === 0 ? 'Same total · different split' : signed(change) + ' overall'
  } else if (!row.e.logs.length) headline = 'Warm-up only'
  else if (row.ambiguous) headline = 'Separate blocks'
  else if (!row.latest) headline = 'First entry'
  else headline = 'No exact match'
  return { match, plan: !!againstPlan, rows, max, change, headline }
}

function ring(done, total) {
  const pct = total ? Math.min(100, (100 * done) / total) : 100
  return `<div class="wrRing" aria-hidden="true"><svg viewBox="0 0 110 110">
    <circle cx="55" cy="55" r="48" />
    <circle cx="55" cy="55" r="48" pathLength="100" stroke-dasharray="${pct} 100"/>
    </svg><strong>${done}</strong><small>${total ? 'of ' + total : 'logged'}</small></div>`
}
export function resultHeader(w, rows, { esc, ic, stats, actions }) {
  const done = rows.reduce((n, r) => n + r.e.logs.length, 0)
  const imported = rows.some((r) => r.e.logs.some((s) => s.source === 'import'))
  const given = !imported && !['freestyle', 'recorded'].includes(w.plan)
  const total = given ? w.exercises.reduce((n, e) => n + e.sets, 0) : 0
  const caption = imported ? 'Imported' : w.plan === 'recorded' ? 'Recorded' : 'Workout saved'
  const warm = rows.reduce((n, r) => n + (r.e.warmups?.length || 0), 0)
  return `<section class="wrHero" aria-label="Workout summary">
    <div class="wrTitle"><div><div class="wrDate">${ic('tick')} ${caption} · ${date(w)}</div>
    <h1>${esc(w.title)}</h1><p>${total ? done + ' of ' + plural(total, 'working set') : plural(done, 'working set')}${warm ? ' · ' + plural(warm, 'warm-up') : ''}${w.effort ? ' · ' + esc(w.effort) : ''}</p></div>${ring(done, total)}</div>
    ${stats(w, true)}
    <div class="wrActions">${actions}</div></section>`
}

function setValue(s, plan = false) {
  if (!s) return '—'
  const kg = s.kg == null ? '' : s.kg ? s.kg + ' kg × ' : ''
  return kg + plural(s.reps, 'rep') + (plan && s.kg === 0 ? ' · Bodyweight' : '')
}
function comparison(row, key, esc) {
  const { match, plan, rows, headline, change, max } = compareResult(row, key)
  const baseLabel = plan ? 'Target' : match ? 'Earlier' : ''
  const changed = row.latest && match && row.latest.id !== match.day.id
  const intro = match
    ? `Same weights and set types${changed ? ' · Earlier match' : ''}`
    : plan
      ? 'Each target checks reps and any planned weight.'
      : row.ambiguous
        ? 'Repeated exercises stay in their original blocks.'
        : row.latest
          ? 'No earlier match for these sets, weights and set types.'
          : ''
  const earlierSlot = match?.day.exercises.indexOf(match.row)
  const placement =
    match && earlierSlot !== row.slot
      ? ' · Exercise ' + (earlierSlot + 1) + ' then, ' + (row.slot + 1) + ' now'
      : ''
  const cells = rows
    .map(({ number, then, now, diff, met }) => {
      const badge = plan
        ? now
          ? met
            ? 'Met'
            : 'Below'
          : 'Unlogged'
        : match
          ? diff
            ? signed(diff)
            : 'Same'
          : ''
      const style = match ? (diff > 0 ? 'up' : diff < 0 ? 'down' : '') : plan && met ? 'up' : ''
      const bars = baseLabel
        ? `<div class="wrBars" aria-hidden="true"><i style="width:${(100 * (then?.reps || 0)) / max}%"></i><i style="width:${(100 * (now?.reps || 0)) / max}%"></i></div>`
        : ''
      return `<tr><th scope="row">${number}</th>${baseLabel ? `<td>${setValue(then, plan)}<small>${reserve(then)}</small></td>` : ''}
    <td>${now ? setValue(now) : '—'}<small>${[reserve(now), match && setType(now)].filter(Boolean).join(' · ')}</small></td>
    <td class="${style}">${badge || setType(now) || 'Regular'}${bars}</td></tr>`
    })
    .join('')
  return `<div class="wrHeadline"><strong class="${change > 0 ? 'up' : change < 0 ? 'down' : ''}">${headline}</strong>
    ${match ? `<small>${plural(countReps(match.row.logs), 'rep')} → ${plural(row.reps, 'rep')}</small>` : ''}</div>
  ${intro ? `<p class="wrReason">${intro}</p>` : ''}
  ${match ? `<p class="wrSource">${esc(match.day.title)} · ${date(match.day)}${placement}${match.day.effort ? ' · ' + esc(match.day.effort) : ''}</p>` : ''}
  <table class="wrSets" aria-label="Working sets"><thead><tr><th>Set</th>${baseLabel ? '<th>' + baseLabel + '</th>' : ''}<th>Logged</th><th>${plan ? 'Result' : match ? 'Reps' : 'Type'}</th></tr></thead><tbody>${cells}</tbody></table>
  ${rows.some((r) => r.now?.rir != null || r.then?.rir != null) ? '<small class="wrFoot">RIR = reps left in reserve.</small>' : ''}`
}

function miniGraph(comparison) {
  const { rows, max, match, plan } = comparison
  if (!rows.length) return ''
  return `<div class="wrMini" aria-hidden="true">${rows
    .map(
      (r) =>
        `<div>${match || plan ? `<i style="height:${(100 * (r.then?.reps || 0)) / max}%"></i>` : ''}<i style="height:${(100 * (r.now?.reps || 0)) / max}%"></i></div>`,
    )
    .join('')}</div>`
}
function brief(result) {
  return `<strong class="${result.change > 0 ? 'up' : result.change < 0 ? 'down' : ''}">${result.headline}</strong>${result.match ? ' vs ' + date(result.match.day) : ''}`
}

function liftRow(row, ex, { esc, ic, logLabel, secondName }, expanded) {
  const { e, slot, plan, matches } = row
  const name = esc(ex[e.id][0])
  const options = matches.map((t) => {
    const label = date(t.day)
    const tied = matches.some((x) => x !== t && date(x.day) === label)
    return [
      t.day.id,
      label + (tied ? ' · ' + new Date(t.day.updated * 1000).toLocaleTimeString('en-GB') : ''),
    ]
  })
  if (plan) options.push(['plan', 'Planned sets'])
  if (!options.length) options.push(['logged', 'Logged sets'])
  const selected = options[0][0]
  const result = compareResult(row, selected)
  const tagged = e.logs.some(setType)
  const logs = e.logs.map((set, i) =>
    tagged
      ? `<div class="dsLineItem"><i>${String(i + 1).padStart(2, '0')}</i><b>${logLabel({ ...set, kind: null })}</b>${setType(set) ? `<strong>${setType(set)}</strong>` : ''}</div>`
      : logLabel(set),
  )
  const same = row.load !== null && !tagged
  const compact = same
    ? load(row.load) +
      ' · ' +
      e.logs.map((s) => s.reps).join(' / ') +
      (e.logs.length === 1 && e.logs[0].reps === 1 ? ' rep' : ' reps')
    : logs.join(tagged ? '' : ' · ')
  const picker =
    options.length > 1
      ? `<label class="wrPick">Compare with<select data-wr-compare="${slot}" aria-label="Compare ${name} · Exercise ${slot + 1}">${options.map(([v, text]) => `<option value="${esc(v)}">${esc(text)}</option>`).join('')}</select></label>`
      : ''
  if (!e.logs.length)
    return `<article class="wrLift historyRow wrWarmOnly"><h3>${name} · Warm-up only</h3><small class="wuHistory">Warm-up · ${e.warmups.map(logLabel).join(' · ')}</small>${e.memo ? `<p class="wrMemo">${esc(e.memo)}</p>` : ''}</article>`
  return `<article class="wrLift historyRow${tagged ? ' dsHistory' : ''}" data-wr-row="${slot}">
  <details ${expanded && e.logs.length ? 'open' : ''}>
  <summary><div class="wrLiftTop"><div><small>Exercise ${slot + 1}${e.logs.length ? ' · ' + plural(e.logs.length, 'set') : ''}</small>
    <h3>${name}</h3>${secondName(e.id)}</div><div data-wr-graph>${miniGraph(result)}</div>${ic('down')}</div>
    ${compact ? `<div class="wrCompact">${compact}</div>` : ''}
    <div class="wrBrief" data-wr-brief>${brief(result)}</div>
    ${e.warmups?.length ? `<small class="wuHistory">Warm-up · ${e.warmups.map(logLabel).join(' · ')}</small>` : ''}
    ${e.memo ? `<p class="wrMemo">${esc(e.memo)}</p>` : ''}</summary>
    ${e.logs.length ? `<div class="wrBody">${picker}<div data-wr-view aria-live="polite">${comparison(row, selected, esc)}</div></div>` : ''}
  </details></article>`
}

export function resultList(rows, ex, tools, hasHighlights) {
  const recorded = rows.filter((r) => r.e.logs.length)
  const chosen = recorded.length === 1 ? recorded[0] : null
  const comparison = recorded.some((r) => r.plan || r.matches.length)
  return `<section class="wrLifts" aria-label="Exercise results">
    <div class="wrSection"><h2>Set by set</h2>
      <button type="button" id="wrJump">${hasHighlights ? 'Highlights' : 'Tools'} ${tools.ic('down')}</button>
      <button type="button" id="wrExpand">Expand all</button></div>
    <div class="wrLegend"><b>Reps per set</b>${comparison ? '<i></i>Earlier or planned' : ''}<i></i>Logged</div>
    ${rows.map((row) => liftRow(row, ex, tools, row === chosen)).join('')}
    </section>`
}
export function bindResults(root, rows, esc) {
  const button = root.querySelector('#wrExpand')
  const panels = [...root.querySelectorAll('.wrLift details')]
  const all = () => panels.every((d) => d.open)
  const refresh = () => {
    button.textContent = all() ? 'Collapse all' : 'Expand all'
  }
  refresh()
  root.querySelector('#wrJump').onclick = () => {
    const target = root.querySelector('.wrAside')
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'start' })
  }
  button.onclick = () => {
    const state = !all()
    panels.forEach((d) => (d.open = state))
    refresh()
  }
  for (const d of panels) d.ontoggle = refresh
  for (const pick of root.querySelectorAll('[data-wr-compare]')) {
    pick.onchange = () => {
      const row = rows.find((r) => r.slot === Number(pick.dataset.wrCompare))
      const card = pick.closest('.wrLift')
      const result = compareResult(row, pick.value)
      card.querySelector('[data-wr-brief]').innerHTML = brief(result)
      card.querySelector('[data-wr-graph]').innerHTML = miniGraph(result)
      card.querySelector('[data-wr-view]').innerHTML = comparison(row, pick.value, esc)
    }
  }
}
