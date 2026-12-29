import { iso, plus } from './program.mjs'
import { nutritionTargets } from './energy-engine.mjs'
import { readHydration } from './comfort.mjs'
import { t } from './i18n.mjs'
import * as tactile from './tactile.mjs'

// Compassionate habit & readiness math grounded in Loop Habit Tracker exponential decay,
// Gentler Streak rest-day & Life-Happens protection, UCL's 66-day automaticity curve,
// Peak-End Session Stamps, and 11-language warm emotional continuity.
export const DEFAULT_HABITS = [
  { id: 'walk', label: '10-min walk' },
  { id: 'mobility', label: 'Mobility / stretch' },
  { id: 'hydrate', label: 'Hydration' },
  { id: 'sleep', label: '7+ hrs sleep' },
  { id: 'protein', label: 'Protein goal' },
]

export const READINESS = [
  { id: 'fresh', label: 'Fresh', hint: 'Ready to push' },
  { id: 'steady', label: 'Steady', hint: 'Normal session' },
  { id: 'tired', label: 'Tired', hint: 'Light day helps' },
  { id: 'sore', label: 'Sore', hint: 'Gentle or rest' },
]

export const LIFE_STATES = [
  { id: 'resting', label: 'Resting', msg: 'Recovery day protected. Strength grows while you rest.' },
  { id: 'travelling', label: 'Travelling', msg: 'Travel mode active. Rhythm protected until you are back.' },
  { id: 'recovering', label: 'Recovering', msg: 'Take care first. Your rhythm pauses gently with zero reset.' },
  { id: 'festival', label: 'Festival', msg: 'Enjoy your celebration guilt-free. Rhythm stays protected today.' },
]

export const IDENTITY_TAGS = ['Strong', 'Steady', 'Proud I showed up', 'Needed this']
export const COMFORT_TAGS = [
  { id: 'comfortable', label: 'Felt comfortable' },
  { id: 'stiff', label: 'Mild stiffness' },
  { id: 'pain', label: 'Joint discomfort · swap next time' },
]
export const TOMORROW_ANCHORS = [
  { id: 'next', label: 'Next planned session' },
  { id: 'walk', label: 'Recovery walk / mobility' },
  { id: 'decide', label: 'Decide tomorrow' },
]

