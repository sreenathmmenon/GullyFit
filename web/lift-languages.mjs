// Each row names an existing exercise. Variants are for exact recognition.
// Suggestions and search can match a substring. Logging never uses substring matches.
import labels from './lift-names.json' with { type: 'json' }
export const movements = Object.keys(labels.hi)

export const canonical = (s) =>
  s
    .normalize('NFC')
    .replace(/[\u200c\u200d]/g, '')
    .replace(/[’‘]/g, "'")
    .trim()
    .toLowerCase()
    .replace(/\s+/gu, ' ')
const catalog = new Map(),
  index = new Map(),
  exact = new Map()
for (const [lang, row] of Object.entries(labels)) {
  const names = new Map()
  for (const id of movements) {
    const variants = row[id]
    names.set(id, variants[0])
    if (!index.has(id)) index.set(id, new Set())
    for (const text of variants) {
      const key = canonical(text)
      index.get(id).add(key)
      if (exact.has(key) && exact.get(key) !== id) throw Error('Ambiguous exercise name')
      exact.set(key, id)
    }
  }
  catalog.set(lang + '-IN', names)
}
export const liftLabel = (id, lang) => catalog.get(lang)?.get(id) || ''
export const liftAliases = (id) => [...(index.get(id) || [])]
export const aliasId = (text) => exact.get(canonical(text))
export function scriptMatch(id, query) {
  if (!query || !index.has(id) || !/[^\x00-\x7f]/.test(query)) return false
  const key = canonical(query)
  return Boolean(key) && liftAliases(id).some((s) => s.includes(key))
}
export const units = {
  'en-IN': 'kg',
  'hi-IN': 'किलो',
  'bn-IN': 'কেজি',
  'mr-IN': 'किलो',
  'ta-IN': 'கிலோ',
  'te-IN': 'కిలో',
  'kn-IN': 'ಕೆಜಿ',
  'pa-IN': 'ਕਿੱਲੋ',
  'gu-IN': 'કિલો',
  'od-IN': 'କିଲୋ',
  'ml-IN': 'കിലോ',
}
const kgTerms = [
  ...new Set([
    ...Object.values(units),
    'किलोग्राम',
    'केजी',
    'কিলো',
    'કિલોગ્રામ',
    'ਕਿਲੋ',
    'కేజీ',
    'కిలోలు',
    'ಕಿಲೋ',
    'கிலோகிராம்',
    'കിലോഗ്രാം',
    'କେଜି',
  ]),
]
export const weightText = (s) =>
  s.replace(new RegExp('(' + kgTerms.join('|') + ')(?=\\s*[x×])', 'gu'), 'kg')
