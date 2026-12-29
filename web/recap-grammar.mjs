import { canonical, units } from './lift-languages.mjs'

// Standalone words only. Never concatenate spoken numbers or infer a decimal.
const numbers = new Map()
const values = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 30, 40, 50, 60, 70, 80, 90,
  100,
]
for (const line of [
  'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred',
  'एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस तीस चालीस पचास साठ सत्तर अस्सी नब्बे सौ',
  'एक दोन तीन चार पाच सहा सात आठ नऊ दहा अकरा बारा तेरा चौदा पंधरा सोळा सतरा अठरा एकोणीस वीस तीस चाळीस पन्नास साठ सत्तर ऐंशी नव्वद शंभर',
  'এক দুই তিন চার পাঁচ ছয় সাত আট নয় দশ এগারো বারো তেরো চৌদ্দ পনেরো ষোলো সতেরো আঠারো উনিশ কুড়ি ত্রিশ চল্লিশ পঞ্চাশ ষাট সত্তর আশি নব্বই একশো',
  'એક બે ત્રણ ચાર પાંચ છ સાત આઠ નવ દસ અગિયાર બાર તેર ચૌદ પંદર સોળ સત્તર અઢાર ઓગણીસ વીસ ત્રીસ ચાલીસ પચાસ સાઠ સિત્તેર એંસી નેવું સો',
  'ਇੱਕ ਦੋ ਤਿੰਨ ਚਾਰ ਪੰਜ ਛੇ ਸੱਤ ਅੱਠ ਨੌਂ ਦਸ ਗਿਆਰਾਂ ਬਾਰਾਂ ਤੇਰਾਂ ਚੌਦਾਂ ਪੰਦਰਾਂ ਸੋਲਾਂ ਸਤਾਰਾਂ ਅਠਾਰਾਂ ਉੱਨੀ ਵੀਹ ਤੀਹ ਚਾਲੀ ਪੰਜਾਹ ਸੱਠ ਸੱਤਰ ਅੱਸੀ ਨੱਬੇ ਸੌ',
  'ஒன்று இரண்டு மூன்று நான்கு ஐந்து ஆறு ஏழு எட்டு ஒன்பது பத்து பதினொன்று பன்னிரண்டு பதின்மூன்று பதினான்கு பதினைந்து பதினாறு பதினேழு பதினெட்டு பத்தொன்பது இருபது முப்பது நாற்பது ஐம்பது அறுபது எழுபது எண்பது தொண்ணூறு நூறு',
  'ఒకటి రెండు మూడు నాలుగు ఐదు ఆరు ఏడు ఎనిమిది తొమ్మిది పది పదకొండు పన్నెండు పదమూడు పద్నాలుగు పదిహేను పదహారు పదిహేడు పద్దెనిమిది పంతొమ్మిది ఇరవై ముప్పై నలభై యాభై అరవై డెబ్బై ఎనభై తొంభై వంద',
  'ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು ಹತ್ತು ಹನ್ನೊಂದು ಹನ್ನೆರಡು ಹದಿಮೂರು ಹದಿನಾಲ್ಕು ಹದಿನೈದು ಹದಿನಾರು ಹದಿನೇಳು ಹದಿನೆಂಟು ಹತ್ತೊಂಬತ್ತು ಇಪ್ಪತ್ತು ಮೂವತ್ತು ನಲವತ್ತು ಐವತ್ತು ಅರವತ್ತು ಎಪ್ಪತ್ತು ಎಂಬತ್ತು ತೊಂಬತ್ತು ನೂರು',
  'ଏକ ଦୁଇ ତିନି ଚାରି ପାଞ୍ଚ ଛଅ ସାତ ଆଠ ନଅ ଦଶ ଏଗାର ବାର ତେର ଚଉଦ ପନ୍ଦର ଷୋହଳ ସତର ଅଠର ଉଣେଇଶ କୋଡ଼ିଏ ତିରିଶ ଚାଳିଶ ପଚାଶ ଷାଠିଏ ସତୁରି ଅଶୀ ନବେ ଶହେ',
  'ഒന്ന് രണ്ട് മൂന്ന് നാല് അഞ്ച് ആറ് ഏഴ് എട്ട് ഒൻപത് പത്ത് പതിനൊന്ന് പന്ത്രണ്ട് പതിമൂന്ന് പതിനാല് പതിനഞ്ച് പതിനാറ് പതിനേഴ് പതിനെട്ട് പത്തൊൻപത് ഇരുപത് മുപ്പത് നാൽപ്പത് അമ്പത് അറുപത് എഴുപത് എൺപത് തൊണ്ണൂറ് നൂറ്',
]) {
  const row = canonical(line).split(' ')
  if (row.length !== values.length) throw Error('Number table mismatch')
  row.forEach((word, i) => {
    if (numbers.has(word) && numbers.get(word) !== values[i]) throw Error('Ambiguous number')
    numbers.set(word, values[i])
  })
}
for (const [word, n] of Object.entries({
  पांच: 5,
  छः: 6,
  पन्द्रह: 15,
  বিশ: 20,
  ਇਕ: 1,
  ఇరవై: 20,
  നാല്പത്: 40,
  പതിനഞ്ചു: 15,
}))
  numbers.set(canonical(word), n)
