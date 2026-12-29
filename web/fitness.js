import { mediaHelp, audioFormat } from './media-access.mjs'
import { openGuidedTour } from './tour.mjs'
import { resultRows, resultHeader, resultList, bindResults } from './workout-result.mjs'
import { bindPreview, formButton, formPanel, previewChoice } from './form-preview.mjs'
import { hold, take, remap, validStops, switchPanel, returnStrip, waitingReview } from './lift-switch.mjs'
import {sessionLog} from './session-log.mjs'
import { openSheet } from './plan-sheet.mjs'
import { showWorkoutBar, canRestoreBar, sameLoadAtSet, loadContext } from './workout-bar.mjs'
import { linkedDevices } from './companions.mjs'
import { tailor, tailorButton } from './tailor.mjs'
import { recapLinks, reviewRemaining } from './remaining.mjs'
import { exportTime, timeFields, agenda, bookingCard, byDate, copyPlan, planDate, bindDate, dateLabel, validDay, pickForDay, plannedLabel } from './appointments.mjs'
import { setPad } from './set-pad.mjs'
import { openMessage } from './message.mjs'
import { openTimed, timedEntry } from './timed.mjs'
import { finishReview } from './finish-review.mjs'
import { bindLiveRack } from './live-rack.mjs'
import { bindRackEditor, checkRackPlan, rackKind, readStock, loadAtMost } from './rack-fit.mjs'
import {
  planControls,
  makeQuick,
  readyForStart,
  showTiming,
  finishDialog,
  suggestion,
} from './quick-plan.mjs'
import { lastSequence, setType, showDrops, suffix, tagged, typeOptions } from './set-types.mjs'
import { notebookView } from './notebook.mjs'
import { liveBoard } from './live-sets.mjs'
import { draftStore } from './workout-drafts.mjs'
import { draftDialog, recoveryControl } from './draft-dialog.mjs'
import { trainingReport } from './training-report.mjs'
import { liftLabel } from './lift-languages.mjs'
import { mountReview, progressIntro } from './training-review.mjs'
import { installPersonal, personal, movementForm } from './personal.mjs'
import { weekEntry, weeklyView, weeklyReport as volumeReport } from './weekly.mjs'
import './set-guide.mjs'
import { bindCheck } from './set-check.mjs'
import { setSheet } from './set-sheet.mjs'
import { openComposer, buildSession } from './compose.mjs'
import { chooseSetup, kitTitles, compareSetup } from './setups.mjs'
let beginPlan
import { openMeasurements, measurementEntry } from './measurements.mjs'
import { openIntegrations, integrationsEntry } from './integrations.mjs'
import { openFuel } from './fuel.mjs'
import {
  resolutionTodayHTML,
  openResolutionDialog,
  weeklyBriefHTML,
  bindWeeklyBrief,
} from './resolution.mjs'
import { openCoachHub, coachHubEntry } from './coach-hub.mjs'
import {
  refreshAuthStatus,
  getAuthInfo,
  firstNameOf,
  accountPillHTML,
  recapAccountNudgeHTML,
  openAccountDrawer,
} from './account-drawer.mjs'
import {
  refreshDemoAccounts,
  getDemoInfo,
  demoMenuButtonHTML,
  bindDemoMenu,
} from './demo-menu.mjs'
import {
  simpleModeEnabled,
  setSimpleMode,
  readGuards,
  readDiscomfortLog,
  comfortCardHTML,
  bindComfortCard,
  LONGEVITY_ROUTINES,
  adaptLongevityRoutine,
  openSimpleRunner,
  openPostMealWalk,
} from './comfort.mjs'
import { t } from './i18n.mjs'
import { openCallAlerts, callAlertsEntry } from './call-alerts.mjs'
import { suggestProgression, buildWarmupPyramid } from './progression-engine.mjs'
import { muscleMapHTML, bindMuscleMap } from './muscle-map.mjs'
import {
  slipRecoveryHTML,
  bindSlipRecovery,
  journeyMapHTML,
  bindJourneyMap,
  MICRO_WIN_ROUTINE,
} from './slip-recovery.mjs'
import { iso } from './program.mjs'
import { bindUnits, fromKg, readUnit, toKg } from './load-units.mjs'
import { chooseDumbbells, matchPick } from './dumbbells.mjs'
import { equipment, readKits, equipmentReview, fromEditor, toEditor } from './gear.mjs'
import { activeRows, estimate, showFit, timeStatus, clockLabel } from './time-plan.mjs'
import { dashboard, pending, inspectDay, rotation } from './today.mjs'
import { openCorrection } from './corrections.mjs'
import { journal } from './journal.mjs'
import { calendar, weekStrip, record as logPast } from './calendar.mjs'
import { restAfterReview, previewRest } from './voice-review.mjs'
import { voiceSheet } from './voice-log.mjs'
import { voiceStripHTML, openVoiceCoach } from './voice-ux.mjs'
import { openLiveCoach } from './live-coach.mjs'
import {
  checkinStripHTML,
  bindCheckinStrip,
  habitProgressHTML,
  sessionStampHTML,
  bindSessionStamp,
  todayCheckin,
} from './habit-engine.mjs'
import { paintAllAtmospheres } from './atmosphere.mjs'
import * as tactile from './tactile.mjs'
import { still as still3d } from './kinetics/player.mjs'
const REAL_ATHLETE_FALLBACK = {
  squat: 'front', chair: 'front', goblet: 'front', boxsquat: 'front',
  calf: 'calfm', march: 'walk', walk: 'walk',
  push: 'dip', wall: 'dip', knees: 'dip', floor: 'dip', pushup: 'dip', wallpush: 'dip', kneepush: 'dip',
  plank: 'hip', bridge: 'hip', crunch: 'hip', deadbug: 'hip', birddog: 'hip',
  stepup: 'lunge', split: 'lunge', revlunge: 'lunge',
  kb: 'hinge', rdl: 'hinge', goodmorning: 'hinge',
  mshoulder: 'ohp', arnold: 'ohp',
}
const still = (id) => (REAL_ATHLETE_FALLBACK[id] ? `/demos/${REAL_ATHLETE_FALLBACK[id]}.jpg` : `/demos/front.jpg`)
import { openRecords, recordHighlights } from './records.mjs'
import { liftGoals } from './goals.mjs'
let targets
import { follow } from './follow.mjs'
import { guided, recoverPace } from './pace.mjs'
import { openRestClock, restDeadline } from './rest-clock.mjs'
import { openWatchHud } from './watch-hud.mjs'
import { vitalityRingsHTML, fuelEnabled, setFuelEnabled } from './vitality-rings.mjs'
import { openWarmups } from './warmup.mjs'
import { openNext, validRule, ruleFields, readRule, bindRule } from './next-session.mjs'
import { resizeSteps, setPlanFields, bindSetPlans } from './lifting.mjs'
import { benchmarks, renderLoads, importHistory } from './history.mjs'
import { recoverWrite, readReply } from './recovery.mjs'
import { offlineLog, clearOffline } from './sync.mjs'
import {
  partner,
  open,
  following,
  link,
  unlink,
  shift,
  dropRemaining,
  replaceRemaining,
  matching,
  sessionMillis,
  repHistory,
} from './lifting.mjs'
import { openReview } from './review.mjs'
let cleanupPage, liveRack, unitDispose
function reviewClip(session = false) {
  openReview({
    page,
    pop,
    b,
    ic,
    esc,
    session,
    movement: session ? work.exercises[index].id : null,
    ex,
    hearGuidance,
    silence,
    language: names[lang],
    attach: (fn) => {
      if (session) closeTask = fn
      else cleanupPage = fn
    },
    add: (n, edited, seconds) => {
      if (seconds) {
        const move = work.exercises[index].id
        settings.coach ??= {}
        settings.coach[move] = { ...settings.coach[move], seconds }
        try {
          pref()
          notice('Guided sets · ' + seconds + ' s per rep saved for ' + ex[move][0])
        } catch {
          notice('Pace set until this page reloads. Device storage unavailable.')
        }
      }
      close()
      $('reps').value = n
      lastLog = 0
      source = edited ? 'manual' : 'camera'
      $('origin').textContent = edited
        ? 'Reviewed video · check your count before saving.'
        : 'Video estimate · review the count before saving.'
      stash()
    },
  })
}
import { club } from './club.mjs'
let studio
import {
  camera,
  modeFor,
  POSE_MODES,
  runPoseDemo,
  romPercent,
  DEMO_VIDEOS,
  readBodyCalibration,
  saveBodyCalibration,
  computeBodyProfile,
  calibrateFromPhotoFile,
} from './reps.mjs'
import { isDemoPreview, enterDemoPreview, exitDemoPreview } from './demo-preview.mjs'
if (location.hash.startsWith('#join=')) location.replace('/field.html' + location.hash)
const $ = (id) => document.getElementById(id),
  root = $('app'),
  dlg = $('modal'),
  esc = (v) => String(v ?? '').replace(/[&<>'"]/g, (c) => '&#' + c.charCodeAt(0) + ';')
const shapes = {
  find: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  offline: '<path d="M6 16a5 5 0 1 1 1-10 6 6 0 0 1 11 3 4 4 0 0 1 0 8M12 12v9m-4-4 4 4 4-4"/>',
  tune: '<path d="M3 6h6m4 0h8M3 18h10m4 0h4M3 12h2m4 0h12"/><circle cx="11" cy="6" r="2"/><circle cx="7" cy="12" r="2"/><circle cx="15" cy="18" r="2"/>',
  chain: '<path d="M10 7l2-2a5 5 0 0 1 7 7l-2 2m-3 3-2 2a5 5 0 0 1-7-7l2-2m1 6 8-8"/>',
  swap: '<path d="M4 7h16l-4-4m4 14H4l4 4"/>',
  play: '<path d="M6 3v18l15-9z" fill="currentColor" stroke="none"/>',
  next: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  mic: '<rect x="8" y="2" width="8" height="13" rx="4"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/>',
  dumb: '<path d="m6 6 12 12M4 10l6-6m4 16 6-6M2 8l6-6m8 20 6-6M2 2l1 1m18 18 1 1"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 11h18"/>',
  globe:
    '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  x: '<path d="M5 5l14 14M19 5 5 19"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  tick: '<path d="m4 12 5 5L20 6"/>',
  pencil: '<path d="M4 16 16 4l4 4L8 20l-5 1zm10-10 4 4"/>',
  stack: '<path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  cam: '<path d="M3 6h5l2-3h5l2 3h4v14H3z"/><circle cx="12" cy="13" r="4"/>',
  bars: '<path d="M3 10v4m4-8v12m5-16v20m5-15v10m4-7v4"/>',
  up: '<path d="M5 19 19 5M6 5h13v13"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  star: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  reset: '<path d="M4 10a8 8 0 1 1 2 8M4 4v6h6"/>',
}
const ic = (k) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
  shapes[k] +
  '</svg>'
const b = (k, label, cl = '', extra = '') =>
    '<button type="button" data-do="' +
    k +
    '" class="' +
    cl +
    '" ' +
    extra +
    '>' +
    label +
    '</button>',
  icon = (k, shape, label, cl = '') =>
    b(k, ic(shape), 'icon ' + cl, 'aria-label="' + esc(label) + '" title="' + esc(label) + '"')
const names = {
  'en-IN': 'English',
  'hi-IN': 'Hindi',
  'bn-IN': 'Bengali',
  'gu-IN': 'Gujarati',
  'ml-IN': 'Malayalam',
  'kn-IN': 'Kannada',
  'ta-IN': 'Tamil',
  'te-IN': 'Telugu',
  'mr-IN': 'Marathi',
  'pa-IN': 'Punjabi',
  'od-IN': 'Odia',
}
let lang = Object.hasOwn(names, localStorage.gfLanguage) ? localStorage.gfLanguage : 'en-IN'
try {
  const qs = new URLSearchParams(location.search)
  const qLang = qs.get('lang')
  if (qLang && Object.hasOwn(names, qLang)) {
    lang = qLang
    localStorage.gfLanguage = qLang
  }
  if (qs.get('simple') === '1') setSimpleMode(true)
  if (qs.get('chair') === '1') {
    const g = readGuards()
    saveGuards({ ...g, noFloor: true, nearSupport: true, breatheCues: true, seniorNutrition: true })
  }
  if (qs.has('simple') || qs.has('lang') || qs.has('chair')) {
    history.replaceState(history.state, '', location.pathname + location.hash)
  }
} catch {}
document.documentElement.lang = lang === 'od-IN' ? 'or-IN' : lang
if (simpleModeEnabled()) document.documentElement.dataset.simple = '1'
let state,
  ex,
  plans,
  work,
  index = 0,
  filter = 'All',
  sortIds = null,
  tab = 'today',
  timer,
  started,
  restEnd = 0,
  settings = JSON.parse(localStorage.gfPrefs || '{}'),
  tone,
  closeTask,
  rec,
  wait = false,
  errorTimer
let restAudio,
  restCaptions = {},
  maxTime = 0
let favorites = new Set(settings.fav || [])
const min = (sec) =>
  String(Math.floor(sec / 60)).padStart(2, '0') +
  ':' +
  String(Math.floor(sec % 60)).padStart(2, '0')
const time = () => Date.now(),
  day = (d) => new Date(d).toDateString(),
  fmt = (d) =>
    new Date(d).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      ...(new Date(d).getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}),
    }),
  week = () => {
    let d = new Date()
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
    return Array.from({ length: 7 }, (_, i) => {
      let a = new Date(d)
      a.setDate(a.getDate() + i)
      return a
    })
  }
const logs = (w) => w.exercises.flatMap((x) => x.logs),
  volume = (w) => logs(w).reduce((a, e) => a + e.reps * e.kg, 0),
  completed = () => state.workouts.filter((x) => x.finished),
  num = (x) => +x.toFixed(2),
  count = (p) => p.lines.reduce((n, x) => n + x[1], 0),
  pref = () => {
    settings.fav = [...favorites]
    localStorage.gfPrefs = JSON.stringify(settings)
  }
const photo = (n) => '/assets/fitness-' + n + '.jpg'
function notice(msg, receipt = false) {
  const slot = receipt && root.querySelector('.sessionReceipt')
  if (slot) slot.append($('toast'))
  else if ($('toast').parentNode !== document.body) document.body.append($('toast'))
  $('toast').textContent = msg
  $('toast').className = 'on'
  clearTimeout(errorTimer)
  errorTimer = setTimeout(() => ($('toast').className = ''), 4200)
}
async function online(path, body, method = body ? 'POST' : 'GET', marker) {
  if (!marker && method !== 'GET' && (path === 'program' || /^(training|nutrition|integrations|coach|calls|resolutions)(\/|$)/.test(path)))
    marker = state?.profile
  const file = body instanceof Blob
  let r = await fetch('/api/' + path, {
    method,
    headers: {
      'X-Gullyfit': '1',
      ...(marker ? { 'X-Training-Profile': marker } : {}),
      ...(!file && body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: file ? body : body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(
      path.includes('scan')
        ? 95000
        : path === 'training/restore' ? 120000
        : path === 'training' ? 30000
        : path === 'training/sync' ||
            path === 'training/timed' ||
            path === 'training/measurements' ||
            path === 'training/correction' ||
            path.startsWith('training/revision/')
          ? 4500
          : 48000,
    ),
  }).catch(() => {
    throw Object.assign(Error('Training server unavailable. Reconnect to continue.'), {
      network: true,
    })
  })
  return readReply(r, path, method, $('diskWarning'))
}
let tabId = crypto.randomUUID()
try {
  if (performance.getEntriesByType('navigation')[0]?.type === 'reload')
    tabId = sessionStorage.getItem('gf.writer') || tabId
  sessionStorage.setItem('gf.writer', tabId)
} catch {}
const drafts = draftStore(localStorage, tabId)
const followKey = (w) => 'gf.follow.' + state.profile + '.' + w.id
let donor = null
function pruneDrafts() {
  try {
    drafts.prune()
  } catch {}
}
pruneDrafts()
setInterval(pruneDrafts, 600000)
const deviceLog = offlineLog({
  b,
  pop,
  notice,
  online,
  exercise: (id) => ex[id],
  selection: () => {
    const selected =
      tab === 'session' && work && !work.finished ? work : state?.workouts.find((w) => !w.finished)
    const pick = selected || (tab === 'today' ? todayPick : null)
    if (!pick) return null
    const ids = selected ? selected.exercises.map((e) => e.id) : pick.lines.map((e) => e[0])
    return {
      lang,
      name: names[lang],
      title: pick.title,
      ids: [...new Set(ids)].filter((id) => !personal(id)),
    }
  },
})
// Attach only while a workout write is unconfirmed. Some mobile browsers
// skip beforeunload entirely, so keep the input checkpoint as well.
async function savingWorkout(write) {
  const warn = (e) => {
    e.preventDefault()
    e.returnValue = true
  }
  clearTimeout(errorTimer)
  $('toast').textContent = ''
  $('toast').className = ''
  window.addEventListener('beforeunload', warn)
  try {
    return await write()
  } finally {
    window.removeEventListener('beforeunload', warn)
  }
}
const api = (path, ...args) =>
  path === 'training/correction' || path === 'training/timed'
    ? savingWorkout(() => deviceLog.other(path, ...args))
    : deviceLog.other(path, ...args)
const reload = async () => {
  const result = await deviceLog.load()
  state = {
    profile: result.profile,
    goals: result.goals ?? [],
    weekly: result.weekly ?? null,
    setups: result.setups ?? null,
    personal: result.personal ?? [],
    measurements: result.measurements ?? [],
    timed_sessions: result.timed_sessions ?? [],
    checkins: result.checkins ?? [],
    habit_defs: result.habit_defs ?? null,
    biometrics: result.biometrics ?? [],
    nutrition_profile: result.nutrition_profile ?? null,
    nutrition_logs: result.nutrition_logs ?? [],
    nutrition_presets: result.nutrition_presets ?? [],
    resolution: result.resolution ?? null,
    weekly_brief: result.weekly_brief ?? null,
    program: result.program,
    ready: result.ready,
    workouts: result.workouts.filter((w) => !w.template),
    templates: result.workouts.filter((w) => w.template && !w.planned_for),
    bookings: result.workouts.filter((w) => w.template && w.planned_for),
  }
  if (ex) installPersonal(ex, state.personal)
  isBrowsing()
}
async function savePersonal(data) {
  const profile = state.profile
  const rows = await api('training/movements', { ...data, profile }, 'PUT')
  if (profile !== state.profile) throw Error('Your profile changed. Reload first.')
  state.personal = rows
  installPersonal(ex, rows)
  return data.id ? rows.find((r) => r.id === data.id) : rows[0]
}
function personalDialog({ row, initial, done, back }) {
  pop(row ? 'Edit exercise' : 'New exercise', '<div id="personalForm"></div>')
  movementForm($('personalForm'), {
    ex,
    esc,
    save: savePersonal,
    initial,
    row,
    done: (item) => {
      close()
      done(item)
    },
    cancel: back
      ? () => {
          close()
          back()
        }
      : null,
  })
}
let cueRequest = 0
async function hearGuidance(move, dest, active = () => true) {
  const code = lang,
    inside = dlg.contains(dest)
  const visible = () => dest.isConnected && lang === code && inside === dlg.open &&
    !document.hidden && request === cueRequest && active()
  if (tone && dest.contains(tone)) {
    if (!tone.paused) tone.pause()
    else await tone.play()
    return
  }
  silence()
  const request = cueRequest
  dest.textContent = 'Loading ' + names[code] + ' cue…'
  try {
    const { text } = await api('training/guide', { move, lang: code })
    if (!visible()) return
    const line = dest.id === 'fpNote' ? $('fpText') : dest
    line.lang = code
    line.textContent = text
    const audio = await api('training/audio', { move, lang: code })
    if (!visible()) return
    const player = document.createElement('span')
    player.className = 'coachPlayer'
    player.lang = 'en'
    const sound = new Audio(URL.createObjectURL(audio))
    sound.controls = true
    sound.setAttribute('aria-label', names[code] + ' coaching for ' + ex[move][0])
    const speed = document.createElement('select')
    speed.setAttribute('aria-label', 'Speech speed')
    for (const value of [0.75, 1, 1.25, 1.5])
      speed.add(new Option(value + '×', value, false, value === (settings.speechRate || 1)))
    speed.onchange = () => {
      sound.playbackRate = +speed.value
      settings.speechRate = sound.playbackRate
      pref()
    }
    sound.playbackRate = +speed.value
    player.append(sound, speed)
    if (dest.id === 'fpNote') dest.replaceChildren(player)
    else dest.append(player)
    tone = sound
    await sound.play().catch(() => {
      if (visible()) notice('Tap play to hear the cue.')
    })
  } catch {
    if (!visible()) return
    if (dest.textContent.startsWith('Loading')) dest.textContent = ex[move][3]
    throw Error('Audio unavailable. Reconnect to hear this cue or save it for offline use.')
  }
}

function silence() {
  ++cueRequest
  if ($('fpNote')?.textContent.startsWith('Loading ')) $('fpNote').replaceChildren()
  restAudio?.pause()
  if (tone) {
    tone.pause()
    tone.closest('.coachPlayer')?.remove()
    URL.revokeObjectURL(tone.src)
    tone = null
  }
}
function clearMedia(leaving = false) {
  silence()
  closeTask?.(leaving)
  closeTask = null
  if (rec) {
    rec.onstop = null
    if (rec.state === 'recording') rec.stop()
    rec.stream.getTracks().forEach((t) => t.stop())
    rec = null
  }
}
function close() {
  if (paused) {
    paused = false
    started = time()
    stash()
  }
  clearMedia()
  if (dlg.open) dlg.close()
  dlg.innerHTML = ''
}
function pop(title, html) {
  close()
  dlg.innerHTML =
    '<div class="between"><h2>' +
    esc(title) +
    '</h2>' +
    icon('close', 'x', lang === 'en-IN' ? 'Close' : t(lang, 'cancel')) +
    '</div>' +
    html +
    '<p class="err" id="err" role="alert"></p>'
  dlg.setAttribute('aria-label', title)
  dlg.showModal()
  dlg.scrollTop = 0
}
dlg.oncancel = (e) => {
  e.preventDefault()
  if (!dlg.inert) close()
}
function currentTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}
function applyTheme(next) {
  const theme = next === 'dark' ? 'dark' : 'light'
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem('gfThemeV3', theme)
  } catch {}
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0c0f14' : '#fbfbfa')
  const btn = $('themeBtn')
  if (btn) {
    btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to Silk Gallery Light' : 'Switch to Evening Slate Dark')
    btn.title = theme === 'dark' ? 'Silk Gallery Light' : 'Evening Slate Dark'
    btn.innerHTML =
      theme === 'dark'
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>'
  }
  requestAnimationFrame(() => paintAllAtmospheres(document))
}
function top(where) {
  tab = where
  const simple = simpleModeEnabled()
  const navItems = simple
    ? [
        ['today', t(lang, 'today'), 'home'],
        ...(fuelEnabled() ? [['fuel', t(lang, 'fuel'), 'clock']] : []),
        ['moves', t(lang, 'moves'), 'dumb'],
        ['progress', t(lang, 'myRhythm'), 'bars'],
      ]
    : [
        ['today', t(lang, 'today'), 'home'],
        ['program', t(lang, 'program'), 'calendar'],
        ['library', t(lang, 'library'), 'stack'],
        ...(fuelEnabled() ? [['fuel', t(lang, 'fuel'), 'clock']] : []),
        ['moves', t(lang, 'moves'), 'dumb'],
        ['progress', t(lang, 'progress'), 'bars'],
      ]
  const dockItems = navItems
  const theme = currentTheme()
  const themeSvg =
    theme === 'dark'
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>'
  $('top').innerHTML =
    '<div class="wrap topbar"><a class="logo" href="/"><span class="cadenceMark" aria-hidden="true"><i></i><i></i><i></i></span>GullyFit</a><nav>' +
    navItems.map(([id, t]) => b(id, t, id === where ? 'active' : '')).join('') +
    '</nav><div class="utils"><label class="language">' +
    ic('globe') +
    '<select aria-label="Coach language" id="language">' +
    Object.entries(names)
      .map(
        ([k, v]) =>
          '<option ' + (k === lang ? 'selected ' : '') + 'value="' + k + '">' + v + '</option>',
      )
      .join('') +
    '</select>' +
    ic('down') +
    '</label>' +
    '<button type="button" class="icon" id="themeBtn" aria-label="' +
    (theme === 'dark' ? 'Switch to Silk Gallery Light' : 'Switch to Evening Slate Dark') +
    '" title="' +
    (theme === 'dark' ? 'Silk Gallery Light' : 'Evening Slate Dark') +
    '">' +
    themeSvg +
    '</button>' +
    b('offlineInfo', ic('offline'), 'icon', 'aria-label="Offline training" id="offlineBtn"') +
    icon('prefs', 'pencil', 'Training preferences') +
    demoMenuButtonHTML(getDemoInfo(), simple, esc) +
    accountPillHTML(getAuthInfo(), simple, esc) +
    '</div></div>'
  bindDemoMenu({ esc, notice })
  const dock = $('bottomDock')
  if (dock) {
    dock.hidden = where === 'session'
    dock.innerHTML = dockItems
      .map(([id, label, glyph]) =>
        b(id, ic(glyph === 'home' ? 'play' : glyph) + '<span>' + label + '</span>', id === where ? 'active' : ''),
      )
      .join('')
  }
  $('themeBtn').onclick = () => {
    tactile.tick()
    applyTheme(currentTheme() === 'dark' ? 'light' : 'dark')
  }
  $('language').onchange = (e) => {
    lang = e.target.value
    if (dlg.open && $('vcText')) close()
    document.documentElement.lang = lang === 'od-IN' ? 'or-IN' : lang
    localStorage.gfLanguage = lang
    if ($('cpLang')) $('cpLang').textContent = names[lang]
    silence()
    if ($('reviewLang')) {
      $('reviewLang').textContent = names[lang]
      $('reviewSpeech').textContent = ''
      $('cueWarning').textContent = ''
    }
    if (tab === 'today') home(todayBrowsing)
    else top(tab)
    const guideBox = dlg.open && dlg.querySelector('[data-guide-move]')
    if (guideBox) {
      const gid = guideBox.dataset.guideMove
      guideBox.querySelector('.secondName')?.remove()
      const label = secondName(gid)
      if (label) guideBox.insertAdjacentHTML('afterbegin', label)
    }
    const heading = root.querySelector('.liftHeader h1')
    if (tab === 'session' && heading && work?.exercises[index]) {
      heading.parentElement.querySelector('.secondName')?.remove()
      heading.insertAdjacentHTML('afterend', secondName(work.exercises[index].id))
    }
    $('lookup')?.dispatchEvent(new Event('coachlanguage'))
    notice(names[lang] + ' coaching selected')
    if ($('cueText')) $('cueText').textContent = ''
  }
}
let navPopping = false
function page(where, html) {
  liveRack?.dispose()
  liveRack = null
  unitDispose?.()
  unitDispose = null
  cleanupPage?.()
  cleanupPage = null
  close()
  clearInterval(timer)
  const prevTab = tab
  top(where)
  if (
    !navPopping &&
    prevTab &&
    prevTab !== where &&
    ['today', 'program', 'library', 'moves', 'progress', 'compose', 'calendar'].includes(where)
  ) {
    try {
      history.pushState({ gfTab: where }, '', location.pathname + location.search)
    } catch {}
  }
  // Keep keyboard and visual navigation in the same order on a small screen.
  const compactNav = matchMedia('(max-width: 850px)')
  const placeNav = () => {
    const anchor = where === 'session' && compactNav.matches ? $('foot') : $('diskWarning')
    if ($('top').nextElementSibling !== anchor) document.body.insertBefore($('top'), anchor)
  }
  placeNav()
  if (where === 'session') {
    compactNav.addEventListener('change', placeNav)
    cleanupPage = () => compactNav.removeEventListener('change', placeNav)
  }
  deviceLog.render()
  $('foot').innerHTML =
    '<div class="between wrap"><span>' +
    ic('lock') +
    ' Private training log</span>' +
    b('privacy', 'Privacy & data', 'link') +
    '</div>'
  if (root.contains($('toast'))) document.body.append($('toast'))
  root.className = 'wrap ' + where
  root.innerHTML = html
  showBar()
  requestAnimationFrame(() => paintAllAtmospheres(root))
  scrollTo(0, 0)
}
const info = (p) =>
  '<div class="facts"><span>' +
  ic('clock') +
  '~' +
  p.minutes +
  ' min</span><span>' +
  ic('stack') +
  p.lines.length +
  (p.lines.length === 1 ? ' exercise' : ' exercises') +
  '</span><span>' +
  ic('dumb') +
  p.gear +
  '</span></div>'
