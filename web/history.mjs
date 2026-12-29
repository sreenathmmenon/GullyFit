import { suffix } from './set-types.mjs'
import { movementForm } from './personal.mjs'
// Compare the same external load and movement. No estimated strength scores.
export function benchmarks(sessions) {
  const byKg = new Map()
  for (const { time, sets } of sessions) {
    const grouped = new Map()
    for (const { kg, reps } of sets) {
      if (!grouped.has(kg)) grouped.set(kg, [])
      grouped.get(kg).push(reps)
    }
    for (const [kg, reps] of grouped) {
      if (!byKg.has(kg)) byKg.set(kg, [])
      byKg.get(kg).push({ time, reps, top: Math.max(...reps) })
    }
  }
  return [...byKg]
    .map(([kg, items]) => {
      items.sort((a, b) => b.time - a.time)
      const [last, previous] = items
      const best = items.reduce((a, b) => (a.top >= b.top ? a : b))
      const delta = previous ? last.top - previous.top : null
      return { kg, items, last, best, delta }
    })
    .sort((a, b) => b.last.time - a.last.time || b.kg - a.kg)
}
const load = (kg) => (kg ? kg + ' kg' : 'Bodyweight')
const date = (stamp) =>
  new Date(stamp * 1000).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
export function renderLoads(root, sessions, initialKg) {
  const all = benchmarks(sessions)
  if (!all.length) return
  root.innerHTML =
    '<div class="between"><h3>At the same weight</h3><select aria-label="Compare load"></select></div><small>Best set in each session at this exact external load</small><div class="loadTrend" aria-live="polite"></div>'
  const select = root.querySelector('select')
  all.forEach(({ kg, items }, i) =>
    select.add(
      new Option(
        load(kg) + ' · ' + items.length + (items.length === 1 ? ' session' : ' sessions'),
        i,
      ),
    ),
  )
  if (initialKg != null) {
    const match = all.findIndex(g => g.kg === initialKg)
    if (match >= 0) select.selectedIndex = match
    else root.querySelector('h3').textContent = 'Other weights'
  }
  const compare = () => {
    const { items, last, best, delta } = all[+select.value]
    const trend = root.querySelector('.loadTrend')
    const change =
      delta === null
        ? 'First entry'
        : delta === 0
          ? 'Same as last time'
          : (delta > 0 ? '+' : '') +
            delta +
            (Math.abs(delta) === 1 ? ' rep' : ' reps') +
            ' vs previous'
    trend.innerHTML =
      '<div class="between"><span><strong>' +
      last.top +
      ' reps</strong> ' +
      change +
      '</span><small>Best · ' +
      best.top +
      ' reps</small></div><div class="loadRows"></div>'
    const list = trend.querySelector('.loadRows')
    let first = 0
    function more() {
      trend.querySelector('button')?.remove()
      for (const entry of items.slice(first, first + 6)) {
        const row = document.createElement('div')
        row.innerHTML =
          '<span>' +
          date(entry.time) +
          '</span><div><i style="width:' +
          (100 * entry.top) / best.top +
          '%"></i></div><b>' +
          entry.top +
          '</b><small>All sets · ' +
          entry.reps.join(' / ') +
          ' reps</small>'
        list.append(row)
      }
      first += 6
      if (items.length > first) {
        const b = document.createElement('button')
        b.textContent = 'Earlier sessions'
        b.className = 'link'
        b.onclick = more
        trend.append(b)
      }
    }
    more()
  }
  select.onchange = compare
  compare()
}

