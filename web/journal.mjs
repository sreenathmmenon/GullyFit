import { recapTools } from './recap-tools.mjs'
import { aliasId, weightText, scriptMatch, liftLabel } from './lift-languages.mjs'
import { digits, readSpoken } from './spoken.mjs'
import { canPair, totalLoad } from './dumbbells.mjs'
import { still } from './kinetics/player.mjs'

// A line is one exercise. Each load is explicit, so "bench 10 x 8" cannot
// silently turn a set count into a weight. Anything unparsed blocks the draft.
export const aliases = {
  bench: ['bench', 'barbell bench press'],
  push: ['pushups', 'push ups', 'pushup'],
  pull: ['pullups', 'pull ups', 'pullup'],
  squat: ['air squat', 'air squats', 'bodyweight squats'],
  front: ['barbell squats', 'back squat', 'back squats'],
  dead: ['deadlifts'],
  dbench: ['db bench', 'db bench press'],
  bbrow: ['barbell rows'],
  curl: ['dumbbell curls', 'dumbbell curl', 'bicep curls', 'biceps curls'],
  press: ['dumbbell shoulder press'],
  ohp: ['ohp'],
  rdl: ['barbell rdl'],
  hinge: ['dumbbell rdl'],
  lat: ['lat pull down'],
  bridge: ['glute bridges'],
}
const normalize = (text) =>
  text
    .toLowerCase()
    .trim()
    .replace(/[-\s]+/g, ' ')
export function findNames(ex, prefix) {
  const query = normalize(prefix)
  const results = []
  for (const [id, m] of Object.entries(ex)) {
    const names = [m[0], ...(aliases[id] || [])].map(normalize)
    if (names.some((n) => n === query) || aliasId(query) === id) return [id]
    if (names.some((n) => n.includes(query)) || scriptMatch(id, query)) results.push(id)
  }
  return results
}
export function shorthand(text, ex, weighted) {
  const moves = []
  const original = text.split(/[;\n]/)
  const lines = digits(text).split(/[;\n]/)
  for (const [i, raw] of lines.entries()) {
    const quote = raw.trim()
    if (!quote) continue
    const fail = (message) => {
      throw Error('Line ' + (i + 1) + ' · ' + message)
    }
    if (moves.length === 20) fail('Use up to 20 exercises.')
    const explicit = original[i].trim().match(/^([^:]{2,70})\s*:\s*(.+)$/u)
    const head = explicit
      ? ['', explicit[1], digits(explicit[2])]
      : quote.match(/^([\p{L}][\p{L}\p{M}\u200c\u200d -]{0,68}[\p{L}\p{M}])(?:\s*:\s*|\s+)(\d.*)$/u)
    if (!head) fail('Use an exercise name followed by your sets.')
    const key = normalize(head[1])
    const exact = (s) => s.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ')
    const native = aliasId(head[1])
    const named = Object.keys(ex).find((id) => exact(ex[id][0]) === exact(head[1]))
    if (native && named && native !== named && !explicit)
      fail('Use a colon after the exact name of your personal exercise.')
    const id =
      named ??
      (native && Object.hasOwn(ex, native) ? native : null) ??
      Object.keys(ex).find(
        (id) =>
          !ex[id].personal && [ex[id][0], ...(aliases[id] || [])].some((n) => normalize(n) === key),
      )
    if (!id) fail('Check the exercise name. Choose a match from the list.')
    const sets = []
    for (const segment of weightText(head[2]).split('+')) {
      const group = segment
        .trim()
        .match(
          /^(?:(?:(2)\s*[x×]\s*)?(\d{1,4}(?:\.\d{1,2})?)\s*kg\s*[x×]\s*)?(\d{1,3}(?:\s*,\s*\d{1,3})*)$/i,
        )
      if (!group) fail('Enter total kg × reps, separated by commas. Use + to change weight.')
      if (group[1] && !canPair(id)) fail('Use a combined weight for this exercise.')
      const kg = group[1] ? totalLoad(group[2], 2) : Number(group[2] || 0)
      if (kg === null) fail('Check the weight of each dumbbell.')
      if (kg > 1500 || (!kg && weighted(id))) fail('Include total weight, e.g. 40kg x 10,8.')
      for (const rep of group[3].split(',')) {
        const reps = Number(rep)
        if (reps < 1 || reps > 500) fail('Enter 1 to 500 reps for each set.')
        if (sets.length >= 15) fail('Use up to 15 sets per exercise.')
        sets.push({ kg, reps })
      }
    }
    moves.push({ id, sets, quote: original[i].trim() })
  }
  if (!moves.length) throw Error('Add at least one exercise.')
  return moves
}