function tiles(ps) {
  return (
    '<div class="cards">' +
    ps
      .map(
        (p) =>
          '<article><button type="button" class="tile" data-do="preview:' +
          esc(p.id) +
          '"><img src="' +
          photo(p.image) +
          '" alt=""><span class="tag">' +
          esc(p.gear) +
          '</span><div><h3>' +
          esc(p.title) +
          '</h3><span>' +
          ic('clock') +
          '~' +
          p.minutes +
          ' min <i></i> ' +
          p.lines.length +
          ' exercises</span></div></button>' +
          icon(
            'fav:' + p.id,
            'star',
            favorites.has(p.id) ? 'Unsave ' + p.title : 'Save ' + p.title,
            favorites.has(p.id) ? 'saved' : '',
          ) +
          '</article>',
      )
      .join('') +
    '</div>'
  )
}
let todayPick, featuredDefaults, todayBrowsing = false
let quickQuery = null,
  quickView = null
function reviseQuick(changes, focusId) {
  if (!quickView || tab !== 'today' || !$('quickKit')) return
  quickQuery = { ...quickView.q, turn: 0, ...changes }
  home(true)
  if (focusId) $(focusId)?.focus({ preventScroll: true })
}
function changeQuick(e) {
  if (wait || !quickView) return
  const key = e.target.id
  reviseQuick(
    key === 'quickKit'
      ? { kit: e.target.value }
      : key === 'quickFocus'
        ? { focus: e.target.value }
        : { minutes: +e.target.value, until: null },
    key,
  )
}
async function startQuick() {
  const view = quickView,
    result = view?.result
  if (!result?.plan || !$('quickKit') || tab !== 'today') return
  const owner = state.profile
  const controls = document.querySelector('.qpControls')
  controls.inert = true
  try {
    await reload()
    if (view !== quickView || !controls.isConnected || tab !== 'today') return
    const saved = readKits(state.profile)
    if (
      owner !== state.profile ||
      state.workouts.some((w) => !w.finished) ||
      JSON.stringify(saved) !== view.saved ||
      view.revision !== quickRevision()
    ) {
      quickQuery = null
      home()
      notice('Your training changed. Review Today before starting.')
      return
    }
    if (!readyForStart(result)) {
      home(true)
      notice('Time has changed. Review the updated workout.')
      return
    }
    await start(result.plan, false, result.until)
    quickQuery = null
  } finally {
    controls.inert = false
  }
}
function quickRevision() {
  return JSON.stringify([
    state.program?.id,
    state.program?.version,
    state.setups?.revision,
    state.goals,
    state.workouts.map((w) => [w.id, w.version, w.finished]),
  ])
}
function secondName(id) {
  const label = liftLabel(id, lang)
  return label ? '<span lang="' + esc(lang) + '" class="secondName">' + esc(label) + '</span>' : ''
}
function home(browse = false) {
  todayBrowsing = browse === true
  const recent = completed(),
    unfinished = state.workouts.filter((w) => !w.finished),
    live = unfinished[0],
    days = week(),
    done = new Set(recent.map((w) => day(w.updated * 1000))),
    n = days.filter((d) => done.has(day(d))).length
  const goal = state.program?.days.length || settings.days || 3
  const gear = settings.gear || ''
  const choices = plans.filter((x) => !gear || x.gear === gear)
  const recommended = browse && quickQuery ? null : studio.upNext()
  const items = state.setups?.items || []
  const primary = !live && !state.program && browse !== true && items[0]
  const built =
    primary &&
    buildSession(primary, { ex, history: recent, goals: state.goals, coach: settings.coach })
  const adaptive =
    primary && !built.error
      ? {
          ...built,
          title: primary.name,
          gear: kitTitles[primary.kit],
          minutes: Math.ceil(built.seconds / 60),
          image: {
            Gym: 0,
            Dumbbells: 5,
            Bodyweight: 3,
            Chair: 9,
            Custom: primary.equipment.includes('db') ? 5 : primary.equipment.length ? 7 : 3,
          }[primary.kit],
          setupId: primary.id,
          comparison: compareSetup(built.lines, recent, primary.id)?.first,
        }
      : null
  const instant = !live && !recommended && !adaptive && !built?.error
  const guards = readGuards()
  const gentleHeroNeeded = !live && !state.program && !quickQuery && !gear && (simpleModeEnabled() || guards.noFloor || guards.nearSupport)
  const gentlePlan = gentleHeroNeeded
    ? (() => {
        const base = adaptLongevityRoutine(LONGEVITY_ROUTINES[1], guards)
        return {
          id: 'longevity_stairs',
          title: base.title,
          gear: base.gear,
          minutes: base.minutes,
          rest: 45,
          image: 9,
          lines: base.lines,
          isLongevity: true,
        }
      })()
    : null
  const preset = gentlePlan || choices.find((x) => x.id !== recent[0]?.plan) || choices[0] || plans[0]
  const saved = readKits(state.profile)
  const profileKits = saved.place
    ? Object.fromEntries(Object.entries(saved.presets).map(([k, v]) => ['saved' + k, v]))
    : {}
  const initial = {
    kit: saved.place ? 'saved' + saved.place : preset.gear,
    minutes: preset.minutes,
    focus: { 5: 'Upper', 7: 'Lower', 6: 'Back' }[preset.image] || 'Full',
    turn: 0,
    until: null,
  }
  const q = quickQuery || initial
  const dynamic = instant && (browse === true || !recent.length) && (quickQuery || saved.place)
  const result = dynamic
    ? makeQuick(q, {
        ex,
        history: recent,
        goals: state.goals,
        coach: settings.coach,
        program: state.program,
        profileKits,
      })
    : null
  const p = recommended || adaptive || result?.plan || preset
  featuredDefaults =
    !live && !state.program && !recent.length && !adaptive
      ? { kit: p.gear, minutes: p.minutes }
      : null
  const weekState = studio.schedule()
  const hero = live
    ? { ...p, title: live.title, image: plans.find((q) => q.id === live.plan)?.image ?? 1 }
    : p
  const displayLive = live && { ...live, exercises: activeRows(live) }
  let recoverable = false
  if (live && drafts.enabled(state.profile) && !checkpoint(live)) {
    try {
      recoverable = drafts
        .candidates(state.profile, live)
        .some((row) => row.live.input || row.live.stops?.length || row.live.guidedDraft || row.follow)
    } catch {}
  }
  const active =
    live && pending(displayLive, checkpoint(live)?.index ?? live.cursor ?? Math.max(0, next(live)))
  const caption = active
    ? '<div class="dayLive"><progress aria-label="Working sets" max="' +
      active.total +
      '" value="' +
      active.logged +
      '"></progress><span>' +
      active.logged +
      ' of ' +
      active.total +
      ' sets logged' +
      (recoverable ? ' · Draft to review' : '') +
      (live.time_plan ? ' · ' + timeStatus(live, live.cursor ?? 0, settings.coach) : '') +
      '</span>' +
      (active.id
        ? '<b>' +
          esc(ex[active.id][0]) +
          ' · Set ' +
          active.number +
          ' · ' +
          active.reps +
          (active.reps === 1 ? ' rep' : ' reps') +
          (active.kg ? ' × ' + active.kg + ' kg' : '') +
          '</b>'
        : active.total === active.logged
          ? live.plan === 'freestyle'
            ? '<b>Continue lifting or finish</b>'
            : '<b>All sets logged · Review and finish</b>'
          : '') +
      '</div>'
    : ''
  const dateNext = recommended && fmt(new Date(weekState.dates[weekState.done] + 'T12:00:00'))
  const split = !weekState && !live && rotation(recent)
  const report =
    !live && browse !== true && recent.length && !simpleModeEnabled()
      ? dashboard({
          history: recent,
          templates: state.templates,
          ex,
          esc,
          b,
          ic,
          fmt,
          image: photo(plans.find((q) => q.id === recent[0].plan)?.image ?? 1),
          n,
          goal,
          mixed: state.timed_sessions.length > 0,
          program: weekState,
          planned: recommended || adaptive,
          split,
          when: dateNext,
        })
      : ''
  const weekDots = weekStrip(days, state.workouts, weekState, ic, state.timed_sessions, state.bookings)
  const details = live
    ? displayLive.exercises.map((t) => [t.id, t.sets, t.target, t.logs.length])
    : p.lines
  const realPosterFor = (id) =>
    ex[id][4]
      ? id
      : ({
          squat: 'front',
          chair: 'front',
          goblet: 'front',
          calf: 'calfm',
          march: 'walk',
          push: 'dip',
          wall: 'dip',
          knees: 'dip',
          floor: 'dip',
        }[id] || '')
  const lineup = details
    .map(
      ([id, sets, reps, count], i) => {
        const posterId = realPosterFor(id)
        return (
          '<button type="button" data-do="guide:' +
          id +
          '" class="lineupRow">' +
          (posterId
            ? '<span class="miniFilm"><img src="/demos/' +
              posterId +
              '.jpg" alt="">' +
              ic('play') +
              '</span>'
            : '<span class="miniFilm"><img class="stillArt" src="' +
              still(id) +
              '" alt="">' +
              (ex[id].personal ? '' : '<span class="badge3d">3D</span>') +
              '</span>') +
          '<span class="liftName">' +
          esc(ex[id][0]) + secondName(id) +
          '<small>' +
          esc(ex[id][1]) +
          '</small></span><span class="targetPill">' +
          (!sets
            ? 'Skipped'
            : count === sets
              ? ic('tick') + ' Done'
              : live
                ? prescribed(displayLive.exercises[i])
                : count?.steps?.length && !(result && q.experience)
                  ? count.steps.map((s) => s.reps).join(' / ') + ' reps'
                  : sets + ' × ' + reps) +
          '</span>' +
          ic('down') +
          '</button>'
        )
      },
    )
    .join('')
  quickView =
    instant && !report
      ? { q, result, saved: JSON.stringify(saved), revision: quickRevision() }
      : null
  const filters = quickView ? planControls({ q, result, profileKits, ic, b, esc }) : ''
  const source = split || recent[0]
  todayPick = built?.error
    ? null
    : report && !recommended && !adaptive
      ? weekState
        ? null
        : { title: source.title, lines: source.exercises.map((e) => [e.id]) }
      : result?.error
        ? null
        : p
  const feature = built?.error
    ? b('browseToday', 'Explore other workouts', 'ghost')
    : result?.error
      ? (state.program ? '' : tailorButton(q,ic)) + suggestion(result, { b, ic, esc })
      : '<section class="boardMain"><div class="feature"><img alt="" src="' +
        photo(hero.image) +
        '"><div class="heroContent">' +
        (quickView && !state.program ?
          (result?.until
            ? '<div class="tlTop"><div class="kicker">' + ic('clock') + ' Finish by ' + clockLabel(result.until) + '</div>' + tailorButton(q,ic) + '</div>'
            : tailorButton(q,ic)) :
        '<div class="kicker"><i></i>' +
        (live
          ? 'In progress'
          : adaptive
            ? 'Your setup · ' + primary.minutes + ' min available'
            : recommended
              ? 'Session ' +
                (weekState.done + 1) +
                ' · ' +
                fmt(new Date(weekState.dates[weekState.done] + 'T12:00:00'))
              : result
                ? result.until
                  ? 'Finish by ' + clockLabel(result.until)
                  : 'Built for today'
                : gear
                  ? 'Fits your selection'
                  : 'Today’s workout') + '</div>') +
        (hero.title.length > 21 ? '<h2 class="suLong">' : '<h2>') +
        esc(hero.title) +
        '</h2>' +
        (live ? caption : info(hero)) +
        '<div class="actions">' +
        b(
          live
            ? 'resume:' + live.id
            : p.isLongevity
              ? 'startLongevity:' + p.id
              : adaptive
                ? 'useSetup:' + primary.id
                : recommended
                  ? 'dayPlan'
                  : result
                    ? 'quickStart'
                    : 'start:' + p.id,
          ic('play') +
            (live
              ? t(lang, 'resumeWorkout')
              : recommended || adaptive
                ? 'Review session'
                : t(lang, 'startWorkout')),
          'primary',
        ) +
        (live
          ? b('progress', t(lang, 'progress'), 'ghost')
          : adaptive
            ? b('browseToday', 'Other workouts', 'ghost')
            : recommended
              ? b('program', t(lang, 'program'), 'ghost')
              : p.isLongevity
                ? b('preview:' + plans[0].id, ic('pencil') + ' ' + t(lang, 'editWorkout'), 'ghost')
                : b(
                    result ? 'compose' : 'editPlan:' + p.id,
                    ic('pencil') + ' ' + t(lang, 'editWorkout'),
                    'ghost',
                  )) +
        '</div></div></div><section class="lineup"><div class="between"><h3>' + esc(t(lang, 'session')) + '</h3><small>' +
        details.reduce((n, x) => n + x[1], 0) +
        ' sets</small>' +
        b(
          'lineup',
          'All ' + details.length + ' ' + ic('down'),
          'lineupToggle',
          'aria-expanded="false"',
        ) +
        '</div><div class="lineupList">' +
        lineup +
        '</div></section></section>'
  const program = weekState
    ? '<b>' +
      state.program.goal +
      ' program</b><small>' +
      weekState.done +
      ' of ' +
      weekState.length +
      ' sessions completed</small>'
    : '<b>Build my program</b><small>Choose days, time and equipment</small>'
  const hrNow = new Date().getHours()
  const greetKey = hrNow < 12 ? 'morning' : hrNow < 17 ? 'afternoon' : 'evening'
  const isSimple = simpleModeEnabled()
  const compact = isSimple && !browse
  const section = (id, label, content) => compact && content
    ? `<details class="calmGroup" id="${id}" ${$(id)?.open ? 'open' : ''}><summary>${esc(t(lang, label))}</summary>${content}</details>`
    : content
  const userFirst = firstNameOf(getAuthInfo())
  const todayHero =
    '<div class="dateHead"><div><div class="kicker" lang="' +
    esc(lang) +
    '">' +
    esc(t(lang, greetKey)) +
    (userFirst ? ', ' + esc(userFirst) : '') +
    ' · ' +
    new Date().toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' }) +
    '</div><div class="homeTitleRow"><h1 lang="' +
    esc(lang) +
    '">' +
    esc(t(lang, 'today')) +
    '</h1>' +
    '<button type="button" class="homeSimplePill ' +
    (isSimple ? 'on' : '') +
    '" data-do="toggleSimpleMode" aria-pressed="' +
    isSimple +
    '" lang="' +
    esc(lang) +
    '">' +
    esc(t(lang, 'simplePill')) +
    (isSimple ? ' ✓' : '') +
    '</button>' +
    (!isSimple && !isDemoPreview() && !state.workouts.some((w) => w.finished && !w.template)
      ? '<button type="button" class="homeQuickPill demo" data-do="toggleDemoPreview">' +
        ic('bars') +
        '<span>30-day demo</span></button>'
      : '') +
    (!isSimple
      ? '<button type="button" class="homeQuickPill tour" data-do="guidedTour"><span>Guided tour</span></button>'
      : '') +
    '</div></div>' +
    '<div class="calendarStrip">' +
    b(
      state.program ? 'program' : 'prefs',
      '<b>' +
        (n >= goal ? n : n + ' / ' + goal) +
        (n === 1 && goal === 1 ? ' day' : ' days') +
        '</b><small>' +
        (state.timed_sessions.length ? (n >= goal ? 'Lift goal met' : 'Lift goal') : (n >= goal ? 'Goal reached' : 'Weekly goal')) +
        '</small>',
      'weekScore',
    ) +
    '<div class="week">' +
    weekDots +
    '</div></div></div>'
  const setupRail =
    items.length && !live
      ? `<div class="suRail" aria-label="Saved setups">${b('setups', ic('stack') + ' My setups <span>' + items.length + '</span>', 'suListButton')}<div>${items
          .slice(0, 4)
          .map((item) =>
            b('useSetup:' + item.id, esc(item.name), primary === item ? 'suActive' : ''),
          )
          .join(
            '',
          )}</div></div>${built?.error ? `<p class="suWarning">${esc(primary.name)} needs a change. ${esc(built.error)} ${b('useSetup:' + primary.id, 'Review setup', 'link')}</p>` : ''}`
      : ''
  const shortcuts =
    '<section class="shortcuts">' +
    b(
      'program',
      '<span class="toolIcon">' + ic('calendar') + '</span><span>' + program + '</span>' + ic('up'),
      'shortcut plan',
    ) +
    b(
      'callAlerts',
      '<span class="toolIcon">' +
        ic('mic') +
        '</span><span><b>Coach Check-In Calls</b><small>Weekly or biweekly voice check-ins</small></span>' +
        ic('up'),
      'shortcut speech',
    ) +
    b(
      'poseStudio',
      '<span class="toolIcon">' +
        ic('cam') +
        '</span><span><b>Live pose &amp; clip check</b><small>6-move camera rep counter or clip replay</small></span>' +
        ic('up'),
      'shortcut analysis',
    ) +
    '</section>'
  const useHeroStage = !compact && !live && !report
  page(
    'today',
    (isDemoPreview()
      ? '<div class="demoBanner" role="status"><span><b>30-day sample preview active</b> · Exploring full Kinetic Pulse, Living Rhythm, Banyan Rings, and Fuel. Your personal log is untouched.</span>' +
        b('toggleDemoPreview', 'Exit preview', 'ghost') +
        '</div>'
      : '') +
      todayHero +
      (useHeroStage
        ? '<div class="gfHeroStage"><div class="gfStageMain">' +
          (browse === true && recent.length ? b('today', ic('back') + ' Back to my log', 'link') : '') +
          filters +
          (result?.plan ? suggestion(result, { b, ic, esc }) : '') +
          feature +
          '</div><aside class="gfStageRail">' +
          vitalityRingsHTML({ state, goal, esc, simple: isSimple }) +
          voiceStripHTML({ lang, language: names[lang], b, ic, esc, simple: isSimple }) +
          '</aside></div>'
        : (!compact && !live
            ? '<div class="gfTopSplit">' +
              vitalityRingsHTML({ state, goal, esc, simple: isSimple }) +
              voiceStripHTML({ lang, language: names[lang], b, ic, esc, simple: isSimple }) +
              '</div>'
            : !compact
              ? vitalityRingsHTML({ state, goal, esc, simple: isSimple })
              : '')) +
      (!live ? slipRecoveryHTML({ state, esc }) : '') +
      (browse === true ? '' : agenda(state.bookings, bookingTools(), live)) +
      setupRail +
      (!live && !recent.length && !weekState && state.templates.length
        ? '<div class="readyRoutines">' +
          state.templates
            .slice(0, 2)
            .map((w) =>
              b(
                'routine:' + w.id,
                ic('stack') + '<span>Review ' + esc(w.title) + '</span>' + ic('next'),
                'returnRow',
              ),
            )
            .join('') +
          '</div>'
        : '') +
      (useHeroStage
        ? ''
        : report ||
          (browse === true && recent.length
            ? b('today', ic('back') + ' Back to my log', 'link')
            : '') +
            filters +
            (result?.plan ? suggestion(result, { b, ic, esc }) : '') +
            feature) +
      (compact ? '<div class="calmActions">' +
        b('callAlerts', ic('mic') + ' ' + esc(t(lang, 'calls')), 'ghost') +
        b('postMealWalk', ic('clock') + ' ' + esc(t(lang, 'walk')), 'ghost') +
        '</div>' + (!live ? voiceStripHTML({ lang, language: names[lang], b, ic, esc, simple: true }) : '') +
        vitalityRingsHTML({ state, goal, esc, simple: isSimple }) : '') +
      section('calmHabits', 'habits', !live
        ? '<div class="homeBento">' +
          checkinStripHTML({ state, goal, esc, ic, lang }) +
          resolutionTodayHTML({ state, esc, ic, lang, signedIn: !!getAuthInfo().signed_in, simple: isSimple }) +
          '</div>'
        : '') +
      section('calmOther', 'more', !live ? comfortCardHTML({ esc }) : '') +
      '<section class="quickLog" aria-label="Training log">' +
      (!live
        ? b(
            'freestyle',
            ic('play') + '<span><b>Train freely</b><small>Pick your first exercise</small></span>',
            'freeOpen',
          )
        : '') +
      b(
        'journal',
        ic('plus') + '<span><b>Log a workout</b><small>Speak or type completed sets</small></span>',
        'journalOpen',
      ) +
      timedEntry({ state, b, ic, esc }) +
      '</section>' +
      shortcuts +
      '<div class="homeAnalytics">' +
      weekEntry(state, ex, b, ic, true) +
      targets.home() +
      '</div>' +
      (unfinished.length > 1
        ? '<h2 class="section">Other active workouts</h2>' + unfinished.slice(1).map(row).join('')
        : '') +
      '<section class="homeExplore"><div class="between section"><h2 lang="' +
      esc(lang) +
      '">' +
      esc(t(lang, 'exploreWorkouts')) +
      '</h2>' +
      b('library', esc(t(lang, 'viewAll')) + ' ' + ic('next'), 'link') +
      '</div>' +
      tiles(plans.filter((x) => x.id !== hero.id).slice(0, 3)) +
      '</section>',
  )
  if (instant && !report) {
    $('quickKit').onchange = changeQuick
    $('quickLength').onchange = changeQuick
    $('quickFocus').onchange = changeQuick
  }
  if (!live) {
    bindCheckinStrip({
      state,
      api,
      esc,
      notice,
      rerender: () => home(todayBrowsing),
    })
    bindComfortCard({
      rerender: () => home(todayBrowsing),
      notice,
    })
    bindSlipRecovery({
      onMicroWin: () => void operations.microWin(),
      onLowEnergy: () => operations.lightRecovery(),
      onStiff: () => void operations.startLongevity('longevity_morning'),
      onForgot: () => operations.callAlerts(),
      onStale: () => operations.another(),
      rerender: () => home(todayBrowsing),
    })
  }
  const renderedDay = day(time())
  const checkDay = () => {
    if (day(time()) !== renderedDay && !dlg.open && !document.hidden) home()
  }
  const watch = setInterval(checkDay, 60000)
  document.addEventListener('visibilitychange', checkDay)
  cleanupPage = () => {
    clearInterval(watch)
    document.removeEventListener('visibilitychange', checkDay)
  }
}
function templateList() {
  if (sortIds || !state.templates.length || !['All', 'Saved'].includes(filter) || maxTime) return ''
  return (
    '<section class="box templates"><h3>My routines</h3>' +
    state.templates
      .map(
        (w) =>
          '<div class="savedRow">' +
          b(
            'routine:' + w.id,
            '<div><b>' +
              esc(w.title) +
              '</b><small>' +
              w.exercises.length +
              (w.exercises.length === 1 ? ' movement · ' : ' movements · ') +
              w.exercises.reduce((n, x) => n + x.sets, 0) +
              ' sets · ' +
              w.rest +
              's rest</small></div><span>Review ' +
              ic('next') +
              '</span>',
            'historyRow',
          ) +
          icon('deleteRoutine:' + w.id, 'x', 'Delete routine ' + w.title) +
          '</div>',
      )
      .join('') +
    '</section>'
  )
}
function workoutLibrary() {
  const gear = ['All', 'Bodyweight', 'Dumbbells', 'Gym', 'Chair', 'Saved']
  let ps = sortIds
    ? sortIds.map((id) => plans.find((p) => p.id === id)).filter(Boolean)
    : plans.filter(
        (p) => filter === 'All' || (filter === 'Saved' && favorites.has(p.id)) || filter === p.gear,
      )
  if (maxTime) ps = ps.filter((p) => p.minutes <= maxTime)
  page(
    'library',
    '<div class="between heading"><h1>Workouts</h1><div class="actions">' +
      b('message', ic('mic') + ' From a message', 'ghost') +
      b('scan', ic('cam') + ' Import sheet', 'ghost') +
      b('build', ic('plus') + ' Build workout', 'primary') +
      '</div></div><div class="between toolbox"><div class="chips">' +
      gear.map((k) => b('filter:' + k, k, k === filter && !sortIds ? 'current' : '')).join('') +
      '<select id="timeLimit" aria-label="Maximum workout length">' +
      [0, 10, 15, 20, 30]
        .map(
          (v) =>
            '<option value="' +
            v +
            '" ' +
            (v === maxTime ? 'selected' : '') +
            '>' +
            (v ? 'Up to ' + v + ' min' : 'Any length') +
            '</option>',
        )
        .join('') +
      '</select></div>' +
      b('voiceFind', ic('mic') + ' Find with Sarvam', 'link') +
      '</div>' +
      (sortIds ? '<p>Closest matches · choose a filter to clear</p>' : '') +
      (state.bookings.length ? b('bookList', ic('calendar') + ' Scheduled workouts · ' + state.bookings.length, 'link') : '') +
      templateList() +
      (ps.length
        ? tiles(ps)
        : filter === 'Saved' && state.templates.length && !maxTime
          ? ''
          : '<section class="box"><h3>No matching plans</h3><p>Try another filter or bookmark a plan to save it here.</p>' +
            b('library', 'Show all workouts', 'link') +
            '</section>'),
  )
  $('timeLimit').onchange = (e) => {
    maxTime = Number(e.target.value)
    workoutLibrary()
  }
}
const bookingTools = () => ({ b, ic, esc, ex, pop })
function findBooking(id) {
  const w = state.bookings.find(w => w.id === id)
  if (!w) throw Error('This plan changed. Reopen your calendar.')
  return w
}
function bookingPlan(w) {
  return { ...copyPlan(w, w.planned_for), follow_up:w.follow_up, booking: { id: w.id, version: w.version, day: w.planned_for } }
}
async function launchBooking(id, confirmed = false, fitArrival = false) {
  const w = findBooking(id)
  const active = state.workouts.find(w => !w.finished)
  if (active) {
    pop('Workout in progress', '<p>Finish ' + esc(active.title) + ' before starting ' + esc(w.title) +
      '. The plan will stay on your calendar.</p>' + b('resume:' + active.id, 'Resume workout', 'primary wide'))
    return
  }
  if (!confirmed && w.follow_up && get(w.follow_up.id)?.version !== w.follow_up.version) {
    pop('Check your targets',
      '<p>The original workout changed after you scheduled this follow-up. Your saved targets are unchanged.</p>' +
      b('bookReview:' + id, 'Review targets', 'primary wide') +
      b((fitArrival ? 'bookFitNow:' : 'bookNow:') + id, fitArrival ? 'Fit saved plan' : 'Start saved plan today', 'ghost wide'))
    return
  }
  if (fitArrival && w.planned_for === iso(Date.now())) {
    timeChoice = showFit({
      work:w, cursor:0, ex, b, ic, esc, prefs:settings.coach, pop, beforeStart:true,
      apply:async (time_plan,cursor) => {
        if (!time_plan || findBooking(id)!==w || state.workouts.some(r=>!r.finished))
          throw Error('Reopen this plan from the calendar.')
        await start(bookingPlan(w), false, null, { projection: { time_plan, cursor } })
      },
    })
    return
  }
  if (w.planned_for !== iso(Date.now()) && !confirmed) {
    pop('Train today?', '<p>' + esc(w.title) + ' is scheduled for ' + dateLabel(w.planned_for) +
      '. Starting now moves this workout to today. The original date stays in your recap.</p>' +
      b('bookNow:' + id, 'Start today', 'primary wide') +
      b('bookReview:' + id, 'Edit or move', 'ghost wide'))
    return
  }
  await start(bookingPlan(w))
}
let custom
let previewTarget = null
function previewPlan(p) {
  if (!p) return
  previewTarget = structuredClone(p)
  const listHTML = p.lines
    .map(([id, sets, reps]) => {
      const m = ex[id]
      if (!m) return ''
      const is3d = !m[4] && !m.personal
      const pic = m[4] ? '/demos/' + id + '.jpg' : still(id)
      return `<div class="pvRow">
        <img class="${is3d ? 'stillArt' : ''}" src="${pic}" alt="">
        <div>
          <b>${esc(m[0])}</b>
          ${secondName(id)}
          <small>${sets} × ${reps} · ${esc(m[2])}</small>
        </div>
        ${b('guide:' + id, is3d ? '3D' : 'Demo', 'ghost')}
      </div>`
    })
    .join('')
  pop(
    esc(p.title),
    `<div class="pvHero">
      ${info(p)}
      <p class="pvHint" lang="${esc(lang)}">${esc(t(lang, 'previewHint'))}</p>
      <div class="pvList">${listHTML}</div>
      <div class="pvActions">
        ${b('startPreview', ic('play') + ' ' + esc(t(lang, 'startWorkout')), 'primary wide')}
        ${b('customizePreview', ic('pencil') + ' ' + esc(t(lang, 'customizePlan')), 'ghost wide')}
      </div>
    </div>`,
  )
}
function editPlan(p) {
  custom = structuredClone(p)
  const adding = custom.fromShelf && !custom.separate && isBrowsing()
  if (adding && !custom.queueOwner) {
    custom.queueOwner = { id: work.id, version: work.version, profile: state.profile }
    custom.rest = work.rest
  }
  const rows = () =>
    custom.lines
      .map(
        ([id, n, r], i) =>
          '<div class="planRow"><div><b>' +
          ex[id][0] +
          '</b>' + secondName(id) + '<small>' +
          ex[id][2] +
          (custom.lines[i][3]?.paired ? ' · A' : custom.lines[i - 1]?.[3]?.paired ? ' · B' : '') +
          (custom.lines[i][3]?.rest!=null ? ' · '+custom.lines[i][3].rest+'s rest' : '') +
          '</small></div><label>Sets<input aria-label="Sets for ' +
          ex[id][0] +
          '" type="number" min="1" max="15" value="' +
          n +
          '" data-line="' +
          i +
          '-1"></label><label>Reps<input aria-label="Reps for ' +
          ex[id][0] +
          '" type="number" min="1" max="500" value="' +
          r +
          '" data-line="' +
          i +
          '-2" ' +
          (custom.lines[i][3]?.steps?.length ? 'disabled' : '') +
          '></label>' +
          icon('remove:' + i, 'x', 'Remove ' + ex[id][0]) +
          '</div>' +
          setPlanFields(id, n, r, custom.lines[i][3], i, ex),
      )
      .join('')
  pop(
    adding ? 'Add to current workout' : 'Workout plan',
    (adding ? '<p id="wbDestination">After the last exercise in <strong>' + esc(work.title) +
      '</strong>. Your current entry and rest timer stay in place.</p>' : '') +
    (p.fromMessage ? '<p>These are targets. Close to return to the original message. Changes here apply when you save or start.</p>' : '') +
    (custom.lines.length ? b('gearPlan', ic('dumb') + ' Change equipment', 'gearTrigger') : '') +
      (custom.fromShelf && !adding
        ? '<p>Adjust the starting targets of two sets and eight reps before training. Set individual weights under Plan each set.</p>'
        : '') +
      (adding ? '' : '<label>Title<input id="planName" maxlength="60" value="' +
      esc(p.title) + '"></label>') + '<div id="lines">' +
      rows() +
      '</div><div class="actions addline"><select id="addMove" aria-label="Exercise">' +
      options() +
      '</select>' +
      b('add', ic('plus') + ' Add', 'ghost') +
      '</div><label>Rest between sets · seconds<input type="number" min="0" max="300" id="restSecs" value="' +
      p.rest +
      '"></label><p>Use familiar movements and a comfortable load. Stop if you feel pain.</p>' +
      (adding
        ? '<div class="actions">' +
          b('separateRoutine','Plan separately','ghost') +
          b('queueLifts',ic('plus') + ' Add to workout','primary') +
          '</div>'
        : !p.program ? planDate(p, b, ic, esc) : '') +
      (adding || p.booking || p.follow_up ? '' :
        '<div class="actions planActions">' +
        b('template', ic('star') + (p.templateId ? 'Update routine' : 'Save routine'), 'ghost') +
        b('customStart', ic('play') + ' Start workout', 'primary') +
        '</div>'),
  )
  if ($('planName')) $('planName').oninput = (e) => (custom.title = e.target.value)
  $('restSecs').oninput = (e) => (custom.rest = e.target.valueAsNumber)
  bindDate(custom, state.bookings, studio.schedule())
  bindSetPlans(custom.lines, $('lines'), ex)
  bindRackEditor($('lines'), custom.lines, state.profile)
}
const options = () =>
  Object.entries(ex)
    .sort((a, b) => a[1][0].localeCompare(b[1][0]))
    .map(([k, m]) => '<option value="' + k + '">' + m[0] + '</option>')
    .join('')