const WARMTH = {
  en: {
    day1: 'Setup ready. Even 10 calm minutes opens your rhythm today.',
    welcomeBack: 'Welcome back. Your body remembers. Start light today.',
    steady: 'Quiet consistency beats perfection.',
    stampLine: 'You showed up and locked in real work today.',
  },
  hi: {
    day1: 'तैयारी पूरी है। आज बस 10 शांत मिनट से शुरुआत करें।',
    welcomeBack: 'वापस स्वागत है। आज हल्के सत्र से लय शुरू करें।',
    steady: 'नियमित छोटे कदम ही असली ताकत बनाते हैं।',
    stampLine: 'आज आपने समय निकाला और अच्छा अभ्यास पूरा किया।',
  },
  ml: {
    day1: 'തയ്യാറാണ്. ഇന്ന് 10 ശാന്തമായ മിനിറ്റിൽ തുടങ്ങാം.',
    welcomeBack: 'തിരികെ സ്വാഗതം. ഇന്ന് ലളിതമായി തുടങ്ങാം.',
    steady: 'ചെറിയ സ്ഥിരതയാണ് വലിയ ശക്തി.',
    stampLine: 'ഇന്ന് നിങ്ങൾ സ്വന്തം ആരോഗ്യത്തിനായി സമയം നൽകി.',
  },
  ta: {
    day1: 'தயார். இன்று 10 அமைதியான நிமிடங்களில் தொடங்குங்கள்.',
    welcomeBack: 'மீண்டும் வருக. இன்று மென்மையாகத் தொடங்கலாம்.',
    steady: 'தொடர்ச்சியான சிறிய முயற்சியே பலம் தரும்.',
    stampLine: 'இன்று உங்கள் பயிற்சியைச் சிறப்பாக முடித்துவிட்டீர்கள்.',
  },
  te: {
    day1: 'సిద్ధంగా ఉంది. ఈరోజు 10 నిమిషాలతో ప్రశాంతంగా ప్రారంభించండి.',
    welcomeBack: 'తిరిగి స్వాగతం. ఈరోజు తేలికగా మొదలుపెట్టండి.',
    steady: 'రోజువారీ చిన్న అడుగులే నిజమైన బలం.',
    stampLine: 'ఈరోజు మీరు నిలకడగా మంచి వ్యాయామం చేశారు.',
  },
  kn: {
    day1: 'ಸಿದ್ಧವಾಗಿದೆ. ಇಂದು 10 ನಿಮಿಷಗಳ ಸರಳ ಅಭ್ಯಾಸದಿಂದ ಪ್ರಾರಂಭಿಸಿ.',
    welcomeBack: 'ಮತ್ತೆ ಸ್ವಾಗತ. ಇಂದು ಹಗುರವಾಗಿ ಪ್ರಾರಂಭಿಸಿ.',
    steady: 'ನಿರಂತರ ಚಿಕ್ಕ ಹೆಜ್ಜೆಗಳೇ ದೊಡ್ಡ ಶಕ್ತಿ.',
    stampLine: 'ಇಂದು ನೀವು ನಿಷ್ಠೆಯಿಂದ ಉತ್ತಮ ವ್ಯಾಯಾಮ ಪೂರ್ಣಗೊಳಿಸಿದಿರಿ.',
  },
  bn: {
    day1: 'প্রস্তুত। আজ মাত্র ১০ মিনিটের শান্ত ব্যায়াম দিয়ে শুরু করুন।',
    welcomeBack: 'আবার স্বাগতম। আজ হালকাভাবে ছন্দে ফিরুন।',
    steady: 'নিয়মিত ছোট অভ্যাসই আসল শক্তি।',
    stampLine: 'আজ আপনি নিজের জন্য সময় বের করে ভালো কাজ করেছেন।',
  },
  mr: {
    day1: 'तयार आहात. आज फक्त १० शांत मिनिटांनी सुरुवात करा.',
    welcomeBack: 'पुन्हा स्वागत आहे. आज हलक्या व्यायामाने लय पकडा.',
    steady: 'सातत्यपूर्ण छोटी पावलेच खरी ताकद घडवतात.',
    stampLine: 'आज तुम्ही स्वतःसाठी वेळ देऊन छान सराव पूर्ण केला.',
  },
  gu: {
    day1: 'તૈયાર છે. આજે માત્ર ૧૦ શાંત મિનિટથી શરૂઆત કરો.',
    welcomeBack: 'ફરી સ્વાગત છે. આજે હળવા સત્રથી શરૂઆત કરો.',
    steady: 'નિયમિત નાના પગલાં જ સાચી તાકાત બનાવે છે.',
    stampLine: 'આજે તમે સમય કાઢીને સરસ કસરત પૂર્ણ કરી.',
  },
  pa: {
    day1: 'ਤਿਆਰ ਹੈ। ਅੱਜ ਸਿਰਫ਼ 10 ਸ਼ਾਂਤ ਮਿੰਟਾਂ ਨਾਲ ਸ਼ੁਰੂ ਕਰੋ।',
    welcomeBack: 'ਮੁੜ ਸਵਾਗਤ ਹੈ। ਅੱਜ ਹਲਕੀ ਕਸਰਤ ਨਾਲ ਸ਼ੁਰੂ ਕਰੋ।',
    steady: 'ਲਗਾਤਾਰ ਛੋਟੇ ਕਦਮ ਹੀ ਅਸਲ ਤਾਕਤ ਬਣਾਉਂਦੇ ਹਨ।',
    stampLine: 'ਅੱਜ ਤੁਸੀਂ ਆਪਣੇ ਲਈ ਸਮਾਂ ਕੱਢ ਕੇ ਵਧੀਆ ਅਭਿਆਸ ਕੀਤਾ।',
  },
  od: {
    day1: 'ପ୍ରସ୍ତୁତ। ଆଜି କେବଳ ୧୦ ମିନିଟ୍ ଶାନ୍ତ ଅଭ୍ୟାସରୁ ଆରମ୍ଭ କରନ୍ତୁ।',
    welcomeBack: 'ପୁନଃ ସ୍ୱାଗତ। ଆଜି ହାଲୁକା ଅଭ୍ୟାସରୁ ଆରମ୍ଭ କରନ୍ତୁ।',
    steady: 'ନିୟମିତ ଛୋଟ ପଦକ୍ଷେପ ହିଁ ପ୍ରକୃତ ଶକ୍ତି।',
    stampLine: 'ଆଜି ଆପଣ ସୁନ୍ଦର ଭାବେ ଅଭ୍ୟାସ ସମ୍ପୂର୍ଣ୍ଣ କଲେ।',
  },
}