export const samples = {
  'en-IN': 'I did bench press at 40 kilos total for 10 reps, then 8. Then 12 push-ups.',
  'hi-IN': 'मैंने बेंच प्रेस में कुल 40 किलो के साथ पहले 10 और फिर 8 रेप किए। फिर 12 पुशअप किए।',
  'mr-IN': 'मी बेंच प्रेसमध्ये एकूण 40 किलो वजन घेऊन आधी 10 आणि नंतर 8 रेप केले. त्यानंतर 12 पुशअप केले.',
  'ta-IN': 'பெஞ்ச் பிரஸில் மொத்தம் 40 கிலோவில் முதலில் 10, அடுத்து 8 ரெப்ஸ் செய்தேன். பிறகு 12 புஷ் அப்ஸ் செய்தேன்.',
  'te-IN': 'బెంచ్ ప్రెస్ మొత్తం 40 కిలోలతో మొదట 10 రెప్స్, తర్వాత 8 రెప్స్ చేశాను. ఆ తర్వాత 12 పుష్ అప్స్ చేశాను.',
  'kn-IN': 'ಬೆಂಚ್ ಪ್ರೆಸ್‌ನಲ್ಲಿ ಒಟ್ಟು 40 ಕೆಜಿಯೊಂದಿಗೆ ಮೊದಲು 10 ರೆಪ್ಸ್, ನಂತರ 8 ರೆಪ್ಸ್ ಮಾಡಿದೆ. ಆಮೇಲೆ 12 ಪುಶ್ ಅಪ್ಸ್ ಮಾಡಿದೆ.',
  'bn-IN': 'বেঞ্চ প্রেসে মোট 40 কেজি নিয়ে প্রথমে 10 বার, তারপর 8 বার করেছি। তারপর 12টা পুশ আপ করেছি।',
  'gu-IN': 'બેન્ચ પ્રેસમાં કુલ 40 કિલો સાથે પહેલા 10 રેપ અને પછી 8 રેપ કર્યા. પછી 12 પુશ અપ કર્યા.',
  'pa-IN': 'ਮੈਂ ਬੈਂਚ ਪ੍ਰੈੱਸ ਵਿੱਚ ਕੁੱਲ 40 ਕਿੱਲੋ ਨਾਲ ਪਹਿਲਾਂ 10 ਤੇ ਫਿਰ 8 ਰੈਪ ਕੀਤੇ। ਫਿਰ 12 ਪੁਸ਼ ਅੱਪ ਕੀਤੇ।',
  'od-IN': 'ବେଞ୍ଚ ପ୍ରେସରେ ମୋଟ 40 କିଲୋ ସହିତ ପ୍ରଥମେ 10 ଥର ଓ ପରେ 8 ଥର କଲି। ତା’ପରେ 12ଟି ପୁସ୍ ଅପ୍ କଲି।',
  'ml-IN':
    'ബെഞ്ച് പ്രസ്സിൽ ആകെ 40 കിലോ വെച്ച് ആദ്യം 10 തവണയും പിന്നെ 8 തവണയും ചെയ്തു. അതിനുശേഷം 12 പുഷ് അപ്പുകൾ ചെയ്തു.',
}