async function start(p, template = false, until = null, { bookDate = null, projection = null, append = false } = {}) {
  if (append) {
    const owner = p.queueOwner
    if (!p.fromShelf || !isBrowsing() || owner?.id !== work.id || owner.version !== work.version ||
        owner.profile !== state.profile || !$('wbDestination'))
      throw Error('Workout changed. Review the exercise selection again.')
    if (work.time_plan) throw Error('Return to Fit my time and restore the full workout before adding exercises.')
    if ((guidedDraft && recoverPace(guidedDraft, work, guidedDraft.slot, time())) ||
        followLabel(true) !== 'Follow workout')
      throw Error('Resume or discard the interrupted guide before adding exercises.')
    if (p.lines.length + work.exercises.length > 20) throw Error('A workout can include up to 20 exercises.')
    if (p.lines.some(([id]) => work.program && work.program === state.program?.id &&
        state.program.excluded?.includes(id)))
      throw Error('Your program excludes a selected exercise. Remove it before adding these lifts.')
  }
  if (!template && !append && isBrowsing()) throw Error('Return to your current workout and save or finish it first.')
  if (bookDate !== null && (!validDay(bookDate) || p.program || !template))
    throw Error('Choose today or a future date for an independent workout.')
  checkRackPlan(p.lines, state.profile)
  if (
    !p.lines.length ||
    !p.title.trim() ||
    !Number.isInteger(p.rest) ||
    p.rest < 0 ||
    p.rest > 300 ||
    p.lines.some(
      ([id, n, r]) =>
        !ex[id] ||
        !Number.isInteger(n) ||
        !Number.isInteger(r) ||
        r < 1 ||
        r > 500 ||
        n < 1 ||
        n > 15,
    )
  )
    throw Error('Check the title, rest time and all exercise rows.')
  for (const [id, n, , opts] of p.lines) {
    if (opts?.progression && !validRule(opts.progression))
      throw Error('Check the progression rule for ' + ex[id][0] + '.')
    if (
      opts?.steps?.length &&
      (opts.steps.length !== n ||
        opts.steps.some(
          (s) =>
            !Number.isInteger(s.reps) ||
            s.reps < 1 ||
            s.reps > 500 ||
            (s.kg != null &&
              (!Number.isFinite(s.kg) ||
                s.kg < 0 ||
                s.kg > 1500 ||
                num(s.kg) !== s.kg ||
                (weighted(id) && s.kg === 0))),
        ))
    )
      throw Error(
        'Check each set for ' +
          ex[id][0] +
          '. Use whole reps and a valid total load or leave kg blank.',
      )
  }
  const w = {
    id: crypto.randomUUID(),
    version: 0,
    plan: p.id,
    ...(projection || {}),
    ...(until && !template
      ? {
          time_plan: {
            until,
            limits: p.lines.map((line) => line[1]),
            priorities: p.lines.map(() => 'auto'),
          },
        }
      : {}),
    ...(p.setup_id && !template ? { setup_id: p.setup_id } : {}),
    program: template ? null : (p.program ?? null),
    slot: template ? null : (p.slot ?? null),
    title: p.title,
    rest: p.rest,
    exercises: p.lines.map(([id, sets, target, opts]) => ({
      id,
      sets,
      target,
      steps: opts?.steps ?? [],
      progression: opts?.progression ?? null,
      paired: opts?.paired ?? false,
      memo: opts?.memo ?? '',
      rest: opts?.rest ?? null,
      logs: [],
    })),
    note: '',
    effort: '',
    seconds: 0,
    finished: false,
  }
  if (append) {
    const pending = held.input
    const additions = w.exercises.map(row => ({...row, rest:row.rest ?? p.rest}))
    dlg.inert = true
    try {
      await update(current => current.exercises.push(...additions))
      releaseBar()
      studio.resetShelf()
      runner(null, pending)
      notice(additions.length === 1 ? 'Exercise added at the end' : additions.length + ' exercises added at the end', true)
    } finally {
      dlg.inert = false
    }
    return
  }
  if (p.booking) {
    w.id = p.booking.id
    w.version = p.booking.version
    if (!template) w.planned_for = p.booking.day
  }
  if (bookDate || (p.booking && !template)) {
    Object.assign(w,timeFields(p))
    if (p.follow_up) w.follow_up = p.follow_up
  }
  if (template) {
    if (bookDate) w.planned_for = bookDate
    if (p.templateId && !bookDate) {
      w.id = p.templateId
      w.version = p.version
    }
    w.template = true
    const result = await save(w)
    if (p.fromShelf) studio.resetShelf()
    state.bookings = state.bookings.filter(x => x.id !== result.id)
    if (bookDate) {
      state.bookings.unshift(result)
      operations.calendar(bookDate)
      document.querySelector('.dateDetail')?.scrollIntoView({ block: 'nearest' })
      if (!document.querySelector('.dateDetail .apCard')) notice('Scheduled · ' + dateLabel(bookDate))
      return
    }
    state.templates = [result, ...state.templates.filter((x) => x.id !== result.id)]
    filter = 'Saved'
    sortIds = null
    maxTime = 0
    workoutLibrary()
    notice('Routine saved')
    return
  }
  await save(w)
  if (p.booking) state.bookings = state.bookings.filter(x => x.id !== w.id)
  if (p.fromShelf) studio.resetShelf()
  resume(w.id)
}
async function save(w, period = null) {
  const { updated, created, ...body } = w
  const value = await savingWorkout(() =>
    recoverWrite(
      body,
      period?.created ?? w.created,
      (row) => deviceLog.write(row, period),
      ex,
      period?.updated,
    ),
  )
  if (!value.template) {
    try {
      drafts.drop(state.profile, w)
    } catch {}
  }
  if (!value.template)
    state.workouts = [value, ...state.workouts.filter((x) => x.id !== w.id)].sort(
      (a, b) => b.updated - a.updated,
    )
  return value
}
const get = (id) => state.workouts.find((w) => w.id === id)
const next = (w) => activeRows(w).findIndex(open)
let stops = [], busyGear = []
let guidedDraft = null
function changedEntry() {
  if (editIdx !== null || !$('kg')) return null
  const input = currentInput()
  return input.entered || input.rir !== '' || input.source !== 'manual' ||
    input.kg !== $('kg').defaultValue || input.reps !== $('reps').defaultValue ? input : null
}
function switchGuard() {
  if (editIdx !== null) throw Error('Save or cancel this correction before switching.')
  if ((guidedDraft && recoverPace(guidedDraft, work, guidedDraft.slot, time())) ||
      followLabel(true) !== 'Follow workout')
    throw Error('Finish or discard the current guide before switching exercises.')
  if ($('loadUnit')?.value === 'lb' && (!$('lb').checkValidity() ||
      ($('lb').value && toKg($('lb').value, 'lb') !== Number($('kg').value))))
    throw Error('Check the weight in pounds before switching.')
}
function switchExercise(slot) {
  const rows = activeRows(work)
  if (!rows[slot]) throw Error('Reopen the exercise list.')
  if (index === slot) {close();return}
  switchGuard()
  stops = hold(rows, stops, index, changedEntry())
  index = slot
  lastLog = 0
  runner()
  document.querySelector('.liftHeader h1')?.focus({preventScroll:true})
}
function chooseExercise() {
  switchGuard()
  switchPanel({
    rows: activeRows(work), slot:index, ex, items:stops, blocked:busyGear, ic, b, esc,
    thumb:id=>'<img alt="" src="'+(ex[id][4]?'/demos/'+id+'.jpg':still(id))+'">',
    pop, pending:!!changedEntry(), remember:keys=>{busyGear=keys;stash()}
  })
  tick()
}
function currentGuide() {
  return recoverPace(guidedDraft, work, index, time())
}
function guideLabel(recovery) {
  if (!recovery) return 'Guided set'
  return recovery.draft.phase === 'review' ? 'Review set' : 'Resume timer'
}
function showReviewInLog(entry) {
  if (!entry || entry.phase !== 'review' || !entry.edited || entry.open || !$('kg')) return
  $('kg').value = entry.kg
  $('kg').dispatchEvent(new Event('refreshLoad'))
  $('reps').value = entry.reps
  for (const field of document.querySelectorAll('input[name=rir]'))
    field.checked = field.value === entry.rir
  source = 'manual'
  $('origin').textContent = 'Guided set · Not logged'
}
// A reload can land between the server commit and the browser receiving its reply.
// Match the entire expected revision before carrying a draft across this gap.
let clockWrite = null
function clockSnapshot({ updated, ...row }) {
  return JSON.stringify(row, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, value[key]]),
        )
      : value,
  )
}
function advanceDraft(draft, from, w) {
  if (draft && draft.workout === w.id && draft.version === from) draft.version = w.version
  try {
    const key = 'gf.follow.' + state.profile + '.' + w.id
    const followState = JSON.parse(sessionStorage.getItem(key))
    if (followState?.version === from)
      sessionStorage.setItem(key, JSON.stringify({ ...followState, version: w.version }))
  } catch {
    /* Private storage can be disabled. */
  }
}

let held = null, hideBar = null
function releaseBar() {
  hideBar?.()
  hideBar = null
  held = null
}
function isBrowsing() {
  if (!held) return false
  const current = get(held.id)
  if (!current || current.finished || current.version !== held.version ||
      held.profile !== state.profile || work?.id !== held.id || work.version !== held.version) {
    releaseBar()
    return false
  }
  return true
}
function showBar() {
  if (!isBrowsing() || hideBar || tab === 'session') return
  hideBar = showWorkoutBar({
    host: $('workoutBar'), work, index, ex, esc, ic, min, elapsed,
    restEnd: autoEnd ? restEnd : 0, now: time, active: isBrowsing,
    checkpoint: () => stash(), onReady: restReady,
  })
}
function minimiseWorkout() {
  if (editIdx !== null) throw Error('Save or cancel the set edit before browsing.')
  const input = currentInput()
  held = {
    id: work.id, version: work.version, profile: state.profile, input,
    changed: !!input && (input.entered || input.source !== 'manual' || input.rir !== '' ||
      input.kg !== $('kg').defaultValue || input.reps !== $('reps').defaultValue),
  }
  stash()
}
function returnWorkout() {
  if (!isBrowsing()) throw Error('The workout changed. Open the latest session from Today.')
  const input = held.input
  releaseBar()
  runner(null, input)
  document.querySelector('.liftHeader h1')?.focus({ preventScroll: true })
}
function recoverBar() {
  for (const w of state.workouts) {
    if (w.finished) continue
    const point = checkpoint(w)
    if (!canRestoreBar(point, w, state.profile, time())) continue
    restoreClock(w, point)
    held = { id:w.id, version:w.version, profile:state.profile,
      input:point.input, changed:point.browseChanged }
    return
  }
}
function stash(leaving = false) {
  const browsing = isBrowsing()
  if (!browsing && (tab !== 'session' || !work || work.finished || !$('duration'))) return
  if (guidedDraft && !recoverPace(guidedDraft, work, guidedDraft.slot, time())) guidedDraft = null
  try {
    const input = browsing ? held.input : editIdx === null ? currentInput() : null
    if (input && guidedDraft?.slot === index && !guidedDraft.open && guidedDraft.edited) {
      const { kg, reps, rir } = input
      Object.assign(guidedDraft, { kg, reps, rir })
    }
    const at=time()
    const activeMillis=elapsedMillis(at)
    const saved = {
      at,
      running: !paused && leaving !== true,
      ...(browsing ? { browsing: true, browseChanged: held.changed } : {}),
      clockWrite: clockWrite ?? undefined,
      seconds: Math.floor(activeMillis / 1000),
      remainder: activeMillis % 1000,
      version: work.version,
      index,
      id: work.exercises[index].id,
      input,
      ...(stops.length ? {stops} : {}),
      ...(busyGear.length ? {busyGear} : {}),
      profile: state.profile,
      guidedDraft,
    }
    sessionStorage.setItem('gf.live.' + work.id, JSON.stringify(saved))
    if (drafts.enabled(state.profile)) {
      const follow = JSON.parse(sessionStorage.getItem(followKey(work)))
      // An untouched suggestion is not an entered set. Keep its clock and position only.
      const changed = browsing ? held.changed :
        input &&
        (input.kg !== $('kg').defaultValue ||
          input.reps !== $('reps').defaultValue ||
          input.rir !== '' ||
          input.source !== 'manual' ||
          $('reps').dataset.entered === 'yes')
      if (
        drafts.write(
          state.profile,
          work,
          changed ? saved : { ...saved, input: null },
          follow,
          donor,
        )
      ) {
        donor = null
        $('draftAlert').hidden = true
      }
    }
  } catch {
    $('draftAlert').textContent =
      'Draft recovery unavailable. Keep this tab open and log any completed sets.'
    $('draftAlert').hidden = false
  }
}
function checkpoint(w) {
  try {
    const s = JSON.parse(sessionStorage.getItem('gf.live.' + w.id))
    if (s?.profile && s.profile !== state.profile) return null
    if (
      s?.clockWrite &&
      s.profile === state.profile &&
      s.version + 1 === w.version &&
      s.clockWrite.expected === clockSnapshot(w) &&
      w.exercises[s.index]?.id === s.id
    ) {
      advanceDraft(s.guidedDraft, s.version, w)
      s.version = w.version
      s.running = s.running && !s.clockWrite.leaving
      s.seconds = w.seconds
    }
    const ms = sessionMillis(s, w.version, time())
    return ms === null || w.exercises[s.index]?.id !== s.id
      ? null
      : { ...s, seconds: Math.floor(ms / 1000), remainder: ms % 1000 }
  } catch {
    return null
  }
}
let paused = false,
  carryMs = 0
// Keep the fraction between revisions. Only the persistent workout record needs whole seconds.
const elapsedMillis = (at = time()) =>
  Math.min(86400000, work.seconds * 1000 + carryMs + (paused ? 0 : Math.max(0, at - started)))
const elapsed = () => Math.floor(elapsedMillis() / 1000)
function resume(id) {
  if (isBrowsing()) {
    if (id === held.id) return returnWorkout()
    throw Error('Return to your current workout and save or finish it first.')
  }
  const selected = get(id)
  if (!selected || selected.finished) return
  const previous = checkpoint(selected)
  donor = null
  if (!previous && drafts.enabled(state.profile)) {
    let choices = []
    try {
      choices = drafts.candidates(state.profile, selected)
    } catch {
      notice('Cannot read device drafts. Check browser storage.')
    }
    const pending = choices.filter((row) => row.live.input || row.live.stops?.length || row.live.guidedDraft || row.follow)
    if (!pending.length && choices.length) {
      donor = choices[0]
      beginWorkout(selected, donor.live)
      return
    }
    if (pending.length) {
      choices = pending
      draftDialog({
        choices,
        ex,
        work: selected,
        esc,
        formatTime: min,
        pop,
        skip: () => {
          close()
          beginWorkout(selected, null)
        },
        restore: (choice) => {
          try {
            const candidate = drafts.current(state.profile, get(id), choice)
            if (!candidate) {
              $('err').textContent = 'This draft changed or expired. Close and reopen the workout.'
              return
            }
            if (candidate.follow)
              sessionStorage.setItem(followKey(selected), JSON.stringify(candidate.follow))
            else sessionStorage.removeItem(followKey(selected))
            const point = candidate.live
            if (point.input) point.input.origin = 'Recovered draft · Not logged'
            donor = choice
            close()
            beginWorkout(selected, point)
            if (
              candidate.follow &&
              !dlg.open &&
              !restEnd &&
              candidate.follow.ids.startsWith(selected.exercises[index].id + ':' + index + ':')
            )
              startFollow()
          } catch {
            if ($('err'))
              $('err').textContent =
                'Cannot restore on this device. Check available browser storage.'
            else notice('Could not open the recovered draft. Review your log.')
          }
        },
      })
      return
    }
  }
  beginWorkout(selected, previous)
}
function restoreClock(selected, previous) {
  work = selected
  const id = work.id
  stops = previous?.profile === state.profile ? validStops(work.exercises, previous.stops) : []
  busyGear = previous?.profile === state.profile && Array.isArray(previous.busyGear)
    ? previous.busyGear.filter(k=>typeof k==='string'&&Object.hasOwn(equipment,k)) : []
  index = previous?.index ?? work.cursor ?? Math.max(0, next(work))
  guidedDraft =
    previous?.profile && previous.profile === state.profile ? (previous.guidedDraft ?? null) : null
  carryMs = Math.max(0, ((previous?.seconds ?? 0) - work.seconds) * 1000 + (previous?.remainder ?? 0))
  started = time()
  paused = false
  const deadline = work.rest_until ?? Number(sessionStorage.getItem('rest' + id) || 0)
  restEnd = deadline > time() && deadline <= time() + 3600000 ? deadline : 0
  autoEnd = restEnd > time()
}
function beginWorkout(selected, previous) {
  releaseBar()
  finishFields = null
  restoreClock(selected, previous)
  runner(null, previous?.input)
  if (currentGuide()?.draft.open && !restEnd) startGuided()
  else if (simpleModeEnabled() && !dlg.open && !previous?.input && work.exercises.length)
    operations.simpleRunner()
}
async function update(mutate, clock = null, mapping = null) {
  const w = structuredClone(work),
    now = time()
  const activeMillis = elapsedMillis(now)
  w.seconds = Math.floor(activeMillis / 1000)
  w.cursor = index
  w.rest_until = restEnd > now ? restEnd : 0
  const beforeRows = w.exercises.slice()
  mutate(w)
  const retained = w.finished ? [] : remap(stops, beforeRows, w.exercises, mapping)
  if (w.finished) {
    w.time_plan = null
    w.cursor = null
    w.rest_until = 0
  }
  if (clock) {
    clockWrite = {
      expected: clockSnapshot({ ...w, version: w.version + 1 }),
      leaving: clock === 'exit',
    }
    stash()
  }
  try {
    work = await save(w)
    stops = validStops(work.exercises,retained)
    carryMs = activeMillis % 1000
    started = now
    if (clock) advanceDraft(guidedDraft, w.version, work)
  } finally {
    if (clock) {
      clockWrite = null
      stash(clock === 'exit' && work.version !== w.version)
    }
  }
}
async function leaveWorkout() {
  // The header is still mounted until the database confirms the exit.
  // Keep taps and new edits out of the outgoing session during that gap.
  const header = $('top'),
    offline = $('offlineBtn')
  const previous = [header.inert, root.inert, offline.disabled]
  root.setAttribute('aria-busy', 'true')
  header.inert = root.inert = offline.disabled = true
  try {
    await update(() => {}, 'exit')
    stash(true)
  } finally {
    root.removeAttribute('aria-busy')
    header.inert = previous[0]
    root.inert = previous[1]
    offline.disabled = previous[2]
  }
}
function freeze() {
  if (paused) return
  const frozen = elapsedMillis()
  pop(
    'Workout paused',
    '<p>Training time stopped at ' +
      min(elapsed()) +
      '. Your rest countdown continues.</p><div class="actions">' +
      b('close', 'Resume workout', 'primary') +
      b('pause', 'Save & exit', 'ghost') +
      '</div>' +
      recoveryControl(drafts.enabled(state.profile)),
  )
  carryMs = frozen - work.seconds * 1000
  paused = true
  stash()
}
const labelPair = (rows, i) => (partner(rows, i) === -1 ? '' : rows[i].paired ? 'A' : 'B')
const prescribed = (x) =>
  x.steps?.length ? x.steps.map((s) => s.reps).join(' / ') + ' reps' : x.sets + ' × ' + x.target
function sessionQueue() {
  const rows = activeRows(work)
  return (
    rows
      .map((x, i) => {
        const [name, , gear, , film] = ex[x.id],
          group = labelPair(rows, i)
        return b(
          'exercise:' + i,
          (film
            ? '<img alt="" src="/demos/' + x.id + '.jpg">'
            : '<img class="stillArt" alt="" src="' + still(x.id) + '">') +
            '<span>' +
            (group ? '<em>' + group + '</em> ' : '') +
            name +
            '<small>' +
            gear +
            ' · ' +
            (work.plan === 'freestyle' && !open(x) && x.logs.length
              ? x.logs.map((s) => s.reps).join(' / ') + ' reps'
              : x.sets
                ? prescribed(x)
                : 'Skipped') +
            '</small></span>' +
            '<b>' +
            (!x.sets ? '–' : !open(x) ? ic('check') : x.logs.length + '/' + x.sets) +
            '</b>',
          (i === index ? 'current ' : '') + (!open(x) ? 'logged ' : '') + (group ? 'isPair' : ''),
          i === index ? 'aria-current="step"' : '',
        )
      })
      .join('') +
    b('addExercise', ic('plus') + ' Add exercise', 'link', rows.length >= 20 ? 'disabled' : '')
  )
}
function currentInput() {
  return $('kg')
    ? {
        kg: $('kg').value,
        reps: $('reps').value,
        source,
        rir: document.querySelector('input[name=rir]:checked')?.value ?? '',
        origin: $('origin').textContent,
        entered: $('reps').dataset.entered === 'yes',
      }
    : null
}
function noteTrigger(e) {
  // Match the same occurrence first when a workout contains two blocks of one lift.
  const occurrence = work.exercises.slice(0, index).filter((row) => row.id === e.id).length
  let latest, text
  if (!e.memo) {
    for (const w of completed()) {
      if (w.template) continue
      const previous = w.exercises.filter((row) => row.id === e.id)[occurrence]
      if (!previous?.logs.length || !previous.memo?.trim()) continue
      latest = w
      text = previous.memo
      break
    }
  }
  return b(
    'liftNotes',
    ic('pencil') +
      '<span><small>' +
      (e.memo
        ? 'This workout'
        : latest
          ? 'Previous note · ' + fmt(latest.updated * 1000)
          : 'Add exercise note') +
      '</small>' +
      esc(e.memo || text || '') +
      '</span>' +
      ic('next'),
    'nbTrigger',
    'aria-label="Exercise notes"',
  )
}
let liveControls, readChange
function showLiveSets(position, undo = null) {
  const original = work,
    slot = index,
    rows = activeRows(work)
  const lock =
    editIdx !== null
      ? 'Finish editing the current set before correcting another.'
      : (guidedDraft && recoverPace(guidedDraft, work, guidedDraft.slot, time())) ||
          followLabel(true) !== 'Follow workout'
        ? 'Finish or discard your guide before correcting sets.'
        : ''
  const gear =
    next(work) >= 0 && editIdx === null
      ? b('gearLive', ic('dumb') + ' Change equipment', 'gearTrigger')
      : ''
  liveControls = liveBoard({
    rows,
    history: completed(),
    names: rows.map((r) => esc(ex[r.id][0])),
    esc,
    fmt,
    icon: ic,
    pop,
    b,
    slot,
    pair: labelPair,
    queue: sessionQueue(),
    gear,
    lock,
    weighted,
    position,
  })
  tick()
  const panel = $('lsBoard')
  closeTask = () => {
    readChange = null
    liveControls = null
  }
  const ready = () => work === original && index === slot && !work.finished && panel.isConnected
  liveControls.save = async (restore = false) => {
    if (!ready() || lock || (restore ? !undo || $('lsEdit') : !readChange || !$('lsEdit')))
      throw Error('Reopen the workout overview.')
    const change = restore ? undo : readChange()
    if (!change) return
    if (change.unchanged) {
      $('lsCancel').click()
      return
    }
    const { i, j, set, key } = change
    const pending = currentInput()
    panel.inert = true
    try {
      await update((w) => {
        w.exercises[i].logs[j] = set
      }, 'correction')
      const reopen = panel.isConnected
      runner(null, pending)
      if (reopen) {
        showLiveSets(key, restore ? null : { i, j, set: original.exercises[i].logs[j], key })
        const line = document.querySelector('[data-ls="' + key + '"]')
        line.classList.add('lsUpdated')
        const status = document.createElement('div')
        status.className = 'lsSaved'
        status.setAttribute('role', 'status')
        status.textContent =
          'Set ' + (j + 1) + (restore ? ' restored · ' : ' updated · ') + logLabel(set)
        if (!restore)
          status.insertAdjacentHTML(
            'beforeend',
            b('restoreLive', 'Undo', 'link', 'aria-label="Undo set correction"'),
          )
        line.after(status)
      } else notice('Set updated · ' + logLabel(set), true)
    } finally {
      panel.inert = false
    }
  }
}

