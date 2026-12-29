import { canonical, liftAliases } from './lift-languages.mjs'
import { numerals, regional } from './recap-grammar.mjs'
// Entire utterances only. No fuzzy exercise matches, implicit set counts, or unit guesses.
// Unknown text returns null and stays available to the separate language-service flow.
export function digits(text) {
  return text.replace(/\p{Decimal_Number}/gu, (ch) => {
    const n = ch.codePointAt(0)
    for (const zero of [0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xff10])
      if (n >= zero && n < zero + 10) return String(n - zero)
    return ch
  })
}

const localNames = {
  push: ['pushup', 'pushups', 'push ups'],
  pull: ['pullup', 'pullups', 'pull ups'],
  bench: ['barbell bench press', 'বেঞ্চ প্রেসে'],
  leg: ['লেগ প্রেসে'],
  dead: ['ডেডলিফটে'],
  squat: ['air squats', 'air squat'],
  curl: ['dumbbell curls', 'dumbbell curl'],
  lat: ['lat pull down'],
}
const normalized = (s) =>
  digits(canonical(s))
    .toLowerCase()
    .trim()
    .replace(/(?<=[a-z])[-‐‑](?=[a-z])/g, ' ')
    .replace(/\s+/g, ' ')
function vocabulary(ex) {
  const dict = new Map()
  for (const [id, [name]] of Object.entries(ex)) {
    const n = normalized(
      ex[id][2] === 'Dumbbells' && !/dumbbell/i.test(name) ? 'Dumbbell ' + name : name,
    )
    const plural = n.endsWith('fly') ? n.slice(0, -1) + 'ies' : n.endsWith('s') ? n + 'es' : n + 's'
    for (const item of [n, plural, ...(localNames[id] || []), ...liftAliases(id)]) {
      const key = normalized(item)
      dict.set(key, dict.has(key) && dict.get(key) !== id ? null : id)
    }
  }
  return dict
}
const number = '[1-9]\\d{0,2}'
const kg =
  '(\\d{1,4}(?:\\.\\d{1,2})?)\\s*(?:kilograms?|kilos?|kgs?|किलोग्राम|किलो|केजी|কেজি|কিলো)(?: total)?'
const sequence =
  '(' + number + '(?:(?:, *| (?:and then|then|and|और फिर|फिर|और|তারপর|আর) )' + number + '){0,14})'
const say = String.raw
const rules = [
  // Repeated sets, numeric rep lists and explicit total weights.
  [
    say`^(?:(?<times>[1-9]\d?) sets? of )?(?<reps>${number})(?: reps?(?: of| on| on the)?)? (?<lift>[^\d,]+?)(?: (?:at|with) ${kg})?$`,
    4,
  ],
  [
    say`^(?<lift>[^\d,]+?) (?:at |with )?${kg} (?:for |x |× )?(?:(?<times>[1-9]\d?) sets? of )?(?<reps>${number})(?: reps?)?$`,
    2,
  ],
  [say`^(?<lift>[^\d,]+?) (?:(?:at |with )?${kg} )?(?:for )?${sequence}(?: reps?)?$`, 2, 3],
  [say`^${sequence} reps? (?:on |of )(?:the )?([^\d,]+?)(?: (?:at|with) ${kg})?$`, 3, 1, 2],
  [
    say`^(?:पहले )?(?:(?<times>[1-9]\d?) सेट (?:में |के )?)?(?<reps>${number})(?: रेप्स?)? (?<lift>[^\d,]+?) (?:किए|किये|किया|किए हैं)$`,
  ],
  [
    say`^(?<lift>[^\d,]+?) (?:में )?(?:कुल )?${kg} (?:के साथ |पर |से )?(?:पहले )?${sequence} (?:रेप|रेप्स|बार) (?:किए|किये|किया|किए हैं)$`,
    2,
    3,
  ],
  [say`^(?<reps>${number})(?:টা|টি)? (?<lift>[^\d,]+?) (?:করেছি|করলাম)$`],
  [
    say`^(?<lift>[^\d,]+?) (?:মোট )?${kg} (?:নিয়ে |নিয়ে )?(?:প্রথমে )?(${number}(?: বার,? তারপর ${number})*) বার (?:করেছি|করলাম)$`,
    2,
    3,
  ],
].map(([r, ...args]) => [new RegExp(r, 'u'), ...args])

