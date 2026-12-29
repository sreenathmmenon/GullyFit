import { suffix } from './set-types.mjs'
// Only the open device dialog gets these details. Never include notes, raw
// measurement values or training profile identifiers in a status badge.
function tag(name, text) {
  const el = document.createElement(name)
  if (text !== undefined) el.textContent = text
  return el
}
const setCount = (w) => w.exercises.reduce((sum, row) => sum + (row.logs?.length ?? 0), 0)
const plural = (n, name) => n + ' ' + name + (n === 1 ? '' : 's')
function summary(w) {
  const status = w.template ? 'Routine' : w.finished ? 'Finished' : 'In progress'
  return (
    status +
    ' · ' +
    (w.template ? plural(w.exercises.length, 'exercise') : plural(setCount(w), 'set'))
  )
}
function line(set) {
  if (!set) return '—'
  return (
    (set.kg ? set.kg + ' kg × ' + set.reps : plural(set.reps, 'rep')) +
    (set.rir == null ? '' : ' · ' + set.rir + ' RIR') +
    suffix(set)
  )
}
export function totals(d) {
  const done = d.workouts.filter((w) => w.finished && !w.template).length
  const open = d.workouts.filter((w) => !w.finished && !w.template).length
  const dates = d.measurements?.length || 0
  return [
    done || !open ? plural(done, 'workout') : null,
    open ? (done ? open + ' open' : plural(open, 'open workout')) : null,
    d.timed_sessions?.length ? plural(d.timed_sessions.length, 'timed session') : null,
    dates ? plural(dates, 'measurement date') : null,
  ]
    .filter(Boolean)
    .join(' · ')
}
export function showPending(container, d, exercise) {
  const old = container.querySelector('details')
  const tasks = d.queue
  if (!tasks.length) {
    container.replaceChildren()
    return
  }
  const list = tag('details')
  list.open = !!old?.open
  list.append(tag('summary', 'Waiting for the Mac · ' + plural(tasks.length, 'change')))
  const lookup = new Map(d.workouts.map((w) => [w.id, w]))
  for (const [index, task] of tasks.entries()) {
    const w = lookup.get(task.id),
      item = tag('section')
    if (task.timed) {
      const record = task.timed.activity
      item.append(
        tag('strong', record ? 'Timed · ' + record.day : 'Timed session'),
        tag(
          'span',
          record ? record.name + ' · ' + plural(record.rounds.length, 'round') : 'Remove entry',
        ),
      )
    } else if (task.measurement) {
      item.append(
        tag('strong', 'Measurements · ' + task.measurement.day),
        tag('span', Object.keys(task.measurement.values).length ? 'Update' : 'Remove entry'),
      )
    } else if (w) {
      const version = index === 0 ? d.flight?.workout?.version : null
      item.append(
        tag('strong', w.title),
        tag(
          'span',
          summary(w) + (version != null && version < w.version ? ' · Newer edits on device' : ''),
        ),
      )
      for (const row of w.exercises) {
        if (!row.logs?.length) continue
        item.append(
          tag('b', exercise(row.id)?.[0] || 'Exercise'),
          tag('div', row.logs.map(line).join(' / ')),
        )
      }
    } else item.append(tag('strong', 'Workout update'))
    list.append(item)
  }
  const focused = old?.querySelector('summary') === document.activeElement
  container.replaceChildren(list)
  if (focused) list.firstChild.focus({ preventScroll: true })
}
// Match each occurrence of a lift, even when the exercise list was reordered.
// Rows describe logged sets. Other edits may also prevent a safe merge.
export function compareSets(left, right) {
  const unused = right.exercises.slice()
  const groups = []
  function pair(a, b) {
    const first = a?.logs ?? [],
      second = b?.logs ?? []
    const sets = Array.from({ length: Math.max(first.length, second.length) }, (_, i) => {
      const one = line(first[i]),
        two = line(second[i])
      return { one, two, changed: one !== two }
    })
    if (sets.length) groups.push({ id: a?.id ?? b.id, sets })
  }
  for (const row of left.exercises) {
    const index = unused.findIndex((r) => r.id === row.id)
    pair(row, index < 0 ? null : unused.splice(index, 1)[0])
  }
  for (const row of unused) pair(null, row)
  return groups
}
export function showConflict(box, local, server, exercise, canPick = false) {
  const title = tag('strong', local.title)
  box.replaceChildren(title)
  if (!server) {
    box.append(tag('span', 'This workout is missing from the Mac log.'))
    return
  }
  if (server.title !== local.title) box.append(tag('span', 'Mac title · ' + server.title))
  const groups = compareSets(local, server)
  const count = groups.flatMap((g) => g.sets).filter((s) => s.changed).length
  box.append(
    tag(
      'span',
      count
        ? plural(count, 'set') + (count === 1 ? ' differs' : ' differ')
        : 'No differences in logged reps, weight or RIR. Check other changes before replacing anything.',
    ),
  )
  if (canPick)
    box.append(
      tag('div', 'Choose the value to keep for each highlighted set. Only this workout changes.'),
    )
  let index = 0
  for (const { id, sets } of groups) {
    const table = tag('table')
    table.append(tag('caption', exercise(id)?.[0] || 'Exercise'))
    const head = table.createTHead().insertRow()
    for (const label of ['Set', 'This device', 'Mac']) head.append(tag('th', label))
    const body = table.createTBody()
    for (const [i, set] of sets.entries()) {
      const tr = body.insertRow()
      tr.classList.toggle('different', set.changed)
      const num = tag('th', i + 1)
      num.scope = 'row'
      if (set.changed) num.setAttribute('aria-label', 'Set ' + (i + 1) + ' differs')
      tr.append(num)
      for (const [side, value] of [
        ['device', set.one],
        ['mac', set.two],
      ]) {
        const td = tag('td', value)
        if (canPick && set.changed) {
          const label = tag('label'),
            radio = tag('input')
          radio.type = 'radio'
          radio.name = 'set-choice-' + index
          radio.value = side
          radio.setAttribute(
            'aria-label',
            table.caption.textContent +
              ' set ' +
              (i + 1) +
              ' ' +
              (side === 'mac' ? 'Mac' : 'This device') +
              ' ' +
              value,
          )
          label.append(radio, document.createTextNode(value))
          td.replaceChildren(label)
        }
        tr.append(td)
      }
      index++
    }
    box.append(table)
  }
  if (count && !canPick)
    box.append(
      tag(
        'small',
        'Compared by exercise and set order. A dash means there’s no set in that position.',
      ),
    )
}