function sessionField(key, title, val, limit, step) {
  const weight = key === 'kg'
  return (
    '<div class="measure">' +
    (weight
      ? '<span class="weightHeading"><label id="loadTitle" for="kg">Total weight</label>' +
        '<select id="loadUnit" aria-label="Weight unit for this exercise"><option>kg</option><option>lb</option></select></span>'
      : '<label for="reps">Reps</label>') +
    '<div>' +
    b('adjustValue:' + key + '-', '−', '', 'aria-label="Decrease ' + title + '"') +
    '<input type="number" id="' +
    key +
    '" min="' +
    (weight ? 0 : 1) +
    '" max="' +
    limit +
    '" step="' +
    step +
    '" inputmode="' +
    (weight ? 'decimal' : 'numeric') +
    '" placeholder="–" value="' +
    val +
    '">' +
    (weight ? '<input id="lb" type="number" inputmode="decimal" placeholder="–" min="0" max="3306.93" step=".01" hidden>' : '') +
    b('adjustValue:' + key + '+', '+', '', 'aria-label="Increase ' + title + '"') +
    '</div></div>'
  )
}
const liftLabelIn = (s, unit) =>
  (s.kg ? fromKg(s.kg,unit) + ' ' + unit + ' × ' : '') + s.reps + (s.reps === 1 ? ' rep' : ' reps') + suffix(s)
// Used as a map callback. The second argument there is the set index.
const logLabel = (s) => liftLabelIn(s, 'kg')
const warmLabel = (n) => (n ? 'Warm-up · ' + n : 'Warm-up')
function warmups() {
  const id = work.id,
    slot = index,
    current = work.exercises[slot]
  if (editIdx !== null) return
  const move = current.id
  let version = work.version
  const kg = $('kg')
  const working = kg?.validity.valid && kg.value ? +kg.value : null
  openWarmups({
    pop,
    esc,
    ic,
    name: ex[move][0],
    weighted: weighted(move),
    barbell: ex[move][2] === 'Barbell',
    working,
    previous: prevFor(move)?.warmups ?? [],
    entries: current.warmups ?? [],
    save: async (entries) => {
      if (
        wait ||
        work?.id !== id ||
        slot !== index ||
        work.version !== version ||
        work.exercises[slot].id !== move ||
        work.finished
      )
        throw Error('Workout changed. Open this exercise again.')
      wait = true
      try {
        const pending = guidedDraft
        await update((w) => {
          w.exercises[slot].warmups = entries
        })
        if (
          pending &&
          guidedDraft === pending &&
          pending.workout === id &&
          pending.version === version
        )
          pending.version = work.version
        version = work.version
        $('warmOpen').textContent = warmLabel(entries.length)
        stash()
      } finally {
        wait = false
      }
    },
  })
}
const prevFor = (id) =>
  completed()
    .flatMap((w) => w.exercises.filter((e) => e.id === id && e.logs.length))
    .at(0)
function soundAlert() {
  restAudio?.pause()
  restAudio = new Audio('/audio/' + lang + '.wav')
  restAudio.play().catch(() => notice('Rest complete · check audio permissions'))
}
function toggleAlert() {
  settings.alert = !settings.alert
  pref()
  $('chime').setAttribute('aria-pressed', String(settings.alert))
  if (settings.alert) {
    soundAlert()
    notice(names[lang] + ' rest alerts on · preview')
  } else {
    restAudio?.pause()
    notice('Rest alerts off')
  }
}
const weighted = (id) =>
  !['Bodyweight', 'Chair', 'Pull-up bar', 'Parallel bars'].includes(ex[id][2])
let editIdx = null,
  source = 'manual',
  autoEnd = false,
  lastLog = 0
function chooser(mode) {
  const swap = mode === 'swap',
    fresh = mode === 'free',
    x = fresh ? null : work.exercises[index]
  const excluded =
    !fresh && work.program && work.program === state.program?.id ? state.program.excluded : []
  const history = new Map()
  if (!swap) {
    for (const w of completed())
      for (const e of w.exercises)
        if (e.logs.length && !history.has(e.id)) history.set(e.id, e.logs)
  }
  const gear = [...new Set(Object.values(ex).map((m) => m[2]))].sort()
  pop(
    fresh ? 'Train freely' : swap ? 'Swap ' + ex[x.id][0] : 'Add exercise',
    (fresh
      ? '<p>Choose your first exercise to start the clock. Add sets and exercises as you go.</p>'
      : '') +
      (swap
        ? '<p>Move ' +
          (x.sets - x.logs.length) +
          ' remaining sets. Completed sets and their weights stay with the original exercise.</p>'
        : '') +
      '<div class="pickerFields"><input id="queryMove" type="search" aria-label="Find an exercise" placeholder="Muscle or exercise"><select aria-label="Available equipment" id="gearMove"><option value="">All equipment</option>' +
      gear.map((n) => '<option>' + n + '</option>').join('') +
      '</select></div><button type="button" class="link myNew" id="myNewPick">+ New exercise</button><div id="choices" data-mode="' +
      mode +
      '"></div>',
  )
  function show() {
    const list = matching(
      ex,
      fresh ? [] : work.exercises,
      swap ? index : -1,
      $('queryMove').value,
      $('gearMove').value,
      excluded,
    )
    const order = [...history.keys()]
    if (!swap) {
      const rank = (m) =>
        m.inPlan ? order.length + 1 : history.has(m.id) ? order.indexOf(m.id) : order.length
      list.sort((a, b) => rank(a) - rank(b))
    }
    let heading = -1
    $('choices').innerHTML =
      list
        .map(({ id, name, type, group, gear, inPlan }) => {
          let section = ''
          if (type !== heading && swap)
            section =
              '<h3>' + ['Similar movement', 'Same muscle group', 'Other exercises'][type] + '</h3>'
          const latest = history.get(id)
          const sectionName = inPlan
            ? 'Already in workout'
            : latest
              ? 'Recent exercises'
              : 'Exercises'
          if (!swap && heading !== sectionName) section = '<h3>' + sectionName + '</h3>'
          heading = swap ? type : sectionName
          return (
            section +
            b(
              'chooseMove:' + id,
              (ex[id][4]
                ? '<img alt="" src="/demos/' + id + '.jpg">'
                : '<img class="stillArt" alt="" src="' + still(id) + '">') +
                '<span>' +
                name +
                (liftLabel(id, lang)
                  ? '<span class="localLift" lang="' +
                    lang +
                    '">' +
                    esc(liftLabel(id, lang)) +
                    '</span>'
                  : '') +
                '<small>' +
                group +
                ' · ' +
                gear +
                (inPlan ? ' · In session' : '') +
                (latest
                  ? '<br>Last time · ' +
                    logLabel(latest[0]) +
                    (latest[0].source === 'import' ? ' · imported' : '')
                  : '') +
                '</small></span>' +
                ic('next'),
              'match',
            )
          )
        })
        .join('') || '<p>No matches. Try a different search or equipment.</p>'
  }
  $('myNewPick').onclick = () => {
    const before = $('queryMove').value
    const open = (name) => {
      chooser(mode)
      $('queryMove').value = name
      $('queryMove').dispatchEvent(new Event('input'))
    }
    personalDialog({ initial: before, done: (row) => open(row.name), back: () => open(before) })
  }
  $('gearMove').onchange = $('queryMove').oninput = show
  show()
}
let undoGear
function reviewEquipment(live) {
  if (live && (editIdx !== null || currentGuide()))
    throw Error('Finish editing the set or timer before changing equipment.')
  if (!live) {
    for (const field of dlg.querySelectorAll('input[type="number"]')) {
      if (!field.reportValidity()) return
    }
    if (
      custom.lines.some(
        ([, sets, reps, opts]) =>
          !Number.isInteger(sets) ||
          !Number.isInteger(reps) ||
          opts?.steps?.some((s) => !Number.isInteger(s.reps)),
      )
    )
      throw Error('Enter the missing sets and reps first.')
  }
  const initial = live ? work : custom
  const cursor = live ? index : 0
  if (live) stash()
  const before = live ? checkpoint(work)?.input : null
  equipmentReview({
    work: live ? work : fromEditor(initial),
    heldSlots: live ? stops.filter(s=>s.input).map(s=>s.slot) : [],
    live,
    cursor,
    profile: state.profile,
    ex,
    ic,
    esc,
    history: completed(),
    excluded: state.program?.excluded ?? [],
    commit: async (chosen, result) => {
      if (!live) {
        if (custom !== initial || !$('lines')) throw Error('Workout changed. Reopen the editor.')
        editPlan(toEditor(initial, chosen, result))
        return
      }
      if (wait || initial !== work || index !== cursor || tab !== 'session')
        throw Error('Workout changed. Check your sets again.')
      wait = true
      try {
        const savedStops=stops
        await update((w) => {
          w.exercises = result.exercises
          w.cursor = result.cursor
          w.time_plan = result.time_plan
        }, null, result.mapping)
        undoGear = { after: work, initial, cursor, before, mapping:result.mapping, savedStops }
        index = result.cursor
        runner(null, chosen[cursor] ? null : before)
      } finally {
        wait = false
      }
    },
  })
}
async function undoEquipment() {
  if (undoGear?.after !== work || editIdx !== null)
    throw Error('The workout changed. Review the remaining sets.')
  const { initial, cursor, before, mapping } = undoGear
  const previousSlots = work.exercises.map((_,i)=>mapping.indexOf(i))
  await update((w) => {
    w.exercises = initial.exercises
    w.time_plan = initial.time_plan ?? null
    w.cursor = cursor
  }, null, previousSlots)
  const recovered = undoGear.savedStops.filter(s=>s.input&&!stops.some(x=>x.slot===s.slot))
  stops = validStops(work.exercises, [...stops,...recovered])
  index = cursor
  undoGear = null
  runner(null, before)
  notice('Original exercises restored', true)
}
let timeChoice
function fitTime() {
  if (editIdx !== null) throw Error('Save or cancel the set edit first.')
  if (currentGuide())
    throw Error('Resume or discard your interrupted timer before changing the plan.')
  const current = work,
    slot = index
  stash()
  const input = checkpoint(work)?.input
  timeChoice = showFit({
    work,
    cursor: index,
    pending: input && (input.entered || input.source !== 'manual' || input.rir !== '' ||
      input.kg !== $('kg')?.defaultValue || input.reps !== $('reps')?.defaultValue),
    ex,
    b,
    ic,
    esc,
    prefs: settings.coach,
    pop,
    apply: async (plan, first) => {
      if (work !== current || index !== slot) throw Error('Workout changed. Check the plan again.')
      await update((w) => {
        w.time_plan = plan
        w.cursor = first
      })
      index = first
      runner(null, slot === index ? input : null)
      notice(plan ? 'Time plan saved' : 'Full workout restored', true)
    },
  })
}
let saveSheet
function reviewWorkingSets() {
  const original = work,
    slot = index
  const row = activeRows(original)[slot]
  const kg = $('kg'),
    reps = $('reps')
  const pending =
    kg && reps
      ? {
          kg: kg.value,
          reps: reps.value,
          source,
          rir: document.querySelector('input[name=rir]:checked')?.value ?? '',
          origin: $('origin').textContent,
          protect:
            kg.value !== kg.defaultValue ||
            reps.value !== reps.defaultValue ||
            source !== 'manual' ||
            document.querySelector('input[name=rir]:checked')?.value !== '',
        }
      : null
  const reason = work.time_plan
    ? 'Restore the full workout to change targets. Your time plan stays in effect.'
    : (guidedDraft && recoverPace(guidedDraft, work, guidedDraft.slot, time())) ||
        followLabel(true) !== 'Follow workout'
      ? 'Resume or discard the guided session before changing targets.'
      : ''
  const read = setSheet({
    lang,
    row,
    name: ex[row.id][0],
    history: completed(),
    weighted: weighted(row.id),
    esc,
    pop,
    b,
    ic,
    reason,
    pending,
  })
  bindCheck($('ssBoard'), lang, online)
  tick()
  saveSheet = async () => {
    if (work !== original || slot !== index || work.finished || editIdx !== null)
      throw Error('Your workout changed. Reopen working sets.')
    const { sets, steps, keep } = read()
    const board = $('ssBoard')
    board.inert = true
    try {
      await update((w) => Object.assign(w.exercises[index], { steps, sets }))
      runner(null, keep ? pending : null)
      notice(
        keep && pending
          ? 'Targets updated · Current entry kept'
          : 'Targets updated · No sets logged',
        true,
      )
    } finally {
      board.inert = false
    }
  }
}
function runner(edit = null, draft = null) {
  editIdx = edit
  if (edit === null) {
    const nextEntry = take(activeRows(work), stops, index)
    stops = nextEntry.items
    draft ??= nextEntry.input
  }
  const rows = activeRows(work),
    e = rows[index],
    m = ex[e.id],
    needsKg = weighted(e.id),
    prev = prevFor(e.id),
    old = edit == null ? null : e.logs[edit],
    last = prev?.logs[edit ?? e.logs.length] ?? prev?.logs.at(-1),
    candidate = e.logs.at(-1) ?? (last?.source === 'import' ? null : last),
    previousWork = setType(candidate) ? null : candidate,
    all = next(work) < 0,
    free = work.plan === 'freestyle' && !work.time_plan,
    between = free && all && edit === null,
    full = !open(e) && edit === null,
    number = (edit ?? e.logs.length) + 1,
    step = e.steps?.[number - 1]
  source = old?.source ?? draft?.source ?? 'manual'
  const count = logs(work).length,
    total = rows.reduce((a, t) => a + t.sets, 0)
  const pair = partner(rows, index),
    r = old?.rir ?? (draft?.rir ? Number(draft.rir) : null)
  const projected = rows.slice()
  if (open(e)) projected[index] = { ...e, logs: [...e.logs, {}] }
  const nextRow = following(projected, index)
  const unit = readUnit(state.profile, e.id)
  const mass = kg => '<bdi data-lift-kg="' + Number(kg) + '">' + fromKg(kg,unit) + ' ' + unit + '</bdi>'
  const setLabel = s => (s.kg ? mass(s.kg) + ' × ' : '') + logLabel({...s,kg:0})
  const history = e.logs
    .map((s, i) =>
      b(
        'change:' + i,
        '<span>' +
          String(i + 1).padStart(2, '0') +
          '</span><span>' +
          setLabel(s) +
          '</span><small>' +
          (s.rir == null ? s.source : s.rir + ' RIR') +
          '</small>' +
          ic('pencil'),
        'setRow ' + (edit === i ? 'editing' : ''),
        'aria-label="Edit set ' + (i + 1) + ' · ' + liftLabelIn(s, unit) + '"',
      ),
    )
    .join('')
  const preview = !full && !old && !m.personal
  const todayFeeling = todayCheckin(state.checkins || [], iso(Date.now())).readiness
  const rackType = rackKind(e.id, ex)
  const stock = rackType && rackType !== 'db'
    ? readStock(rackType, state.profile, readKits(state.profile).place, e.id)
    : null
  const progTip =
    !full && !old
      ? suggestProgression({
          moveId: e.id,
          move: m,
          targetReps: e.target || 8,
          targetSets: e.sets || 3,
          history: completed(),
          readiness: todayFeeling,
          discomfortLog: readDiscomfortLog(),
          available: stock ? kg => !!loadAtMost(stock, kg)?.exact : undefined,
          unit,
        })
      : null
  const workKgGuess = Number(
    old?.kg ?? (step ? step.kg : previousWork?.kg) ?? progTip?.applyKg ?? 0,
  )
  const warmRamp =
    !full && !old && needsKg && !e.warmups?.length
      ? buildWarmupPyramid({ workingKg: workKgGuess, gear: m[2] })
      : []
  const progBanner =
    progTip || warmRamp.length
      ? `<div class="pgCoach ${progTip?.kind || ''}" id="pgCoach">
          <div>
            <span class="gfTickHead">${esc(progTip?.badge || 'Warm-up pyramid')}</span>
            <strong>${esc(progTip ? progTip.headline : `${warmRamp.length} plate-rounded warm-up sets ready`)}</strong>
            <small>${esc(progTip ? progTip.detail : warmRamp.map((s) => `${s.kg} kg × ${s.reps}`).join(' · '))}</small>
          </div>
          <div class="pgBtns">
            ${progTip ? '<button type="button" class="ghost" id="pgApply">Apply target</button>' : ''}
            ${warmRamp.length ? `<button type="button" class="ghost" id="pgWarm">Auto warm-ups (${warmRamp.length})</button>` : ''}
          </div>
        </div>`
      : ''
  page(
    'session',
    '<div class="between heading">' +
      '<div class="wbLeft">' +
      b('browseWorkout', ic('down') + '<span>Browse</span>', 'ghost wbBrowse',
        'aria-label="Browse progress during workout" title="Keep training while you check progress"') +
      b('pause', 'Save & exit', 'link') +
      '</div>' +
      '<div class="clock">' +
      b(
        'freeze',
        '<span id="duration">' +
          min(elapsed()) +
          '</span><span class="pauseIcon" aria-hidden="true">Ⅱ</span>',
        'watch',
        'aria-label="Pause workout"',
      ) +
      b(
        'chime',
        ic('bars'),
        'icon',
        'id="chime" aria-label="Spoken rest alerts" title="Spoken rest alerts" aria-pressed="' +
          !!settings.alert +
          '"',
      ) +
      '</div>' +
      b('finish', 'Finish', 'primary', count ? '' : 'disabled') +
      '</div>' +
      '<div class="between summary"><h2>' +
      esc(work.title) +
      '</h2>' +
      (edit === null && (!all || work.time_plan)
        ? b(
            'fitTime',
            ic('clock') +
              '<span id="timeLeft">' +
              (work.time_plan ? timeStatus(work, index, settings.coach) : 'Fit my time') +
              '</span>',
            'timeOpen' + (work.time_plan ? ' timed' : ''),
            'aria-label="Fit my time"',
          )
        : '') +
      b(
        'openQueue',
        ic('stack') + count + ' / ' + total + ' sets',
        'link',
        'aria-label="Open exercise list" title="Compare and correct all working sets"',
      ) +
      '</div>' +
      '<progress aria-label="Sets completed" max="' +
      total +
      '" value="' +
      count +
      '"></progress>' +
      '<div class="split"><section class="box setbox"><div class="liftHeader">' +
      (preview ? formButton(ic, !!m[4]) : studio.thumb(e.id)) +
      '<div><div class="kicker">' +
      esc(m[1]) +
      ' · ' +
      esc(m[2]) +
      '</div><h1 tabindex="-1">' +
      esc(m[0]) +
      '</h1>' + secondName(e.id) + '</div>' +
      (!old && rows.some((row,i)=>i!==index && open(row))
        ? b('switchLift', ic('swap')+'<span>Switch</span>', 'swButton', 'aria-haspopup="dialog" aria-label="Switch exercise"')
        : '') +
      icon('editMove', 'tune', 'Exercise settings') +
      '</div>' +
      (pair < 0
        ? ''
        : b(
            'exercise:' + pair,
            ic('chain') +
              ' Superset ' +
              labelPair(rows, index) +
              ' · ' +
              ex[rows[pair].id][0] +
              ic('next'),
            'pairCall',
          )) +
      (preview ? formPanel(e.id,m,{ic,b,esc}) : '') +
      '<div id="cueText" role="status"></div><div id="rest" hidden></div>' +
      (!old ? returnStrip(rows,index,stops,ex,b,ic,esc) : '') +
      '<div class="between logTitle"><h3>' +
      (old
        ? ''
        : '<button type="button" class="ssOpen" data-do="workingSets" aria-label="Review working sets" title="Compare and adjust working sets">') +
      (full
        ? !e.sets
          ? 'Skipped for now'
          : between
            ? e.logs.length +
              ' ' +
              (e.logs.length === 1 ? 'set' : 'sets') +
              ' · ' +
              e.logs.reduce((n, s) => n + s.reps, 0) +
              ' reps'
            : 'Exercise complete'
        : (old ? 'Edit set ' : 'Set ') + number + ' of ' + e.sets) +
      (old ? '' : ic('down') + '</button>') +
      '</h3>' +
      (step ? '<span class="targetNow"><span>Plan · </span>' + setLabel(step) + '</span>' : '') +
      (!old && (!full || e.warmups?.length)
        ? b('warmups', warmLabel(e.warmups?.length), 'warmOpen', 'id="warmOpen"')
        : '') +
      '</div>' +
      progBanner +
      (!full
        ? '<div class="loadInputs">' +
          sessionField(
            'kg',
            'Total weight · kg',
            old?.kg ??
              (step ? (step.kg ?? (needsKg ? '' : 0)) : (previousWork?.kg ?? (needsKg ? '' : 0))),
            1500,
            0.01,
          ) +
          sessionField(
            'reps',
            'Reps',
            old?.reps ??
              step?.reps ??
              (free && e.logs.length ? previousWork?.reps : null) ??
              e.target,
            500,
            1,
          ) +
          '</div>' +
          '<div class="lastSet"><small id="lbEq" hidden></small><small id="origin">' +
          (needsKg ? 'Combined load · kg' : 'Use 0 kg for bodyweight.') +
          '</small>' +
          (m[2] === 'Dumbbells'
            ? b('dumbbells', ic('dumb') + ' Dumbbells', 'link', 'aria-label="Choose dumbbells"')
            : '') +
          (!old && rackKind(e.id, ex)
            ? b(
                'openRack',
                'Rack',
                'link',
                'id="lrOpen" aria-label="Rack weights" aria-haspopup="dialog"',
              ) + '<small id="lrDetail" aria-live="polite" hidden></small>'
            : '') +
          '</div>' +
          '<fieldset class="intensity"><legend>Reps left in reserve <em>Optional</em></legend><div>' +
          [0, 1, 2, 3, 4, 5, null]
            .map(
              (n) =>
                '<label><input type="radio" name="rir" aria-label="' +
                (n == null
                  ? 'Skip reps in reserve'
                  : (n === 5 ? '5 or more' : n) + ' reps in reserve') +
                '" value="' +
                (n ?? '') +
                '" ' +
                (r === n ? 'checked' : '') +
                '><span>' +
                (n == null ? 'Skip' : n === 5 ? '5+' : n) +
                '</span></label>',
            )
            .join('') +
          '</div></fieldset>' +
          (old
            ? '<label class="dsType">Set type<select id="dsEdit">' +
              typeOptions(old) +
              '</select></label>'
            : '') +
          '<div class="actions commitRow">' +
          (old ? '' : b('openPad', '<svg viewBox="0 0 18 18" aria-hidden="true" fill="currentColor"><path d="M1 1h4v4H1zm6 0h4v4H7zm6 0h4v4h-4zM1 7h4v4H1zm6 0h4v4H7zm6 0h4v4h-4zM1 13h4v4H1zm6 0h4v4H7zm6 0h4v4h-4z"/></svg> Keypad', 'ghost kpOpen', 'aria-label="Open set keypad" aria-haspopup="dialog"')) +
          b('log', ic('tick') + (old ? 'Save change' : 'Log set'), 'primary wide') +
          (old ? b('cancelEdit', 'Cancel', 'ghost') + b('deleteSet', 'Delete set', 'link') : '') +
          '</div>' +
          (!old
            ? '<small class="upcoming">' +
              (nextRow.index < 0
                ? free
                  ? 'Choose your next set after logging'
                  : 'Last planned set'
                : (nextRow.transition ? 'Straight to ' : (e.rest ?? work.rest) + 's rest · ') +
                  (nextRow.index === index
                    ? 'Set ' + (number + 1)
                    : ex[rows[nextRow.index].id][0])) +
              '</small>'
            : '')
        : between
          ? '<div class="freeActions">' +
            (e.sets < 15 ? b('extend', ic('plus') + ' Another set', 'primary wide') : '') +
            (rows.length < 20
              ? b('addExercise', ic('next') + ' Next exercise', 'ghost wide')
              : '') +
            (rows.length === 20 && e.sets === 15
              ? b('finish', 'Finish workout', 'primary wide')
              : '') +
            '</div>'
          : b(
              all ? 'finish' : 'next',
              all ? 'Finish workout' : 'Next exercise ' + ic('next'),
              'primary wide',
            )) +
      '<div class="sessionReceipt"></div>' +
      (recentDrops?.after === work && !old
        ? '<div class="dsReceipt" role="status"><div>' +
          esc(recentDrops.title) +
          '<small>' +
          esc(recentDrops.summary) +
          '</small></div>' +
          b('undoDrops', 'Undo', 'link', 'aria-label="Undo sequence"') +
          '</div>'
        : '') +
      (!old && e.logs.length < (work.time_plan ? e.sets : 15)
        ? b('dropEntry', ic('down') + ' Drop sets & failure', 'link dsStart')
        : '') +
      (undoGear?.after === work && edit === null
        ? b('undoEquipment', ic('reset') + ' Undo equipment changes', 'adjustTime')
        : '') +
      (work.time_plan && edit === null
        ? b(
            'fitTime',
            'Finish by ' +
              clockLabel(work.time_plan.until) +
              ' · Adjust or restore full workout ' +
              ic('next'),
            'adjustTime',
          )
        : '') +
      '<div class="floorHelp">' +
      (!full
        ? '<div class="logModes">' +
          (!old ? b('guideSet', ic('clock') + ' ' + guideLabel(currentGuide()), 'paceStart') : '') +
          b('voiceLog', ic('mic') + ' Voice log', 'link') +
          '</div>'
        : '') +
      (!full
        ? '<div class="previousLoad">' +
          (last
            ? b(
                'copyLast',
                (last.source === 'import' ? 'Imported · ' : 'Last time · ') +
                  setLabel(last) +
                  ic('reset'),
                'link',
                'title="Copy previous numbers"',
              )
            : '') +
          '</div>'
        : '') +
      '</div>' +
      noteTrigger(e) +
      (targets.live(work, e.id)
        ? '<div class="liveGoal">' + targets.live(work, e.id) + '</div>'
        : '') +
      (!full
        ? (step
            ? '<div class="plannedSteps" aria-label="Planned sets">' +
              e.steps
                .map(
                  (s, i) =>
                    '<span ' +
                    (i === number - 1 ? 'aria-current="step"' : '') +
                    '>' +
                    (s.kg != null ? mass(s.kg) + ' × ' : '') +
                    s.reps +
                    ' reps</span>',
                )
                .join('') +
              '</div>'
            : '') + '<div id="pastLoad" hidden></div>'
        : '') +
      '<div class="liftTools">' +
      (!old && !full ? b('follow', ic('play') + ' ' + followLabel(), 'paceStart') : '') +
      (m.personal
        ? b('guide:' + e.id, ic('stack') + ' My exercise', 'ghost')
        : b('guide:' + e.id, ic('play') + (m[4] ? ' Guide' : ' 3D guide'), 'ghost') +
          b('listen', ic('bars') + ' Hear cue', 'ghost')) +
      (!old ? b('restClock', ic('clock') + ' Rest clock', 'ghost') : '') +
      (!old ? b('watchHud', ic('clock') + ' Watch HUD', 'ghost') : '') +
      (!old ? b('liveCoach', ic('mic') + ' Live coach', 'ghost') : '') +
      (!old ? b('simpleRunner', ic('play') + ' Simple guide', 'ghost') : '') +
      (prev ? b('records:' + e.id, 'Strength records', 'ghost') : '') +
      (full
        ? ''
        : modeFor(e.id) === 'manual'
          ? b('clipLog', ic('cam') + ' Video review', 'ghost')
          : b('camera', ic('cam') + ' Count reps', 'ghost')) +
      (m[2] === 'Barbell' && !full ? b('plates', ic('dumb') + ' Plates', 'ghost') : '') +
      (open(e) && !old ? b('swap', ic('swap') + ' Swap', 'ghost') : '') +
      (!all && !old ? b('gearLive', ic('dumb') + ' Change equipment', 'ghost') : '') +
      '</div>' +
      '<div class="setHistory">' +
      history +
      '</div><div class="between liftExtras">' +
      (between
        ? ''
        : b('extend', ic('plus') + ' Add set', 'link', e.sets >= 15 ? 'disabled' : '')) +
      b(
        'pair',
        ic('chain') + (pair < 0 ? ' Superset' : ' Unpair'),
        'link',
        pair < 0 && (rows.length < 2 || full) ? 'disabled' : '',
      ) +
      b('editMove', ic('clock') + ' ' + (e.rest ?? work.rest) + 's rest', 'link') +
      '</div></section>' +
      '<aside class="box routine liveList"><h3>Exercises</h3>' +
      b('openQueue', 'Compare all sets ' + ic('next'), 'link lsWide') +
      sessionQueue() +
      '</aside></div>',
  )
  if ($('pgApply') && progTip) {
    $('pgApply').onclick = () => {
      if ($('kg') && progTip.applyKg != null) {
        $('kg').value = String(progTip.applyKg)
        $('kg').dispatchEvent(new Event('input', { bubbles: true }))
      }
      if ($('reps') && progTip.applyReps != null) {
        $('reps').value = String(progTip.applyReps)
        $('reps').dataset.entered = 'yes'
        $('reps').dispatchEvent(new Event('input', { bubbles: true }))
      }
      tactile.confirm()
      notice('Progression target applied')
    }
  }
  if ($('pgWarm') && warmRamp.length) {
    $('pgWarm').onclick = async () => {
      const btn = $('pgWarm')
      btn.disabled = true
      try {
        await update((w) => {
          const curRow = activeRows(w)[index]
          if (curRow) curRow.warmups = warmRamp.map((s) => ({ kg: s.kg, reps: s.reps }))
        })
        tactile.confirm()
        notice(`Added ${warmRamp.length} plate-rounded warm-up sets`)
        runner()
      } catch (err) {
        notice(err.message || 'Could not add warm-ups.')
        if (btn.isConnected) btn.disabled = false
      }
    }
  }
  if ($('reps')) {
    if (draft) {
      $('kg').value = draft.kg
      $('reps').value = draft.reps
      $('origin').textContent = draft.origin
      if (draft.entered || draft.origin === 'Recovered draft · Not logged')
        $('reps').dataset.entered = 'yes'
    }
    const activeStep = document.querySelector('.plannedSteps [aria-current]')
    if (activeStep)
      activeStep.parentElement.scrollLeft =
        activeStep.getBoundingClientRect().left -
        activeStep.parentElement.getBoundingClientRect().left
    const references = benchmarks(repHistory(completed(), e.id))
    if (!old && $('lrOpen'))
      liveRack = bindLiveRack({
        key: weightKey(),
        id: e.id,
        ex,
        profile: state.profile,
        place: readKits(state.profile).place,
        pop,
        close,
        esc,
        notice,
      })
    unitDispose?.()
    const syncUnits = bindUnits(state.profile, e.id, () => fitWeight())
    unitDispose = syncUnits.dispose
    const fitWeight = () => {
      syncUnits()
      const unit = $('loadUnit').value
      const box = $('pastLoad')
      const value = $('kg').value
      const picker = document.querySelector('[data-do=dumbbells]')
      if (picker) {
        const picked = matchPick(weightKey(), value, unit)
        picker.innerHTML =
          ic('dumb') + ' ' + (picked ? picked.count + ' × ' + picked.each + ' ' + unit : 'Dumbbells')
      }
      liveRack?.draw()
      const prior = references.find((row) => row.kg === +value)
      box.hidden = !prior || value === ''
      box.textContent = ''
      if (!box.hidden) {
        const label = prior.kg ? fromKg(prior.kg,unit) + ' ' + unit : 'bodyweight'
        const recent = prior.last
        box.innerHTML =
          '<small>At ' +
          label +
          ' · ' +
          fmt(recent.time * 1000) +
          '</small><div><b>' +
          recent.reps.join(' / ') +
          ' reps</b><small>Best set · ' +
          prior.best.top +
          ' reps</small></div>'
      }
      $('kg').classList.toggle('longNumber', $('kg').value.length > 5)
    }
    $('kg').addEventListener('refreshLoad', fitWeight)
    if (!old && !draft) showReviewInLog(currentGuide()?.draft)
    fitWeight()
    $('reps').oninput = $('kg').oninput = () => {
      $('reps').dataset.entered = 'yes'
      delete $('reps').dataset.retry
      lastLog = 0
      source = 'manual'
      $('origin').textContent = 'Manual entry'
      fitWeight()
      document.querySelector('.kpSaved')?.remove()
      stash()
    }
    for (const field of [$('reps'), $('kg'), $('lb')]) {
      field.onfocus = () => field.select()
      field.onkeydown = (ev) => {
        if (ev.key === 'Enter' && !ev.repeat) {
          ev.preventDefault()
          if (field !== $('reps')) $('reps').focus()
          else if (!dlg.open) document.querySelector('[data-do="log"]').click()
        }
      }
    }
    for (const field of document.querySelectorAll('input[name="rir"]')) field.onchange = () => {
      document.querySelector('.kpSaved')?.remove()
      stash()
    }
  }
  tick()
  if (preview) {
    const fresh = !prev && !work.exercises.some(item=>item.id === e.id && item.logs.length)
    const mode = previewChoice(work.id,e.id,fresh && !draft && restEnd <= time())
    const clearSession = cleanupPage
    const dispose = bindPreview({
      id:e.id, move:m, mode, ic, names, language:()=>lang,
      savedCue:deviceLog.savedCue, listen:hearGuidance, silence, dialog:dlg,
    })
    cleanupPage = () => { dispose(); clearSession?.() }
  }
  stash()
  timer = setInterval(tick, 500)
}
let readDrops, recentDrops
function dropEntry() {
  if (
    editIdx !== null ||
    (guidedDraft && recoverPace(guidedDraft, work, guidedDraft.slot, time())) ||
    followLabel(true) !== 'Follow workout'
  )
    throw Error('Finish the current edit or guide before logging a sequence.')
  const before = work,
    slot = index,
    row = activeRows(work)[slot],
    pending = currentInput()
  const read = showDrops({
    row,
    name: ex[row.id][0],
    pending,
    previous: lastSequence(completed(), row.id),
    limited: !!work.time_plan,
    weighted: weighted(row.id),
    esc,
    fmt,
    pop,
    b,
    ic,
  })
  readDrops = () => {
    if (work !== before || index !== slot || editIdx !== null || tab !== 'session' || !$('dsBox'))
      throw Error('Reopen this exercise before saving.')
    return { before, slot, pending, ...read() }
  }
  tick()
}
async function confirmDrops() {
  const { before, slot, pending, logs: entries, extra, volume, reps } = readDrops()
  dlg.inert = true
  const priorRest = restEnd
  try {
    await update((w) => {
      const row = w.exercises[slot]
      if (extra) {
        row.sets += extra
        row.steps = resizeSteps(row.steps, row.sets, row.target)
      }
      row.logs.push(...entries)
      advance(w)
    })
    const move = before.exercises[slot].id
    recentDrops = {
      before,
      after: work,
      slot,
      pending,
      priorRest,
      title:
        ex[move][0] +
        ' · ' +
        entries.length +
        (entries.length === 1 ? ' set saved' : ' sets saved'),
      summary:
        reps +
        ' reps · ' +
        volume.toLocaleString('en-IN', { maximumFractionDigits: 2 }) +
        ' kg volume',
    }
    readDrops = null
    lastLog = time()
    reflectAdvance()
    runner()
    recentDrops.nextInput = JSON.stringify(currentInput())
  } finally {
    dlg.inert = false
  }
}
async function undoDrops() {
  if (recentDrops?.after !== work || editIdx !== null || index !== work.cursor || tab !== 'session')
    throw Error('Review the saved sets in the workout overview.')
  if (JSON.stringify(currentInput()) !== recentDrops.nextInput)
    throw Error('Your next entry changed. Review saved sets in the overview to keep your entry.')
  const { before, slot, pending, priorRest } = recentDrops
  await update((w) => {
    w.exercises[slot] = structuredClone(before.exercises[slot])
    w.cursor = slot
    w.rest_until = priorRest > time() ? priorRest : 0
  })
  recentDrops = null
  lastLog = 0
  reflectAdvance()
  runner(null, pending)
  notice('Previous entry restored', true)
}
async function persistSet(s, stopped = null) {
  const editing = editIdx !== null
  if (editing) s = tagged(s, $('dsEdit')?.value || work.exercises[index].logs[editIdx].kind)
  await update((w) => {
    w.exercises[index].logs[editIdx ?? w.exercises[index].logs.length] = s
    if (!editing) advance(w, stopped)
  })
  lastLog = time()
  if (!editing) reflectAdvance()
  runner()
}
function followLabel(anyExercise = false) {
  try {
    const draft = JSON.parse(sessionStorage.getItem('gf.follow.' + state.profile + '.' + work.id))
    if (
      draft?.version === work.version &&
      (anyExercise || draft.ids.startsWith(work.exercises[index].id + ':' + index + ':')) &&
      time() - draft.at < 43200000
    )
      return draft.review ? 'Review sets' : 'Resume guide'
  } catch {}
  return 'Follow workout'
}
function startFollow() {
  if (restEnd > time()) {
    notice('Finish or skip your rest first.')
    return
  }
  const slot = index,
    id = work.id,
    version = work.version
  if (editIdx !== null || !open(activeRows(work)[slot])) return
  const input = $('reps')
  follow({
    work,
    slot,
    profile: state.profile,
    coach: settings.coach,
    sound: settings.paceSound,
    lang,
    names,
    first: {
      reps: input.value && input.validity.valid ? +input.value : null,
      kg: $('kg').value,
    },
    ex,
    esc,
    weighted,
    pop,
    close,
    attach: (fn) => {
      closeTask = fn
    },
    checkpoint: () => stash(),
    refresh: () => {
      const trigger = document.querySelector('[data-do="follow"]')
      if (trigger && work?.id === id) trigger.innerHTML = ic('play') + ' ' + followLabel()
    },
    commit: async (logs, clear) => {
      if (wait || work?.id !== id || work.version !== version || editIdx !== null || index !== slot)
        throw Error('Workout changed. Check your log before continuing.')
      wait = true
      try {
        await update((w) => {
          for (const item of logs) {
            const row = w.exercises[item.slot]
            if (
              row?.id !== item.id ||
              row.logs.length !== item.offset ||
              !open(activeRows(w)[item.slot])
            )
              throw Error('Set order changed. Reopen your workout.')
            row.logs.push(item.set)
          }
          const last = logs.at(-1),
            upcoming = following(activeRows(w), last.slot)
          w.cursor = upcoming.index < 0 ? last.slot : upcoming.index
          const rest =
            upcoming.transition || (upcoming.index === -1 && w.plan !== 'freestyle')
              ? 0
              : (w.exercises[last.slot].rest ?? w.rest)
          w.rest_until = rest ? time() + rest * 1000 : 0
        })
        clear()
        guidedDraft = null
        lastLog = time()
        reflectAdvance()
        runner()
        if (next(work) < 0 && work.plan !== 'freestyle') finish()
      } finally {
        wait = false
      }
    },
  })
}
function startGuided() {
  const rows = activeRows(work).slice()
  const slot = index,
    id = work.id,
    current = rows[slot]
  let version = work.version
  if (!open(current) || editIdx !== null) return
  const move = current.id,
    completed = current.logs.length
  rows[slot] = { ...current, logs: [...current.logs, {}] }
  const upcoming = following(rows, slot)
  const after = rows[upcoming.index]
  const nextName = after
    ? ex[after.id][0] +
      ' · Set ' +
      (after.logs.length + 1) +
      (upcoming.transition ? ' · no rest' : '')
    : work.plan === 'freestyle'
      ? 'Choose the next set'
      : 'Finish workout'
  const input = $('reps')
  const previous = prevFor(move)?.logs[completed]
  const previousSet = current.logs.at(-1)
  const comparisons = [
    previousSet ? 'Last set today · ' + logLabel(previousSet) : '',
    previous
      ? (previous.source === 'import' ? 'Imported' : 'Last workout') +
        ' · Set ' +
        (completed + 1) +
        ' · ' +
        logLabel(previous)
      : '',
    targets.live(work, move),
    current.memo,
  ].filter(Boolean)
  guided({
    recovery: currentGuide(),
    remember: (entry) => {
      if (work?.id !== id || work.version !== version || index !== slot || work.finished) return
      guidedDraft = entry
        ? {
            ...entry,
            workout: id,
            slot,
            move,
            version,
            completed,
            at: time(),
          }
        : null
      showReviewInLog(entry)
      stash()
      const trigger = document.querySelector('[data-do="guideSet"]')
      if (trigger && !entry?.open)
        trigger.innerHTML = ic('clock') + ' ' + guideLabel(currentGuide())
    },
    comparisons,
    pop,
    ic,
    esc,
    ex,
    move,
    lang,
    language: names[lang],
    ordinal: completed + 1,
    sets: current.sets,
    attach: (fn) => {
      closeTask = fn
    },
    goal:
      input.value && input.validity.valid
        ? +input.value
        : (current.steps?.[completed]?.reps ?? current.target),
    kg: $('kg').value,
    reserve: document.querySelector('input[name=rir]:checked')?.value ?? '',
    weighted: weighted(move),
    next: nextName,
    deadline: () => restEnd,
    updateRest: async (change) => {
      await changeRest(change)
      version = work.version
    },
    listen: hearGuidance,
    silence,
    restVoice: soundAlert,
    loadPrefs: () => ({ ...settings.coach?.[move], sound: settings.paceSound }),
    savePrefs: ({ seconds, delay, sound }) => {
      settings.coach ??= {}
      settings.coach[move] = { seconds, delay }
      settings.paceSound = sound
      try {
        pref()
      } catch {
        /* The current timer also works without local storage. */
      }
    },
    commit: async (set) => {
      const item = work?.exercises[slot]
      if (
        wait ||
        index !== slot ||
        work?.id !== id ||
        item?.id !== move ||
        item.logs.length !== completed ||
        editIdx !== null
      )
        throw Error('This set changed. Close the timer and check the log.')
      wait = true
      try {
        await persistSet(set)
        if (next(work) < 0) {
          if (work.plan !== 'freestyle') finish()
        } else startGuided()
      } finally {
        wait = false
      }
    },
  })
}
function tick() {
  if (!$('duration')) return
  $('duration').textContent = min(elapsed())
  if (!tick.last || time() - tick.last > 4000) {
    tick.last = time()
    if (work.time_plan && $('timeLeft'))
      $('timeLeft').textContent = timeStatus(work, index, settings.coach)
    stash()
  }
  const left = Math.ceil((restEnd - time()) / 1000)
  if ($('kpRest')) {
    $('kpRest').textContent = left > 0 ? 'Rest ' + min(left) : 'Ready'
    $('kpBreak').hidden = left <= 0
    $('kpUpcoming').hidden = left > 0
  }
  if ($('ssRest')) $('ssRest').textContent = left > 0 ? 'Rest ' + min(left) : 'Ready'
  $('rest').hidden = left <= 0
  if (left > 0) {
    if (!$('left'))
      $('rest').innerHTML =
        b(
          'restClock',
          '<span>Rest <span id="left"></span></span>' + ic('up'),
          'rcOpen',
          'aria-label="Expand rest clock"',
        ) +
        b('longer', '+15s', 'ghost') +
        b('skip', 'Skip', 'link')
    $('left').textContent = min(left)
  } else if (autoEnd) restReady(left)
}