export function warmCopy(lang = 'en') {
  const base = String(lang || 'en').split('-')[0].toLowerCase()
  return WARMTH[base] || WARMTH.en
}

export function protectedDays(checkins = []) {
  return new Set(
    checkins.filter((c) => c.rest_day || Boolean(c.life_status)).map((c) => c.day),
  )
}

/**
 * Exponential moving average Habit Strength (0..100).
 * Missing 1 day after a solid run gently dips score instead of resetting to 0.
 * Planned rest days & Life Happens days freeze decay (up to 3 consecutive protected days).
 */
export function habitStrength(
  activeDays,
  { today = iso(Date.now()), targetPerWeek = 7, restDays = new Set(), windowDays = 90 } = {},
) {
  const active = new Set(activeDays)
  const rest = restDays instanceof Set ? restDays : new Set(restDays)
  const freq = Math.max(1, Math.min(7, Number(targetPerWeek) || 7)) / 7
  const multiplier = Math.pow(0.5, Math.sqrt(freq) / 13)
  let score = 0
  let consecutiveRest = 0
  let firstActive = null
  const start = plus(today, -(windowDays - 1))

  for (let i = 0; i < windowDays; i++) {
    const day = plus(start, i)
    const hit = active.has(day)
    if (hit && !firstActive) firstActive = day
    if (!firstActive) continue
    if (hit) {
      consecutiveRest = 0
      score = score * multiplier + (1 - multiplier)
    } else if (rest.has(day) && consecutiveRest < 3) {
      consecutiveRest++
    } else {
      score = score * multiplier
    }
  }
  return Math.round(Math.min(1, Math.max(0, score)) * 100)
}

/**
 * UCL 66-day automaticity milestone progress based on distinct active days.
 */
export function automaticity(activeDays) {
  const count = new Set(activeDays).size
  const pct = Math.min(100, Math.round((count / 66) * 100))
  const stage =
    count >= 66
      ? 'Automatic'
      : count >= 41
        ? 'Locking in'
        : count >= 15
          ? 'Building'
          : count > 0
            ? 'Starting'
            : 'Day 1'
  return { days: count, target: 66, pct, stage }
}

export function activeTrainingDays(workouts = [], timed = []) {
  const days = new Set()
  for (const w of workouts) {
    if (w.finished && !w.template && w.exercises?.some((e) => e.logs?.length))
      days.add(iso(w.updated * 1000))
  }
  for (const t of timed) {
    if (t.activity?.day) days.add(t.activity.day)
  }
  return [...days].sort()
}

export function readinessSummary(checkins = [], workouts = []) {
  const byDay = new Map(checkins.map((c) => [c.day, c]))
  const counts = { fresh: 0, steady: 0, tired: 0, sore: 0 }
  let trainedTiredOrSore = 0
  let trainedFreshOrSteady = 0
  for (const c of checkins) {
    if (c.readiness && c.readiness in counts) counts[c.readiness]++
  }
  const trainedDays = new Set(
    workouts
      .filter((w) => w.finished && !w.template)
      .map((w) => iso(w.updated * 1000)),
  )
  for (const d of trainedDays) {
    const r = byDay.get(d)?.readiness
    if (r === 'fresh' || r === 'steady') trainedFreshOrSteady++
    else if (r === 'tired' || r === 'sore') trainedTiredOrSore++
  }
  return { counts, trainedFreshOrSteady, trainedTiredOrSore }
}

export function todayCheckin(checkins = [], today = iso(Date.now())) {
  return (
    checkins.find((c) => c.day === today) || {
      day: today,
      revision: null,
      readiness: '',
      rest_day: false,
      life_status: '',
      habits: [],
      note: '',
    }
  )
}

export function returningAfterBreak(activeDays = [], today = iso(Date.now())) {
  if (!activeDays.length) return false
  const latest = activeDays[activeDays.length - 1]
  return latest <= plus(today, -10)
}

