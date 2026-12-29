import { trainingBackup } from './sync.mjs'
import { t } from './i18n.mjs'
import { dayMap, timedTotals, trainingTotals } from './calendar.mjs'
import { activeDates } from './training-year.mjs'
import { mixedBar } from './load-units.mjs'
import { scheduleView } from './schedule-view.mjs'
import { scriptMatch, liftLabel, aliasId } from './lift-languages.mjs'
import { personal, personalMedia, equipmentList } from './personal.mjs'
import { prescription, weekReview } from './rotation.mjs'
import { modelHTML, mountModel, still } from './kinetics/player.mjs'
import { readRack, rackOf, storeRack, discs, bars } from './warmup.mjs'
import { openTrends } from './trends.mjs'
import { readKits, places, equipment } from './gear.mjs'
import {
  trainingDay,
  trainingMode,
  queue,
  build,
  iso,
  local,
  plus,
  personalBests,
  loadBar,
} from './program.mjs'
export function club({
  b,
  ic,
  esc,
  pop,
  page,
  api,
  close,
  ex,
  state,
  start,
  editPlan,
  resume,
  photo,
  fmt,
  info,
  logs,
  lang,
  coachName,
  deviceMode = () => false,
  playCue,
  preferences,
  plans,
  attachModel,
  personalDialog,
  notice,
}) {
  const $ = (id) => document.getElementById(id)
  const dates = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const dateLabel = (d) =>
    local(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
  const p = () => state().program
  const all = () => state().workouts
  const history = () => all().filter((x) => x.finished)
  const schedule = () => queue(p(), all())
  const today = () => iso(Date.now())
  const gear = ['Gym', 'Dumbbells', 'Bodyweight']
  const times = [15, 25, 35, 45, 60]
  const tagged = (text) => '<span class="eyebrow">' + text + '</span>'
  const line = (id, n, r, why = '') =>
    '<div class="moveLine">' +
    thumb(id) +
    '<div><b>' +
    esc(ex[id][0]) +
    '</b><small>' +
    esc(why || ex[id][2]) +
    '</small></div><strong>' +
    n +
    ' × ' +
    r +
    '</strong></div>'
  function rowsFor(session, reasons = false) {
    return session.lines
      .map(([id, sets, target, options], i) => {
        if (!session.fixed) return line(id, sets, target, reasons ? session.reasons[id] : '')
        const group = options.paired
          ? 'Superset A'
          : session.lines[i - 1]?.[3]?.paired
            ? 'Superset B'
            : ''
        const detail = options.steps?.length
          ? options.steps
              .map((step) => step.reps + ' reps' + (step.kg != null ? ' × ' + step.kg + ' kg' : ''))
              .join(' · ')
          : sets + ' × ' + target + ' reps'
        return (
          '<div class="moveLine fixedLine">' +
          thumb(id) +
          '<div><b>' +
          esc(ex[id][0]) +
          '</b><small>' +
          detail +
          '</small><small>' +
          [group, (options.rest ?? session.rest) + 's rest', options.memo]
            .filter(Boolean)
            .map(esc)
            .join(' · ') +
          '</small></div></div>'
        )
      })
      .join('')
  }
  function changesFor(session) {
    if (!session.fixed) return ''
    const messages = [...session.changes]
    if (session.tooShort) messages.push('No full set fits. Choose a longer session.')
    else if (session.minutes > session.limit)
      messages.push(
        'About ' +
          (session.minutes - session.limit) +
          ' min over budget. You can shorten this session at review.',
      )
    if (session.blocked && !session.tooShort)
      messages.push('Review equipment or choose a different workout for this session.')
    if (!messages.length) return ''
    return (
      '<div class="routineNotes" role="status">' +
      messages.map((x) => '<span>' + esc(x) + '</span>').join('') +
      '</div>'
    )
  }
  function volume(week) {
    const groups = new Map()
    for (const session of week)
      for (const [id, n] of session.lines) {
        const muscle = ex[id][1]
        groups.set(muscle, (groups.get(muscle) || 0) + n)
      }
    const sorted = [...groups].sort((a, b) => b[1] - a[1])
    return (
      '<details class="cycleVolume"><summary>Sets by muscle group</summary>' +
      sorted
        .map(
          ([name, n]) =>
            '<div><span>' +
            esc(name) +
            '</span><meter min="0" max="' +
            sorted[0][1] +
            '" value="' +
            n +
            '"></meter><b>' +
            n +
            '</b></div>',
        )
        .join('') +
      '<small>Planned working sets by primary muscle.</small></details>'
    )
  }
  function thumb(id) {
    const clip = ex[id][4]
    return b(
      'guide:' + id,
      clip
        ? '<img src="/demos/' + id + '.jpg" alt="">' + ic('play')
        : '<img class="stillArt" alt="" src="' + still(id) + '">',
      'thumb',
      'aria-label="View ' + esc(ex[id][0]) + ' guide"',
    )
  }
  function field(label, key, list, val, suffix = '') {
    return (
      '<label>' +
      label +
      '<select id="' +
      key +
      '">' +
      list
        .map(
          (x) =>
            '<option value="' +
            x +
            '" ' +
            (x === val ? 'selected' : '') +
            '>' +
            x +
            suffix +
            '</option>',
        )
        .join('') +
      '</select></label>'
    )
  }
  const bar = (n, total) =>
    '<div class="trackMeter"><span style="width:' +
    Math.min(100, (n * 100) / total) +
    '%"></span></div>'
  let config, planned, selectedWeek
  function settings() {
    const prior = p(),
      existing = schedule(),
      prefs = preferences()
    if (existing?.draft) throw Error('Finish your active program session before changing plans.')
    const saved = readKits(state().profile)
    const kits = { ...saved.presets, ...structuredClone(prior?.kits || {}) }
    const fallback = prior?.equipment || prefs.gear
    const defaultPlace =
      prior?.routine?.[0]?.place ||
      (!prior && saved.place) ||
      (fallback === 'Dumbbells' || fallback === 'Chair'
        ? 'Home'
        : fallback === 'Bodyweight'
          ? 'Travel'
          : 'Gym')
    if (!prior?.routine?.length && (prior || !saved.place)) {
      if (fallback === 'Bodyweight') kits.Travel = []
      if (fallback === 'Dumbbells') kits.Home = ['db']
      if (fallback === 'Chair') kits.Home = ['chair', 'wall']
    }
    const count = Math.max(2, Math.min(5, Number(prefs.days) || 3))
    const startDay = (new Date().getDay() + 6) % 7
    const byDay = Array.from({ length: 7 }, (_, day) => ({
      ...(prior?.routine?.find((x) => x.day === day) || {
        day,
        place: defaultPlace,
        minutes: prior?.minutes || 35,
      }),
    }))
    const data = prior || {
      goal: 'Consistency',
      level: 'New',
      excluded: [],
      days: Array.from(
        { length: count },
        (_, i) => (startDay + Math.floor((i * 7) / count)) % 7,
      ).sort(),
    }
    const fresh = {
      id: crypto.randomUUID(),
      version: prior?.version || 0,
      start: today(),
      pointer: 0,
      move: null,
    }
    const options = (values, value, suffix = '') =>
      values
        .map((x) => `<option value="${x}" ${x === value ? 'selected' : ''}>${x}${suffix}</option>`)
        .join('')
    const where = Object.keys(places)
    const canContinue = prior && !existing.finished
    const snapshots = prior?.rotation || []
    const sources = new Map()
    function group(label, prefix, list) {
      if (!list.length) return ''
      return (
        '<optgroup label="' +
        label +
        '">' +
        list
          .flatMap((x, j) => {
            if (!x) return []
            sources.set(prefix + j, x)
            return '<option value="' + prefix + j + '">' + esc(x.title) + '</option>'
          })
          .join('') +
        '</optgroup>'
      )
    }
    const routineOptions =
      '<option value="">Automatic</option>' +
      group('Current program', 'current', snapshots) +
      group('My routines', 'saved', state().templates) +
      group('Workout library', 'plan', plans)
    const weekCount = prior?.weeks ?? 4
    page(
      'program',
      `
      <div class="heading"><h1>${canContinue ? 'Edit program' : prior ? 'New program' : 'Build your program'}</h1>
        ${b(prior ? 'program' : 'today', 'Cancel', 'link')}</div>
      <div class="plannerGrid programDesign"><section class="box setup">
      ${tagged('Training schedule')}<h2>What fits your week?</h2>
      <div class="cycleLength">${field(
        'Length',
        'cycleWeeks',
        Array.from({ length: 11 }, (_, i) => i + 2),
        weekCount,
        ' weeks',
      )}
      <div><strong id="cycleCount"></strong><small id="cycleDates"></small></div></div>
      <div class="prefsGrid">${field('Goal', 'goal', ['Consistency', 'Strength', 'Muscle'], data.goal)}
      ${field('Training experience', 'level', ['New', 'Regular'], data.level)}</div>
      <h3>Training days</h3><div class="chooseDays">
      ${dates.map((d, i) => `<label><input value="${i}" type="checkbox" ${data.days.includes(i) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</div>
      <small>Choose 2 to 5 days. Missed sessions move forward in order.</small>
      <div class="dayChoices">
      ${[...byDay.slice(startDay), ...byDay.slice(0, startDay)]
        .map(
          ({ day, place, minutes }) => `
      <div data-weekday="${day}"><b>${dates[day]}</b>
      <select id="where${day}" aria-label="${dates[day]} location">${options(where, place)}</select>
      <select id="length${day}" aria-label="${dates[day]} time">${options(times, minutes, ' min')}</select></div>`,
        )
        .join('')}
      </div>
      <div class="sequenceSetup">
      <h3>Workout order</h3>
      <small>Choose a routine or let GullyFit plan a session. The order repeats even when a date moves.</small>
      ${Array.from({ length: 5 }, (_, i) => '<label class="sequenceRow"><span>' + String.fromCharCode(65 + i) + '</span><select aria-label="Workout ' + String.fromCharCode(65 + i) + '" id="sequence' + i + '">' + routineOptions + '</select></label>').join('')}
      <small id="copyHelp"></small></div>
      <h3>Equipment by location</h3>
      ${where
        .map(
          (k) => `<details class="kitList" id="kit${k}">
        <summary><b>${k}</b><small></small>${ic('down')}</summary>
        <div class="gearChecks">${Object.entries(equipment)
          .map(
            ([id, name]) =>
              `<label><input type="checkbox" value="${id}" ${kits[k].includes(id) ? 'checked' : ''}>${esc(name)}</label>`,
          )
          .join('')}</div>
        <button type="button" class="link" data-clear-kit="${k}">Bodyweight only</button>
      </details>`,
        )
        .join('')}
      <small>These lists stay with this program. Your saved equipment presets won’t change.</small>
      <details class="limits"><summary>Exercises to leave out</summary><div>
      ${[...new Set([...Object.keys(ex), ...data.excluded])]
        .filter((id) => Object.hasOwn(ex, id))
        .map((id) => [id, ex[id]])
        .sort((a, b) => a[1][0].localeCompare(b[1][0]))
        .map(
          ([id, m]) =>
            `<label><input type="checkbox" value="${id}" ${data.excluded.includes(id) ? 'checked' : ''}>${m[0]}</label>`,
        )
        .join('')}
      </div></details>
      <p id="problem" role="alert"></p><small id="programImpact"></small>
      </section><aside id="outline" class="box"></aside>
      <div class="planSave">${b('enrol', 'Start my program', 'primary wide', 'id="enrol"')}</div></div>`,
    )
    for (let i = 0; i < snapshots.length; i++)
      if (snapshots[i]) $('sequence' + i).value = 'current' + i
    let preview = 0,
      previewWeek = 0
    const checked = (q) => Array.from(document.querySelectorAll(q + ' :checked'), (x) => x.value)
    const render = () => {
      const days = checked('.chooseDays').map(Number)
      const weeks = +$('cycleWeeks').value
      const rotation = []
      for (let i = 0; i < 5; i++) {
        const field = $('sequence' + i)
        field.parentElement.hidden = i >= days.length
        if (i >= days.length) continue
        const selected = sources.get(field.value)
        rotation.push(selected ? prescription(selected) : null)
      }
      $('cycleCount').textContent = days.length * weeks + ' sessions'
      $('cycleDates').textContent = ''
      $('copyHelp').textContent = rotation.some(Boolean)
        ? 'This program keeps its own copy of each routine. Changing the original later won’t affect it.'
        : 'Automatic sessions adapt to your history and equipment.'
      const routine = []
      for (const entry of byDay) {
        const d = entry.day
        $('where' + d).parentElement.hidden = !days.includes(d)
        entry.place = $('where' + d).value
        entry.minutes = +$('length' + d).value
        if (days.includes(d)) routine.push({ ...entry })
      }
      const active = {}
      for (const k of where) {
        const details = $('kit' + k)
        details.hidden = !routine.some((x) => x.place === k)
        if (details.hidden) continue
        const list = checked('#kit' + k)
        active[k] = list
        details.querySelector('small').textContent =
          list.length === 0
            ? 'Bodyweight only'
            : list.length > 4
              ? list.length + ' items'
              : list.map((x) => equipment[x]).join(' · ')
      }
      const keep = canContinue && days.length === prior.days.length
      const shifted = keep && days.some((d) => !prior.days.includes(d))
      $('programImpact').textContent = keep
        ? shifted
          ? 'Upcoming sessions move to the new weekdays. Completed workouts keep their dates.'
          : 'Changes apply to upcoming sessions. Your progress stays intact.'
        : canContinue
          ? 'Changing the number of days per week starts a new program. Completed workouts stay in Progress.'
          : ''
      $('enrol').innerHTML =
        (keep ? 'Save changes' : canContinue ? 'Replace program' : 'Start my program') +
        ' ' +
        ic('next')
      try {
        if (days.length < 2 || days.length > 5) throw Error('Choose 2 to 5 training days.')
        if (keep && weeks * days.length <= existing.done)
          throw Error(
            'Choose enough weeks to include the sessions you have finished and at least one more.',
          )
        config = {
          ...(keep
            ? {
                ...prior,
                pointer: existing.done,
                bookings: (prior.bookings || []).filter(
                  (x) => x.slot >= existing.done && x.slot < weeks * days.length,
                ),

                move: !shifted && prior.pointer === existing.done ? prior.move : null,
              }
            : fresh),
          weeks,
          rotation: rotation.some(Boolean) ? rotation : [],
          days: keep && !shifted ? prior.days : days,
          routine,
          kits: active,
          goal: $('goal').value,
          level: $('level').value,
          excluded: checked('.limits'),
          equipment: trainingMode(active[routine[0].place]),
          minutes: routine[0].minutes,
        }
        for (const [index, entry] of rotation.entries()) {
          const conflict = entry?.exercises.find((e) => config.excluded.includes(e.id))
          if (conflict)
            throw Error(
              ex[conflict.id][0] +
                ' is excluded. Change workout ' +
                String.fromCharCode(65 + index) +
                ' or review the exclusions.',
            )
        }
        const q = queue(config, keep ? all() : [])
        $('cycleDates').textContent = dateLabel(q.dates[q.done]) + ' to ' + dateLabel(q.dates.at(-1))
        const log = history()
        const firstWeek = Math.floor(q.done / days.length)
        previewWeek = Math.min(weeks - 1, Math.max(previewWeek, firstWeek))
        const firstSlot = Math.max(q.done, previewWeek * days.length)
        // Identical rooms and slots share a draft until history changes.
        // Check every upcoming combination before enabling save.
        const cache = new Map()
        const projected = q.dates.slice(q.done).map((date, j) => {
          const slot = q.done + j,
            day = trainingDay(config, slot, date)
          const key = [
            slot % days.length,
            day?.place,
            day?.minutes,
            Math.floor(slot / days.length) % 4 === 3,
          ].join(':')
          if (!cache.has(key)) cache.set(key, build(config, slot, log, ex, { date }))
          return cache.get(key)
        })
        const week = projected.slice(firstSlot - q.done, (previewWeek + 1) * days.length - q.done)
        const menu = Array.from({ length: weeks - firstWeek }, (_, offset) => {
          const number = firstWeek + offset
          const d = q.dates[Math.max(number * days.length, q.done)]
          return (
            '<option value="' +
            number +
            '" ' +
            (number === previewWeek ? 'selected' : '') +
            '>Week ' +
            (number + 1) +
            ' · ' +
            dateLabel(d) +
            '</option>'
          )
        }).join('')
        const expanded = $('outline').querySelector('.cycleVolume')?.open
        preview = Math.min(preview, week.length - 1)
        const current = week[preview]
        const sets = (s) => s.lines.reduce((n, x) => n + x[1], 0)
        $('outline').innerHTML = `
        ${tagged(keep ? 'Coming up' : 'Program preview')}
        <h2>${config.goal} · ${q.length - q.done} sessions${keep ? ' left' : ''}</h2>
        <select id="previewWeek" aria-label="Preview week">${menu}</select>
        <p class="weekTotals">${week.length} workouts · ${week.reduce((n, s) => n + sets(s), 0)} sets · ~${week.reduce((n, s) => n + s.minutes, 0)} min</p>
        ${volume(week)}<div class="planPreviews">${week
          .map(
            (
              s,
              i,
            ) => `<button data-preview="${i}" aria-pressed="${i === preview}" aria-controls="dayPreview">
        <span><b>${esc(s.title)}</b><small>${dateLabel(q.dates[firstSlot + i])} · ${s.place}${s.blocked ? ' · Check gear' : ''}</small></span><span>${sets(s)} sets<small>~${s.minutes} min</small></span></button>`,
          )
          .join('')}</div>
        <section id="dayPreview" aria-live="polite">
        <h3>${esc(current.title)} · ${current.place}</h3>
        <p>${current.lines.length} exercises · ${current.rest}s rest · ${current.limit} min available</p>
        ${changesFor(current)}${rowsFor(current)}</section>
        <small>Automatic sessions adjust to effort and trim sets every fourth week. Chosen routines keep their targets. Times are estimates.</small>`
        $('previewWeek').onchange = () => {
          previewWeek = +$('previewWeek').value
          preview = 0
          render()
          $('previewWeek')?.focus({ preventScroll: true })
        }
        if (expanded) $('outline').querySelector('.cycleVolume').open = true
        $('enrol').disabled = false
        $('problem').textContent = ''
      } catch (e) {
        $('enrol').disabled = true
        $('problem').textContent = e.message
        $('outline').textContent = 'Adjust your choices to preview the program.'
      }
    }
    $('outline').onclick = (e) => {
      const row = e.target.closest('[data-preview]')
      if (!row) return
      preview = +row.dataset.preview
      render()
      $('outline').querySelector('[aria-pressed=true]').focus({ preventScroll: true })
    }
    for (const button of document.querySelectorAll('[data-clear-kit]'))
      button.onclick = () => {
        for (const item of $('kit' + button.dataset.clearKit).querySelectorAll('input'))
          item.checked = false
        render()
      }
    document.querySelector('.setup').onchange = render
    render()
  }
  async function put(plan) {
    state().program = await api('program', plan, 'PUT')
    selectedWeek = null
    board()
  }
  function upNext() {
    const q = schedule()
    if (!q || q.finished || q.draft) return null
    return build(p(), q.done, history(), ex, { date: q.dates[q.done] })
  }
  function reviewCard(result, week, n) {
    if (!result.count) return ''
    return (
      '<button class="weeklyResult" data-do="weekResults:' +
      week +
      '"><span>Week ' +
      (week + 1) +
      ' · ' +
      result.count +
      ' of ' +
      n +
      ' sessions finished</span>' +
      '<strong>' +
      result.met +
      ' / ' +
      result.total +
      ' logged sets hit target</strong>' +
      '<small>' +
      result.reps +
      (result.reps === 1 ? ' rep · ' : ' reps · ') +
      (result.kg
        ? result.kg.toLocaleString('en-IN', { maximumFractionDigits: 2 }) + ' kg volume'
        : 'Bodyweight') +
      '</small>' +
      (result.unlogged
        ? '<small>' +
          result.unlogged +
          (result.unlogged === 1 ? ' planned set unlogged' : ' planned sets unlogged') +
          '</small>'
        : '') +
      '<b>Compare with targets ' +
      ic('next') +
      '</b></button>'
    )
  }
  function weekResults(number) {
    const n = p().days.length,
      week = +number
    const result = weekReview(schedule(), week, n)
    const display = (s) =>
      s
        ? s.reps + ' reps' + (s.kg == null ? '' : s.kg ? ' × ' + s.kg + ' kg' : ' · BW')
        : 'Unlogged'
    const sections = result.workouts
      .map((w) => {
        let last
        const body = w.rows
          .map((row) => {
            const heading =
              last !== row.id || row.num === 1 ? '<h4>' + esc(ex[row.id][0]) + '</h4>' : ''
            last = row.id
            return (
              heading +
              '<div class="targetLine"><span>' +
              row.num +
              '</span><span>' +
              display(row.planned) +
              '</span><b class="' +
              (row.hit ? 'reached' : '') +
              '">' +
              display(row.actual) +
              (row.hit ? ic('check') : '') +
              '</b></div>'
            )
          })
          .join('')
        return (
          '<section>' +
          b('summary:' + w.id, esc(w.title) + ic('next'), 'link wide') +
          body +
          '</section>'
        )
      })
      .join('')
    pop(
      'Week ' + (week + 1) + ' · Set review',
      '<div class="targetReview"><p>' +
        result.met +
        ' of ' +
        result.total +
        ' logged sets reached the planned reps and weight.' +
        (result.unlogged
          ? ' ' +
            result.unlogged +
            (result.unlogged === 1 ? ' planned set has no entry.' : ' planned sets have no entry.')
          : '') +
        '</p><div class="targetLine"><span>Set</span><span>Target</span><span>Logged</span></div>' +
        sections +
        '<small>Finished program sessions only. Each target comes from the plan used in that workout. BW means bodyweight.</small></div>',
    )
  }
  function board() {
    const plan = p()
    if (!plan) return settings()
    const q = schedule(),
      n = plan.days.length,
      weeks = plan.weeks ?? 4,
      current = Math.min(weeks - 1, Math.floor(q.done / n))
    const week = Math.min(weeks - 1, selectedWeek ?? current)
    const next = upNext()
    const spotlight = q.finished
      ? '<h2>' +
        weeks +
        ' weeks complete</h2><p>Review your progress and choose your next program.</p>' +
        b('progress', 'See progress', 'primary')
      : q.draft
        ? '<h2>' +
          esc(q.draft.title) +
          '</h2><p>' +
          logs(q.draft).length +
          ' sets saved</p>' +
          b('resume:' + q.draft.id, ic('play') + 'Resume', 'primary')
        : tagged('Next up · ' + dateLabel(q.dates[q.done])) +
          '<h2>' +
          esc(next.title) +
          '</h2>' +
          info(next) +
          '<div class="actions">' +
          b('dayPlan', ic('play') + ' Review session', 'primary') +
          b('reschedule', ic('calendar') + ' Move day', 'ghost') +
          '</div>'
    const tools =
      q.finished || q.draft
        ? ''
        : '<div class="schTools">' +
          b('awayDates', ic('calendar') + ' Time away', 'ghost') +
          b('datesFile', 'Export calendar', 'ghost') +
          '</div>' +
          (q.released.length
            ? '<p class="shift">Some dates no longer fit. The sessions stay in order.</p>'
            : '')
    const cards = q.dates
      .map((d, i) => {
        if (Math.floor(i / n) !== week) return ''
        const saved = q.sessions[i],
          s = saved || build(plan, i, history(), ex, { date: d }),
          active = i === q.done
        return (
          '<div class="dateRow ' +
          (active ? 'chosen' : '') +
          '"><time>' +
          dateLabel(d) +
          '</time><div class="dateTitle"><strong>' +
          esc(s.title) +
          '</strong><small>' +
          (saved
            ? logs(saved).length + (logs(saved).length === 1 ? ' set logged' : ' sets logged')
            : (s.place ? s.place + ' · ' : '') +
              s.lines.length +
              ' exercises · ~' +
              s.minutes +
              ' min') +
          '</small></div>' +
          b(
            saved
              ? (saved.finished ? 'summary:' : 'resume:') + saved.id
              : active
                ? 'dayPlan'
                : 'later:' + i,
            saved
              ? saved.finished
                ? ic('check') + ' Done'
                : 'Resume'
              : active
                ? 'Review ' + ic('next')
                : 'Preview',
            'link',
          ) +
          '</div>'
        )
      })
      .join('')
    page(
      'program',
      '<div class="heading"><h1>My program</h1>' +
        b(
          'configure',
          q.finished ? 'New program' : 'Change program',
          'ghost',
          q.draft ? 'disabled' : '',
        ) +
        '</div><div class="programHero" style="background-image:linear-gradient(90deg,#0a1013 0%,#080a0dc9 42%,transparent),url(' +
        photo(next?.image ?? 0) +
        ')">' +
        spotlight +
        '</div>' +
        tools +
        (q.missed && !q.finished && !q.draft
          ? '<p class="shift">Your ' +
            dateLabel(q.due) +
            ' session moved to ' +
            dateLabel(q.dates[q.done]) +
            '. The rest of the program shifted with it.</p>'
          : '') +
        '<div class="plannerGrid schedule"><section class="box"><div class="weeks">' +
        Array.from({ length: weeks }, (_, i) => i)
          .map((v) =>
            b(
              'week:' + v,
              'Week ' + (v + 1),
              week === v ? 'activeWeek' : '',
              'aria-pressed="' + (week === v) + '"',
            ),
          )
          .join('') +
        '</div>' +
        reviewCard(weekReview(q, week, n), week, n) +
        cards +
        '</section><aside class="box">' +
        tagged(plan.goal + ' · ' + plan.level) +
        '<h2>' +
        q.done +
        ' / ' +
        q.length +
        ' sessions</h2>' +
        bar(q.done, q.length) +
        '<p>' +
        (plan.routine?.length
          ? plan.routine
              .map((x) => dates[x.day] + ' · ' + x.place + ' · ' + x.minutes + ' min')
              .join('<br>')
          : plan.days.map((i) => dates[i]).join(' · ') +
            '<br>' +
            plan.equipment +
            ' · ' +
            plan.minutes +
            ' minutes') +
        '</p><small>' +
        (week % 4 === 3 && (!plan.rotation?.length || !plan.rotation.every(Boolean))
          ? 'Automatic sessions have fewer sets this week. Chosen routines keep their targets.'
          : 'Completing a workout moves your program forward. Rest days stay open.') +
        '</small></aside></div>',
    )
  }
  function showDates(mode, slot, initial) {
    return scheduleView({
      plan: p(),
      history: all(),
      ex,
      pop,
      esc,
      dateLabel,
      save: put,
      mode,
      slot,
      initial,
    })
  }
  function reschedule(i) {
    return showDates('move', i == null ? undefined : Number(i))
  }
  function later(i) {
    const s = build(p(), +i, history(), ex, { date: schedule().dates[+i] })
    pop(
      esc(s.title),
      info(s) +
        (s.fixed
          ? '<p>Routine from your program</p>'
          : '<p>Upcoming session · targets can change as you train.</p>') +
        changesFor(s) +
        (!schedule().draft
          ? b('reschedule:' + i, ic('calendar') + ' Move this session', 'ghost wide')
          : '') +
        rowsFor(s),
    )
  }
  function dayPlan(changes = {}) {
    const q = schedule()
    if (!q) return settings()
    if (q.draft) return resume(q.draft.id)
    if (q.finished) return board()
    const plan = p(),
      when = q.dates[q.done]
    const incoming = typeof changes === 'object' ? changes : {}
    const room = trainingDay(plan, q.done, when)
    const minutes = incoming.minutes ?? room?.minutes ?? plan.minutes
    const label = room ? room.place + ' setup' : null
    const fixed = plan.rotation?.[q.done % plan.days.length]
    const toggle = (id, text) =>
      '<label class="ease"><input id="' +
      id +
      '" type="checkbox" ' +
      (incoming[id] ? 'checked' : '') +
      '>' +
      text +
      '</label>'
    page(
      'program',
      '<div class="heading">' +
        b('program', ic('back') + ' My program', 'link') +
        '<b>' +
        dateLabel(when) +
        '</b></div><div class="plannerGrid"><section class="box" id="todayMoves"></section><aside class="box setup">' +
        tagged('This session only') +
        '<h2>Adjust for today</h2>' +
        b('talkPlan', ic('mic') + ' Change by voice', 'ghost talk') +
        field(
          'Time available',
          'minutes',
          [...new Set([...times, minutes])].sort((a, b) => a - b),
          minutes,
          ' min',
        ) +
        field(
          'Equipment',
          'equipment',
          label ? [label, ...gear] : gear,
          incoming.equipment ?? label ?? plan.equipment,
        ) +
        (fixed
          ? '<div class="todayRules">' +
            toggle('swap', 'Use suggested equipment swaps') +
            toggle('fit', 'Fit sets to my time') +
            toggle('auto', 'Use automatic workout today') +
            '</div>'
          : '') +
        '<label class="ease"><input id="easy" type="checkbox" ' +
        (incoming.easy ? 'checked' : '') +
        '> Fewer sets today</label><p>Change rooms, shorten a session or ease back. Your usual schedule stays the same.</p>' +
        b('editDay', 'Edit sets & exercises', 'ghost wide', 'id="editDay"') +
        '</aside></div>',
    )
    const render = () => {
      try {
        planned = build(plan, q.done, history(), ex, {
          swap: $('swap')?.checked,
          fit: $('fit')?.checked,
          auto: $('auto')?.checked,
          easy: $('easy').checked,
          date: when,
          gear: gear.includes($('equipment').value) ? $('equipment').value : undefined,
          minutes: +$('minutes').value,
        })
        if (fixed) {
          $('swap').parentElement.hidden = !planned.canSwap
          $('fit').parentElement.hidden = !planned.overBudget && !$('fit').checked
        }
        $('todayMoves').innerHTML =
          tagged('Session ' + (q.done + 1) + ' of ' + q.length) +
          '<h1>' +
          esc(planned.title) +
          '</h1>' +
          info(planned) +
          changesFor(planned) +
          rowsFor(planned, true) +
          '<p>' +
          planned.rest +
          's default rest between sets.' +
          (when > today() ? ' Starting now brings this session forward.' : '') +
          '</p>' +
          (planned.blocked
            ? ''
            : b(
                'runDay',
                ic('play') + (when > today() ? ' Start early' : ' Start workout'),
                'primary wide',
              ))
        $('editDay').disabled = false
      } catch (e) {
        planned = null
        $('todayMoves').textContent = e.message
        $('editDay').disabled = true
      }
    }
    document.querySelector('.setup').onchange = render
    render()
  }
  const actions = {
    talkPlan: () =>
      pop(
        'Change this session',
        '<p>Tell me your time, equipment or preference for fewer sets. The draft changes only after you review it.</p><label>Speak or type<textarea id="said" maxlength="160" placeholder="Twenty minutes today, no equipment and fewer sets."></textarea></label><small>Audio or text goes to Sarvam. Recording stops and sends after 15 seconds. Leave health details out.</small><div class="actions">' +
          b('record:said', ic('mic') + ' Record', 'ghost', 'id="record"') +
          b('adjust', 'Preview changes', 'primary', 'id="send"') +
          '</div>',
      ),
    adjust: async () => {
      const target = $('said'),
        text = target.value.trim()
      if (!text) throw Error('Describe your change.')
      const current = {
        minutes: +$('minutes').value,
        equipment: $('equipment').value,
        auto: $('auto')?.checked,
        fit: $('fit')?.checked,
        swap: $('swap')?.checked,
        easy: $('easy').checked,
      }
      const changes = await api('training/adjust', { text })
      if (!target.isConnected || target.value.trim() !== text) return
      const altered = { ...current, ...changes }
      if (changes.minutes != null) altered.fit = true
      if (changes.equipment != null) altered.swap = true
      const q = schedule()
      const updated = build(p(), q.done, history(), ex, {
        minutes: altered.minutes,
        date: q.dates[q.done],
        gear: gear.includes(altered.equipment) ? altered.equipment : undefined,
        easy: altered.easy,
        auto: altered.auto,
        swap: altered.swap,
        fit: altered.fit,
      })
      config = altered
      pop(
        'Review changes',
        '<blockquote>' +
          esc(text) +
          '</blockquote><p>' +
          altered.minutes +
          ' min · ' +
          altered.equipment +
          ' · ' +
          (updated.short ? 'Shortened to fit' : updated.easy ? 'Fewer sets' : 'Usual sets') +
          '</p>' +
          changesFor(updated) +
          rowsFor(updated) +
          '<div class="actions">' +
          b('close', 'Cancel', 'ghost') +
          b('acceptAdjust', 'Use this draft', 'primary') +
          '</div>',
      )
    },
    acceptAdjust: () => dayPlan(config),
    program: () => {
      selectedWeek = null
      board()
    },
    weekResults,
    configure: settings,
    enrol: () => put(config),
    week: (i) => {
      selectedWeek = +i
      board()
    },
    dayPlan,
    later,
    reschedule,
    runDay: () => start(planned),
    editDay: () => editPlan(planned),
    awayDates: (d) => showDates('away', undefined, d),
    datesFile: () => showDates('export'),
  }
  let mode = 'All',
    muscle = 'All',
    searchText = '',
    filmed = 'all'
  // A selection is private to the current tab. Only the workout editor can persist it.
  let matches = null
  const picks = []
  const resetShelf = () => {
    picks.length = 0
  }
  function paintPicks() {
    if (!$('selectionBar')) return
    for (const button of document.querySelectorAll('.pickMove')) {
      const id = button.dataset.do.split(':')[1]
      const pos = picks.indexOf(id)
      button.setAttribute('aria-pressed', String(pos >= 0))
      button.setAttribute('aria-label', (pos >= 0 ? 'Remove ' : 'Select ') + ex[id][0])
      button.innerHTML = pos >= 0 ? String(pos + 1) : ic('plus')
    }
    const n = picks.length
    $('selectionBar').hidden = !n
    $('selectionBar').innerHTML = n
      ? '<span><b>' +
        n +
        (n === 1 ? ' exercise' : ' exercises') +
        '</b><small>In selection order</small></span>' +
        b('pickOrder', 'Arrange', 'ghost') +
        b('planPicks', 'Review', 'primary')
      : ''
    const toggle = $('togglePick')
    if (toggle) {
      const included = picks.includes(toggle.dataset.do.split(':')[1])
      toggle.textContent = included ? 'Remove from workout' : 'Add to workout'
      toggle.setAttribute('aria-pressed', String(included))
    }
  }
  function arrange(focus) {
    pop(
      'Exercise order',
      '<div class="shelfOrder">' +
        picks
          .map((k, i) => {
            const label = esc(ex[k][0])
            return (
              '<div><span><small>' +
              String(i + 1).padStart(2, '0') +
              '</small> ' +
              label +
              '</span>' +
              b(
                'earlierMove:' + k,
                ic('back'),
                'icon liftEarlier',
                'aria-label="Move ' + label + ' earlier" ' + (i ? '' : 'disabled'),
              ) +
              b(
                'laterMove:' + k,
                ic('next'),
                'icon liftLater',
                'aria-label="Move ' + label + ' later" ' + (i < picks.length - 1 ? '' : 'disabled'),
              ) +
              b('dropMove:' + k, ic('x'), 'icon', 'aria-label="Remove ' + label + '"') +
              '</div>'
            )
          })
          .join('') +
        '</div><div class="actions">' +
        b('close', 'Keep browsing', 'ghost') +
        b('planPicks', 'Review workout', 'primary') +
        '</div>',
    )
    if (focus) document.querySelector('[data-do="' + focus + '"]')?.focus()
  }
  function changeOrder(id, by) {
    const i = picks.indexOf(id)
    if (i < 0) return
    if (!by) picks.splice(i, 1)
    else if (i + by >= 0 && i + by < picks.length)
      [picks[i], picks[i + by]] = [picks[i + by], picks[i]]
    paintPicks()
    if (!picks.length) close()
    else arrange((by < 0 ? 'earlierMove:' : by > 0 ? 'laterMove:' : 'dropMove:') + id)
  }
  Object.assign(actions, {
    describeMove: () => {
      const filters = [
        muscle,
        mode,
        filmed === 'model' ? '3D' : filmed === 'video' ? 'Video' : 'All',
      ].filter((k) => k !== 'All')
      pop(
        'Describe a movement',
        '<p>What do you remember about the exercise? Tell us how you move or what you’re holding.</p><label>' +
          esc(coachName()) +
          ' · speak or type<textarea maxlength="160" id="said" placeholder="I sit in a chair and straighten one knee at a time.">' +
          esc(searchText.slice(0, 160)) +
          '</textarea></label>' +
          (filters.length ? '<p>Searching within ' + esc(filters.join(' · ')) + '</p>' : '') +
          '<small>Sarvam receives your audio when you stop or after 15 seconds. Edit the transcript before sending it with the exercise list. Leave out personal and medical details.</small><div class="actions">' +
          b('record:said', ic('mic') + ' Record', 'ghost', 'id="record"') +
          b('identify', 'Find matches', 'primary', 'id="send"') +
          '</div>',
      )
    },
    identify: async () => {
      const field = $('said'),
        text = field.value.trim()
      if (!text) throw Error('Describe an exercise to find a match.')
      const { ids } = await api('training/identify', {
        text,
        muscle,
        gear: mode,
        media: filmed,
        lang: lang(),
      })
      if (!field.isConnected) return
      if (field.value.trim() !== text)
        throw Error('The description changed. Search again to use the new text.')
      matches = ids
      searchText = ''
      close()
      movements()
      $('matchInfo').focus()
    },
    clearMatches: () => {
      matches = null
      movements()
      $('lookup').focus()
    },
    chooseForWorkout: (id) => {
      const i = picks.indexOf(id)
      if (i >= 0) picks.splice(i, 1)
      else {
        if (picks.length >= 20) throw Error('Choose up to 20 exercises in this workout.')
        picks.push(id)
      }
      paintPicks()
    },
    pickOrder: () => arrange(),
    earlierMove: (id) => changeOrder(id, -1),
    laterMove: (id) => changeOrder(id, 1),
    dropMove: (id) => changeOrder(id, 0),
    planPicks: () => {
      if (!picks.length) return
      editPlan({
        id: 'custom',
        fromShelf: true,
        title: 'My workout',
        rest: 60,
        lines: picks.map((k) => [k, 2, 8]),
      })
    },
  })
  function changePersonal(id) {
    personalDialog({
      row: id ? personal(id) : null,
      initial: id ? '' : searchText,
      done: (item) => {
        if (item.archived && picks.includes(item.id)) picks.splice(picks.indexOf(item.id), 1)
        matches = null
        muscle = mode = 'All'
        searchText = ''
        filmed = item.archived ? 'archived' : 'mine'
        movements()
        notice(item.archived ? 'Exercise archived' : 'Exercise saved')
      },
    })
  }
  function movements() {
    const selected = (list, a, label) =>
      ['All', ...new Set(list)]
        .map(
          (k) =>
            '<option value="' +
            esc(k) +
            '" ' +
            (a === k ? 'selected' : '') +
            '>' +
            (k === 'All' ? label : esc(k)) +
            '</option>',
        )
        .join('')
    page(
      'moves',
      '<div class="heading"><h1>Exercises</h1>' +
        '<div class="myLiftTop">' +
        b('describeMove', ic('mic') + ' Describe a move', 'link', 'id="describeMove"') +
        b('newLift', ic('plus') + ' New exercise', 'ghost') +
        '</div>' +
        '</div><div class="searchTools"><input aria-label="Search exercises" id="lookup" type="search" value="' +
        esc(searchText) +
        '" placeholder="Search exercises or muscles"><select aria-label="Muscle group" id="group">' +
        selected(
          Object.values(ex)
            .map((x) => x[1])
            .sort(),
          muscle,
          'All muscles',
        ) +
        '</select><select aria-label="Filter equipment" id="kit">' +
        selected(
          Object.values(ex)
            .map((x) => x[2])
            .sort(),
          mode,
          'All equipment',
        ) +
        '</select><select id="filmed" aria-label="Guide type">' +
        [
          ['all', 'All guides'],
          ['video', 'Video only'],
          ['model', '3D only'],
          ['mine', 'My exercises'],
          ['archived', 'Archived'],
        ]
          .map(
            ([k, label]) =>
              '<option value="' +
              k +
              '" ' +
              (filmed === k ? 'selected' : '') +
              '>' +
              label +
              '</option>',
          )
          .join('') +
        '</select></div><div class="movePills" id="movePills" aria-label="Quick exercise filters">' +
        [
          ['all', 'All guides'],
          ['model', '3D interactive (23)'],
          ['video', 'Video demos (42)'],
          ['gear:Bodyweight', 'No equipment'],
          ['gear:Chair', 'Chair & gentle'],
        ]
          .map(
            ([k, label]) =>
              '<button type="button" class="movePill" data-mp="' + k + '">' + label + '</button>',
          )
          .join('') +
        '</div><div id="matchInfo" tabindex="-1" hidden><b>Possible matches</b>' +
        b('clearMatches', 'Clear results', 'link') +
        '</div><p id="matches" role="status"></p><div id="movementCards"></div><aside id="selectionBar" aria-live="polite" hidden></aside>',
    )
    const cleanSearch = (s) =>
      String(s || '')
        .toLowerCase()
        .replace(/[-_./]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    const compactSearch = (s) => cleanSearch(s).replace(/\s+/g, '')
    const searchAliases = {
      db: 'dumbbell',
      bb: 'barbell',
      rdl: 'romanian deadlift',
      ohp: 'overhead press',
      pushup: 'push up',
      pushups: 'push up',
      pullup: 'pull up',
      pullups: 'pull up',
      chinup: 'pull up',
      bi: 'biceps',
      tri: 'triceps',
      abs: 'core',
      quads: 'legs',
      hamstrings: 'legs',
    }
    const matchesQuery = (id, m, rawQuery, exactLift) => {
      const q = cleanSearch(rawQuery)
      if (!q) return true
      const qCompact = compactSearch(rawQuery)
      const expanded = q
        .split(' ')
        .map((w) => searchAliases[w] || w)
        .join(' ')
      const hay = cleanSearch(m.slice(0, 3).join(' ') + ' ' + id)
      const hayCompact = compactSearch(m.slice(0, 3).join(' ') + ' ' + id)
      return (
        hay.includes(q) ||
        hay.includes(expanded) ||
        hayCompact.includes(qCompact) ||
        (exactLift ? id === exactLift : scriptMatch(id, rawQuery))
      )
    }
    function draw() {
      searchText = $('lookup').value
      const exactLift = aliasId(searchText)
      mode = $('kit').value
      muscle = $('group').value
      filmed = $('filmed').value
      $('describeMove').hidden = ['mine', 'archived'].includes(filmed) || mode === 'Other load'
      $('matchInfo').hidden = !matches
      const hits = (
        filmed === 'archived'
          ? state()
              .personal.filter((m) => m.archived)
              .map((m) => [m.id, ex[m.id]])
          : Object.entries(ex)
      )
        .filter(
          ([id, m]) =>
            (!matches || matches.includes(id)) &&
            (filmed === 'all' ||
              (filmed === 'mine' || filmed === 'archived'
                ? m.personal
                : filmed === 'video'
                  ? m[4]
                  : !m[4] && !m.personal)) &&
            (mode === 'All' || mode === m[2]) &&
            (muscle === 'All' || muscle === m[1]) &&
            matchesQuery(id, m, searchText, exactLift),
        )
        .sort((a, b) =>
          matches ? matches.indexOf(a[0]) - matches.indexOf(b[0]) : a[1][0].localeCompare(b[1][0]),
        )
      const mine = hits.filter(([id]) => personal(id)).length
      $('matches').textContent =
        filmed === 'mine' || filmed === 'archived'
          ? hits.length +
            (filmed === 'mine' ? ' personal' : ' archived') +
            (hits.length === 1 ? ' exercise' : ' exercises')
          : hits.length === 1
            ? mine
              ? '1 personal exercise'
              : hits[0][1][4]
                ? '1 exercise · Video guide'
                : '1 exercise · Interactive 3D'
            : hits.length +
              (hits.length === 1 ? ' exercise' : ' exercises') +
              ' · ' +
              (filmed === 'all'
                ? hits.filter(([, m]) => m[4]).length +
                  ' video · ' +
                  hits.filter(([, m]) => !m[4] && !m.personal).length +
                  ' interactive 3D' +
                  (mine ? ' · ' + mine + ' personal' : '')
                : filmed === 'model'
                  ? 'Interactive 3D'
                  : 'Video guides')
      $('movementCards').innerHTML =
        hits
          .map(
            ([id, m], idx) =>
              '<div class="moveChoice">' +
              b(
                'guide:' + id,
                (m[4]
                  ? '<div class="cover"><img loading="eager" decoding="async" src="/demos/' +
                    id +
                    '.jpg" alt=""><span>' +
                    ic('play') +
                    '</span></div>'
                  : '<div class="cover"><img class="stillArt" loading="eager" decoding="async" src="' +
                    still(id) +
                    '" alt=""><span class="cubeTag">' +
                    (m.personal ? 'Mine' : '3D') +
                    '</span></div>') +
                  '<div><small>' +
                  esc(m[1]) +
                  ' · ' +
                  esc(m[2]) +
                  '</small><h3>' +
                  esc(m[0]) +
                  '</h3>' +
                  (liftLabel(id, lang())
                    ? '<span class="localLift" lang="' +
                      lang() +
                      '">' +
                      esc(liftLabel(id, lang())) +
                      '</span>'
                    : '') +
                  '</div>',
                'moveCard',
              ) +
              (personal(id)?.archived ? '' : b('chooseForWorkout:' + id, ic('plus'), 'pickMove')) +
              '</div>',
          )
          .join('') || '<p>Try another exercise name or remove a filter.</p>'
      for (const pill of document.querySelectorAll('#movePills .movePill')) {
        const k = pill.dataset.mp
        const active = k.startsWith('gear:')
          ? mode === k.slice(5) && filmed === 'all'
          : filmed === k && mode === 'All'
        pill.classList.toggle('current', active)
        pill.setAttribute('aria-pressed', String(active))
      }
      paintPicks()
    }
    const refine = () => {
      matches = null
      draw()
    }
    $('movePills').onclick = (e) => {
      const btn = e.target.closest('[data-mp]')
      if (!btn) return
      const k = btn.dataset.mp
      if (k.startsWith('gear:')) {
        $('filmed').value = 'all'
        $('kit').value = k.slice(5)
      } else {
        $('filmed').value = k
        $('kit').value = 'All'
      }
      refine()
    }
    $('lookup').addEventListener('coachlanguage', draw)
    $('lookup').oninput = refine
    for (const id of ['kit', 'group', 'filmed']) $(id).onchange = refine
    draw()
  }
  function guide(id) {
    const m = ex[id],
      clip = m[4],
      last = history()
        .flatMap((w) =>
          w.exercises
            .filter((e) => e.id === id && e.logs.length)
            .map((e) => ({ date: fmt(w.updated * 1000), logs: e.logs })),
        )
        .slice(0, 3)
    const media = clip
      ? '<video id="demo" controls muted playsinline loop preload="metadata" poster="/demos/' +
        id +
        '.jpg" src="/demos/' +
        id +
        '.mp4"></video><div class="between playback"><label>Speed<select id="speed">' +
        [0.5, 0.75, 1]
          .map(
            (n) =>
              '<option value="' + n + '" ' + (n === 1 ? 'selected' : '') + '>' + n + '×</option>',
          )
          .join('') +
        '</select></label><a target="_blank" rel="noopener" href="/credits.html#' +
        id +
        '">Video credits ' +
        ic('up') +
        '</a></div>'
      : personal(id)
        ? personalMedia(personal(id))
        : modelHTML(id)
    pop(
      m[0],
      '<div data-guide-move="' +
        esc(id) +
        '">' +
        (liftLabel(id, lang())
          ? '<span class="secondName" lang="' + esc(lang()) + '">' + esc(liftLabel(id, lang())) + '</span>'
          : '') +
        media +
        (id === 'bench' ? '<small>Video shows a guided bar variation.</small>' : '') +
        tagged(esc(m[1]) + ' · ' + esc(m.personal ? equipmentList(personal(id)) : m[2])) +
        '<p>' +
        esc(m[3]) +
        '</p><p id="sayText" role="status"></p>' +
        '<div class="actions guideActions">' +
        (m.personal
          ? b('editLift:' + id, 'Edit exercise', 'ghost')
          : b('guideAudio:' + id, ic('bars') + ' Hear cue', 'ghost')) +
        ($('movementCards') && !personal(id)?.archived
          ? b('chooseForWorkout:' + id, 'Add to workout', 'primary', 'id="togglePick"')
          : '') +
        '</div>' +
        (last.length
          ? '<h3 class="section">Recent sets</h3>' +
            last
              .map(
                (x) =>
                  '<p>' +
                  x.date +
                  ' · ' +
                  x.logs.map((s) => (s.kg ? s.kg + ' kg × ' : '') + s.reps + ' reps').join(' · ') +
                  '</p>',
              )
              .join('')
          : '') +
        '</div>',
    )
    paintPicks()
    if (!clip && !m.personal) {
      const model = mountModel(document.querySelector('dialog .movement'), id, { auto: true })
      attachModel(model.dispose)
    }
    if (clip) {
      $('speed').onchange = (e) => ($('demo').playbackRate = +e.target.value)
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        $('demo')
          .play()
          .catch(() => {})
    }
  }
  function plates() {
    const rack = readRack()
    const value = Number($('kg')?.value)
    pop(
      'Load the bar',
      b('mixedBar', 'Weigh a loaded bar · kg and lb', 'ghost wide') +
      '<p>Use the weight of the bar plus all plates. Enter how many matching pairs are available.</p><div class="prefsGrid"><label>Target · kg<input id="targetLoad" value="' +
        (value || '') +
        '" step="0.01" min="0" max="1500" type="number"></label>' +
        field('Bar weight', 'barWeight', bars, rack?.bar ?? 20, ' kg') +
        '</div><div class="stock">' +
        discs
          .map(
            (x, i) =>
              '<label>' +
              x +
              ' kg<input value="' +
              (rack?.counts[i] ?? 0) +
              '" type="number" min="0" max="10" data-mass="' +
              x +
              '"></label>',
          )
          .join('') +
        '</div><button id="saveStock" class="ghost wide">Save equipment on this browser</button><small id="stockStatus" role="status"></small><div id="plateAnswer" role="status"></div>' +
        b('applyPlate', 'Use this total', 'primary wide', 'id="useWeight" disabled'),
    )
    function render() {
      const inventory = Array.from(document.querySelectorAll('[data-mass]'), (x) => [
        +x.dataset.mass,
        x.valueAsNumber,
      ])
      const result =
        $('targetLoad').checkValidity() &&
        inventory.every(([, n]) => Number.isInteger(n) && n >= 0 && n <= 10) &&
        loadBar(+$('targetLoad').value, +$('barWeight').value, inventory)
      $('plateAnswer').innerHTML = result
        ? '<div class="rack">' +
          result.each
            .map((n) => '<i class="disc" style="height:' + (35 + 2.2 * n) + 'px">' + n + '</i>')
            .join('') +
          '</div><p><b>' +
          result.total +
          ' kg</b>' +
          (result.exact ? '' : ' · closest available below target') +
          '<br>Each side · ' +
          (result.each.join(' + ') || 'Bare bar') +
          '</p>'
        : '<p>Enter a target at least as heavy as the bar and 0 to 10 pairs of each plate.</p>'
      $('useWeight').disabled = !result
      $('useWeight').dataset.total = result?.total ?? ''
    }
    $('saveStock').onclick = () => {
      try {
        storeRack(
          rackOf(
            +$('barWeight').value,
            Array.from(document.querySelectorAll('[data-mass]'), (x) => x.valueAsNumber),
          ),
        )
        $('stockStatus').textContent = 'Saved for Plates and Warm-up.'
      } catch (e) {
        $('stockStatus').textContent = e.message
      }
    }
    $('modal').addEventListener('input', render, { signal: onClose() })
    $('barWeight').onchange = render
    render()
  }
  function onClose() {
    const ac = new AbortController()
    $('modal').addEventListener('close', () => ac.abort(), { once: true })
    return ac.signal
  }
  function recordBadges(w, repeated = '') {
    const records = personalBests(w, history())
    if (!records.length && !repeated) return ''
    return (
      '<section class="bests">' +
      tagged('Personal bests') +
      records
        .map(
          (r) =>
            '<p><b>' +
            esc(ex[r.id][0]) +
            '</b> · ' +
            (r.unit === 'kg' ? 'Heaviest set' : 'Most reps') +
            '<br>' +
            r.before +
            ' → <b>' +
            r.now +
            ' ' +
            r.unit +
            '</b></p>',
        )
        .join('') +
      repeated +
      '</section>'
    )
  }
  function analytics() {
    const now = today(), from=plus(now,-27)
    const recent = history().filter((w) => {
      const d=iso(w.updated*1000)
      return d>=from && d<=now
    })
    const timed=state().timed_sessions.filter(w=>w.activity.day>=from && w.activity.day<=now)
    const calendar = dayMap(recent,null,timed)
    const daily=activeDates(calendar,now)
    const muscles = {}
    for (const w of recent) {
      for (const e of w.exercises)
        if (e.logs.length) {
          const group = ex[e.id][1]
          muscles[group] = (muscles[group] || 0) + e.logs.length
        }
    }
    const counts = Object.entries(muscles).sort((a, b) => b[1] - a[1]),
      total = counts.reduce((a, [, n]) => a + n, 0)
    const days = Array.from({ length: 28 }, (_, i) => plus(today(), i - 27))
    const cells = days
      .map((d) =>
        b(
          'calendar:' + d,
          local(d).getDate(),
          daily.has(d) ? 'trained '+daily.get(d).kind : '',
          'aria-label="' +
            dateLabel(d) +
            ' · ' +
            (daily.has(d) ? daily.get(d).lifts + ' strength, ' + daily.get(d).timed + ' timed' : 'no sessions') +
            '"',
        ),
      )
      .join('')
    const labels = days
      .slice(0, 7)
      .map((d) => '<small>' + dates[(local(d).getDay() + 6) % 7] + '</small>')
      .join('')
    return (
      '<div class="plannerGrid insights"><section class="box">' +
      tagged('Last 28 days') +
      '<h2>' +
      daily.size +
      (daily.size===1 ? ' active day' : ' active days') + '</h2><div class="heat">' +
      labels +
      cells +
      '</div>' +
      (timed.length ? '<small class="ryHint">Green for strength · Blue for timed · A dot for both</small>' : '') +
      '</section><section class="box">' +
      (timed.length && !counts.length
      ? tagged('Last 28 days') + timedTotals(trainingTotals(calendar,days))
      : tagged(total + ' logged sets') +
      '<div class="between"><h2>Muscle groups</h2>' +
      b('weekTrends', 'Weekly trends', 'link') +
      '</div>' +
      counts
        .map(([m, n]) =>
          b(
            'weekTrends:' + m,
            m + bar(n, counts[0][1]) + '<b>' + n + '</b>' + ic('next'),
            'muscleRow',
            'aria-label="' + esc(m) + ' · ' + n + ' sets · Weekly trends"',
          ),
        )
        .join('') +
      (counts.length ? '' : '<p>Train to see your recent distribution.</p>')) +
      '</section></div>'
    )
  }
  async function backup() {
    const device = deviceMode() || !navigator.onLine
    const profile = state().profile
    const source = device ? state() : await api('training')
    if (profile !== source.profile || profile !== state().profile)
      throw Error('Profile changed. Reload before exporting.')
    const doc = trainingBackup(source, device ? 'device' : 'training')
    const blob = new Blob([JSON.stringify(doc)], { type: 'application/json' })
    if (blob.size > 128_000_000) notice('Large backup. Keep the file safe. Browser restore supports 128 MB.')
    else if (device) notice('Device snapshot with local edits. Sync for a complete server copy.')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = (device ? 'GullyFit-device-' : 'GullyFit-private-') + today() + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 3000)
  }
  function restore() {
    pop(
      'Restore training',
      '<p>Restore your own GullyFit backup into an empty training profile. This includes timed sessions, private notes and any body measurements. Restoring uploads this file to your GullyFit server. Device backups contain the last synced data and local edits only.</p><input id="copy" type="file" accept=".json,application/json" aria-label="Training backup"><p id="reviewCopy"></p>' +
        b('confirmCopy', lang() === 'en-IN' ? 'Restore workouts' : t(lang(), 'confirm') + ' · ' + t(lang(), 'restore'), 'primary wide', 'disabled id="restoreNow"'),
    )
    const input = $('copy')
    input.onchange = async () => {
      const file = input.files[0]
      $('restoreNow').disabled = true
      if (!file) return
      try {
        if (file.size > 128_000_000) throw Error()
        const data = JSON.parse(await file.text())
        if (!input.isConnected || input.files[0] !== file) return
        if (data.format !== 'GullyFit-1' || !Array.isArray(data.workouts)) throw Error()
        $('reviewCopy').textContent =
          data.workouts.length +
          ' training records' +
          (data.scope === 'device' ? ' · device snapshot' : '') +
          (data.nutrition_logs?.length ? ' · ' + data.nutrition_logs.length + ' meals' : '') +
          (data.nutrition_profile ? ' · nutrition preferences' : '') +
          (data.biometrics?.length ? ' · ' + data.biometrics.length + ' biometric days' : '') +
          (data.resolution ? ' · commitment' : '') +
          (data.goals?.length ? ' · ' + data.goals.length + ' lift goals' : '') +
          (data.timed_sessions?.length
            ? ' · ' + data.timed_sessions.length + ' timed sessions'
            : '') +
          (data.measurements?.length
            ? ' · ' + data.measurements.length + ' measurement dates'
            : '') +
          (data.weekly ? ' · weekly targets' : '') +
          (data.personal?.length ? ' · ' + data.personal.length + ' personal exercises' : '') +
          (data.setups?.items?.length ? ' · ' + data.setups.items.length + ' saved setups' : '') +
          (data.program ? ' and a program.' : '.')
        $('restoreNow').disabled = false
      } catch {
        if (input.isConnected) $('reviewCopy').textContent = 'Choose a valid backup under 128 MB.'
      }
    }
  }
  Object.assign(actions, {
    weekTrends: (group) => openTrends({ group, ex, b, pop, esc, ic, workouts: history() }),
    moves: movements,
    newLift: () => changePersonal(),
    editLift: changePersonal,
    guide,
    guideAudio: (id) => playCue(id, $('sayText')),
    plates,
    backup,
    restore,
    confirmCopy: async () => {
      const data = JSON.parse(await $('copy').files[0].text())
      await api('training/restore', data)
      location.reload()
    },
    mixedBar: () => mixedBar(pop, close),
    applyPlate: () => {
      const n = $('useWeight').dataset.total
      close()
      $('kg').value = n
      $('kg').dispatchEvent(new Event('input'))
    },
  })
  return {
    actions,
    upNext,
    schedule,
    analytics,
    recordBadges,
    thumb,
    resetShelf,
    planned: (slot) => build(p(), slot, history(), ex, { date: schedule().dates[slot] }),
  }
}