function restReady(left) {
  autoEnd = false
  if (
    settings.alert &&
    !document.hidden &&
    !rec &&
    (!dlg.open || $('ssRest') || $('restClock') || $('kpRest')) &&
    left >= -5
  ) {
    silence()
    soundAlert()
    notice(restCaptions[lang] || 'Rest complete')
  } else if (!$('guided')) notice('Rest complete')
}
function rest(n) {
  restEnd = n > 0 ? time() + 1000 * n : 0
  autoEnd = n > 0
  if (!restEnd) sessionStorage.removeItem('rest' + work.id)
  tick()
}
function row(w) {
  return (
    '<div class="savedRow">' +
    b(
      (w.finished ? 'summary:' : 'resume:') + w.id,
      '<div><b>' +
        esc(w.title) +
        '</b><small>' +
        fmt(w.updated * 1000) +
        ' · ' +
        logs(w).length +
        (logs(w).length === 1 ? ' set · ' : ' sets · ') +
        (logs(w)[0]?.source === 'import' ? 'Imported' : min(w.seconds)) +
        '</small></div><span>' +
        (w.finished
          ? volume(w)
            ? num(volume(w)) + ' kg'
            : logs(w).reduce((a, s) => a + s.reps, 0) + ' reps'
          : 'Resume') +
        ' ' +
        ic('next') +
        '</span>',
      'historyRow',
    ) +
    (!w.finished ? icon('discard:' + w.id, 'x', 'Discard unfinished workout') : '') +
    '</div>'
  )
}
function recap(w, returnToReview = null, returnLabel = 'Training review') {
  const history = completed()
  const rows = resultRows(w, history)
  const scheduled = w.program && w.program === state.program?.id
  const actions = (scheduled
    ? b('program', 'See my program ' + ic('next'), 'primary') +
      b('repeat:' + w.id, 'Repeat separately', 'ghost')
    : b('repeat:' + w.id, 'Review next workout ' + ic('next'), 'primary')) +
    b('today', 'Done', 'ghost')
  const extras = b('correct:' + w.id, ic('pencil') + ' Edit workout', 'link') +
      '<button id="rpOne" class="link">Training report</button>' +
      b('snapshot:' + w.id, 'Save as routine', 'link') +
      (volume(w) && state.measurements.some((r) => r.values.weight)
        ? b(
            'measurements:' + w.id,
            state.measurements.some((r) => r.day === iso(w.updated * 1000) && r.values.weight)
              ? 'Strength by bodyweight'
              : 'Add weight for this date',
            'link',
          )
        : '') +
      b('records:' + w.exercises.find((x) => x.logs.length).id, 'Strength records', 'link')
  const links = recapLinks(w, {workouts:state.workouts,bookings:state.bookings,b,esc,ic,fmt})
  const bests = studio.recordBadges(w, recordHighlights(w, history, ex, b, esc, ic))
  const target = targets.recap(w)
  const tools = {esc,ic,logLabel,secondName}
  const goal = state.program?.days.length || settings.days || 3
  page(
    'progress',
    '<div class="heading wrNav">' +
      (returnToReview
        ? '<button class="link" id="trBack">' + ic('back') + ' ' + returnLabel + '</button>'
        : b('progress', ic('back') + ' Training history', 'link')) +
      b('calendar:' + iso(w.updated * 1000), ic('calendar') + ' Calendar', 'link') +
      '</div><div id="wrResult">' +
      sessionStampHTML({ workout: w, state, goal, lang, esc }) +
      recapAccountNudgeHTML(getAuthInfo(), simpleModeEnabled()) +
      resultHeader(w,rows,{esc,ic,stats,actions}) +
      (plannedLabel(w) ? '<div class="apResult">' + ic('calendar') + esc(plannedLabel(w)) + '</div>' : '') +
      '<div class="wrGrid">' + resultList(rows,ex,tools,links||bests||target) +
      '<aside class="wrAside" aria-label="Workout highlights and tools" tabindex="-1">' + links + bests + target +
      (w.note ? '<blockquote>' + esc(w.note) + '</blockquote>' : '') +
      '<section class="wrMore"><h2>Workout tools</h2>'+extras+'</section></aside></div></div>',
  )
  bindSessionStamp($('wrResult'))
  bindResults($('wrResult'),rows,esc)
  $('rpOne').onclick = () => {
    cleanupPage = trainingReport({
      page,
      history: [w],
      ex,
      esc,
      ic,
      lang,
      names,
      single: w,
      back: () => recap(w, returnToReview, returnLabel),
    })
  }
  if (returnToReview) $('trBack').onclick = returnToReview
}
function stats(w, breakdown = false) {
  return (
    '<div class="stats">' +
    [
      breakdown ? [new Set(w.exercises.filter(e=>e.logs.length).map(e=>e.id)).size, 'Exercises'] : [logs(w).length, 'Sets'],
      [logs(w).reduce((a, s) => a + s.reps, 0), 'Reps'],
      [volume(w) ? num(volume(w)) + ' kg' : 'Bodyweight', 'Load × reps'],
      [!w.seconds && logs(w).some((s) => s.source === 'import') ? 'n/a' : min(w.seconds), 'Time'],
    ]
      .map(([v, k]) => '<div><small>' + k + '</small><strong>' + v + '</strong></div>')
      .join('') +
    '</div>'
  )
}
let logUI
function showLog(restore=false) {
  if(!restore || logUI?.profile!==state.profile) logUI={profile:state.profile}
  sessionLog({state,ui:logUI,page,ex,b,esc,ic,open:r=>{
    if(r.timed)operations.timed('log-'+r.day+'~'+r.source.id)
    else recap(r.source,()=>showLog(true),'Training log')
  }})
}
const reviewUI = {}
function progress() {
  const all = completed(),
    ids = [
      ...new Set(all.flatMap((w) => w.exercises.filter((e) => e.logs.length).map((e) => e.id))),
    ]
  page(
    'progress',
    (isDemoPreview()
      ? '<div class="demoBanner" role="status"><span><b>30-day sample preview active</b> · Inspecting 30 days of sample sets, habits, Banyan rings, and muscle balance. Your personal log is untouched.</span>' +
        b('toggleDemoPreview', 'Exit preview', 'ghost') +
        '</div>'
      : '') +
      '<div class="heading"><h1>Progress</h1><div class="historyActions">' +
      (!all.length && !isDemoPreview() ? b('toggleDemoPreview', 'Preview 30-day demo', 'ghost') : '') +
      (all.length || state.timed_sessions.length ? b('sessionLog',ic('find')+' Training log','ghost slShortcut') : '') +
      (all.length ? b('records', ic('bars') + ' Strength records', 'ghost') : '') +
      (all.length ? b('trainingNotes', ic('pencil') + ' Training notes', 'ghost') : '') +
      b('calendar', ic('calendar') + ' Calendar', 'ghost') +
      (all.length || state.timed_sessions.length ? b('trainingYear', ic('bars') + ' Training year', 'ghost') : '') +
      (all.length
        ? '<button id="rpOpen" class="ghost">' + ic('stack') + ' Training report</button>'
        : '') +
      '</div></div>' +
      (all.length || state.timed_sessions.length
        ? '<section id="trainingReview"></section>'
        : progressIntro({ draft: state.workouts.find((w) => !w.finished), photo, esc, ic, b })) +
      habitProgressHTML({ state, goal: state.program?.days.length || settings.days || 3, esc }) +
      journeyMapHTML({ state, goal: state.program?.days.length || settings.days || 3, esc }) +
      muscleMapHTML({ workouts: all, ex, esc }) +
      weeklyBriefHTML({ brief: state.weekly_brief, esc, langName: names[lang] }) +
      '<div class="trLinks">' +
      weekEntry(state, ex, b, ic) +
      measurementEntry(state.measurements, b, ic) +
      integrationsEntry(state.biometrics, b, ic) +
      coachHubEntry(b, ic) +
      callAlertsEntry(b, ic) +
      timedEntry({ state, b, ic, esc, history: true }) +
      '</div>' +
      ((g) => (g ? '<div class="box trGoalsCard">' + g + '</div>' : ''))(targets.render()) +
      (all.length || state.timed_sessions.length ? studio.analytics() : '') +
      (all.length
        ? '<section class="box"><div class="between"><h2>Exercise history</h2><select aria-label="Choose exercise" id="trend">' +
          ids.map((k) => '<option value="' + k + '">' + ex[k][0] + '</option>').join('') +
          '</select></div><div id="wbComparison"></div><div id="chart"></div><div id="atWeight"></div></section>'
        : '') +
      (state.workouts.length
        ? '<div class="trSessionTools"><h2>Recent sessions</h2><div class="historyActions">' +
          (all.length
            ? b('importHistory', 'Import CSV', 'ghost') + b('export', 'Export CSV', 'ghost')
            : '') +
          '</div></div><div id="sessionRows">' +
          state.workouts.filter(w=>!w.finished).map(row).join('') +
          all.slice(0,3).map(row).join('') + '</div>' +
          (all.length>3 ? b('sessionLog',ic('find')+' Search all sessions','ghost wide') : '')
        : ''),
  )
  if ($('rpOpen')) {
    $('rpOpen').onclick = () => {
      cleanupPage = trainingReport({ page, history: all, ex, esc, ic, lang, names, back: progress })
    }
  }
  if (all.length || state.timed_sessions.length)
    mountReview({
      timedSessions: state.timed_sessions,
      node: $('trainingReview'),
      history: all,
      ex,
      goals: state.goals,
      goal: targets.fromRecord,
      weekTarget: state.program?.days.length || settings.days || 3,
      open: (id, restore) =>
        recap(get(id), () => {
          reviewUI.restore = restore
          progress()
        }),
      ic,
      esc,
      pop,
      close,
      ui: reviewUI,
    })
  bindWeeklyBrief({ brief: state.weekly_brief, lang, api, notice })
  bindJourneyMap({ state, goal: state.program?.days.length || settings.days || 3, notice, esc })
  bindMuscleMap({ workouts: all, ex, esc })
  void api('resolutions')
    .then((r) => {
      if (isDemoPreview() || !r?.weekly_brief || tab !== 'progress') return
      state.weekly_brief = r.weekly_brief
      const node = $('gfWeeklyBrief')
      if (node) {
        node.outerHTML = weeklyBriefHTML({ brief: state.weekly_brief, esc, langName: names[lang] })
        bindWeeklyBrief({ brief: state.weekly_brief, lang, api, notice })
        bindJourneyMap({ state, goal: state.program?.days.length || settings.days || 3, notice, esc })
        bindMuscleMap({ workouts: all, ex, esc })
      }
    })
    .catch(() => {})
  if (!ids.length) return
  const render = () => {
    const id = $('trend').value
    const sessions = repHistory(all, id)
    const comparison = isBrowsing() && work.exercises[index].id === id
      ? sameLoadAtSet(work, index, held.input?.kg, sessions, weighted(id))
      : null
    $('wbComparison').innerHTML = loadContext(comparison)
    renderLoads($('atWeight'), sessions, comparison?.kg)
    $('atWeight').insertAdjacentHTML(
      'beforeend',
      b(
        'liftGoal:' + id,
        (state.goals.some((g) => g.move === id) ? 'View goal' : 'Set goal') +
          ' · ' +
          esc(ex[id][0]) +
          ' ' +
          ic('next'),
        'link liftGoalLink',
      ) + b('records:' + id, 'Compare working sets ' + ic('next'), 'link'),
    )
    const loaded = sessions.some((s) => s.load > 0)
    const metrics = loaded
      ? {
          load: 'Heaviest set',
          volume: 'Load × reps',
          reps: 'Total reps',
          longest: 'Most reps in one set',
        }
      : { reps: 'Total reps', longest: 'Most reps in one set' }
    $('chart').innerHTML =
      '<div class="modes metricSwitch">' +
      Object.entries(metrics)
        .map(([id, name]) => '<button type="button" data-metric="' + id + '">' + name + '</button>')
        .join('') +
      '</div><div id="trace"></div>'
    function draw(key) {
      for (const btn of $('chart').querySelectorAll('[data-metric]'))
        btn.setAttribute('aria-pressed', String(btn.dataset.metric === key))
      const latest = sessions[0][key],
        before = sessions[1]?.[key],
        delta = before == null ? null : num(latest - before),
        unit = key === 'volume' || key === 'load' ? ' kg' : ' reps'
      const best = Math.max(...sessions.map((x) => x[key]))
      const list = sessions.slice(0, 12).reverse()
      const max = Math.max(1, ...list.map((x) => x[key]))
      const date = (x) =>
        new Date(x.time * 1000).toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      const detail = (x) =>
        '<b>' +
        date(x) +
        '</b><span>' +
        x[key] +
        unit +
        '</span><small>' +
        x.sets.map(logLabel).join(' · ') +
        '</small>'
      $('trace').innerHTML =
        '<div class="liftResults"><div><small>Latest</small><strong>' +
        latest +
        unit +
        '</strong></div><div><small>vs previous</small><strong>' +
        (delta === null ? 'First log' : (delta > 0 ? '+' : '') + delta + unit) +
        '</strong></div><div><small>All-time best</small><strong>' +
        best +
        unit +
        '</strong></div></div>' +
        (list.length > 1
          ? '<div class="repChart">' +
            list
              .map(
                (x, i) =>
                  '<button type="button" aria-label="' +
                  date(x) +
                  ' · ' +
                  x[key] +
                  unit +
                  '" data-point="' +
                  i +
                  '" aria-pressed="' +
                  (i === list.length - 1) +
                  '"><i style="height:' +
                  Math.max(3, Math.round((x[key] / max) * 100)) +
                  '%"></i></button>',
              )
              .join('') +
            '</div><div class="between"><small>' +
            fmt(list[0].time * 1000) +
            '</small><small>Last ' +
            list.length +
            ' sessions</small><small>' +
            fmt(list.at(-1).time * 1000) +
            '</small></div>'
          : '<p>Complete another session with this exercise to compare.</p>') +
        '<div id="inspection" aria-live="polite">' +
        detail(list.at(-1)) +
        '</div>'
      for (const btn of $('trace').querySelectorAll('[data-point]'))
        btn.onclick = () => {
          $('inspection').innerHTML = detail(list[+btn.dataset.point])
          for (const item of $('trace').querySelectorAll('[data-point]'))
            item.setAttribute('aria-pressed', String(item === btn))
        }
    }
    for (const btn of $('chart').querySelectorAll('[data-metric]'))
      btn.onclick = () => draw(btn.dataset.metric)
    draw(Object.keys(metrics)[0])
  }
  $('trend').onchange = render
  render()
}
function findByVoice() {
  openVoiceCoach({
    lang,
    language: names[lang],
    ex,
    history: completed(),
    goals: state.goals,
    coach: settings.coach,
    program: state.program,
    pop,
    close,
    api,
    esc,
    ic,
    b,
    attach: (fn) => {
      closeTask = fn
    },
    applySession: (req, openFull = false) => {
      quickQuery = { ...req, until: null }
      if (openFull) {
        home(true)
        operations.compose()
      } else {
        home(true)
      }
    },
    fallbackSearch: (ids) => {
      maxTime = 0
      sortIds = ids
      workoutLibrary()
    },
    openGuide: (moveId) => studio.actions.guide(moveId),
    startSession: async (draft) => {
      await start(draft, false, null)
      quickQuery = null
    },
  })
}
function voiceLog() {
  const slot = index,
    id = work.id,
    exercise = activeRows(work)[slot],
    completed = exercise.logs.length,
    editing = editIdx
  const move = exercise.id
  if (editing == null && !open(exercise)) return
  const reserve = document.querySelector('input[name=rir]:checked')?.value
  voiceSheet({
    pop,
    attach: (fn) => {
      closeTask = fn
    },
    exercise,
    prior: prevFor(move),
    editing,
    name: ex[move][0],
    gear: ex[move][2],
    weighted: weighted(move),
    api,
    ic,
    esc,
    lang,
    language: names[lang],
    reserve,
    restFor: count=>previewRest(activeRows(work),slot,count,following,work.plan==='freestyle',work.rest),
    commit: async (items, stopped) => {
      const active = work && activeRows(work)[slot]
      if (
        wait ||
        work?.id !== id ||
        index !== slot ||
        active?.id !== move ||
        active.logs.length !== completed ||
        editing !== editIdx ||
        !items.length ||
        items.length > (editing != null ? 1 : Math.min(6, active.sets - completed))
      )
        throw Error('Workout changed. Reopen the log to check this set.')
      wait = true
      try {
        if (items.length === 1) {
          await persistSet(items[0],stopped)
          notice(editing != null ? 'Set updated' : 'Set saved')
        } else {
          await update((w) => {
            w.exercises[slot].logs.push(...items)
            advance(w,stopped)
          })
          lastLog = time()
          reflectAdvance()
          runner()
          notice(items.length + ' sets saved')
        }
      } finally {
        wait = false
      }
    },
  })
}
// Save the next exercise and the timer in the same write as the sets.
function advance(w, stopped = null) {
  const upcoming = following(activeRows(w), index)
  w.cursor = upcoming.index < 0 ? index : upcoming.index
  const duration =
    (upcoming.index === -1 && w.plan !== 'freestyle') || upcoming.transition
      ? 0
      : (w.exercises[index].rest ?? w.rest)
  w.rest_until = restAfterReview(duration,stopped,time())
}
function reflectAdvance() {
  index = work.cursor
  restEnd = work.rest_until
  autoEnd = restEnd > time()
}
function watchHud() {
  if (!work || tab !== 'session' || work.finished) return
  const unit = readUnit()
  const stepWeight = unit === 'lb' ? 5 : 2.5
  const getSnapshot = () => {
    if (!work || tab !== 'session') return null
    const rows = activeRows(work)
    const row = rows[index]
    if (!row) return null
    const move = ex[row.id]
    const totalSets = rows.reduce((n, r) => n + r.sets, 0)
    const doneSets = rows.reduce((n, r) => n + r.logs.length, 0)
    const kgField = $('kg')
    const repsField = $('reps')
    const prior = prevFor(row.id)?.logs[row.logs.length]
    const rawKg = kgField && kgField.value !== '' ? Number(kgField.value) : 0
    const weight = Number.isFinite(rawKg) ? rawKg : 0
    const reps = repsField && repsField.value !== '' ? Number(repsField.value) : row.target || 8
    return {
      name: move[0],
      weighted: weighted(row.id),
      weight,
      reps: Number.isFinite(reps) ? reps : 8,
      doneSets,
      totalSets,
      rowDone: row.logs.length,
      rowSets: row.sets,
      setNumber: Math.min(row.sets, row.logs.length + 1),
      canLog: editIdx === null && open(row),
      elapsed: Math.round(sessionMillis(work, time()) / 1000),
      priorText: prior
        ? `Last session: ${prior.kg ? fromKg(prior.kg, unit) + ' ' + unit + ' × ' : ''}${prior.reps} reps`
        : '',
    }
  }
  openWatchHud({
    pop,
    close,
    esc,
    ic,
    attach: (fn) => {
      closeTask = fn
    },
    getSnapshot,
    deadline: () => restEnd,
    unit,
    stepWeight,
    adjustRest: async (value, replace) => {
      if (wait || !work || tab !== 'session' || work.finished) return
      wait = true
      try {
        await changeRest(value, replace)
      } finally {
        wait = false
      }
    },
    commitSet: async ({ weight, reps }) => {
      const kgField = $('kg')
      const lbField = $('lb')
      const repsField = $('reps')
      const row = activeRows(work)[index]
      if (!repsField || !kgField || !row) throw Error('Return to the active lift to log.')
      const curUnit = $('loadUnit')?.value || unit
      if (weighted(row.id) && !(weight > 0)) {
        throw Error('Set a weight above 0 ' + curUnit + ' before confirming.')
      }
      const kgVal = weighted(row.id) ? (curUnit === 'lb' ? toKg(weight, 'lb') : weight) : 0
      if (curUnit === 'lb' && lbField) {
        lbField.value = String(weighted(row.id) ? weight : 0)
        lbField.dispatchEvent(new Event('input', { bubbles: true }))
      }
      kgField.value = String(kgVal)
      kgField.dispatchEvent(new Event('input', { bubbles: true }))
      repsField.value = String(reps)
      repsField.dataset.entered = 'yes'
      repsField.dispatchEvent(new Event('input', { bubbles: true }))
      await operations.log()
      if (work && !work.finished && tab === 'session') watchHud()
    },
    openVoice: () => {
      const btn = root.querySelector('[data-do="voiceSet"]')
      if (btn) btn.click()
    },
  })
}
function restClock() {
  const id = work.id,
    slot = index
  const row = activeRows(work)[index],
    move = ex[row.id]
  const kg = $('kg'),
    reps = $('reps')
  const valid = (field) =>
    field && field.value !== '' && field.validity.valid ? field.valueAsNumber : null
  const budget = work.time_plan?.until
  const forecast = budget ? estimate(activeRows(work), slot, work.rest, settings.coach) : null
  openRestClock({
    budget,
    forecast,
    pop,
    close,
    ic,
    b,
    esc,
    row,
    move,
    attach: (fn) => {
      closeTask = fn
    },
    kg: valid(kg),
    reps: valid(reps),
    available: editIdx === null && open(row),
    prior: prevFor(row.id)?.logs[row.logs.length],
    deadline: () => restEnd,
    alertOn: () => !!settings.alert,
    toggleAlert,
    voice: names[lang],
    adjust: async (value, replace) => {
      if (wait || work?.id !== id || tab !== 'session' || slot !== index || work.finished)
        throw Error('Return to your workout and check the active set.')
      wait = true
      try {
        await changeRest(value, replace)
      } finally {
        wait = false
      }
    },
  })
}
async function changeRest(extra, replace = false) {
  const keepUndo = canUndoPad()
  const deadline = restDeadline(restEnd, time(), extra, replace)
  await update((w) => {
    w.rest_until = deadline > time() ? deadline : 0
  }, 'rest')
  if (keepUndo) lastPad.after = work
  reflectAdvance()
  stash()
  tick()
}
function journalConnection() {
  $('journal')?.dispatchEvent(new Event('connectionchange'))
}
window.addEventListener('online', journalConnection)
window.addEventListener('offline', journalConnection)
async function record(kind) {
  const target = $(kind),
    button = $('record'),
    submit = $('send')
  if (rec) {
    if (rec.state === 'recording') rec.stop()
    return
  }
  if (kind === 'jrText' && !navigator.onLine)
    throw Error('Reconnect for audio. Typed sets still work offline.')
  const startLang = lang, old = target.value,
    alternative = kind === 'cpRequest' ? $('cpAlt') : null
  const recover = (error) => {
    if (!target.isConnected) return
    button.disabled = false
    if (submit) submit.disabled = false
    button.textContent = 'Retry microphone'
    if (alternative) alternative.open = true
    const message = mediaHelp(error) + ' You can type or use keyboard dictation.'
    if ($('err')) {
      $('err').textContent = message
      $('err').scrollIntoView({ block: 'nearest' })
    } else notice(message)
  }
  let stream, mime, r
  try {
    mime = audioFormat()
    if (!mime || !navigator.mediaDevices?.getUserMedia) return recover()
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  } catch (error) {
    return recover(error)
  }
  if (!target.isConnected || document.hidden) {
    stream.getTracks().forEach((t) => t.stop())
    return
  }
  try {
    const parts = []
    let timedOut = false
    let stopTimer = null
    r = rec = new MediaRecorder(stream, { mimeType: mime })
    r.ondataavailable = (e) => parts.push(e.data)
    let resetMeter = () => {}
    const detachVisibility = () => {
      document?.removeEventListener?.('visibilitychange', onHideAbort)
      globalThis?.removeEventListener?.('pagehide', onHideAbort)
    }
    const clearStop = () => {
      if (stopTimer != null && typeof clearTimeout === 'function') clearTimeout(stopTimer)
      stopTimer = null
    }
    const onHideAbort = (ev) => {
      if (rec !== r) return
      if (document.hidden || ev?.type === 'pagehide') {
        clearStop()
        detachVisibility()
        resetMeter()
        r.onstop = null
        try {
          if (r.state === 'recording') r.stop()
        } catch {}
        stream.getTracks().forEach((track) => track.stop())
        rec = null
        if (target.isConnected) {
          button.disabled = false
          if (submit) submit.disabled = false
          button.textContent = kind === 'jrText' ? 'Record' : 'Record again'
          if ($('err')) $('err').textContent = 'Recording cancelled when screen locked. Nothing was sent.'
        }
      }
    }
    document?.addEventListener?.('visibilitychange', onHideAbort)
    globalThis?.addEventListener?.('pagehide', onHideAbort)
    r.onerror = (event) => {
      if (rec !== r) return
      clearStop()
      detachVisibility()
      resetMeter()
      r.onstop = null
      rec = null
      stream.getTracks().forEach((track) => track.stop())
      recover(event.error)
    }
    r.onstop = async () => {
      if (rec !== r) return
      clearStop()
      detachVisibility()
      resetMeter()
      stream.getTracks().forEach((t) => t.stop())
      rec = null
      if (!target.isConnected) return
      if (timedOut) {
        // Privacy safeguard: never silently upload room audio at the 15s cap.
        button.disabled = false
        if (submit) submit.disabled = false
        button.textContent = kind === 'jrText' ? 'Record' : 'Record again'
        if ($('err')) $('err').textContent = 'Stopped at 15s (mic is off). Nothing was sent. Tap Record for a shorter clip.'
        return
      }
      button.disabled = true
      button.textContent = 'Transcribing…'
      try {
        const clip = new Blob(parts, { type: mime })
        if (clip.size <= 100) throw Error('No audio captured. Try again or type your request.')
        const note = kind === 'note',
          response = await api((note ? 'dictate' : 'hear') + '?lang=' + startLang, clip)
        if (!target.isConnected) return
        if (old !== target.value) throw Error('Text changed during recording. Kept your typing.')
        const text = (
          ((note || kind === 'jrText') && old ? old + (kind === 'jrText' ? '\n' : ' ') : '') +
          response.text
        ).trim()
        if (text.length > target.maxLength)
          throw Error('Recording too long. Try a shorter sentence.')
        target.value = text
        if (kind === 'jrText' || kind === 'note') target.dispatchEvent(new Event('input'))
      } catch (e) {
        if (target.isConnected) $('err').textContent = e.message
      } finally {
        button.disabled = false
        submit.disabled = false
        button.textContent = kind === 'jrText' ? 'Add recording' : 'Record again'
      }
    }
    r.start()
    if (alternative) alternative.open = false
    button.textContent = 'Stop & send'
    submit.disabled = true
    if (kind === 'jrText') {
      const meter = $('jrCapture'),
        line = meter.querySelector('progress'),
        label = $('jrClock')
      const hint = target.placeholder
      target.placeholder = 'Listening…'
      const begun = performance.now()
      const update = () => {
        line.value = Math.min(15, (performance.now() - begun) / 1000)
        label.textContent = 'Recording · ' + Math.floor(line.value) + ' / 15 s'
      }
      meter.hidden = false
      update()
      const timer = setInterval(update, 200)
      resetMeter = () => {
        clearInterval(timer)
        target.placeholder = hint
        meter.hidden = true
        if (closeTask === resetMeter) closeTask = null
      }
      closeTask = resetMeter
      $('jrCancel').onclick = () => {
        if (rec !== r || r.state !== 'recording') return
        clearStop()
        detachVisibility()
        clearMedia()
        button.textContent = 'Record'
        button.disabled = false
        submit.disabled = false
        notice('Recording discarded')
      }
    }
    stopTimer = setTimeout(() => {
      if (r.state === 'recording') {
        timedOut = true
        r.stop()
      }
    }, 15000)
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop())
    rec = null
    recover(e)
  }
}
let activePoseMode = 'squat'
let poseInSession = false
function cameraModal(standalone = false) {
  poseInSession = !standalone && Boolean(work && work.exercises?.[index])
  const inferred = poseInSession ? modeFor(work.exercises[index].id) : 'squat'
  activePoseMode = inferred === 'manual' ? 'squat' : inferred
  const meta = POSE_MODES[activePoseMode] || POSE_MODES.squat
  const modeOpts = Object.entries(POSE_MODES)
    .map(([k, v]) => `<option value="${k}" ${k === activePoseMode ? 'selected' : ''}>${esc(v.label)}</option>`)
    .join('')
  const cal = readBodyCalibration()
  pop(
    'Live Pose Check (On-Device)',
    `<div class="camStudio camStudioGrid">
      <div class="camLeftCol">
        <div class="video"><video playsinline muted id="cam" poster="${esc((DEMO_VIDEOS[activePoseMode] || DEMO_VIDEOS.squat).poster)}"></video><canvas id="pose3d" hidden></canvas><canvas id="joints"></canvas><strong id="tally">0</strong></div>
        <p id="hint">Real filmed athlete preview or live webcam. Video never leaves this device.</p>
        <div class="actions camActions">
          ${b('enable', ic('cam') + ' Enable camera', 'primary', 'id="enable"')}
          <button type="button" class="ghost" id="camPreviewDemo">${ic('play')} Preview 5-rep AI scan</button>
          ${poseInSession ? b('useCount', 'Use count', 'primary', 'id="useCount" disabled') : ''}
          <button type="button" class="ghost camPainBtn" id="camPain">I feel pain, stop</button>
          ${b(poseInSession ? 'clipLog' : 'reviewClip', 'Review clip', 'link')}
        </div>
        <div id="camScoreCard" class="camScoreCard" hidden></div>
      </div>
      <div class="camRightCol">
        <div class="camTopRow">
          <label class="camModeLbl">Movement
            <select id="camModeSel">${modeOpts}</select>
          </label>
          <span class="camPrivBadge">100% on-device · Zero upload</span>
        </div>
        <p id="camSetupCopy">${esc(meta.setup)} Full controlled cycles only; half-reps are flagged and skipped.</p>
        <div class="camTelemetry">
          <span>Full reps: <b id="camRepsVal">0</b></span>
          <span>Half-reps skipped: <b id="camPartialsVal">0</b></span>
          <span>Joint angle: <b id="camAngleVal">Ready</b></span>
        </div>
        <div class="camRomWrap" aria-label="Live range of motion depth">
          <div class="between"><small>Range of motion depth</small><small class="mono" id="camRomPct">0%</small></div>
          <div class="camRomTrack"><div class="camRomFill" id="camRomFill" style="width:0%"></div></div>
        </div>
        <div class="camCalBox" id="camCalBox">
          <div class="between" style="flex-wrap:wrap;gap:6px;">
            <span class="gfTickHead" style="--tick-color:var(--domain-voice)">Personal Body Calibration</span>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <label class="camPhotoBtn"><input type="file" id="camPhotoCal" accept="image/*" hidden><span>Upload photo</span></label>
              <button type="button" class="camPhotoBtn" id="camSamplePhoto">Try sample photo</button>
            </div>
          </div>
          <div class="camCalRow">
            <label>Height (cm)<input type="number" id="camHeightIn" min="130" max="220" value="${cal ? cal.heightCm : 172}" /></label>
            <button type="button" class="ghost" id="camApplyHeight">Calibrate angles</button>
          </div>
          <small id="camCalStatus">${
            cal
              ? esc(`${cal.buildLabel} · Squat target ${cal.squatTarget}° · Push-up target ${cal.pushupTarget}° (Femur/Torso ${cal.femurTorso})`)
              : 'Optional: upload a standing photo or enter height to calibrate target joint angles to your limb proportions on-device.'
          }</small>
        </div>
      </div>
    </div>`,
  )
  const updateCalText = (c) => {
    const el = $('camCalStatus')
    if (el && c) {
      el.textContent = `${c.buildLabel} · Squat target ${c.squatTarget}° · Push-up target ${c.pushupTarget}° (Femur/Torso ${c.femurTorso})`
    }
  }
  const photoIn = $('camPhotoCal')
  if (photoIn) {
    photoIn.onchange = async () => {
      const f = photoIn.files?.[0]
      if (!f) return
      const h = Number($('camHeightIn')?.value) || 172
      if ($('camCalStatus')) $('camCalStatus').textContent = 'Measuring limb proportions on-device...'
      const prof = await calibrateFromPhotoFile(f, h)
      saveBodyCalibration(prof)
      updateCalText(prof)
      tactile.confirm()
      notice('Body proportions calibrated locally (photo stays on device)')
    }
  }
  const samplePhotoBtn = $('camSamplePhoto')
  if (samplePhotoBtn) {
    samplePhotoBtn.onclick = async () => {
      const h = Number($('camHeightIn')?.value) || 172
      samplePhotoBtn.disabled = true
      if ($('camCalStatus')) $('camCalStatus').textContent = 'Measuring sample athlete proportions on-device...'
      try {
        const resp = await fetch('/demos/front.jpg')
        const blob = await resp.blob()
        const prof = await calibrateFromPhotoFile(blob, h)
        saveBodyCalibration(prof)
        updateCalText(prof)
        tactile.confirm()
        notice('Sample athlete proportions calibrated locally on-device')
      } catch {
        const prof = computeBodyProfile({ heightCm: h, femurTorso: 0.96, armTorso: 1.05, source: 'height-formula' })
        saveBodyCalibration(prof)
        updateCalText(prof)
      } finally {
        if (samplePhotoBtn.isConnected) samplePhotoBtn.disabled = false
      }
    }
  }
  const applyH = $('camApplyHeight')
  if (applyH) {
    applyH.onclick = () => {
      const h = Number($('camHeightIn')?.value) || 172
      const prev = readBodyCalibration()
      const prof = computeBodyProfile({
        heightCm: h,
        femurTorso: prev?.femurTorso || (h >= 180 ? 1.05 : h <= 162 ? 0.91 : 0.97),
        armTorso: prev?.armTorso || 1.05,
        source: 'height-calibrated',
      })
      saveBodyCalibration(prof)
      updateCalText(prof)
      tactile.confirm()
      notice(`Target depth angles calibrated for ${h} cm`)
    }
  }
  const renderScoreCard = (rep) => {
    const box = $('camScoreCard')
    if (!box || !rep) return
    box.hidden = false
    box.innerHTML = `<div class="between">
      <div><span class="gfTickHead" style="--tick-color:var(--domain-kinetic)">Biomechanics Form Report</span><strong>${esc(rep.label)}</strong></div>
      <div class="camScoreNum">${rep.score}<span>/100</span></div>
    </div>
    <div class="camScoreGrid">
      <div><small>Depth / ROM</small><b>${rep.depthScore}%</b></div>
      <div><small>Clean Reps</small><b>${rep.cleanScore}%</b></div>
      <div><small>Tempo Control</small><b>${rep.tempoScore}%</b></div>
      <div><small>Peak Angle</small><b>${rep.peakAngle}°</b></div>
    </div>
    <p class="camScoreCue">${esc(rep.cue)}</p>`
  }
  const sel = $('camModeSel')
  if (sel) {
    sel.onchange = () => {
      activePoseMode = sel.value
      const m = POSE_MODES[activePoseMode] || POSE_MODES.squat
      const cp = $('camSetupCopy')
      if (cp) cp.textContent = m.setup + ' Full controlled cycles only; half-reps are flagged and skipped.'
      const cam = $('cam')
      if (cam) cam.poster = (DEMO_VIDEOS[activePoseMode] || DEMO_VIDEOS.squat).poster
      const sc = $('camScoreCard')
      if (sc) sc.hidden = true
    }
  }
  const demoBtn = $('camPreviewDemo')
  if (demoBtn) {
    demoBtn.onclick = () => {
      closeTask?.()
      const ac = new AbortController()
      closeTask = () => ac.abort()
      const sc = $('camScoreCard')
      if (sc) sc.hidden = true
      demoBtn.disabled = true
      $('hint').textContent = 'Running real on-device biomechanics counter across 5 reps + 1 shallow half-rep...'
      runPoseDemo(
        $('joints'),
        ac.signal,
        (n, msg, info = {}) => {
          if (ac.signal.aborted) return
          $('tally').textContent = n
          $('hint').textContent = msg
          if ($('camRepsVal')) $('camRepsVal').textContent = String(n)
          if ($('camPartialsVal')) $('camPartialsVal').textContent = String(info.partials || 0)
          if ($('camAngleVal')) $('camAngleVal').textContent = info.angle != null ? info.angle + '°' : 'Ready'
          const pct = info.rom ?? romPercent(activePoseMode, info.angle)
          if ($('camRomPct')) $('camRomPct').textContent = pct + '%'
          if ($('camRomFill')) $('camRomFill').style.width = pct + '%'
          const uc = $('useCount')
          if (uc) uc.disabled = !n
        },
        (report) => {
          demoBtn.disabled = false
          renderScoreCard(report)
          $('hint').textContent = 'Biomechanics scan complete. Full reps verified and shallow half-rep caught.'
          tactile.stamp()
        },
        activePoseMode,
        { video: $('cam'), glCanvas: $('pose3d') },
      )
    }
  }
  const painBtn = $('camPain')
  if (painBtn) {
    painBtn.onclick = () => {
      closeTask?.()
      closeTask = null
      close()
      notice('Stopped immediately for comfort. Try a gentle seated or chair variation instead.')
    }
  }
}
let finishFields = null
function finish() {
  const a = logs(work)
  if (!a.length) return
  const warmCount = work.exercises.reduce((n, e) => n + (e.warmups?.length ?? 0), 0)
  pop(
    'Finish workout?',
    stats({ ...work, seconds: elapsed() }) +
      waitingReview(stops,activeRows(work),index,ex,b,esc) +
      finishReview({
        work,
        ex,
        esc,
        entry: $('kg')
          ? {
              ...currentInput(),
              initialKg: $('kg').defaultValue,
              initialReps: $('reps').defaultValue,
            }
          : null,
        edit: editIdx,
        slot: index,
        kind: $('dsEdit')?.value,
        attempted: $('reps')?.dataset.retry === 'yes',
        guide:
          !!(guidedDraft && recoverPace(guidedDraft, work, guidedDraft.slot, time())) ||
          followLabel(true) !== 'Follow workout',
      }) +
      (work.time_plan
        ? '<p>Saving ends the timer. You can keep the full plan as a routine afterward.</p>'
        : '') +
      (warmCount
        ? '<p>' +
          warmCount +
          (warmCount === 1 ? ' warm-up' : ' warm-ups') +
          ' saved separately. Totals reflect work sets.</p>'
        : '') +
      (work.plan === 'freestyle'
        ? '<label>Workout name<input id="freeTitle" maxlength="60" value="' +
          esc(work.title) +
          '"></label>'
        : '') +
      '<small>Only logged sets go into your history.</small><label>How did it feel?<select id="effort"><option value="">Choose effort (optional)</option><option>Light</option><option>Steady</option><option>Hard</option></select></label><label>Session note<textarea id="note" maxlength="600" placeholder="What would you change next time?"></textarea></label><small>Recording sends up to 15 seconds to Sarvam Dictate on stop or timeout. Typed notes stay local.</small><div class="actions">' +
      b('record:note', ic('mic') + ' Dictate', 'ghost', 'id="record"') +
      b('complete', 'Save workout', 'primary', 'id="send"') +
      '</div>',
  )
  const note = $('note'),
    effort = $('effort'),
    title = $('freeTitle')
  if (finishFields?.id === work.id) {
    note.value = finishFields.note
    effort.value = finishFields.effort
    if (title) title.value = finishFields.title
  }
  const remember = () => {
    finishFields = { id: work.id, note: note.value, effort: effort.value, title: title?.value }
  }
  for (const el of [note, effort, title]) if (el) el.addEventListener('input', remember)
  if ($('frReturn'))
    $('frReturn').onclick = () => {
      if (!rec && !wait && !$('send').disabled) {
        close()
        lastLog = 0
        document.querySelector('[data-do="log"]')?.focus({ preventScroll: true })
      }
    }
  if ($('frDiscard'))
    $('frDiscard').onchange = () => {
      $('frError').textContent = ''
    }
  for (const btn of dlg.querySelectorAll('[data-fr-slot]')) {
    btn.onclick = () => {
      if (wait || rec || $('send').disabled) return
      const slot = Number(btn.dataset.frSlot)
      if (!open(activeRows(work)[slot])) return
      if (slot === index) {
        close()
        return
      }
      switchExercise(slot)
    }
  }
}
function download() {
  let text =
    'Date,Workout,Exercise,Set,Kg,Reps,Source,RepsInReserve,RestSeconds,Superset,ExerciseNote,set_type,Block\n'
  const csv = (x) =>
    '"' +
    String(x)
      .replace(/^([\s]*[=+@-])/, "'$1")
      .replaceAll('"', '""') +
    '"'
  for (const w of completed())
    for (const e of w.exercises)
      for (const [kind, sets] of [
        ['warmup', e.warmups ?? []],
        ['normal', e.logs],
      ])
        sets.forEach((s, i) => {
          text +=
            [
              new Date(w.updated * 1000).toISOString(),
              w.title,
              ex[e.id][0],
              i + 1,
              s.kg,
              s.reps,
              s.source ?? '',
              s.rir ?? '',
              e.rest ?? w.rest,
              labelPair(w.exercises, w.exercises.indexOf(e)),
              e.memo ?? '',
              kind === 'warmup' ? kind : s.kind || 'normal',
              w.exercises.indexOf(e) + 1,
            ]
              .map(csv)
              .join(',') + '\n'
        })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  a.download = 'GullyFit-training.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
}
function weightKey() {
  return [state.profile, work.id, index, work.exercises[index].id].join('.')
}
let lastPad
function canUndoPad() {
  return lastPad?.after === work && tab === 'session' && index === work.cursor &&
    editIdx === null && JSON.stringify(currentInput()) === lastPad.nextInput
}
function openSetPad() {
  if (!$('kg') || editIdx !== null) return
  const rows = activeRows(work), row = rows[index]
  const pair = labelPair(rows, index)
  const image = ex[row.id][4] ? '/demos/' + row.id + '.jpg' : still(row.id)
  closeTask = setPad({
    row, previous: prevFor(row.id), requiresWeight: weighted(row.id),
    name: ex[row.id][0], thumb: '<img src="' + image + '" alt="">',
    pop, esc, ic, b, rack: liveRack, key: weightKey(),
    next: document.querySelector('.upcoming')?.textContent || '',
    stamp: pair ? 'Superset ' + pair : 'Exercise ' + (index + 1) + ' of ' + rows.length,
    receipt: canUndoPad() ? lastPad.text : '',
    waiting: () => wait, canUndo: canUndoPad,
  })
  tick()
}
async function padWrite(fn) {
  if (!$('setPad')) return
  dlg.inert = true
  try {
    await fn()
  } finally {
    dlg.inert = false
    if ($('setPad') && !dlg.contains(document.activeElement))
      dlg.querySelector('[data-do=close]').focus({ preventScroll:true })
  }
}
async function undoSingle(reopen) {
  if (!canUndoPad()) throw Error('This entry changed. Review saved sets in the overview.')
  const { before, slot, priorRest, pending } = lastPad
  await update(w => {
    w.exercises[slot] = structuredClone(before.exercises[slot])
    w.cursor = slot
    w.rest_until = priorRest > time() ? priorRest : 0
  })
  lastPad = null
  lastLog = 0
  reflectAdvance()
  runner(null, pending)
  if (reopen) openSetPad()
  else notice('Previous entry restored', true)
}
const operations = {
  returnWorkout,
  browseWorkout: () => {
    const move = work.exercises[index].id
    progress()
    const history = $('trend')
    if (history && [...history.options].some(o => o.value === move)) {
      history.value = move
      history.onchange()
      history.closest('section').scrollIntoView({block:'start'})
      history.focus({preventScroll:true})
    } else $('workoutBar').querySelector('button')?.focus({preventScroll:true})
  },
  openPad: openSetPad,
  logPad: () => padWrite(() => operations.log(true)),
  undoPad: () => padWrite(() => undoSingle(true)),
  undoSingle: () => undoSingle(false),
  padLonger: () => padWrite(() => changeRest(15)),
  padSkip: () => padWrite(() => changeRest(0)),
  workingSets: reviewWorkingSets,
  saveSheet: () => saveSheet(),
  volumeWeek: () =>
    weeklyView({
      lang,
      requestReview: (data) => online('coach/week-review', data),
      state,
      ex,
      page,
      esc,
      ic,
      b,
      pop,
      save: (payload) => api('training/weekly', { ...payload, profile: state.profile }, 'PUT'),
      compose: (limits, week) => operations.compose(null, limits, week),
    }),
  setups: () => chooseSetup({ items: state.setups?.items || [], esc, b, ic, pop }),
  useSetup: (id) => operations.compose(null, null, null, id),
  newSetup: () => operations.compose(),
  compose: (_, limits = null, week = null, setupId = null) => {
    const items = state.setups?.items || []
    const setup = items.find((item) => item.id === setupId)
    if (setupId && !setup) throw Error('This setup changed. Return to Today and reopen it.')
    const revision = state.setups?.revision ?? null
    const signature = quickRevision
    const seen = signature()
    const featured =
      !limits && !setup && tab === 'today' && !readKits(state.profile).place
        ? featuredDefaults
        : null
    const owner = state.profile
    const program = state.program
    const weekRevision = state.weekly?.revision
    const validateWeekly = async () => {
      await reload()
      const current = volumeReport(state, ex)
      if (
        owner !== state.profile ||
        week !== current.start ||
        state.weekly?.revision !== weekRevision ||
        program?.id !== state.program?.id ||
        program?.version !== state.program?.version ||
        Object.entries(limits).some(([key, n]) => current.limits[key] !== n)
      )
        throw Error('Your week changed. Tap Review week to refresh the plan.')
    }
    beginPlan = openComposer({
      fmt,
      page,
      pop,
      close,
      b,
      ic,
      esc,
      api,
      ex,
      history: completed(),
      profile: state.profile,
      program: state.program,
      goals: state.goals,
      coach: settings.coach,
      limits,
      validateWeekly,
      minutes: featured?.minutes,
      kit: settings.gear || featured?.kit,
      checkQuick: async () => {
        await reload()
        if (
          owner !== state.profile ||
          signature() !== seen ||
          state.workouts.some((w) => !w.finished) ||
          quickView?.saved !== JSON.stringify(readKits(state.profile))
        )
          throw Error('Your training changed. Return to Today to review it.')
      },
      quick:
        !limits && !setup && tab === 'today' && $('quickKit') && quickView?.result
          ? {
              ...quickView.result.request,
              until: quickView.q.until,
              minutes: quickView.result.expired
                ? quickView.q.minutes
                : quickView.result.request.minutes,
            }
          : null,
      items,
      setup,
      saveSetup: async (next) => {
        const result = await api(
          'training/setups',
          { items: next, profile: owner, revision },
          'PUT',
        )
        if (state.profile !== owner) throw Error('Your profile changed. Reload first.')
        state.setups = result
      },
      openSaved: (id) => {
        operations.useSetup(id)
        notice('Setup saved on Today')
      },
      goHome: () => {
        home()
        notice('Setup removed')
      },
      checkSetup: async () => {
        await reload()
        if (owner !== state.profile || revision !== state.setups?.revision || signature() !== seen)
          throw Error('Your training changed. Return to Today and reopen this setup.')
        if (state.workouts.some((w) => !w.finished)) throw Error('Resume your open workout first.')
      },
      start: async (draft, template, until) => {
        await start(draft, template, until)
        quickQuery = null
      },
      editPlan,
      language: () => names[lang],
      languageCode: () => lang,
    })
  },
  beginPlan: () => beginPlan?.(),
  dumbbells: () => {
    const id = work.exercises[index].id,
      input = $('kg')
    if (!input || ex[id][2] !== 'Dumbbells') return
    chooseDumbbells({
      unit: $('loadUnit').value,
      pop,
      profile: state.profile,
      place: readKits(state.profile).place,
      id,
      name: esc(ex[id][0]),
      key: weightKey(),
      current: input.value,
      apply: (total) => {
        close()
        if (!input.isConnected) return
        input.value = total
        input.dispatchEvent(new Event('input'))
      },
    })
  },
  freestyle: () => chooser('free'),
  journal: (day) => {
    const date = day || iso(Date.now())
    const open = (moves, title, back, original) =>
      logPast(
        date,
        { state, ex, esc, pop, save, recap, weighted },
        { moves, title, back, original },
      )
    journal({
      ex,
      weighted,
      esc,
      b,
      ic,
      pop,
      api,
      lang,
      language: names[lang],
      history: state.workouts,
      date,
      open,
    })
  },
  close,
  chime: toggleAlert,
  today: home,
  lineup: () => {
    const expanded = document.querySelector('.lineup').classList.toggle('expanded')
    const toggle = document.querySelector('.lineupToggle')
    toggle.setAttribute('aria-expanded', String(expanded))
    toggle.innerHTML =
      (expanded ? 'Collapse' : 'All ' + document.querySelectorAll('.lineupRow').length) +
      ' ' +
      ic('down')
  },
  sessionLog: () => showLog(),
  logBack: () => showLog(true),
  trainingYear: () => operations.calendar('year-' + iso(Date.now())),
  calendar: (date) =>
    calendar({ date, goal: state.program?.days.length || settings.days || 3, state, ex, page, b, ic, esc, studio, save, recap, weighted, notice, pop }),
  browseToday: () => home(true),
  inspectDay: (ids) =>
    inspectDay({ ids: ids.split(','), history: completed(), ex, fmt, esc, ic, b, pop }),
  rotate: () => reviseQuick({ turn: quickView?.result ? (quickView.result.next ?? 1) : 1 }),
  quickReset: () => {
    quickQuery = null
    home(true)
  },
  quickFocus: (focus) => reviseQuick({ focus }, 'quickFocus'),
  quickReturn: () => {
    home(true)
    if (quickView) operations.quickClock()
  },
  quickClock: () =>
    finishDialog({ q: quickView.q, pop, close, apply: (until) => reviseQuick({ until }) }),
  quickTiming: () =>
    showTiming({ result: quickView.result, ex, coach: settings.coach, esc, pop, b, ic }),
  tailor: () => {
    if(!quickView || state.program || tab!=='today') return
    const view=quickView
    const saved=readKits(state.profile)
    const profileKits=saved.place?Object.fromEntries(Object.entries(saved.presets).map(([k,v])=>['saved'+k,v])):{}
    tailor({q:view.q,ctx:{ex,history:completed(),goals:state.goals,coach:settings.coach,profileKits},esc,pop,ic,
      apply:(changes,edit)=>{
        if(view!==quickView||view.saved!==JSON.stringify(readKits(state.profile))){close();home();notice('Your equipment changed. Review Today.');return}
        close()
        reviseQuick(changes)
        if(edit && quickView?.result?.plan) operations.compose()
        else document.querySelector('#tailor')?.focus({preventScroll:true})
      }})
  },
  quickStart: startQuick,
  library: () => {
    maxTime = 0
    sortIds = null
    filter = 'All'
    workoutLibrary()
  },
  progress,
  timed: (entry) => {
    const owner = state
    cleanupPage = openTimed({
      state,
      page,
      notice,
      ic,
      esc,
      entry,
      home,
      progress,
      save: async (command) => {
        const reply = await api('training/timed', command, 'PUT')
        if (
          owner !== state ||
          command.profile !== state.profile ||
          reply?.id !== command.id ||
          reply.revision !== command.revision
        )
          throw Error('Reload to confirm this timed session.')
        owner.timed_sessions = owner.timed_sessions.filter((r) => r.id !== command.id)
        if (command.activity)
          owner.timed_sessions.unshift({
            id: command.id,
            revision: command.revision,
            activity: command.activity,
          })
      },
    })
  },
  integrations: () =>
    openIntegrations({ state, page, b, ic, esc, api, notice, reload }),
  fuel: () =>
    void openFuel({ state, page, b, ic, esc, api, notice, lang, home }),
  openResolution: () =>
    openResolutionDialog({
      lang, state,
      pop,
      close,
      api,
      esc,
      notice,
      rerender: () => home(todayBrowsing),
    }),
  floorRescue: () => {
    const mins = state.resolution?.floor_minutes || 10
    quickQuery = { kit: 'Bodyweight', minutes: mins, focus: 'Full', turn: 0, until: null }
    tactile.confirm()
    home(true)
    notice(`${mins}-minute Minimum Viable Floor ready. Showing up counts 100%.`)
  },
  openAccount: () =>
    void openAccountDrawer({
      state,
      pop,
      close,
      notice,
      esc,
      onUpdated: async (reloaded) => {
        if (reloaded) await reload()
        if (tab === 'today') home()
        else top(tab)
      },
      openCoachHub: () => operations.coachHub(),
      openPrefs: () => operations.prefs(),
    }),
  coachHub: () =>
    void openCoachHub({ state, page, b, ic, esc, api, notice, reload }),
  callAlerts: () =>
    void openCallAlerts({
      names,
      state,
      page,
      pop,
      close,
      b,
      ic,
      esc,
      api,
      notice,
      lang,
      langName: names[lang],
      onFloorRescue: () => operations.floorRescue(),
      onLightDay: () => operations.lightRecovery(),
      onReload: reload,
    }),
  microWin: async () => {
    const safe = adaptLongevityRoutine(MICRO_WIN_ROUTINE)
    await start(
      {
        id: 'custom',
        title: safe.title,
        gear: safe.gear,
        minutes: safe.minutes,
        rest: safe.rest,
        lines: safe.lines,
      },
      false,
    )
    if (work && !work.finished && tab === 'session' && !dlg.open) operations.simpleRunner()
  },
  toggleSimpleMode: () => {
    const next = !simpleModeEnabled()
    setSimpleMode(next)
    tactile.confirm()
    home(todayBrowsing)
    notice(next ? 'Simple & Calm Mode turned on' : 'Standard mode restored')
  },
  postMealWalk: () =>
    openPostMealWalk({
      state,
      pop,
      close,
      api,
      notice,
      reload,
      attach: (fn) => {
        closeTask = fn
      },
    }),
  startLongevity: async (id) => {
    const base = LONGEVITY_ROUTINES.find((r) => r.id === id)
    if (!base) return
    const safe = adaptLongevityRoutine(base)
    await start(
      {
        id: 'custom',
        title: safe.title,
        gear: safe.gear,
        minutes: safe.minutes,
        rest: 45,
        lines: safe.lines,
      },
      false,
    )
    if (work && !work.finished && tab === 'session' && !dlg.open) operations.simpleRunner()
  },
  simpleRunner: () => {
    if (!work || tab !== 'session' || work.finished) return
    openSimpleRunner({
      pop,
      close,
      esc,
      ex,
      lang,
      langName: names[lang],
      secondName,
      canTranslate: Boolean(state.ready),
      api,
      notice,
      attach: (fn) => {
        closeTask = fn
      },
      getSnapshot: () => {
        if (!work || tab !== 'session') return null
        const rows = activeRows(work)
        const openIdx = rows.findIndex((r) => open(r))
        if (openIdx < 0) return { allDone: true }
        if (index !== openIdx) {
          index = openIdx
          session()
        }
        const row = rows[openIdx]
        return {
          allDone: false,
          id: row.id,
          stepIndex: openIdx,
          stepTotal: rows.length,
          setNumber: row.logs.length + 1,
          rowSets: row.sets,
          reps: row.target || 8,
        }
      },
      logReps: async (repsCount) => {
        const kgField = $('kg')
        const repsField = $('reps')
        if (!repsField || !kgField) throw Error('Open the workout to log.')
        kgField.value = '0'
        kgField.dispatchEvent(new Event('input', { bubbles: true }))
        repsField.value = String(repsCount)
        repsField.dataset.entered = 'yes'
        repsField.dispatchEvent(new Event('input', { bubbles: true }))
        await operations.log()
      },
      skipRow: async () => {
        const rows = activeRows(work)
        const cur = rows[index]
        if (!cur) return
        await update((w) => {
          const target = activeRows(w)[index]
          if (target) target.sets = target.logs.length
        })
      },
      finishNow: () => {
        if (logs(work).length) finish()
        else home()
      },
    })
  },
  measurements: (action) =>
    openMeasurements({
      state,
      ex,
      page,
      pop,
      close,
      ic,
      esc,
      b,
      notice,
      action,
      save: async (command) => {
        const current = state
        const saved = await api('training/measurements', command, 'PUT')
        if (
          saved?.revision !== command.revision ||
          saved.day !== command.day ||
          state !== current ||
          current.profile !== command.profile
        )
          throw Error('Reload to confirm your measurements.')
        current.measurements = current.measurements.filter((m) => m.day !== command.day)
        if (Object.keys(command.values).length)
          current.measurements.push({
            day: command.day,
            revision: command.revision,
            values: command.values,
          })
        current.measurements.sort((a, b) => b.day.localeCompare(a.day))
      },
    }),
  toggleRecovery: () => {
    const enabled = !drafts.enabled(state.profile)
    try {
      drafts.set(state.profile, enabled)
    } catch {
      throw Error('Could not change recovery. Check your browser storage.')
    }
    dlg.querySelector('.draftControl').outerHTML = recoveryControl(enabled)
    dlg.querySelector('[data-do="toggleRecovery"]').focus()
    if (enabled) stash()
    else $('draftAlert').hidden = true
  },
  prefs: () =>
    pop(
      'Training preferences',
      (state.program
        ? '<p>Your program controls your training days and equipment. These preferences apply outside the program.</p>'
        : '') +
        '<label>Weekly goal<select id="days">' +
        [1, 2, 3, 4, 5, 6, 7]
          .map(
            (n) =>
              '<option value="' +
              n +
              '" ' +
              (n === (settings.days || 3) ? 'selected' : '') +
              '>' +
              n +
              ' ' +
              (n === 1 ? 'day' : 'days') +
              '</option>',
          )
          .join('') +
        '</select></label><label>Featured workouts<select id="gear">' +
        ['', 'Gym', 'Bodyweight', 'Dumbbells', 'Chair']
          .map(
            (k) =>
              '<option value="' +
              k +
              '" ' +
              (k === settings.gear ? 'selected' : '') +
              '>' +
              (k || 'All equipment') +
              '</option>',
          )
          .join('') +
        '</select></label><p>Preferences are saved on this browser.</p>' +
        recoveryControl(drafts.enabled(state.profile)) +
        '<div class="draftControl"><div><b>Account, Google Sync &amp; Family Circle</b><small>Sign in across devices, share routines, or create a Parent Simple-Mode link.</small></div>' +
        b('coachHub', 'Open', 'ghost') +
        '</div>' +
        b('store', 'Save preferences', 'primary wide'),
    ),
  store: () => {
    settings.days = +$('days').value
    settings.gear = $('gear').value
    quickQuery = null
    pref()
    close()
    if (tab === 'today') home()
    else {
      document.querySelector('.monthGrid')?.dispatchEvent(new CustomEvent('weekly-goal', { detail: settings.days }))
      notice('Preferences saved')
    }
  },
  filter: (k) => {
    sortIds = null
    filter = k
    workoutLibrary()
  },
  fav: (id) => {
    favorites.has(id) ? favorites.delete(id) : favorites.add(id)
    pref()
    document.querySelectorAll('[data-do="fav:' + id + '"]').forEach((el) => {
      el.classList.toggle('saved', favorites.has(id))
      el.setAttribute(
        'aria-label',
        (favorites.has(id) ? 'Unsave ' : 'Save ') + plans.find((p) => p.id === id).title,
      )
      el.title = el.getAttribute('aria-label')
    })
    if (tab === 'library' && filter === 'Saved') workoutLibrary()
  },
  build: () => editPlan({ id: 'custom', title: 'My workout', rest: 60, lines: [] }),
  preview: (id) => previewPlan(plans.find((p) => p.id === id)),
  editPlan: (id) => editPlan(plans.find((p) => p.id === id)),
  startPreview: () => previewTarget && start(previewTarget),
  customizePreview: () => previewTarget && editPlan(previewTarget),
  start: (id) => start(plans.find((p) => p.id === id)),
  remove: (i) => {
    if (custom.lines[+i - 1]?.[3]?.paired) custom.lines[+i - 1][3].paired = false
    custom.lines.splice(+i, 1)
    editPlan(custom)
  },
  add: () => {
    if (custom.lines.length >= 20) throw Error('Use up to 20 exercises.')
    custom.lines.push([$('addMove').value, 2, 8])
    editPlan(custom)
    $('addMove').focus()
  },
  bookDay: (d) => pickForDay(d, state.templates, plans, bookingTools(), editPlan),
  bookNew: (d) => editPlan({ id: 'custom', title: 'My workout', rest: 60, lines: [], bookDate: d }),
  bookList: () => pop('Scheduled workouts',
    '<div class="apList">' + byDate(state.bookings).map(w => bookingCard(w, bookingTools(), true)).join('') +
    '</div>' + b('calendar:' + iso(Date.now()), ic('calendar') + ' Open calendar', 'ghost wide')),
  bookReview: (id) => {
    editPlan(bookingPlan(findBooking(id)))
    $('apDay').closest('details').scrollIntoView({block:'nearest'})
  },
  bookExport: (id) => exportTime(findBooking(id)),
  remaining: (id) => {
    if ([...state.bookings,...state.workouts].some(w=>w.follow_up?.id===id))
      throw Error('Open the existing follow-up from your calendar.')
    reviewRemaining(get(id),{ex,esc,pop,b,ic,edit:editPlan})
  },
  bookFit: (id) => launchBooking(id,false,true),
  bookFitNow: (id) => launchBooking(id,true,true),
  bookOpen: (id) => launchBooking(id),
  bookNow: (id) => launchBooking(id, true),
  bookSave: () => start(custom, true, null, { bookDate: $('apDay').value }),
  bookRemove: () => start(custom, true),
  template: () => start(custom, true),
  routine: (id) => {
    const w = state.templates.find((x) => x.id === id)
    editPlan({
      templateId: id,
      version: w.version,
      title: w.title,
      id: w.plan,
      rest: w.rest,
      lines: w.exercises.map(({ id, sets, target, paired, memo, rest, steps, progression }) => [
        id,
        sets,
        target,
        { paired, memo, rest, steps, progression },
      ]),
    })
  },
  deleteRoutine: (id) =>
    pop(
      'Delete routine?',
      '<p>Completed workouts will stay in your history.</p>' +
        b('eraseRoutine:' + id, 'Delete routine', 'primary'),
    ),
  eraseRoutine: async (id) => {
    await api('training/' + id, null, 'DELETE')
    await reload()
    workoutLibrary()
  },
  customStart: () => start(custom),
  queueLifts: () => start(custom, false, null, { append: true }),
  separateRoutine: () => editPlan({ ...custom, separate: true }),
  resume,
  deleteSet: () =>
    pop(
      'Delete this set?',
      '<p>' +
        logLabel(work.exercises[index].logs[editIdx]) +
        '</p>' +
        b('removeSet', 'Delete set', 'primary'),
    ),
  removeSet: async () => {
    await update((w) => {
      w.exercises[index].logs.splice(editIdx, 1)
      w.rest_until = 0
    })
    rest(0)
    runner()
    notice('Set removed')
  },
  pause: async () => {
    await leaveWorkout()
    paused = false
    home()
  },
  next: () => switchExercise(next(work)),
  switchLift: chooseExercise,
  exercise: (i) => switchExercise(+i),
  returnLift: (i) => switchExercise(+i),
  change: (i) => runner(+i),
  cancelEdit: () => runner(),
  log: async (fromPad) => {
    if (time() - lastLog >= 0 && time() - lastLog < 600) {
      if ($('reps')) $('reps').dataset.retry = 'yes'
      if (fromPad === true) throw Error('Previous set saved. Check the next set before logging.')
      return notice('Previous set saved. Tap again to log the next set.')
    }
    const e = work.exercises[index],
      reps = $('reps'),
      kg = $('kg')
    const unit = $('loadUnit').value
    if (unit === 'lb' && (!$('lb').checkValidity() || toKg($('lb').value,unit) !== Number(kg.value)))
      throw Error('Check the weight in pounds. Use up to two decimals.')
    if (weighted(e.id) && +kg.value <= 0) throw Error('Enter the total weight lifted in ' + unit + '.')
    if (!reps.value || !kg.value || !reps.reportValidity() || !kg.reportValidity())
      throw Error('Enter ' + unit + ' and reps. Use 0 for bodyweight.')
    const reserve = document.querySelector('input[name=rir]:checked')?.value
    const s = { kg: +kg.value, reps: +reps.value, source, rir: reserve ? +reserve : null }
    const editing = editIdx !== null
    const snapshot = fromPad === true && !editing
      ? { before: work, slot: index, priorRest: restEnd, pending: currentInput() } : null
    await persistSet(s)
    if (snapshot) {
      const text = 'Saved · ' + ex[e.id][0] + ' · ' + liftLabelIn(s, unit)
      lastPad = { ...snapshot, after: work, nextInput: JSON.stringify(currentInput()), text }
      const slot = document.querySelector('.sessionReceipt')
      if (slot) slot.innerHTML = '<div class="kpSaved" role="status"><span>' + esc(text) +
        '</span>' + b('undoSingle', 'Undo', 'link') + '</div>'
      return openSetPad()
    }
    const changed = work.exercises[index].id !== e.id
    notice(
      (editing ? 'Set updated' : 'Set saved') +
        ' · ' +
        (changed ? ex[e.id][0] + ' · ' : '') +
        liftLabelIn(s, unit),
      true,
    )
  },
  extend: async () => {
    const pending = open(work.exercises[index]) ? checkpoint(work)?.input : null
    await update((w) => {
      const e = w.exercises[index]
      e.sets++
      e.steps = resizeSteps(e.steps, e.sets, e.target)
    })
    runner(null, pending)
  },
  freeze,
  fitTime,
  applyTime: () => timeChoice(false),
  resetTime: () => timeChoice(true),
  dropEntry,
  confirmDrops,
  undoDrops,
  openQueue: () => showLiveSets(),
  trainingNotes: () =>
    notebookView({
      history: completed(),
      ex,
      esc,
      pop,
      ic,
      b,
      openWorkout: (id) => recap(get(id)),
    }),
  liftNotes: () => {
    const row = work.exercises[index]
    const locked =
      editIdx !== null
        ? 'Finish your set edit to update this note.'
        : (guidedDraft && recoverPace(guidedDraft, work, guidedDraft.slot, time())) ||
            followLabel(true) !== 'Follow workout'
          ? 'Finish or discard your guide to update this note.'
          : ''
    notebookView({
      history: completed(),
      ex,
      esc,
      pop,
      ic,
      b,
      lift: row.id,
      memo: row.memo,
      locked,
    })
    if (!locked) {
      const original = work,
        slot = index,
        box = $('nbInput')
      box.noteTarget = () =>
        work === original &&
        index === slot &&
        tab === 'session' &&
        editIdx === null &&
        !work.finished
    }
    tick()
  },
  saveLiftNote: async () => {
    const box = $('nbInput')
    if (!box?.noteTarget?.()) throw Error('Reopen the note for this exercise.')
    const memo = box.value.trim()
    if (memo.length > 240) throw Error('Use up to 240 characters.')
    if (memo === (work.exercises[index].memo || '').trim()) return close()
    const pending = currentInput(),
      slot = index
    dlg.inert = true
    try {
      await update((w) => {
        w.exercises[slot].memo = memo
      }, 'note')
      runner(null, pending)
      notice(memo ? 'Exercise note saved' : 'Exercise note removed', true)
    } finally {
      dlg.inert = false
    }
  },
  liveCurrent: () => liveControls.current(),
  fixLive: (key) => {
    if (!$('lsEdit')) readChange = liveControls.edit(key)
  },
  applyLive: () => liveControls.save(),
  restoreLive: () => liveControls.save(true),
  gearLive: () => reviewEquipment(true),
  gearPlan: () => reviewEquipment(false),
  undoEquipment,
  openRack: () => liveRack?.open(),
  adjustValue: (key) => {
    const el = $(key.slice(0, -1)),
      sign = key.endsWith('+') ? 1 : -1
    if (el.id === 'kg' && liveRack?.adjust(sign)) return
    if (el.id === 'kg' && $('loadUnit').value === 'lb') {
      const lb = $('lb')
      lb.value = Math.max(0, Math.min(+lb.max, +lb.value + sign * 5)).toFixed(2).replace(/\.00$/, '')
      lb.dispatchEvent(new Event('input'))
      return
    }
    el.value = num(
      Math.min(+el.max, Math.max(+el.min, +el.value + sign * (el.id === 'kg' ? 2.5 : 1))),
    )
    el.dispatchEvent(new Event('input'))
  },
  copyLast: () => {
    const e = work.exercises[index],
      p = prevFor(e.id)
    const s = p.logs[editIdx ?? e.logs.length] ?? p.logs.at(-1)
    $('kg').value = s.kg
    $('kg').dispatchEvent(new Event('refreshLoad'))
    $('reps').value = s.reps
    lastLog = 0
    source = 'manual'
    $('origin').textContent = 'Previous set copied'
    $('reps').dataset.entered = 'yes'
    stash()
  },
  swap: () => chooser('swap'),
  addExercise: () => chooser('add'),
  chooseMove: async (id) => {
    const mode = $('choices').dataset.mode
    if (!ex[id]) return
    const previous = prevFor(id)?.logs[0]
    const reps = previous && previous.source !== 'import' && !setType(previous) ? previous.reps : 8
    if (mode === 'free') {
      if (state.workouts.some((w) => !w.finished)) throw Error('Resume your open workout first.')
      return start({ title: 'Freestyle', id: 'freestyle', rest: 60, lines: [[id, 1, reps]] })
    }
    let selected
    await update((w) => {
      if (mode === 'swap') selected = replaceRemaining(w.exercises, index, id)
      else {
        selected = w.exercises.length
        w.exercises.push({ id, target: w.plan === 'freestyle' ? reps : 8, sets: 1, logs: [] })
      }
      w.cursor = selected
    })
    index = selected
    runner()
    notice(mode === 'swap' ? 'Remaining sets changed' : 'Exercise added')
  },
  editMove: () => {
    const rows = work.exercises,
      x = rows[index],
      mate = partner(rows, index)
    const low = mate >= 0 ? Math.min(index, mate) : index,
      high = Math.max(index, mate)
    pop(
      'Exercise settings',
      '<p>' +
        ex[x.id][0] +
        ' · ' +
        x.logs.length +
        ' of ' +
        x.sets +
        ' sets saved</p>' +
        '<div class="fields"><label>Planned sets<input type="number" id="newSets" min="' +
        Math.max(1, x.logs.length) +
        '" max="15" value="' +
        x.sets +
        '"></label>' +
        '<label>Target reps<input type="number" id="newReps" min="1" max="500" value="' +
        x.target +
        '"></label></div>' +
        (x.steps?.length
          ? '<small>Changing target reps replaces individual set plans with one target and clears planned weights.</small>'
          : '') +
        '<label>Rest after exercise · seconds<input type="number" id="newRest" min="0" max="300" value="' +
        (x.rest ?? work.rest) +
        '"></label>' +
        ruleFields(x.progression, x.target) +
        '<label>Exercise note<textarea id="memo" maxlength="240" placeholder="Seat height, grip or setup">' +
        esc(x.memo) +
        '</textarea></label>' +
        b('applyMove', 'Save settings', 'primary wide') +
        '<div class="editList"><p>Reorder ' +
        (mate < 0 ? 'exercise' : 'superset') +
        '</p><div class="actions">' +
        b('moveBy:-1', 'Move up', 'ghost', low === 0 ? 'disabled' : '') +
        b('moveBy:1', 'Move down', 'ghost', high === rows.length - 1 ? 'disabled' : '') +
        '</div>' +
        (open(x) && (x.logs.length || rows.length > 1)
          ? b('dropTail', x.logs.length ? 'Skip remaining sets' : 'Remove exercise', 'link danger')
          : '') +
        '</div>',
    )
    bindRule(dlg.querySelector('.gfRule'))
  },
  applyMove: async () => {
    const fields = ['newSets', 'newReps', 'newRest'].map($)
    if (fields.some((el) => !el.value || !el.reportValidity()))
      throw Error('Check all three numbers.')
    const [sets, target, rest] = fields.map((el) => +el.value),
      memo = $('memo').value,
      progression = readRule($('memo').closest('dialog').querySelector('.gfRule'))
    const pending = checkpoint(work)?.input
    const same = target === work.exercises[index].target
    await update((w) =>
      Object.assign(w.exercises[index], {
        sets,
        target,
        rest,
        memo,
        progression,
        steps: same ? resizeSteps(w.exercises[index].steps, sets, target) : [],
      }),
    )
    runner(null, same ? pending : null)
  },
  moveBy: async (dir) => {
    let selected
    const pending = checkpoint(work)?.input
    await update((w) => {
      w.cursor = selected = shift(w.exercises, index, +dir)
    })
    index = selected
    runner(null, pending)
  },
  dropTail: () => {
    const x = work.exercises[index]
    pop(
      x.logs.length ? 'Skip remaining sets?' : 'Remove exercise?',
      '<p>' +
        ex[x.id][0] +
        '. Saved sets stay in your log. This only changes today’s workout.</p>' +
        b('doDrop', 'Confirm', 'primary'),
    )
  },
  doDrop: async () => {
    let selected
    await update((w) => {
      w.cursor = selected = dropRemaining(w.exercises, index)
    })
    index = selected
    runner()
  },
  pair: async () => {
    const rows = work.exercises,
      other = partner(rows, index)
    if (other >= 0) {
      const pending = checkpoint(work)?.input
      await update((w) => unlink(w.exercises, index))
      runner(null, pending)
      return
    }
    const choices = rows
      .map((x, i) =>
        i !== index && partner(rows, i) < 0 && open(x)
          ? b(
              'pairWith:' + i,
              ex[x.id][0] + ' · ' + (x.sets - x.logs.length) + ' left ' + ic('next'),
              'historyRow',
            )
          : '',
      )
      .join('')
    pop(
      'Create superset',
      '<p>Alternate ' +
        ex[rows[index].id][0] +
        ' with another exercise. Rest follows the second exercise. Remaining solo sets use their own rest time.</p>' +
        (choices || '<p>Add an exercise or unpair another superset first.</p>'),
    )
  },
  pairWith: async (k) => {
    const pending = checkpoint(work)?.input
    let selected
    await update((w) => {
      w.cursor = selected = link(w.exercises, index, +k)
    })
    index = selected
    runner(null, pending)
    notice('Superset created')
  },
  snapshot: (id) =>
    pop(
      'Save as routine?',
      '<p>Keep exercise order, targets, setup notes, supersets and rest times. No weights or logged sets are copied.</p>' +
        b('keepRoutine:' + id, 'Save routine', 'primary'),
    ),
  keepRoutine: async (id) => {
    const { created, updated, planned_for, planned_at, planned_minutes, setup_id, follow_up, ...snapshot } = get(id)
    const t = await save({
      ...snapshot,
      plan: ['recorded', 'freestyle'].includes(snapshot.plan) ? 'custom' : snapshot.plan,
      id: crypto.randomUUID(),
      version: 0,
      program: null,
      slot: null,
      template: true,
      seconds: 0,
      finished: false,
      note: '',
      effort: '',
      exercises: snapshot.exercises.map((e) => ({
        ...e,
        warmups: [],
        steps:
          (snapshot.plan === 'recorded' ||
          (snapshot.plan === 'freestyle' && e.logs.length === e.sets)
            ? e.logs
            : e.steps
          )?.map((s) => ({
            reps: s.reps,
            kg: null,
          })) ?? [],
        logs: [],
      })),
    })
    state.templates.unshift(t)
    close()
    notice('Routine saved in Workouts')
  },
  follow: startFollow,
  guideSet: startGuided,
  warmups,
  restClock,
  watchHud,
  focusWorkout: () => {
    const heroEl = document.querySelector('.feature')
    if (heroEl) heroEl.scrollIntoView({ behavior: 'smooth', block: 'center' })
    else home()
  },
  focusRhythm: () => {
    const card = $('hbCard')
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' })
    else home()
  },
  enableFuel: () => {
    setFuelEnabled(true)
    tactile.confirm()
    if (typeof operations.fuel === 'function') operations.fuel()
    else {
      home()
      notice('Indian Fuel tracking enabled')
    }
  },
  skip: () => changeRest(0),
  longer: () => changeRest(15),
  finish,
  complete: async () => {
    if ($('swDiscard') && !$('swDiscard').checked) {
      $('swWarning').textContent='Review your unlogged entries or confirm leaving them out.'
      $('swDiscard').focus()
      $('swDiscard').closest('.swReview').scrollIntoView({block:'center'})
      return
    }
    if ($('frDiscard') && !$('frDiscard').checked) {
      $('frError').textContent =
        'Return to review your entry or confirm the choice above to finish.'
      $('frDiscard').focus()
      $('frDiscard').closest('.frAlert').scrollIntoView({ block: 'center' })
      return
    }
    await update((w) => {
      if ($('freeTitle')) {
        w.title = $('freeTitle').value.trim()
        if (!w.title) throw Error('Enter a workout name.')
      }
      w.note = $('note').value
      w.effort = $('effort').value
      w.finished = true
    })
    finishFields = null
    rest(0)
    sessionStorage.removeItem('gf.live.' + work.id)
    sessionStorage.removeItem(followKey(work))
    tactile.stamp()
    recap(work)
  },
  records: (move) =>
    openRecords({
      history: completed(),
      move: move || $('trend')?.value,
      ex,
      esc,
      ic,
      pop,
      goals: state.goals,
      editor: targets.fromRecord,
      session: tab === 'session',
    }),
  summary: (id) => recap(get(id)),
  correct: (id) =>
    openCorrection({
      workout: get(id),
      state,
      api,
      ex,
      pop,
      esc,
      ic,
      fmt,
      notice,
      recap: (updated) => recap(updated, $('trBack')?.onclick, $('trBack')?.textContent.trim()),
      weighted,
    }),
  repeat: (id) =>
    openNext({
      profile: state.profile,
      place: readKits(state.profile).place,
      w: get(id),
      workouts: completed(),
      ex,
      page,
      b,
      ic,
      esc,
      thumb: studio.thumb,
      fmt,
      editPlan,
      notice,
    }),
  importHistory: () =>
    importHistory({
      api,
      savePersonal,
      pop,
      ex,
      esc,
      notice,
      refresh: async (visible) => {
        await reload()
        if (visible || (tab === 'progress' && !dlg.open)) progress()
      },
    }),
  export: download,
  voiceFind: findByVoice,
  voiceCoach: findByVoice,
  liveCoach: () => {
    const today = iso(Date.now())
    const todayMeals = (state.nutrition_logs || []).filter((m) => m.day === today)
    const protEaten = Math.round(todayMeals.reduce((s, m) => s + (m.protein_g || 0), 0))
    const ck = todayCheckin(state.checkins || [], today)
    const goalDays = state.resolution?.target_days_per_week || settings.goal || 3
    const weekStart = iso(Date.now() - 6 * 86400000)
    const wkDays = new Set(
      (state.workouts || [])
        .filter((w) => w.finished && !w.template && iso(w.updated * 1000) >= weekStart)
        .map((w) => iso(w.updated * 1000)),
    ).size
    const ctx = {
      today_title: work?.title || (quickQuery ? `${quickQuery.minutes}-min ${quickQuery.kit}` : 'Full body strength'),
      weekly_days: wkDays,
      weekly_goal: goalDays,
      day_num: state.resolution?.start_day ? Math.max(1, Math.min(66, Math.floor((Date.now() - new Date(state.resolution.start_day).getTime()) / 86400000) + 1)) : 1,
      protein_eaten: protEaten,
      protein_target: state.nutrition_targets?.protein_g || 90,
      readiness: ck?.feeling || '',
    }
    openLiveCoach({
      lang,
      names,
      context: ctx,
      api,
      esc,
      ic,
      notice,
      onLangChange: (nextLang) => {
        if (names[nextLang]) {
          lang = nextLang
          localStorage.setItem('gfLang', nextLang)
          top(tab)
        }
      },
      onAction: async (act) => {
        if (!act?.type) return
        if (act.type === 'gentle_chair') {
          quickQuery = { kit: 'Chair', minutes: 10, focus: 'Full', turn: 0, until: null }
          home(true)
          notice('Switched to a gentle 10-minute chair and wall session')
        } else if (act.type === 'floor_rescue') {
          const mins = act.payload?.minutes || 10
          quickQuery = { kit: 'Bodyweight', minutes: mins, focus: 'Full', turn: 0, until: null }
          home(true)
          notice(`${mins}-minute Minimum Viable Floor ready`)
        } else if (act.type === 'open_fuel') {
          operations.enableFuel()
        } else if (act.type === 'open_pose') {
          operations.poseStudio()
        } else if (act.type === 'open_progress') {
          progress()
        } else if (act.type === 'start_today') {
          if (tab !== 'today') home()
          const btn = document.querySelector('.feature button.primary')
          if (btn) btn.click()
        } else if (act.type === 'log_set') {
          if (!work) {
            const btn = document.querySelector('.feature button.primary')
            if (btn) btn.click()
            setTimeout(() => {
              if ($('kg') && act.payload?.kg != null) $('kg').value = String(act.payload.kg)
              if ($('reps') && act.payload?.reps != null) $('reps').value = String(act.payload.reps)
            }, 350)
          } else {
            if ($('kg') && act.payload?.kg != null) $('kg').value = String(act.payload.kg)
            if ($('reps') && act.payload?.reps != null) $('reps').value = String(act.payload.reps)
          }
          notice('Set values pre-filled for your confirmation')
        } else if (act.type === 'update_set') {
          const curEx = work?.exercises?.find((e) => e.logs?.length)
          if (curEx && curEx.logs.length) {
            const idx = act.payload?.set_index ? Math.min(curEx.logs.length - 1, Math.max(0, act.payload.set_index - 1)) : curEx.logs.length - 1
            if (act.payload?.kg != null) curEx.logs[idx].kg = Number(act.payload.kg)
            if (act.payload?.reps != null) curEx.logs[idx].reps = Number(act.payload.reps)
            if (work) { saveDraft(); workout() }
            notice(`Updated set ${idx + 1} in your workout log`)
          } else {
            notice('Start a workout and log a set first to edit by voice')
          }
        } else if (act.type === 'remove_set') {
          const curEx = work?.exercises?.slice().reverse().find((e) => e.logs?.length)
          if (curEx && curEx.logs.length) {
            curEx.logs.pop()
            if (work) { saveDraft(); workout() }
            notice('Removed the last logged set')
          } else {
            notice('No logged set found to remove')
          }
        }
      },
    })
  },
  lightRecovery: () => {
    const base = quickQuery || {
      kit: settings.gear || 'Bodyweight',
      minutes: 15,
      focus: 'Full',
      turn: 0,
      until: null,
    }
    quickQuery = { ...base, minutes: Math.min(base.minutes || 15, 20), experience: 'Returning', training_goal: 'Consistency', rest: 60, turn: 0 }
    home(true)
    notice('Light recovery session ready (1 set per exercise)')
  },
  voiceLog,
  record,
  search: async () => {
    const target = $('said'),
      query = target.value.trim()
    if (!query) throw Error('Describe your workout.')
    const { ids } = await api('training/search', { text: query })
    if (target.isConnected && target.value.trim() === query) {
      maxTime = 0
      sortIds = ids
      workoutLibrary()
    }
  },
  listen: () => hearGuidance(work.exercises[index].id, $('cueText')),
  camera: () => cameraModal(false),
  poseStudio: () => cameraModal(true),
  guidedTour: () => {
    openGuidedTour({
      onRunAction: (act) => {
        if (act === 'theme') {
          document.querySelector('button[aria-label*="Obsidian"], button[aria-label*="Daylight"], button[aria-label*="Light"]')?.click()
        } else if (act === 'pose') {
          operations.poseStudio()
        } else if (act === 'coach') {
          operations.liveCoach()
        } else if (act === 'fuel') {
          operations.enableFuel()
        } else if (act === 'progress') {
          progress()
        } else if (act === 'demo') {
          if (!isDemoPreview()) operations.toggleDemoPreview()
        }
      },
    })
  },
  toggleDemoPreview: () => {
    if (isDemoPreview()) {
      exitDemoPreview(state)
      tactile.tick()
      notice('Returned to your clean personal log')
    } else {
      enterDemoPreview(state)
      tactile.confirm()
      notice('30-day sample preview active (read-only)')
    }
    if (tab === 'progress') progress()
    else home()
  },
  clipLog: () => reviewClip(true),
  reviewClip: () => reviewClip(false),
  enable: () => {
    const ac = new AbortController()
    closeTask = () => ac.abort()
    $('enable').hidden = true
    const sel = $('camModeSel')
    if (sel) sel.disabled = true
    $('hint').textContent = 'Starting on-device pose model…'
    camera(
      $('cam'),
      $('joints'),
      ac.signal,
      (n, msg, info = {}) => {
        if (ac.signal.aborted) return
        $('tally').textContent = n
        $('hint').textContent = msg
        const rv = $('camRepsVal')
        const pv = $('camPartialsVal')
        const av = $('camAngleVal')
        if (rv) rv.textContent = String(n)
        if (pv) pv.textContent = String(info.partials || 0)
        if (av) av.textContent = info.angle != null ? info.angle + '°' : 'Ready'
        const pct = info.rom ?? romPercent(activePoseMode, info.angle)
        if ($('camRomPct')) $('camRomPct').textContent = pct + '%'
        if ($('camRomFill')) $('camRomFill').style.width = pct + '%'
        const uc = $('useCount')
        if (uc) uc.disabled = !n
      },
      activePoseMode,
    )
  },
  useCount: () => {
    const n = +$('tally').textContent
    close()
    $('reps').value = n
    lastLog = 0
    source = 'camera'
    $('origin').textContent = 'Camera estimate · verify before logging.'
    stash()
  },
  message: () => {
    cleanupPage = openMessage({ page, ex, weighted, b, ic, esc, api, editPlan, names })
  },
  scan: () => openSheet({ pop, ex, esc, ic, api, editPlan, lang }),
  linkedDevices: () => linkedDevices({
    pop, close, b, ic, esc, online, profile: state.profile,
    enabled: () => deviceLog.enabled() || !!localStorage.getItem('gf.offline'), live: tab === 'session' || isBrowsing(),
  }),
  privacy: () =>
    pop(
      'Your training data',
      '<p>Unlogged numbers and the running clock can be restored in the same tab. Timed sessions, body measurements, saved sets, exercise notes and rest deadlines are saved on the GullyFit server, along with meals, check-ins and preferences. Guest access depends on a 90-day browser cookie. Signed-in history is shared across your account. Offline copies, drafts and hydration can also be stored on this device. Camera frames are processed on your device. Clear or export records before moving to a different browser.</p><p>Voice recordings, commands, searches, selected sheets and cue text go to Sarvam when you use those controls. Do not include private health details.</p>' +
        '<div class="actions">' +
        b('linkedDevices', ic('chain')+' Linked devices', 'ghost') +
        b('offlineInfo', 'Offline training', 'ghost') +
        b('backup', 'Back up training', 'primary') +
        b('restore', t(lang, 'restore') + ' · Backup', 'ghost') +
        b('importHistory', 'Import training CSV', 'ghost') +
        b('export', 'Export training CSV', 'ghost') +
        '</div>' +
        recoveryControl(drafts.enabled(state.profile)) +
        '<small>Backups include timed sessions, body measurements, programs, routines and notes in plain text. Keep your file private.</small>' +
        '<div class="actions">' +
        b('deleteHistory', 'Manage or delete training history', 'link danger') +
        '</div>',
    ),
  deleteHistory: () =>
    pop(
      'Delete training history',
      '<p>This permanently erases all workouts, programs, routines, goals, timed sessions, measurements and personal exercises including meals, check-ins and linked access for this profile on the server, plus GullyFit data in this browser. For signed-in users this affects the whole account. Sign-in identity remains. Remove offline copies on other devices separately.</p>' +
        (deviceLog.enabled()
          ? '<p><strong>Offline training is enabled.</strong> Unsynced changes on this device will also be erased.</p>'
          : '') +
        '<p>Export a backup first if you might want these records later.</p>' +
        '<div class="actions">' +
        b('backup', 'Back up first', 'ghost') +
        b('close', t(lang, 'cancel'), 'ghost') +
        b('confirmDeleteHistory', t(lang, 'confirm') + ' · ' + t(lang, 'delete') + ' · Training and device data', 'primary danger') +
        '</div>',
    ),
  confirmDeleteHistory: async () => {
    await online('personal', null, 'DELETE', state.profile)
    const appKey = /^gf(?:[.:A-Z_-]|$)/
    let failure
    try { await clearOffline({ discardPending: true, clearDrafts: true }) }
    catch (err) { failure = err }
    for (const store of [localStorage, sessionStorage]) {
      for (const k of Object.keys(store))
        if (appKey.test(k) || /^rest[a-f0-9-]{36}$/.test(k)) store.removeItem(k)
    }
    localStorage.setItem('gf.cleared', String(Date.now()))
    if (failure) throw Error('Server history erased. Clear site data in browser settings to finish removing this device copy.')
    location.replace('/')
  },
  discard: (id) =>
    pop(
      'Discard unfinished workout?',
      '<p>This removes all sets in this draft.</p>' + b('erase:' + id, 'Discard draft', 'primary'),
    ),
  erase: async (id) => {
    await api('training/' + id, null, 'DELETE')
    try {
      drafts.drop(state.profile, get(id))
    } catch {}
    sessionStorage.removeItem(followKey(get(id)))
    sessionStorage.removeItem('gf.live.' + id)
    sessionStorage.removeItem('rest' + id)
    await reload()
    progress()
  },
}
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-do]')
  if (!btn || btn.disabled) return
  const rawDo = btn.dataset.do
  const sep = rawDo.indexOf(':')
  const k = sep < 0 ? rawDo : rawDo.slice(0, sep)
  const id = sep < 0 ? undefined : rawDo.slice(sep + 1)
  if (!operations[k] || (wait && k !== 'close')) return
  if ($('err')) $('err').textContent = ''
  const lock = ![
    'close',
    'guideAudio',
    'listen',
    'adjust',
    'search',
    'identify',
    'record',
  ].includes(k)
  if (lock) wait = true
  btn.disabled = true
  const partner = ['search', 'identify', 'adjust'].includes(k)
    ? $('record')
    : k === 'record'
      ? $('send')
      : null
  if (partner) partner.disabled = true
  const pending = {
      log: 'Saving…',
      pause: 'Saving…',
      quickStart: 'Starting…',
      queueLifts: 'Adding…',
      confirmDrops: 'Saving…',
      bookSave: 'Saving…',
      bookRemove: 'Saving…',
      saveLiftNote: 'Saving…',
      adjust: 'Reading preferences…',
      search: 'Finding plans…',
      identify: 'Matching…',
      listen: 'Loading…',
    }[k],
    label = btn.innerHTML
  if (pending) btn.textContent = pending
  try {
    if (k !== 'close' && rec && k !== 'record') return
    if (
      tab === 'session' &&
      work?.time_plan &&
      ['extend', 'pair', 'swap', 'addExercise', 'editMove'].includes(k)
    ) {
      pop(
        'Adjust workout',
        '<p>Restore the full session before changing exercises or targets. Your completed sets and current rest stay in place.</p>' +
          b('fitTime', 'Review time plan', 'primary'),
      )
      return
    }
    const browse = tab === 'session' && ['today', 'program', 'moves', 'library', 'progress', 'browseWorkout'].includes(k)
    if (browse) {
      minimiseWorkout()
      if ($('toast').className === 'on' && $('toast').textContent.startsWith('Set saved'))
        $('toast').className = ''
    }
    try {
      await operations[k](id)
    } finally {
      if (browse && tab === 'session') {
        releaseBar()
        stash()
      }
    }
  } catch (e) {
    const msg = e.name === 'TimeoutError' ? 'Request timed out. Try again.' : e.message
    if (!btn.isConnected) return
    if (dlg.open && $('err')) {
      $('err').textContent = msg
      $('err').scrollIntoView({ block: 'nearest' })
    } else notice(msg)
  } finally {
    if (lock) wait = false
    if (partner?.isConnected && (k !== 'record' || (!rec && btn.textContent !== 'Transcribing…')))
      partner.disabled = false
    if (btn.isConnected && !(k === 'record' && btn.textContent === 'Transcribing…')) {
      btn.disabled = k === 'applyTime' && btn.getAttribute('aria-disabled') === 'true'
      if (pending) btn.innerHTML = label
    }
  }
})
window.addEventListener('storage', (event) => {
  if (
    event.key?.startsWith('gf.draft.1.') &&
    event.key.endsWith('.enabled') &&
    dlg.querySelector('.draftControl')
  )
    dlg.querySelector('.draftControl').outerHTML = recoveryControl(drafts.enabled(state.profile))
  if (event.key !== 'gf.cleared' || !event.newValue) return
  clearInterval(timer)
  releaseBar()
  work = null
  for (const k of Object.keys(sessionStorage))
    if (k.startsWith('gf.follow.') || k.startsWith('gf.live.') || /^rest[a-f0-9-]{36}$/.test(k))
      sessionStorage.removeItem(k)
  location.replace('/')
})
window.addEventListener('popstate', (event) => {
  if (dlg.open) {
    if (!dlg.inert) close()
    return
  }
  const dest = event.state?.gfTab
  if (!dest || dest === tab || tab === 'session') return
  const map = {
    today: () => home(),
    program: () => operations.program?.(),
    library: () => workoutLibrary(),
    moves: () => operations.moves?.(),
    progress: () => progress(),
  }
  if (!map[dest]) return
  navPopping = true
  try {
    map[dest]()
  } finally {
    navPopping = false
  }
})
window.addEventListener('pageshow', async (e) => {
  if (e.persisted) {
    await reload()
    home()
  }
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stash()
    if (
      rec ||
      (closeTask &&
        !$('guided') &&
        !$('follow') &&
        !$('restClock') &&
        !$('setPad') &&
        !dlg.querySelector('.movement'))
    )
      close()
    $('demo')?.pause()
    silence()
  }
})
window.addEventListener('pagehide', () => {
  stash()
  clearMedia(true)
  cleanupPage?.()
  cleanupPage = null
})
try {
  const [catalog, alerts] = await Promise.all([
    fetch('/training.json').then((r) => r.json()),
    fetch('/audio/rest.json')
      .then((r) => r.json())
      .catch(() => ({})),
    refreshAuthStatus(),
    refreshDemoAccounts(),
    reload(),
  ])
  try {
    const up = new URLSearchParams(location.search)
    if (up.get('signed_in') === '1') {
      const mergedN = Number(up.get('merged') || 0)
      up.delete('signed_in')
      up.delete('merged')
      const qs = up.toString()
      history.replaceState(history.state, '', location.pathname + (qs ? '?' + qs : '') + location.hash)
      setTimeout(() => {
        notice(
          mergedN > 0
            ? `Signed in with Google · ${mergedN} local records synced safely`
            : 'Signed in with Google · Multi-device sync active',
        )
      }, 300)
    }
  } catch {}
  restCaptions = alerts
  ex = catalog.moves
  installPersonal(ex, state.personal)
  plans = catalog.plans
  studio = club({
    plans,
    preferences: () => settings,
    b,
    ic,
    icon,
    esc,
    pop,
    page,
    api,
    notice,
    close,
    ex,
    state: () => state,
    deviceMode: () => deviceLog.enabled(),
    start,
    editPlan,
    resume,
    progress,
    photo,
    fmt,
    info,
    logs,
    home,
    lang: () => lang,
    coachName: () => names[lang],
    playCue: hearGuidance,
    personalDialog,
    attachModel: (fn) => {
      closeTask = fn
    },
  })
  targets = liftGoals({
    ex,
    b,
    ic,
    esc,
    pop,
    state: () => state,
    api,
    close,
    notice,
    editPlan,
    progress,
    weighted,
  })
  Object.assign(operations, studio.actions, deviceLog.actions, targets.actions)
  recoverBar()
  home()
  const shortcut = new Map([
    ['#plan', 'compose'],
    ['#train', 'freestyle'],
    ['#log', 'journal'],
  ]).get(location.hash)
  if (shortcut) {
    history.replaceState(history.state, '', location.pathname + location.search)
    if (state.workouts.some((w) => !w.finished))
      notice('Resume or finish your current workout first.')
    else operations[shortcut]()
  }
  if (deviceLog.enabled()) void deviceLog.sync()
} catch (e) {
  root.innerHTML =
    '<section class="logOffline"><h2>Training log unavailable</h2><p></p><button type="button" class="primary">Try again</button></section>'
  root.querySelector('p').textContent =
    e.storage || e.network ? e.message : 'Check the connection to your Mac, then retry.'
  root.querySelector('button').onclick = () => location.reload()
}