function autoEnabled(state) {
  try { return !!state.profile && localStorage.getItem('gfAutoHabits:' + state.profile) === '1' }
  catch { return false }
}

// Recompute from primary records. Deleting a meal or walk reverses only
// derived credit and cannot erase a manual check-in.
export function earnedHabits(state, today, enabled = autoEnabled(state)) {
  const byDay = new Map()
  if (!enabled) return byDay
  const start = plus(today, -89)
  const credit = (day, id) => {
    if (day > today || day < start) return
    if (!byDay.has(day)) byDay.set(day, new Set())
    byDay.get(day).add(id)
  }
  const walks = new Map(), protein = new Map()
  for (const { activity: a } of state.timed_sessions || []) {
    if (a?.kind !== 'walk') continue
    const seconds = a.rounds.reduce((s, r) => s + r.seconds, 0) + (walks.get(a.day) || 0)
    walks.set(a.day, seconds)
    if (seconds >= 600) credit(a.day, 'walk')
  }
  for (const m of state.nutrition_logs || []) {
    if (m.day >= start && m.day <= today)
      protein.set(m.day, (protein.get(m.day) || 0) + (m.protein_g || 0))
  }
  for (const [day, grams] of protein) {
    const target = nutritionTargets({...state, nutrition_logs: []}, day)?.protein_g
    if (target && grams >= target) credit(day, 'protein')
  }
  for (let i = 0; i < 90; i++) {
    const day = plus(today, -i)
    if (readHydration(day, state.profile) >= 8) credit(day, 'hydrate')
  }
  return byDay
}

export function checkinStripHTML({ state, goal, esc, ic, lang = 'en', today = iso(Date.now()) }) {
  const checkins = state.checkins || []
  const defs = state.habit_defs?.items || DEFAULT_HABITS
  const cur = todayCheckin(checkins, today)
  const earned = earnedHabits(state, today).get(today) || new Set()
  const restDays = protectedDays(checkins)
  const trainDays = activeTrainingDays(state.workouts, state.timed_sessions)
  const strength = habitStrength(trainDays, {
    today,
    targetPerWeek: goal || 3,
    restDays,
  })
  const auto = automaticity(trainDays)
  const lowEnergy = cur.readiness === 'tired' || cur.readiness === 'sore'
  const activeLife = cur.life_status || (cur.rest_day ? 'resting' : '')
  const lifeObj = LIFE_STATES.find((x) => x.id === activeLife)
  const wCopy = warmCopy(lang)
  const isBreakReturn = returningAfterBreak(trainDays, today)

  const headline =
    auto.days === 0
      ? 'How do you feel today?'
      : `Habit strength ${strength}%`
  const subline =
    auto.days === 0
      ? ''
      : `${auto.days} active ${auto.days === 1 ? 'day' : 'days'} · ${auto.stage} (${auto.days}/66)`
  const warmthLine =
    auto.days === 0
      ? (lang.startsWith('en') ? 'Pick your energy level and check off small daily wins.' : wCopy.day1)
      : isBreakReturn
        ? wCopy.welcomeBack
        : wCopy.steady

  return `<section class="hbCard" id="hbCard" aria-label="Daily readiness and habits">
    <div class="hbTop">
      <div>
        <span class="hbEyebrow" lang="${esc(lang)}">${esc(t(lang, 'dailyRhythm'))}</span>
        <strong>${headline}</strong>
        ${subline ? `<small>${subline}</small>` : ''}
      </div>
      <button type="button" class="hbRest ${activeLife ? 'on' : ''}" data-hb-rest aria-pressed="${Boolean(activeLife)}" lang="${esc(lang)}">
        ${lifeObj ? lifeObj.label + ' · Protected' : esc(t(lang, 'markRest'))}
      </button>
    </div>
    <p class="hbWarmth" lang="${esc(lang)}">${esc(warmthLine)}</p>
    <div class="hbReadiness" role="group" aria-label="How your body feels today">
      ${READINESS.map(
        (r) =>
          `<button type="button" class="hbFeel ${cur.readiness === r.id ? 'on' : ''}" data-hb-feel="${r.id}" aria-pressed="${cur.readiness === r.id}"><b>${esc(t(lang, r.id))}</b><small lang="en">${r.hint}</small></button>`,
      ).join('')}
    </div>
    ${
      lowEnergy && !activeLife
        ? `<div class="hbGentle" role="status">
            <span>Body feels ${esc(cur.readiness)} today. Keep your rhythm without burnout.</span>
            <button type="button" class="link" data-do="lightRecovery">Switch to light day ${ic('next')}</button>
          </div>`
        : lifeObj
          ? `<div class="hbGentle ok" role="status">
              <span>${esc(lifeObj.msg)}</span>
            </div>`
          : ''
    }
    <div class="hbRow" aria-label="Daily movement and recovery habits">
      ${defs
        .map((h) => {
          const derived = earned.has(h.id) && !cur.habits.includes(h.id)
          const on = derived || cur.habits.includes(h.id)
          return `<button type="button" class="hbChip ${on ? 'on' : ''}" data-hb-item="${esc(h.id)}" ${derived ? 'disabled' : ''} aria-pressed="${on}">${on ? ic('tick') : ic('plus')}<span>${esc(h.label)}${derived ? ' · Auto' : ''}</span></button>`
        })
        .join('')}
      ${defs.length < 12 ? '<button type="button" class="hbChip" data-hb-add>+ Custom habit</button>' : ''}
    </div>
    <div class="hbAutoRow">
      <label><input type="checkbox" data-hb-auto ${autoEnabled(state) ? 'checked' : ''}><span>Auto-credit walks, hydration &amp; protein goal</span></label>
    </div>
    <div class="hbLifeRow"  role="group" aria-label="Life status protection">
      ${LIFE_STATES.map(
        (ls) =>
          `<button type="button" class="hbLifeBtn ${activeLife === ls.id ? 'on' : ''}" data-hb-life="${ls.id}" aria-pressed="${activeLife === ls.id}">${ls.label}</button>`,
      ).join('')}
    </div>
  </section>`
}

