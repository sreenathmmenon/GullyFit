import { movements, liftLabel, scriptMatch, canonical, units } from './lift-languages.mjs'
import { numerals } from './recap-grammar.mjs'
import { still } from './kinetics/player.mjs'

// Keep exact UTF-16 offsets into the original transcript. Only full word
// ranges may be replaced. Numbers, units and sentence boundaries are locked.
const measures = new Set(
  [
    ...Object.values(units),
    'किलोग्राम',
    'केजी',
    'কিলো',
    'kilograms',
    'kilogram',
    'kilos',
    'kilo',
    'kg',
    'kgs',
    'pounds',
    'lbs',
    'lb',
    'కిలోలతో',
    'ಕೆಜಿಯೊಂದಿಗೆ',
    'கிலோவில்',
    'కిలోలు',
    'ಕಿಲೋ',
    'କେଜି',
    'ਕਿਲੋ',
  ].map(canonical),
)
export function ranges(text) {
  const pieces = []
  const lexical = /[\p{L}\p{M}\p{N}\u200c\u200d’']+(?:[-‐‑][\p{L}\p{M}\p{N}]+)*|[^\s]/gu
  for (const m of text.matchAll(lexical)) {
    const word = m[0]
    const locked =
      !/\p{L}/u.test(word) ||
      /\p{N}/u.test(word) ||
      word.split(/[-‐‑]/).some((w) => /\d/.test(numerals(w)) || measures.has(canonical(w)))
    pieces.push({ word, start: m.index, end: m.index + word.length, locked })
  }
  return pieces
}
export function changeWords(text, first, last, name) {
  const parts = ranges(text)
  if (
    !Number.isInteger(first) ||
    !Number.isInteger(last) ||
    first < 0 ||
    last >= parts.length ||
    last < first ||
    last - first >= 6
  )
    return null
  const words = parts.slice(first, last + 1)
  if (words.some((w) => w.locked) || !name || /\p{N}/u.test(name)) return null
  const a = words[0].start,
    b = words.at(-1).end
  if (/[\r\n]/.test(text.slice(a, b))) return null
  const value = text.slice(0, a) + name + text.slice(b)
  return value.length > 650
    ? null
    : { value, old: text.slice(a, b), name, start: a, end: a + name.length }
}
export function recapTools({ root, lang, language, ex, input, submit, esc, ic, read, update }) {
  const get = (k) => root.querySelector('#' + k)
  const tools = get('jrTools')
  const pane = get('jrRepair')
  let undo = null
  const names = Object.keys(ex).filter((id) => !ex[id].personal)
  const order = [
    ...movements.filter((id) => names.includes(id)),
    ...names.filter((id) => !movements.includes(id)),
  ]
  const nameFor = (id) =>
    liftLabel(id, lang) ||
    (ex[id][2] === 'Dumbbells' && !/dumbbell/i.test(ex[id][0]) ? 'Dumbbell ' : '') + ex[id][0]
  const thumb = (id) => (ex[id][4] ? '/demos/' + id + '.jpg' : still(id))
  const button = (id, label, cl = 'link') =>
    `<button type="button" id="${id}" class="${cl}">${label}</button>`
  function blocked() {
    return !root.isConnected || submit.disabled || get('record')?.disabled
  }
  function reset() {
    pane.hidden = true
    pane.innerHTML = ''
    root.classList.remove('jrRepairing')
  }
  function apply(value) {
    reset()
    input.value = value
    update()
    input.focus({ preventScroll: true })
    input.scrollIntoView({ block: 'nearest' })
  }
  function show() {
    if (blocked()) return
    const original = input.value
    const words = ranges(original)
    const replace = !!original.trim()
    let a = -1,
      z = -1,
      replacement
    const heading = replace ? 'Correct an exercise' : 'Exercise names'
    pane.innerHTML = `<div class="jrTop"><h3>${heading}</h3>${button('jrReturn', ic('back') + ' Back')}</div>
   ${
     replace
       ? `<small>Tap a word, then the last word of the name. Numbers stay in place.</small>
   <div class="jrWords" lang="${esc(lang)}">${words.map(({ word, locked }, i) => (locked ? `<span>${esc(word)}</span>` : `<button data-word="${i}" aria-pressed="false">${esc(word)}</button>`)).join('')}</div>
   <div id="jrOld" role="status">Choose the words to replace.</div>`
       : `<small>Choose a name to insert. Add the total kg and your reps.</small>`
   }
   <input type="search" id="jrFind" placeholder="Search exercises" aria-label="Search exercise names">
   <div id="jrList"></div><div id="jrChange" role="status"></div>
   <small>On device · No text is sent while you edit.</small>`
    root.classList.add('jrRepairing')
    pane.hidden = false
    const dlg = root.closest('dialog')
    dlg.scrollTop = 0
    get('jrReturn').onclick = () => {
      reset()
      get('jrFix').focus()
    }
    function refresh() {
      replacement = null
      get('jrChange').innerHTML = ''
      const filter = canonical(get('jrFind').value)
      const hits = order.filter(
        (id) => canonical(ex[id].slice(0, 3).join(' ')).includes(filter) || scriptMatch(id, filter),
      )
      get('jrList').innerHTML =
        hits
          .map(
            (id) =>
              `<button data-lift="${esc(id)}" ${replace && a < 0 ? 'disabled' : ''}><img loading="lazy" alt="" src="${thumb(id)}"><span><b lang="${esc(lang)}">${esc(nameFor(id))}</b><small>${esc([ex[id][0] !== nameFor(id) ? ex[id][0] : '', ex[id][2]].filter(Boolean).join(' · '))}</small></span>${ic('next')}</button>`,
          )
          .join('') || '<small>No match. Try the English name.</small>'
      for (const btn of pane.querySelectorAll('[data-lift]'))
        btn.onclick = () => {
          if (blocked() || input.value !== original) return
          const name = nameFor(btn.dataset.lift)
          if (!replace) {
            apply(name + ' ')
            return
          }
          replacement = changeWords(original, a, z, name)
          const result = get('jrChange')
          if (!replacement) {
            result.textContent = 'Choose a shorter name or edit the text directly.'
            return
          }
          const parsed = read(replacement.value)
          const count = parsed?.reduce((n, m) => n + m.sets.length, 0)
          result.innerHTML = `<div class="jrPair"><del>${esc(replacement.old)}</del> ${ic('next')} <b>${esc(name)}</b></div>
       <small>${count ? count + ' ' + (count === 1 ? 'set' : 'sets') + ' ready for review' : 'Other words may still need editing.'}</small>
       ${button('jrApply', 'Replace name', 'primary wide')}`
          get('jrApply').onclick = () => {
            if (!replacement || blocked() || input.value !== original) return
            undo = { before: original, after: replacement.value }
            apply(replacement.value)
          }
          result.scrollIntoView({ block: 'nearest' })
        }
    }
    for (const btn of pane.querySelectorAll('[data-word]'))
      btn.onclick = () => {
        const i = +btn.dataset.word
        let left = i,
          right = i
        if (a === z && a >= 0 && i !== a) {
          left = Math.min(a, i)
          right = Math.max(a, i)
        }
        const range = changeWords(original, left, right, 'X')
        if (!range) {
          a = i
          z = i
        } else {
          a = left
          z = right
        }
        for (const w of pane.querySelectorAll('[data-word]'))
          w.setAttribute('aria-pressed', String(+w.dataset.word >= a && +w.dataset.word <= z))
        get('jrOld').textContent = 'Replace “' + original.slice(words[a].start, words[z].end) + '”'
        refresh()
      }
    get('jrFind').oninput = refresh
    refresh()
    get('jrReturn').focus({ preventScroll: true })
  }
  return (parsed) => {
    if (input.value !== undo?.after) undo = null
    reset()
    tools.innerHTML =
      button(
        'jrFix',
        ic(input.value.trim() ? 'pencil' : 'stack') +
          (input.value.trim() ? 'Correct exercise name' : 'Exercise names'),
      ) + (undo ? button('jrUndo', ic('reset') + ' Undo') : '')
    get('jrFix').onclick = show
    if (undo)
      get('jrUndo').onclick = () => {
        if (blocked() || input.value !== undo.after) return
        const value = undo.before
        undo = null
        apply(value)
      }
    const state = get('jrLocal')
    if (parsed) {
      const sets = parsed.flatMap((x) => x.sets)
      state.innerHTML = `<span>${ic('check')} On device</span><b>${sets.length} ${sets.length === 1 ? 'set' : 'sets'} · ${sets.reduce((n, s) => n + s.reps, 0)} reps</b>`
    } else if (input.value.trim())
      state.innerHTML = `<small>Check the name, total kg and reps. No sets have been saved.</small>`
    else
      state.innerHTML = `<small>${esc(language)} · Use digits or single number words. Include your combined weight in ${esc(units[lang] || 'kg')}.</small>`
  }
}