export function journal({
  ex,
  weighted,
  esc,
  b,
  ic,
  pop,
  api,
  lang,
  language,
  history,
  date,
  open,
  initial = {},
}) {
  const spoken = initial.mode !== 'type'
  const label = spoken ? 'What did you finish?' : 'Enter your sets'
  const hint = spoken ? samples[lang] || samples['en-IN'] : 'Bench press 40kg x 10,8\nPush-ups 12'
  pop(
    'Log a workout',
    `<section id="journal">
 <div class="jrTabs"><button data-mode="voice" aria-pressed="${spoken}">${ic('mic')} Voice or text</button>
 <button data-mode="type" aria-pressed="${!spoken}">${ic('pencil')} Type sets</button></div>
 <div class="jrPrompt"><label for="jrText">${label}</label>
 <span>${spoken ? esc(language) : 'On device'}</span></div>
 <textarea id="jrText" rows="4" maxlength="${spoken ? 650 : 2000}" dir="auto" lang="${spoken ? esc(lang) : 'en'}" placeholder="${esc(hint)}"></textarea>
 ${
   spoken
     ? `<div class="jrVoice">${b('record:jrText', ic('mic') + ' Record', 'ghost', 'id="record"')}<small>15 sec · Audio goes to Sarvam on stop. Nearby voices may be included.</small></div>`
     : `<div id="jrNames" aria-label="Exercise suggestions"></div><p>One lift per line. List reps for each set. For a weight change, use <b>40kg × 10,8 + 45kg × 6</b>. For a pair, try <b>DB bench 2×12.5kg × 8</b>.</p>`
 }
 ${spoken ? '<div id="jrTools"></div><section id="jrRepair" hidden></section><div id="jrLocal"></div>' : ''}
 ${spoken ? '<small id="jrOffline" hidden>Offline · Type your recap here. Reconnect for Sarvam transcription and text matching.</small>' : ''}
 <div id="jrCapture"  hidden><div><span id="jrClock" role="timer"></span><button class="link" id="jrCancel">Discard recording</button></div><progress aria-label="Seconds recorded" max="15" value="0"></progress></div>
 <div id="jrOutput" aria-live="polite"></div>
 <button type="button" class="primary wide" id="send">${spoken ? 'Find my sets' : 'Check sets'} ${ic('next')}</button>
 <small class="jrInfo">${spoken ? 'Find my sets sends your text to Sarvam. Give total kg.' : 'Sets are parsed on this device.'} Check each set before saving to history.</small>
 <button class="link" id="jrManual">Enter sets manually</button></section>`,
  )
  const root = document.getElementById('journal'),
    get = (id) => root.querySelector('#' + id)
  const input = get('jrText'),
    submit = get('send'),
    output = get('jrOutput')
  input.value = initial.text || ''
  let pending = false
  const ctx = { ex, weighted, esc, b, ic, pop, api, lang, language, history, date, open }
  function error(msg) {
    output.textContent = msg
    output.className = 'jrIssue'
  }
  root.querySelectorAll('[data-mode]').forEach(
    (button) =>
      (button.onclick = () => {
        if (pending || button.getAttribute('aria-pressed') === 'true') return
        if (get('record') && (submit.disabled || get('record').disabled)) return
        const mode = button.dataset.mode
        const previous = { ...initial, [spoken ? 'voice' : 'type']: input.value }
        journal({ ...ctx, initial: { ...previous, mode, text: previous[mode] || '' } })
      }),
  )
  get('jrManual').onclick = () => {
    if (pending || submit.disabled || get('record')?.disabled) return
    const text = input.value
    const back = () => journal({ ...ctx, initial: { ...initial, text } })
    open([], '', back, text.trim())
  }
  function suggest() {
    if (spoken) return
    const part = input.value.slice(0, input.selectionStart).split(/[;\n]/).pop()
    const rest = input.value.slice(input.selectionStart).split(/[;\n]/)[0]
    const query = (part + rest).trim()
    const recent = [
      ...new Set(
        history
          .filter((w) => w.finished)
          .flatMap((w) => w.exercises.filter((e) => e.logs.length).map((e) => e.id)),
      ),
    ]
    const options = query
      ? findNames(ex, query)
      : recent.length
        ? recent.filter((id) => Object.prototype.propertyIsEnumerable.call(ex, id))
        : ['bench', 'dead', 'push', 'squat']
    const names = get('jrNames')
    names.innerHTML = options
      .slice(0, 6)
      .map(
        (id) =>
          '<button data-ex="' + id + '">' + esc(liftLabel(id, lang) || ex[id][0]) + '</button>',
      )
      .join('')
    names.querySelectorAll('button').forEach(
      (btn) =>
        (btn.onclick = () => {
          const start = input.selectionStart - part.length,
            end = input.selectionStart + rest.length
          if (input.value.slice(start, end) !== part + rest) return
          input.setRangeText(
            (liftLabel(btn.dataset.ex, lang) || ex[btn.dataset.ex][0]) +
              (ex[btn.dataset.ex].personal ? ': ' : ' '),
            start,
            end,
            'end',
          )
          input.focus()
          update()
        }),
    )
  }
  let remoteText = null
  function local(text) {
    if (!spoken) return shorthand(text, ex, weighted)
    const parsed = readSpoken(text, ex, weighted)
    if (parsed) return parsed
    if (!/[x×]/i.test(text)) return null
    try {
      const moves = shorthand(text, ex, weighted)
      return moves.length <= 8 && moves.reduce((n, m) => n + m.sets.length, 0) <= 30 ? moves : null
    } catch {
      return null
    }
  }
  const helper = spoken
    ? recapTools({ root, input, submit, ex, lang, language, ic, esc, read: local, update })
    : null
  function connection() {
    if (!spoken) return
    const offline = !navigator.onLine
    const recording = !get('jrCapture').hidden
    root.querySelector('.jrVoice').hidden = offline && !recording
    get('jrOffline').hidden = !offline || recording
    submit.hidden = offline && root.dataset.parsed !== 'true'
    root.querySelector('.jrInfo').hidden = submit.hidden
  }
  root.addEventListener('connectionchange', connection)
  function update() {
    root.dataset.parsed = 'false'
    connection()
    output.textContent = ''
    output.className = ''
    remoteText = null
    const info = root.querySelector('.jrInfo')
    if (spoken) {
      submit.innerHTML = 'Find my sets ' + ic('next')
      info.textContent =
        'Find my sets sends this text to Sarvam. Include total kg and review before saving.'
    }
    suggest()
    if (!input.value.trim()) {
      helper?.(null)
      return
    }
    try {
      const moves = local(input.value.trim())
      helper?.(moves)
      if (!moves) {
        remoteText = input.value.trim()
        return
      }
      if (spoken) {
        root.dataset.parsed = 'true'
        connection()
        const count = moves.reduce((n, m) => n + m.sets.length, 0)
        submit.innerHTML = 'Review ' + count + (count === 1 ? ' set ' : ' sets ') + ic('next')
        info.textContent = 'On device · No text is sent for review. Weights show the combined load.'
      }
      output.innerHTML = moves
        .map(
          ({ id, sets }) =>
            `<div class="jrLine"><img alt="" src="${ex[id][4] ? '/demos/' + id + '.jpg' : still(id)}"><div><b>${esc(ex[id][0])}</b>${liftLabel(id, lang) ? `<span lang="${esc(lang)}" class="localLift">${esc(liftLabel(id, lang))}</span>` : ''}<small>${sets.map((s) => s.reps + ' × ' + (s.kg ? s.kg + ' kg' : 'BW')).join(' · ')}</small></div></div>`,
        )
        .join('')
    } catch (e) {
      error(e.message)
    }
  }
  input.oninput = update
  input.onclick = suggest
  input.onkeyup = suggest
  update()
  submit.onclick = async () => {
    const text = input.value.trim()
    if (pending) return
    if (!text) {
      error('Enter your completed exercises and reps first.')
      input.focus()
      return
    }
    if (spoken && remoteText !== text && !local(text)) {
      update()
      return
    }
    pending = true
    const original = submit.innerHTML
    const controls = [...root.querySelectorAll('button,textarea')]
    controls.forEach((btn) => (btn.disabled = true))
    submit.textContent = 'Checking sets…'
    output.textContent = ''
    try {
      const found = local(text)
      if (!found && !navigator.onLine)
        throw Error('Reconnect for text matching or enter your sets manually.')
      const moves = found || (await api('training/journal', { text })).moves
      if (!root.isConnected) return
      if (!moves?.length || moves.some((m) => !Object.hasOwn(ex, m.id)))
        throw Error('Check your exercise names.')
      const title =
        moves.length === 1
          ? ex[moves[0].id][0]
          : [...new Set(moves.map((m) => ex[m.id][1]))].join(' + ')
      const back = () => journal({ ...ctx, initial: { ...initial, text } })
      open(moves, title.length <= 60 ? title : 'Strength training', back)
    } catch (e) {
      if (root.isConnected) error(e.message)
    } finally {
      pending = false
      controls.forEach((btn) => (btn.disabled = false))
      submit.innerHTML = original
    }
  }
}