export async function importHistory({ pop, api, esc, ex, refresh, notice, savePersonal }) {
  pop(
    'Bring your training history',
    `<div id="carry">
 <p>Choose a Hevy, Strong or GullyFit workout CSV. This Mac reads it locally. No history goes to Sarvam.</p>
 <label>Workout CSV · UTF-8 up to 1.8 MB<input id="carryFile" type="file" accept=".csv,text/csv"></label>
 <label>Time zone for dates without an offset<select id="carryZone"></select></label>
 <label class="warmImport"><input id="importWarm" type="checkbox">Include Hevy and Strong warm-ups separately</label>
 <button class="primary wide" id="readFile">Read file</button>
 <div id="mappings"></div><div id="importPreview"></div>
 <p role="status" id="carryStatus"></p>
 <div id="importBatches"></div></div>`,
  )
  const wrap = document.getElementById('carry')
  const el = (id) => wrap.querySelector('#' + id)
  const zone = el('carryZone'),
    file = el('carryFile'),
    mapping = el('mappings'),
    preview = el('importPreview'),
    message = el('carryStatus'),
    batches = el('importBatches')
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  for (const tz of new Set([local, 'UTC', ...(Intl.supportedValuesOf?.('timeZone') || [])]))
    zone.add(new Option(tz, tz))
  const dateTime = (t) =>
    new Date(t * 1000).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  let text = '',
    busy = false
  const inform = (msg) => {
    message.textContent = msg
    message.scrollIntoView({ block: 'nearest' })
  }
  const action = async (task) => {
    if (busy) return
    busy = true
    const fields = Array.from(wrap.querySelectorAll('button,select,input')).filter(
      (x) => !x.disabled,
    )
    fields.forEach((f) => (f.disabled = true))
    message.textContent = 'Checking on this Mac…'
    try {
      await task()
    } catch (e) {
      if (wrap.isConnected) inform(e.message || 'Unable to read this file.')
    } finally {
      fields.forEach((f) => (f.disabled = false))
      busy = false
      if (message.textContent === 'Checking on this Mac…') message.textContent = ''
    }
  }
  const reset = () => {
    text = ''
    mapping.replaceChildren()
    preview.replaceChildren()
    message.textContent = ''
    el('readFile').hidden = false
  }
  file.onchange = zone.onchange = el('importWarm').onchange = reset
  const finish = async (result) => {
    await refresh(wrap.isConnected)
    notice(result)
  }
  const batchList = async () => {
    const data = await api('training/imports')
    if (!data.length) return
    batches.innerHTML =
      '<h3>Previous imports</h3><small>Undo removes only the workouts from that import. Newer sessions stay in your log.</small>'
    for (const batch of data) {
      const box = document.createElement('details')
      const noun = batch.count === 1 ? 'session' : 'sessions'
      box.innerHTML =
        '<summary>' +
        batch.source +
        ' · ' +
        dateTime(batch.added) +
        ' · ' +
        batch.count +
        ' ' +
        noun +
        '</summary><p>Remove ' +
        batch.count +
        ' imported ' +
        noun +
        '? To bring them back you’ll need the original file.</p><button class="ghost">Undo import of ' +
        batch.count +
        ' ' +
        noun +
        '</button>'
      box.querySelector('button').onclick = () =>
        action(async () => {
          const result = await api('training/undo-import', {
            batch: batch.batch,
            count: batch.count,
          })
          await finish('Removed ' + result.count + ' imported ' + noun)
        })
      batches.append(box)
    }
  }
  const skipped = (data) =>
    Object.entries(data.excluded)
      .map(([k, n]) => '<small>' + esc(k) + ' · ' + n + ' excluded</small>')
      .join('')
  const showPreview = (data, body) => {
    if (!data.ready) throw Error('Check all matches and weight units.')
    const n = data.preview.length
    const rows = data.preview.flatMap((w) => w.exercises.flatMap((x) => x.sets))
    const reps = rows.reduce((a, s) => a + s[1], 0)
    const total = rows.reduce((a, s) => a + s[0] * s[1], 0)
    preview.innerHTML =
      '<h3>Review your history</h3><p>' +
      n +
      (n === 1 ? ' new session · ' : ' new sessions · ') +
      rows.length +
      (rows.length === 1 ? ' set · ' : ' sets · ') +
      reps +
      ' reps</p><p>' +
      Number(total.toFixed(2)).toLocaleString() +
      ' kg × reps</p>' +
      skipped(data)
    if (data.duplicates.length)
      preview.innerHTML +=
        '<details><summary>' +
        data.duplicates.length +
        ' already in your log</summary>' +
        data.duplicates
          .map((x) => '<p>' + dateTime(x.end) + ' · ' + esc(x.title) + '</p>')
          .join('') +
        '</details>'
    if (!n) {
      preview.insertAdjacentHTML('beforeend', '<p>No new workouts to add.</p>')
      preview.scrollIntoView({ block: 'nearest' })
      return
    }
    const review = document.createElement('div')
    review.className = 'importRows'
    for (const [i, w] of data.preview.entries()) {
      const row = document.createElement('details')
      row.open = i === 0
      row.innerHTML =
        '<summary>' +
        esc(w.title) +
        ' · ' +
        dateTime(w.end) +
        '</summary>' +
        w.exercises
          .map(
            (x) =>
              '<p><b>' +
              esc(ex[x.id][0]) +
              '</b><br>' +
              (x.warmups?.length
                ? '<small>Warm-up · ' +
                  x.warmups.map(([kg, r]) => load(kg) + ' × ' + r).join(' · ') +
                  '</small><br>'
                : '') +
              x.sets
                .map(([kg, r], i) => load(kg) + ' × ' + r + suffix({ kind: x.kinds?.[i] }))
                .join(' · ') +
              '</p>',
          )
          .join('')
      review.append(row)
    }
    preview.append(review)
    preview.insertAdjacentHTML(
      'beforeend',
      '<small>Times above use this device’s zone. Matching titles and finish times are skipped. Imported sets count toward progress and personal records.</small>',
    )
    const accept = document.createElement('button')
    accept.textContent = 'Import ' + n + (n === 1 ? ' workout' : ' workouts')
    accept.className = 'primary wide'
    accept.onclick = () =>
      action(async () => {
        const saved = await api('training/history', { ...body, receipt: data.receipt })
        await finish('Imported ' + saved.count + (saved.count === 1 ? ' workout' : ' workouts'))
      })
    preview.append(accept)
    preview.scrollIntoView({ block: 'start' })
  }
  const showMap = (data) => {
    el('readFile').hidden = true
    const units = data.unit
      ? '<p>' +
        data.format +
        ' · ' +
        (data.unit === 'kg' ? 'Kilograms' : 'Pounds converted to kg') +
        '</p>'
      : '<label>Weight unit in the file<select id="weightUnit"><option value="">Choose units</option><option value="kg">Kilograms</option><option value="lb">Pounds</option></select></label>'
    mapping.innerHTML =
      '<h3>Match exercises</h3>' +
      units +
      '<small>Review each match. Assisted movements and rows without reps stay out. GullyFit warm-ups are restored separately. Only work sets count toward progress and records.</small>' +
      skipped(data)
    const moves = Object.entries(ex).sort((a, b) => a[1][0].localeCompare(b[1][0]))
    const controls = data.names.map(({ name, target, count }) => {
      const box = document.createElement('div')
      box.className = 'matchMove'
      box.innerHTML =
        '<label>' +
        esc(name) +
        ' · ' +
        count +
        (count === 1 ? ' set' : ' sets') +
        '<select></select></label><label>How was the dumbbell weight recorded?<select><option value="">Choose how to count</option><option value="total">Total load or one dumbbell used</option><option value="each">Per hand with two dumbbells · double</option></select></label>'
      const [select, pair] = box.querySelectorAll('select')
      select.add(new Option('Choose exercise', ''))
      select.add(new Option('Skip these sets', 'skip'))
      for (const [id, m] of moves) select.add(new Option(m[0] + ' · ' + m[2], id))
      select.value = target
      const reveal = () => {
        pair.parentElement.hidden = !(
          data.format !== 'GullyFit' && ex[select.value]?.[2] === 'Dumbbells'
        )
      }
      select.onchange = () => {
        pair.value = ''
        reveal()
      }
      reveal()
      if (savePersonal) {
        const add = document.createElement('button')
        add.type = 'button'
        add.className = 'link myImport'
        add.textContent = '+ New exercise'
        add.onclick = () => {
          const root = document.createElement('div')
          root.className = 'myImportForm'
          preview.replaceChildren()
          message.textContent = ''
          for (const el of mapping.querySelectorAll('.myImportForm')) el.remove()
          box.after(root)
          const cancel = () => {
            root.remove()
            select.focus()
          }
          movementForm(root, {
            ex,
            esc,
            initial: name,
            save: savePersonal,
            cancel,
            done: (row) => {
              for (const control of controls)
                control.select.add(new Option(row.name + ' · ' + ex[row.id][2], row.id))
              select.value = row.id
              select.dispatchEvent(new Event('change', { bubbles: true }))
              cancel()
            },
          })
          root.scrollIntoView({ block: 'start' })
        }
        box.append(add)
      }
      mapping.append(box)
      return { select, pair, name }
    })
    mapping.onchange = () => {
      message.textContent = ''
      preview.replaceChildren()
    }
    const next = document.createElement('button')
    next.className = 'primary wide'
    next.textContent = 'Preview workouts'
    next.onclick = () =>
      action(async () => {
        if (mapping.querySelector('.myImportForm'))
          throw Error('Save or cancel the new exercise before previewing.')
        const units = el('weightUnit')?.value || data.unit
        if (!units) throw Error('Select kilograms or pounds.')
        const matches = Object.create(null),
          double = Object.create(null)
        for (const { name, select, pair } of controls) {
          if (!select.value) throw Error('Choose a match or skip ' + name + '.')
          matches[name] = select.value
          if (!pair.parentElement.hidden) {
            if (!pair.value) throw Error('Choose how weight was recorded for ' + name + '.')
            double[name] = pair.value === 'each'
          }
        }
        const body = {
          text,
          zone: zone.value,
          units,
          matches,
          double,
          include_warmups: el('importWarm').checked,
        }
        const result = await api('training/history', body)
        if (wrap.isConnected) showPreview(result, body)
      })
    mapping.append(next)
    mapping.scrollIntoView({ block: 'start' })
  }
  el('readFile').onclick = () =>
    action(async () => {
      const f = file.files[0]
      if (!f || !f.size || f.size > 1800000) throw Error('Choose a workout CSV up to 1.8 MB.')
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer())
      } catch {
        throw Error('Save this file as UTF-8 and try again.')
      }
      if (!wrap.isConnected) return
      const data = await api('training/history', {
        text,
        zone: zone.value,
        inspect_only: true,
        include_warmups: el('importWarm').checked,
      })
      if (wrap.isConnected) showMap(data)
    })
  await action(batchList)
}
