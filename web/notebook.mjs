import { suffix } from './set-types.mjs'
import { canonical, liftAliases } from './lift-languages.mjs'

// Only group identical notes on the same exercise. Search each occurrence
// independently so that a date, a setup and a load must belong together.
const normalize = (text) =>
  canonical(text.normalize('NFKC'))
    // The nine supported Indic digit ranges all start at offset 0x66 in their Unicode blocks.
    .replace(/[०-९০-৯੦-੯૦-૯୦-୯௦-௯౦-౯೦-೯൦-൯]/gu, (c) => String((c.charCodeAt(0) - 0x66) % 128))
    .replace(/(\d),(\d)/g, '$1.$2')
const formatDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const dateLabel = (s) => formatDate.format(s * 1000)
export function notebook(history, ex, lift = null) {
  const entries = [],
    labels = new Map()
  for (const w of history) {
    if (!w.finished || w.template) continue
    let date
    const title = w.title,
      time = w.updated
    const add = (text, id, sets, slot) => {
      const note = text?.trim()
      if (!note) return
      date ??= dateLabel(w.updated)
      if (!labels.has(id))
        labels.set(id, normalize([id ? (ex[id]?.[0] ?? id) : 'Session', ...liftAliases(id)].join(' ')))
      const fields = normalize(
        [
          note,
          title,
          date,
          ...sets.map((s) =>
            s.kg ? s.kg + ' kg ' + s.reps + ' reps' : 'bodyweight ' + s.reps + ' reps',
          ),
        ].join(' '),
      )
      entries.push({
        note,
        id,
        sets,
        slot,
        date,
        title,
        time,
        workout: w.id,
        fields,
        aliases: labels.get(id),
      })
    }
    if (!lift) add(w.note, null, [], null)
    w.exercises.forEach((x, i) => {
      if ((!lift || lift === x.id) && x.logs.length) add(x.memo, x.id, x.logs, i)
    })
  }
  return entries.sort((a, b) => b.time - a.time)
}
export function findNotes(entries, query = '', scope = '') {
  const loads = []
  const terms = normalize(query)
    .replace(/(?:^|\s)(\d+(?:\.\d+)?)\s*kg(?=$|\s)/g, (_, kg) => {
      loads.push(+kg)
      return ' '
    })
    .split(' ')
    .filter(Boolean)
  const hits = new Map()
  for (const row of entries) {
    if (scope && (row.id ?? 'session') !== scope) continue
    if (!loads.every((kg) => row.sets.some((s) => s.kg === kg))) continue
    if (!terms.every((s) => row.fields.includes(s) || row.aliases.includes(s))) continue
    const key = JSON.stringify([row.id, row.note])
    if (!hits.has(key)) hits.set(key, [])
    hits.get(key).push(row)
  }
  return [...hits.values()]
}