export function bindCheckinStrip({ state, api, esc, notice, rerender, today = iso(Date.now()) }) {
  const card = document.getElementById('hbCard')
  if (!card) return
  const toggle = card.querySelector('[data-hb-auto]')
  if (toggle) toggle.onchange = () => {
    try { localStorage.setItem('gfAutoHabits:' + state.profile, toggle.checked ? '1' : '0') }
    catch { notice('Device preferences are unavailable.') }
    rerender()
  }
  let saving = false
  async function commit(mutate, sound = 'tick') {
    if (saving) return
    const list = state.checkins || []
    const cur = todayCheckin(list, today)
    const next = {
      day: today,
      readiness: cur.readiness || '',
      rest_day: !!cur.rest_day,
      life_status: cur.life_status || '',
      habits: [...(cur.habits || [])],
      note: cur.note || '',
    }
    mutate(next)
    const revision = crypto.randomUUID().replace(/-/g, '')
    const payload = {
      ...next,
      revision,
      base: cur.revision || null,
      profile: state.profile,
    }
    saving = true
    card.classList.add('hbBusy')
    try {
      await api('training/checkin', payload, 'PUT')
      if (sound === 'confirm') tactile.confirm()
      else tactile.tick()
      const empty = !(
        next.readiness ||
        next.rest_day ||
        next.life_status ||
        next.habits.length ||
        next.note.trim()
      )
      const rest = (state.checkins || []).filter((c) => c.day !== today)
      state.checkins = empty ? rest : [{ ...next, revision }, ...rest]
      rerender()
    } catch (e) {
      notice(e.message || 'Could not save daily check-in.')
    } finally {
      saving = false
      card.classList.remove('hbBusy')
    }
  }
  card.onclick = (e) => {
    const feel = e.target.closest('[data-hb-feel]')
    if (feel) {
      const val = feel.dataset.hbFeel
      void commit((n) => {
        n.readiness = n.readiness === val ? '' : val
        if (n.readiness && n.life_status === 'resting') {
          n.rest_day = false
          n.life_status = ''
        }
      }, 'tick')
      return
    }
    const rest = e.target.closest('[data-hb-rest]')
    if (rest) {
      void commit((n) => {
        const turningOff = n.rest_day || Boolean(n.life_status)
        n.rest_day = !turningOff
        n.life_status = turningOff ? '' : 'resting'
        if (n.rest_day) n.readiness = ''
      }, 'confirm')
      return
    }
    const life = e.target.closest('[data-hb-life]')
    if (life) {
      const val = life.dataset.hbLife
      void commit((n) => {
        const same = n.life_status === val || (val === 'resting' && n.rest_day && !n.life_status)
        n.life_status = same ? '' : val
        n.rest_day = !same
        if (!same) n.readiness = ''
      }, 'confirm')
      return
    }
    const addBtn = e.target.closest('[data-hb-add]')
    if (addBtn) {
      const label = (window.prompt?.('Add a daily habit (e.g. Evening walk, 10-min stretch, Vitamin D):') || '').trim().slice(0, 32)
      if (!label) return
      const curDefs = state.habit_defs?.items?.length ? [...state.habit_defs.items] : [...DEFAULT_HABITS]
      if (curDefs.length >= 12) {
        notice('Up to 12 daily habits supported.')
        return
      }
      const slug = 'custom_' + Date.now().toString(36).slice(-5)
      const nextItems = [...curDefs, { id: slug, label }]
      void api(
        'training/habit-defs',
        { profile: state.profile, revision: crypto.randomUUID().replace(/-/g, ''), base: state.habit_defs?.revision || null, items: nextItems },
        'PUT',
      )
        .then((saved) => {
          state.habit_defs = saved
          tactile.confirm()
          rerender()
          notice('Added daily habit: ' + label)
        })
        .catch((err) => notice(err.message || 'Could not add custom habit.'))
      return
    }
    const item = e.target.closest('[data-hb-item]')
    if (item) {
      const id = item.dataset.hbItem
      void commit((n) => {
        const i = n.habits.indexOf(id)
        if (i >= 0) n.habits.splice(i, 1)
        else n.habits.push(id)
      }, 'confirm')
    }
  }
}

