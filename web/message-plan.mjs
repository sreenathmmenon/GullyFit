import { canonical, liftAliases, units } from './lift-languages.mjs'
import { digits } from './spoken.mjs'
import { numerals } from './recap-grammar.mjs'
import { shorthand, aliases } from './journal.mjs'
import { canPair, totalLoad } from './dumbbells.mjs'

const clean = (s) => canonical(digits(s)).replace(/(?<=[a-z])[-‐‑](?=[a-z])/g, ' ')
const kgLabel = new RegExp(
  '(' +
    [
      ...new Set([
        ...Object.values(units),
        'किलोग्राम',
        'केजी',
        'কিলো',
        'કિલોગ્રામ',
        'ਕਿਲੋ',
        'కిలోలు',
        'ಕಿಲೋ',
        'கிலோகிராம்',
        'കിലോഗ്രാം',
        'କେଜି',
      ]),
    ].join('|') +
    ')(?=$|[ ,×x+])',
  'gu',
)
const sets = /\s+(?:sets?|सेट(?:्स)?|সেট|செட்|సెట్లు|ಸೆಟ್|સેટ|ਸੈੱਟ|ସେଟ୍|സെറ്റ്)(?: of)?,?\s+/gu
const reps = /\s+(?:reps?|रेप(?:्स)?|बार|বার|ரெப்ஸ்|రెప్స్|ರೆಪ್ಸ್|રેપ|ਰੈਪ|ରେପ୍|റെപ്സ്)(?=$|[ ,])/gu
const times = /^([1-9]\d?)\s*[x×]\s*([1-9]\d{0,2})$/u
const load = String.raw`((?:2\s*[x×]\s*)?\d{1,4}(?:\.\d{1,2})?)\s*kg(?: total)?`
const suffix = new RegExp('^(.*?)\\s*(?:@| at | with )\\s*' + load + '$', 'u')
const prefix = new RegExp('^(?:(?:at|with) )?' + load + '(?: for|,)? (.+)$', 'u')
const simple = /^[1-9]\d{0,2}(?:\s*,\s*[1-9]\d{0,2}){0,14}$/
const restPattern = /(?:^|[, ]+)(?:rest(?: for)?|आराम)\s+(\d{1,3})\s*(?:s|secs?|seconds?|सेकंड)$/u
const problem = (message) => {
  throw Error(message)
}

function lexicon(ex) {
  const matches = new Map()
  for (const [id, m] of Object.entries(ex)) {
    const extra = m.personal ? [] : [...liftAliases(id), ...(aliases[id] || [])]
    const variants = [m[0], ...extra]
    if (!m.personal && m[2] === 'Dumbbells' && !/dumbbell/i.test(m[0]))
      variants.push('Dumbbell ' + m[0])
    for (const name of variants) {
      const text = clean(name)
      for (const key of m.personal || !/^[a-z ]+$/.test(text) ? [text] : [text, text + 's']) {
        if (!matches.has(key)) matches.set(key, new Set())
        matches.get(key).add(id)
      }
    }
  }
  return Array.from(matches).sort((a, b) => b[0].length - a[0].length)
}