export function notebookView({ history, ex, lift, memo = '', locked, esc, pop, ic, b, openWorkout }) {
  const live = !!lift,
    entries = notebook(history, ex, lift)
  const moves = [...new Set(entries.map((r) => r.id).filter(Boolean))].sort((a, b) =>
    ex[a][0].localeCompare(ex[b][0]),
  )
  const name = (id) => (id ? esc(ex[id][0]) : 'Session')
  const $ = (id) => document.getElementById(id)
  pop(
    live ? 'Exercise notes' : 'Training notes',
    `<div id="nb">
 ${
   live
     ? `<div class="nbLift"><strong>${name(lift)}</strong><small id="ssRest"></small></div>
 ${
   locked
     ? `<p>${esc(locked)}</p>${memo ? `<p>${esc(memo)}</p>` : ''}`
     : `<div class="nbEdit">
 <label for="nbInput">This workout</label>
 <textarea id="nbInput" maxlength="240" rows="2" placeholder="Seat height, grip, rack position…" dir="auto" autocomplete="off">${esc(memo)}</textarea>
 <div class="nbActions"><small id="nbSize"></small><button type="button" class="link" id="nbUndo" hidden>Undo</button>${b('saveLiftNote', 'Save note', 'primary', 'disabled id="nbSave"')}</div></div>`
 }`
     : ''
 }
 ${
   entries.length
     ? `<div class="nbFind">
 ${!live ? `<select id="nbScope" aria-label="Filter by exercise"><option value="">All notes</option><option value="session">Session notes</option>${moves.map((id) => `<option value="${esc(id)}">${name(id)}</option>`).join('')}</select>` : ''}
 <input type="search" placeholder="Search notes or kg" id="nbQuery" aria-label="Search notes" autocomplete="off" maxlength="120">
 </div>
 <div class="nbCaption" role="status"></div><div id="nbRows"></div>`
     : `<p>${live ? 'Notes from completed sets of this exercise will appear here.' : 'Save an exercise note during a workout or a session note when you finish. Find them here after saving the workout.'}</p>`
 }
 </div>`,
  )
  const input = $('nbInput'),
    save = $('nbSave'),
    undo = $('nbUndo')
  const update = () => {
    $('nbSize').textContent = input.value.length + ' / 240'
    save.textContent = input.value.trim() || !memo.trim() ? 'Save note' : 'Remove note'
    save.disabled = input.value.trim() === memo.trim() || input.value.length > 240
  }
  let before = null
  if (input) {
    input.oninput = update
    undo.onclick = () => {
      if (before === null) return
      input.value = before
      undo.hidden = true
      before = null
      update()
      input.focus()
    }
    update()
  }
  if (!entries.length) return
  const list = $('nbRows'),
    q = $('nbQuery'),
    scope = $('nbScope')
  const evidence = (r) => `<div class="nbEvidence">
 <div class="nbMeta"><time>${r.date}</time><span>${live ? '' : esc(r.title)}${r.slot != null ? (live ? 'Exercise ' : ' · Exercise ') + (r.slot + 1) : ''}</span></div>
 ${r.sets.length ? `<div class="nbSets">${r.sets.map((s, i) => `<span><small>${i + 1}</small>${s.kg ? s.kg + ' kg × ' + s.reps : s.reps + ' reps'}${suffix(s)}${s.rir != null ? `<em>${s.rir === 5 ? '5+' : s.rir} RIR</em>` : ''}</span>`).join('')}</div>` : ''}
 ${!live ? `<button type="button" class="link" data-open-note="${esc(r.workout)}">View workout ${ic('next')}</button>` : ''}</div>`
  let groups = []
  function batch(start) {
    const chunk = groups.slice(start, start + 10)
    list.insertAdjacentHTML(
      'beforeend',
      chunk
        .map(
          ([r, ...more], i) => `<article class="nbCard"><header>
   <b>${live ? esc(r.title) : name(r.id)}</b>
   ${input ? `<button type="button" class="link" data-use-note="${start + i}">Use note ${ic('up')}</button>` : ''}</header>
   <p dir="auto">${esc(r.note)}</p>${evidence(r)}
   ${more.length ? `<details data-older="${start + i}"><summary>${more.length} earlier ${more.length === 1 ? 'entry' : 'entries'}</summary></details>` : ''}
   </article>`,
        )
        .join(''),
    )
    if (start + 10 < groups.length)
      list.insertAdjacentHTML(
        'beforeend',
        `<button type="button" class="ghost wide" data-more="${start + 10}">More notes</button>`,
      )
  }
  function render() {
    groups = findNotes(entries, q.value, scope?.value)
    list.replaceChildren()
    $('nb').querySelector('.nbCaption').textContent = groups.length
      ? (live ? 'Past notes' : 'Notes') + ' · ' + groups.length
      : 'No matching notes'
    batch(0)
  }
  list.addEventListener(
    'toggle',
    (e) => {
      const d = e.target
      if (d.open && d.hasAttribute('data-older') && !d.querySelector('.nbEvidence')) {
        d.insertAdjacentHTML('beforeend', groups[+d.dataset.older].slice(1, 11).map(evidence).join(''))
        if (groups[+d.dataset.older].length > 11)
          d.insertAdjacentHTML(
            'beforeend',
            '<button type="button" class="link" data-earlier>Earlier entries</button>',
          )
      }
    },
    true,
  )
  list.onclick = (e) => {
    const btn = e.target.closest('button')
    if (!btn) return
    const data = btn.dataset
    if ('more' in data) {
      btn.remove()
      batch(+data.more)
    }
    if ('earlier' in data) {
      const d = btn.closest('details'),
        n = d.querySelectorAll('.nbEvidence').length + 1,
        all = groups[+d.dataset.older]
      btn.insertAdjacentHTML(
        'beforebegin',
        all
          .slice(n, n + 10)
          .map(evidence)
          .join(''),
      )
      if (n + 10 >= all.length) btn.remove()
    }
    if ('openNote' in data) openWorkout?.(data.openNote)
    if (input && 'useNote' in data) {
      const next = groups[+data.useNote][0].note
      if (input.value !== next) {
        before = input.value
        input.value = next
        undo.hidden = false
        update()
      }
      input.focus({ preventScroll: true })
      input.scrollIntoView({ block: 'center' })
    }
  }
  q.oninput = render
  if (scope) scope.onchange = render
  render()
}