export function habitProgressHTML({ state, goal, esc, today = iso(Date.now()) }) {
  const checkins = state.checkins || []
  const defs = state.habit_defs?.items || DEFAULT_HABITS
  const restDays = protectedDays(checkins)
  const trainDays = activeTrainingDays(state.workouts, state.timed_sessions)
  const trainScore = habitStrength(trainDays, {
    today,
    targetPerWeek: goal || 3,
    restDays,
  })
  const auto = automaticity(trainDays)
  const rs = readinessSummary(checkins, state.workouts)
  const earned = earnedHabits(state, today)
  const bars = defs
    .map((h) => {
      const days = checkins.filter((c) => c.habits?.includes(h.id)).map((c) => c.day)
      for (const [day, ids] of earned) if (ids.has(h.id)) days.push(day)
      const pct = habitStrength(days, { today, targetPerWeek: 7, restDays })
      return `<div class="hbBar"><span>${esc(h.label)}</span><meter min="0" max="100" value="${pct}"></meter><b>${pct}%</b></div>`
    })
    .join('')

  return `<section class="box hbProgress" aria-label="Habit strength and automaticity">
    <div class="between">
      <div>
        <span class="hbEyebrow">Consistency</span>
        <h3>Habit strength · ${trainScore}%</h3>
      </div>
      <span class="hbStage">${esc(auto.stage)} · ${auto.days}/66 days</span>
    </div>
    <p class="hbSub">Built on steady weeks, not fragile streaks. Rest, travel, and festival days pause decay automatically.</p>
    <div class="hbAutoTrack" aria-label="66-day automaticity progress">
      <div class="hbAutoFill" style="width:${auto.pct}%"></div>
    </div>
    <div class="hbBars">${bars}</div>
    ${
      rs.trainedFreshOrSteady + rs.trainedTiredOrSore > 0
        ? `<small class="hbNote">Logged ${rs.trainedFreshOrSteady} sessions feeling Fresh/Steady and ${rs.trainedTiredOrSore} sessions while Tired/Sore.</small>`
        : ''
    }
  </section>`
}

/* Peak-End Editorial Session Stamp (Flighty + Identity Reflection + Tomorrow Open Loop) */
export function readStampMeta(workoutId) {
  try {
    return JSON.parse(localStorage.getItem('gfStamp:' + workoutId) || '{}')
  } catch {
    return {}
  }
}