function targets(raw, id, ex, weighted) {
  const amounts = raw
    .replace(/[, ]+$/u, '')
    .replace(/^(?:for|do) /, '')
    .replace(reps, '')
    .replace(sets, ' × ')
    .replace(/\s+by\s+/g, ' × ')
  let count = amounts,
    kg = null
  const tail = suffix.exec(count)
  const head = prefix.exec(count)
  if (tail || head) {
    const mass = tail ? tail[2] : head[1]
    count = (tail ? tail[1] : head[2]).trim().replace(/,$/, '')
    const weights = mass.split(/\s*[x×]\s*/)
    if (weights.length === 2 && !canPair(id)) problem('Use total kg for this exercise.')
    kg = totalLoad(weights.at(-1), weights.length)
    if (!(kg > 0 && kg <= 1500)) problem('Check the weight. Use total kg or leave the load out.')
  }
  const repeated = times.exec(count)
  if (repeated || simple.test(count)) {
    const list = repeated
      ? Array.from({ length: +repeated[1] }, () => Number(repeated[2]))
      : count.split(',').map(Number)
    if (list.length > 15 || list.some((n) => n > 500))
      problem('Use up to 15 sets and 1–500 reps per set.')
    return list.map((reps) => ({ reps, kg: kg ?? (weighted(id) ? null : 0) }))
  }
  // Only allow the journal's explicit per-set syntax, never a recap of completed work.
  if (/kg\s*[x×]/.test(amounts) && !/(?:^|\+)\s*0(?:\.0+)?\s*kg/.test(amounts)) {
    try {
      const [move] = shorthand(ex[id][0] + ': ' + amounts, ex, weighted)
      if (move.id === id && move.sets.every((s) => s.kg > 0)) return move.sets
    } catch {}
  }
  problem('Check sets, reps and kg. Try 3 × 8 @ 40 kg or 40 kg × 10,8.')
}
function parseLine(raw, ex, weighted, dict) {
  let text = clean(raw)
    .replace(/^(?:[•*-] |\d{1,2}\) )/, '')
    .replace(/^(?:and then |then |next,? |do |फिर )/u, '')
  const tag = /^([a-z])([12])[.:)]?\s+/.exec(text)
  if (tag) text = text.slice(tag[0].length)
  // A count-first command must have an explicit set count. A single number
  // before a lift could instead describe weight, time or a list position.
  const leading = numerals(text).match(
    /^([1-9]\d? sets? of [1-9]\d{0,2})(?: reps?)?(?: of)? (.+?)( (?:at|with) .*)?$/u,
  )
  if (leading) text = leading[2] + ' ' + leading[1] + (leading[3] || '')
  // A colon disambiguates a personal exercise that shares a short catalog alias.
  let hit
  const exact = text.split(':')[0].trim()
  if (text.includes(':')) {
    const ids = Object.keys(ex).filter((id) => clean(ex[id][0]) === exact)
    if (ids.length === 1) hit = [exact, new Set(ids)]
  }
  hit ??= dict.find(([name]) => text.startsWith(name) && /^[ ,:]/.test(text.slice(name.length)))
  if (!hit) {
    const rest = restPattern.exec(numerals(text))
    if (rest && rest.index === 0) return { onlyRest: Number(rest[1]) }
    problem('Check the exercise name. Use its library name and put the sets after it.')
  }
  if (hit[1].size !== 1) problem('Use the exact exercise name followed by a colon.')
  const [id] = hit[1]
  let body = numerals(
    text
      .slice(hit[0].length)
      .replace(/^[ ,:]+/, '')
      .replace(/,(?=\s)/g, ' , '),
  )
    .replace(/(\d+) किलो (?:पर |से )?(\d+) सेट (?:के )?(\d+)/u, '$1 kg $2 सेट $3')
    .replace(/(\d+) सेट (?:के |में )?(\d+)/u, '$1 सेट $2')
    .replace(kgLabel, 'kg')
    .replace(/\s*,\s*/g, ', ')
    .replace(/kilograms?|kilos?|kgs\b/g, 'kg')
    .replace(/(\d)\s+kg/g, '$1kg')
  const rr = restPattern.exec(body)
  if (rr) body = body.slice(0, rr.index).trim()
  const steps = targets(body, id, ex, weighted)
  return { id, steps, rest: rr ? Number(rr[1]) : null, tag: tag ? tag[1] + tag[2] : '' }
}
// Offer a spelling correction only if a single character change makes the
// entire line valid. Never rewrite the input, numbers or units automatically.
function nearName(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (a[i] === b[i]) i++
  return a.slice(i + Number(a.length >= b.length)) === b.slice(i + Number(b.length >= a.length))
}
function suggestName(text, ex, weighted, dict) {
  const match = text.match(/^([\p{L}\p{M}\u200c\u200d -]{4,64}?)(?=[ ,:]+\p{Nd})/u)
  if (!match) return
  const key = clean(match[1])
  if (dict.some(([name]) => name === key)) return
  const fixes = new Map()
  for (const [name, ids] of dict) {
    if (ids.size !== 1 || !nearName(key, name)) continue
    const [id] = ids
    const corrected = name + text.slice(match[1].length)
    try {
      if (parseLine(corrected, ex, weighted, dict).id === id)
        fixes.set(id, { id, original: match[1], name })
    } catch {}
  }
  if (fixes.size === 1) return [...fixes.values()][0]
}