export function numerals(s) {
  // Reject compounds rather than turning "twenty-five" into "20-5".
  return canonical(s).replace(
    /(^|[\s,])([\p{Letter}\p{Mark}]+)(?=$|[\s,])/gu,
    (all, prefix, word) => (numbers.has(word) ? prefix + numbers.get(word) : all),
  )
}
const split = (s) => canonical(s).split('|')
const intro = split('मैंने|मी|আমি|મેં|ਮੈਂ|நான்|నేను|ನಾನು|ମୁଁ|ഞാൻ')
const after = split(
  "और फिर|फिर|त्यानंतर|नंतर|তারপর|তার পরে|પછી|ਫਿਰ|பிறகு|பின்னர்|அடுத்து|ఆ తర్వాత|తర్వాత|ఆ తరువాత|తరువాత|ಆಮೇಲೆ|ನಂತರ|ତା'ପରେ|ତାପରେ|ପରେ|അതിനുശേഷം|പിന്നെ|ശേഷം",
)
const done = split(
  'किए हैं|किए|किये|किया|केले|केली|केला|করেছি|করলাম|કર્યા|કરી|ਕੀਤੇ|ਕੀਤਾ|செய்தேன்|చేశాను|చేసాను|ಮಾಡಿದೆ|ಮಾಡಿದ್ದೇನೆ|କଲି|କରିଛି|ചെയ്തു',
)
const weight = split(
  [
    ...Object.values(units),
    'kgs',
    'kilos',
    'kilograms',
    'किलोग्राम',
    'केजी',
    'কিলো',
    'કિલોગ્રામ',
    'ਕਿਲੋ',
    'కేజీ',
    'కిలోలు',
    'కిలోలతో',
    'ಕಿಲೋ',
    'ಕೆಜಿಯೊಂದಿಗೆ',
    'ಕಿಲೋದಲ್ಲಿ',
    'கிலோவில்',
    'கிலோகிராம்',
    'കിലോഗ്രാം',
    'କେଜି',
  ].join('|'),
)
const totals = split('कुल|एकूण|মোট|કુલ|ਕੁੱਲ|மொத்தம்|మొత్తం|ಒಟ್ಟು|ମୋଟ|ആകെ')
const loc = split('में|मध्ये|માં|ਵਿੱਚ|இல்|లో|ನಲ್ಲಿ|ରେ|ൽ')
const using = split(
  'के साथ|से|पर|वजन घेऊन|वजनाने|नं|নিয়ে|সাথে|સાથે|ਨਾਲ|வைத்து|உடன்|తో|ಜೊತೆ|ସହିତ|വെച്ച്|വച്ച്|കൊണ്ട്',
)
const first = split('पहले|आधी|প্রথমে|પહેલા|ਪਹਿਲਾਂ|முதலில்|మొదట|ಮೊದಲು|ପ୍ରଥମେ|ആദ്യം')
const repetition = split(
  'रेप|रेप्स|बार|वेळा|বার|রেপ|রেপস|રેપ|રેપ્સ|વાર|ਰੈਪ|ਰੈਪਸ|ਵਾਰ|ரெப்|ரெப்ஸ்|முறை|రెప్స్|సార్లు|ರೆಪ್ಸ್|ಬಾರಿ|ଥର|തവണയും|തവണ|റെപ്സ്|rep|reps',
)
const between = split(
  'और फिर|फिर|और|आणि नंतर|आणि|नंतर|তারপর|আর|এবং|અને પછી|અને|પછી|ਤੇ ਫਿਰ|ਫਿਰ|ਅਤੇ|அடுத்து|பிறகு|மற்றும்|తర్వాత|తరువాత|మరియు|ನಂತರ|ಮತ್ತು|ଓ ପରେ|ଓ|ପରେ|പിന്നെ|ശേഷം|then|and',
)
const or = (a) => '(?:' + a.join('|') + ')'
const alternatives = (a) => new RegExp('^' + or(a) + ' +', 'u')
const leading = [alternatives(after), alternatives(intro), alternatives(first)]
const finished = new RegExp(' +' + or(done) + '$', 'u')
const countSuffix = /(\d)(?:টা|টি|ଟି)(?= |$)/gu
const namesEnd = split('मध्ये|में|માં|లో|ನಲ್ಲಿ|ରେ|ഇൽ|ൽ')
const forms = new Map(
  Object.entries({
    'பெஞ்ச் பிரஸில்': 'பெஞ்ச் பிரஸ்',
    'பெஞ்ச் பிரஸ்ஸில்': 'பெஞ்ச் பிரஸ்',
    'லெக் பிரஸில்': 'லெக் பிரஸ்',
    'லெக் பிரஸ்ஸில்': 'லெக் பிரஸ்',
    'বেঞ্চ প্রেসে': 'বেঞ্চ প্রেস',
    'লেগ প্রেসে': 'লেগ প্রেস',
    ডেডলিফটে: 'ডেডলিফট',
    'ബെഞ്ച് പ്രസ്സിൽ': 'ബെഞ്ച് പ്രസ്സ്',
    'ലെഗ് പ്രസ്സിൽ': 'ലെഗ് പ്രസ്സ്',
    'ಬೆಂಚ್ ಪ್ರೆಸ್ನಲ್ಲಿ': 'ಬೆಂಚ್ ಪ್ರೆಸ್',
    'ಲೆಗ್ ಪ್ರೆಸ್ನಲ್ಲಿ': 'ಲೆಗ್ ಪ್ರೆಸ್',
  }).map(([a, b]) => [canonical(a), canonical(b)]),
)
function nativeId(name, dict) {
  const id = dict.get(name)
  if (id !== undefined) return id
  if (forms.has(name)) return dict.get(forms.get(name))
  for (const ending of namesEnd)
    if (name.endsWith(ending)) {
      const key = name.slice(0, -ending.length).trim()
      if (dict.has(key)) return dict.get(key)
    }
}
const loadPrefix = new RegExp(
  '^(?:' +
    or(loc) +
    ' )?(?:' +
    or(totals) +
    ' )?(\\d{1,4}(?:\\.\\d{1,2})?) *' +
    or(weight) +
    '(?: ' +
    or(using) +
    ')? +',
  'u',
)
const rxReps = new RegExp('^([1-9]\\d{0,2})(?: *' + or(repetition) + ')?(?=$| |,)', 'u')
const join = new RegExp('^(?:, *(?:' + or(between) + ' )?| ' + or(between) + ' )', 'u')
function sequence(raw) {
  let text = raw.replace(leading[2], '')
  const counts = []
  while (text) {
    const hit = rxReps.exec(text)
    if (!hit || +hit[1] > 500 || counts.length === 15) return null
    counts.push(+hit[1])
    text = text.slice(hit[0].length)
    if (!text) break
    const next = join.exec(text)
    if (!next || next[0].length === text.length) return null
    text = text.slice(next[0].length)
  }
  return counts.length ? counts : null
}
export function regional(phrase, dict, weighted) {
  if (!/[^\x00-\x7f]/.test(phrase)) return null
  let text = phrase.replace(countSuffix, '$1').replace(finished, '')
  for (const prefix of leading) text = text.replace(prefix, '')
  const firstNumber = text.search(/\d/)
  if (firstNumber === -1) return null
  let id,
    kg = 0,
    reps
  if (firstNumber === 0) {
    // Count then movement, e.g. “12 ಪುಶ್ ಅಪ್ಸ್ ಮಾಡಿದೆ”.
    const head = rxReps.exec(text)
    if (!head || Number(head[1]) > 500 || text[head[0].length] !== ' ') return null
    id = nativeId(text.slice(head[0].length).trim(), dict)
    if (!id || weighted(id)) return null
    reps = [+head[1]]
  } else {
    let name = text.slice(0, firstNumber).trimEnd()
    if (text[firstNumber - 1] !== ' ') return null
    const total = new RegExp(' ' + or(totals) + '$', 'u')
    const where = new RegExp(' ' + or(loc) + '$', 'u')
    const bare = name.replace(total, '').replace(where, '')
    id = nativeId(bare, dict)
    if (!id) return null
    const body = text.slice(bare.length + 1)
    if (weighted(id)) {
      const load = loadPrefix.exec(body)
      if (!load || +load[1] <= 0 || +load[1] > 1500) return null
      kg = +load[1]
      reps = sequence(body.slice(load[0].length))
    } else reps = sequence(body)
  }
  if (!reps) return null
  return { id, sets: reps.map((reps) => ({ kg, reps })) }
}