export function saveStampMeta(workoutId, patch) {
  try {
    const cur = readStampMeta(workoutId)
    localStorage.setItem('gfStamp:' + workoutId, JSON.stringify({ ...cur, ...patch }))
  } catch {}
}

export function sessionStampHTML({ workout, state, goal, lang = 'en', esc, today = iso(Date.now()) }) {
  if (!workout?.finished || workout.template) return ''
  const trainDays = activeTrainingDays(state.workouts, state.timed_sessions)
  const restDays = protectedDays(state.checkins || [])
  const score = habitStrength(trainDays, { today, targetPerWeek: goal || 3, restDays })
  const auto = automaticity(trainDays)
  const sets = workout.exercises.reduce((n, e) => n + (e.logs?.length || 0), 0)
  const meta = readStampMeta(workout.id)
  const wCopy = warmCopy(lang)
  return `<section class="gfStamp gfAtmoCard" id="gfStamp" data-workout-id="${esc(workout.id)}" aria-label="Session stamp">
    <canvas class="gfAtmoCanvas" data-atmosphere="kinetic" data-strength="${score}"></canvas>
    <div class="gfStampHead">
      <div class="gfStampRail">
        <span class="gfTickHead">Session stamp · Day ${Math.max(1, auto.days)} / 66</span>
        <div class="gfStampNum">${sets} ${sets === 1 ? 'set' : 'sets'} locked in</div>
        <p class="gfStampMsg" lang="${esc(lang)}">${esc(wCopy.stampLine)} Habit strength ${score}%.</p>
      </div>
    </div>
    <div class="gfStampGroup">
      <span class="mono">How did showing up feel?</span>
      <div class="gfStampChips" role="group" aria-label="Identity reflection">
        ${IDENTITY_TAGS.map(
          (tag) =>
            `<button type="button" class="gfStampChip ${meta.identity === tag ? 'on' : ''}" data-stamp-id="${esc(tag)}">${esc(tag)}</button>`,
        ).join('')}
      </div>
    </div>
    <div class="gfStampGroup">
      <span class="mono">Joint comfort check</span>
      <div class="gfStampChips" role="group" aria-label="Joint comfort">
        ${COMFORT_TAGS.map(
          (c) =>
            `<button type="button" class="gfStampChip ${meta.comfort === c.id ? 'on' : ''}" data-stamp-comfort="${esc(c.id)}">${esc(t(lang, c.id))}</button>`,
        ).join('')}
      </div>
    </div>
    <div class="gfStampGroup">
      <span class="mono">Tomorrow’s calm anchor</span>
      <div class="gfStampChips" role="group" aria-label="Tomorrow anchor">
        ${TOMORROW_ANCHORS.map(
          (a) =>
            `<button type="button" class="gfStampChip ${meta.tomorrow === a.id ? 'on' : ''}" data-stamp-next="${esc(a.id)}">${esc(a.label)}</button>`,
        ).join('')}
      </div>
    </div>
  </section>`
}

export function bindSessionStamp(root = document) {
  const el = root.getElementById ? root.getElementById('gfStamp') : document.getElementById('gfStamp')
  if (!el) return
  const wid = el.dataset.workoutId
  el.onclick = (e) => {
    const idBtn = e.target.closest('[data-stamp-id]')
    if (idBtn) {
      const val = idBtn.dataset.stampId
      saveStampMeta(wid, { identity: val })
      tactile.confirm()
      for (const b of el.querySelectorAll('[data-stamp-id]')) b.classList.toggle('on', b === idBtn)
      return
    }
    const cfBtn = e.target.closest('[data-stamp-comfort]')
    if (cfBtn) {
      const val = cfBtn.dataset.stampComfort
      saveStampMeta(wid, { comfort: val })
      tactile.tick()
      for (const b of el.querySelectorAll('[data-stamp-comfort]')) b.classList.toggle('on', b === cfBtn)
      return
    }
    const nxBtn = e.target.closest('[data-stamp-next]')
    if (nxBtn) {
      const val = nxBtn.dataset.stampNext
      saveStampMeta(wid, { tomorrow: val })
      tactile.tick()
      for (const b of el.querySelectorAll('[data-stamp-next]')) b.classList.toggle('on', b === nxBtn)
    }
  }
}