export function readMessage(source, ex, weighted) {
  const rows = []
  if (typeof source !== 'string' || source.length > 2600)
    throw Error('Keep the message within 2,600 characters.')
  const dict = lexicon(ex)
  const separators =
    /[\n;।!]+|(?<!\b[a-z][12])\.(?!\p{Decimal_Number})(?:\s+|$)|(?:,\s*|\s+)(?:and then|then|next|फिर)\s+(?=\p{L})/giu
  let from = 0
  // Some transcripts omit sentence punctuation. A new line can also start
  // at an exact exercise name immediately after a complete numeric target.
  const cuts = [...source.matchAll(separators)]
  for (const gap of source.matchAll(/(?<=\p{Nd})(?<!\b[a-zA-Z][12])[, ]+(?=\p{L})/gu)) {
    const tail = clean(source.slice(gap.index + gap[0].length, gap.index + 90))
    if (dict.some(([name]) => tail.startsWith(name) && /^[ ,:]+\d/.test(tail.slice(name.length))))
      cuts.push(gap)
  }
  cuts.sort((a, b) => a.index - b.index)
  for (const cut of [...cuts, { index: source.length, 0: '' }]) {
    if (cut.index < from) continue
    const original = source.slice(from, cut.index)
    const text = original.trim()
    const start = from + original.indexOf(text)
    from = cut.index + cut[0].length
    if (!text) continue
    const item = { text, start, end: start + text.length }
    if (rows.length >= 20) {
      rows.push({
        ...item,
        text: source.slice(start),
        end: source.length,
        error: 'Keep the workout to 20 exercises.',
      })
      break
    }
    try {
      const result = parseLine(text, ex, weighted, dict)
      if (result.onlyRest != null) {
        const prev = rows.at(-1)
        if (!prev?.id || prev.rest !== null || result.onlyRest > 300)
          problem('Put one rest of 0–300 seconds after an exercise.')
        prev.rest = result.onlyRest
        prev.text = source.slice(prev.start, item.end)
        prev.end = item.end
      } else {
        if (result.rest > 300) problem('Use 0–300 seconds of rest.')
        rows.push({ ...item, ...result })
      }
    } catch (e) {
      rows.push({ ...item, error: e.message, suggestion: suggestName(text, ex, weighted, dict) })
    }
  }
  for (const [i, r] of rows.entries()) {
    if (!r.tag) continue
    if (r.tag[1] === '1' && rows[i + 1]?.tag === r.tag[0] + '2') {
      if (r.rest != null && r.rest !== 0) r.error = 'Move rest to the second exercise in the pair.'
      else r.paired = true
    } else if (r.tag[1] !== '2' || rows[i - 1]?.tag !== r.tag[0] + '1')
      r.error = 'Keep A1 and A2 together or remove both labels.'
  }
  return rows
}
export function asPlan(rows, title, rest) {
  if (!rows.length || rows.some((r) => r.error)) throw Error('Review the entire message first.')
  if (!title.trim() || title.trim().length > 60) throw Error('Give this workout a title.')
  if (!Number.isInteger(rest) || rest < 0 || rest > 300) throw Error('Rest must be 0–300 seconds.')
  return {
    id: 'custom',
    title: title.trim(),
    rest,
    lines: rows.map((r) => [
      r.id,
      r.steps.length,
      r.steps[0].reps,
      { steps: r.steps, rest: r.rest, paired: !!r.paired },
    ]),
  }
}