function single(raw, dict, weighted) {
  const text = normalized(raw).replace(
    /^(?:i did |i completed |i finished |मैंने |আমি )/u,
    '',
  )
  // A word in a lift name can also be a number, e.g. Gujarati બાર (bar / twelve).
  // Preserve the longest exact name and parse numbers only in its prescription.
  let phrase = numerals(text)
  for (let end = text.lastIndexOf(' '); end > 0; end = text.lastIndexOf(' ', end-1)) {
    const prefix = text.slice(0,end)
    if (dict.has(prefix)) {
      phrase = prefix + ' ' + numerals(text.slice(end+1))
      break
    }
  }
  const change =
    /^(.+? at \d+(?:\.\d+)? [a-z]+(?: total)? for \d+ reps?),? (?:and|then) at (\d+(?:\.\d+)? [a-z]+(?: total)? for \d+ reps?)$/.exec(
      phrase,
    )
  if (change) {
    const a = single(change[1], dict, weighted)
    if (!a) return null
    const b = single(change[1].split(' at ')[0] + ' at ' + change[2], dict, weighted)
    if (!b || a.id !== b.id) return null
    return { ...a, quote: raw.trim(), sets: [...a.sets, ...b.sets] }
  }
  for (const [re, load, series, lift] of rules) {
    const match = re.exec(phrase.replace(/(\d+) reps?,? then (\d+)$/, '$1 then $2'))
    if (!match) continue
    const id = dict.get(lift ? match[lift] : match.groups.lift)
    if (!id) continue
    const amount = load && match[load] != null ? Number(match[load]) : 0
    if ((amount && !weighted(id)) || amount > 1500 || (!amount && weighted(id))) continue
    const times = Number(match.groups?.times || 1)
    const counts = series ? match[series].match(/\d+/g).map(Number) : [Number(match.groups.reps)]
    if (counts.length * times > 15 || counts.some((r) => r < 1 || r > 500)) continue
    const sets = Array.from({ length: times }, () =>
      counts.map((reps) => ({ reps, kg: amount })),
    ).flat()
    return { id, quote: raw.trim(), sets }
  }
  const parsed = regional(phrase, dict, weighted)
  return parsed ? { ...parsed, quote: raw.trim() } : null
}

// A conjunction may join two rep counts or two exercises. Only accept a unique
// full interpretation, keeping each quote and all digits in the original order.
const boundary =
  /(?:[,।;!\n]|\.(?!\d))\s*(?:(?:and then|then|and|next,?|फिर|और फिर|তারপর|आणि|नंतर|பிறகு|அப்புறம்|తర్వాత|ఆ తర్వాత|ನಂತರ|ആ ശേഷം|പിന്നെ|પછી|અને|ਫਿਰ|ਅਤੇ|ତାପରେ|ଆଉ)\s+)?|\s+(?:and then|then|and|और फिर|फिर|और|তারপর|आणि|नंतर|பிறகு|அப்புறம்|తర్వాత|ఆ తర్వాత|ನಂತರ|പിന്നെ|પછી|અને|ਫਿਰ|ਅਤੇ|ତାପରେ|ଆଉ)\s+/gu
export function readSpoken(input, ex, weighted) {
  if (typeof input !== 'string' || input.length > 650) return null
  const text = input
    .trim()
    .replace(/[.!।]$/u, '')
    .trim()
  if (!text || /\d,\d+(?:\s*(?:kg|kilo|किलो|কেজি))/iu.test(digits(text))) return null
  const dict = vocabulary(ex)
  const boundaries = [...text.matchAll(new RegExp(boundary, 'giu'))].map((m) => [
    m.index,
    m.index + m[0].length,
  ])
  if (boundaries.length > 35) return null
  const paths = new Map([[text.length, []]])
  const cuts = [...boundaries, [text.length, text.length]]
  for (const start of [0, ...boundaries.map((b) => b[1])].reverse()) {
    if (start === text.length) return null
    let result
    for (const [end, next] of cuts) {
      if (end <= start || !paths.has(next)) continue
      const move = single(text.slice(start, end), dict, weighted)
      if (!move) continue
      const rest = paths.get(next)
      if (result || !rest) {
        result = null
        break
      }
      result = [move, ...rest]
    }
    if (result !== undefined) paths.set(start, result)
  }
  const moves = paths.get(0)
  return moves && moves.length <= 8 && moves.reduce((n, m) => n + m.sets.length, 0) <= 30
    ? moves
    : null
}
