import { mediaHelp } from './media-access.mjs'
import { drillTools, noteTools, mountTools, mountTranslation } from './coach.mjs'
import { scoreboards } from './boards.mjs'
import { suggest, ending } from './engine.mjs'
import { play } from './game.js'
const $ = (sel) => document.querySelector(sel),
  app = $('#app'),
  modal = $('#modal')
const h = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  )
const icons = {
  mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  go: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  arrow: '<path d="M5 19 19 5M5 5h14v14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  camera: '<rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 6-4v12l-6-4"/>',
  globe: '<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12h20"/>',
  history: '<path d="M3 10a9 9 0 1 1 1 7M2 4v6h6M12 7v5l4 2"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>',
  play: '<path d="M6 3 21 12 6 21Z" fill="currentColor"/>',
  pause: '<path d="M8 4v16m8-16v16" stroke-width="4"/>',
  back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M5 16H3V3h13v2"/>',
  plus: '<path d="M4 12h16M12 4v16"/>',
  wave: '<path d="M3 9v6m4-11v16m5-14v12m5-16v20m4-14v8"/>',
}
const ico = (k) =>
  '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
  icons[k] +
  '</svg>'
const arrows = { L: '←', R: '→', H: '↑', '': '+' },
  names = { L: 'Left', R: 'Right', H: 'High', '': 'Empty' }
const cfg = {
  play: ['Cricket', 'a challenge', 'Cricket over'],
  train: ['Training', 'a drill', 'Reach drill'],
  care: ['Care', 'a routine', 'Guided routine'],
}
const btn = (a, t, c = '') =>
  '<button type="button" class="' + c + '" data-act="' + a + '">' + t + '</button>'
const count = (r) => r.events.filter((x) => x.result === 'caught').length,
  date = (t) =>
    new Date(t * 1000).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    })
const seq = (a) =>
  '<div class="seq">' +
  a.map((k) => '<span title="' + names[k] + '">' + arrows[k] + '</span>').join('') +
  '</div>'
let data,
  screen = 'home',
  cues = await (await fetch('/cues.json')).json(),
  lang = localStorage.gfLanguage || 'en-IN',
  stop = () => {},
  actions = {},
  active,
  run,
  toastTimer,
  draft,
  revision = 0,
  selected = 0,
  recording = null
function notify(t) {
  if (modal.open) {
    let note = modal.querySelector('.error')
    if (!note) {
      note = document.createElement('p')
      note.className = 'error'
      note.setAttribute('role', 'alert')
      modal.append(note)
    }
    note.textContent = t
    return
  }
  $('#toast').textContent = t
  $('#toast').className = 'show'
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => ($('#toast').className = ''), 4600)
}
async function api(path, body, method = body ? 'POST' : 'GET') {
  const isAudio = body instanceof Blob
  const resp = await fetch('/api/' + path, {
    method,
    headers: { 'x-gullyfit': '1', ...(!isAudio && body ? { 'Content-Type': 'application/json' } : {}) },
    body: isAudio ? body : body ? JSON.stringify(body) : undefined,
  })
  if (!resp.ok) {
    const detail = (await resp.json().catch(() => ({}))).detail
    throw Object.assign(
      Error(typeof detail === 'string' ? detail : 'Unable to save. Check the fields and try again.'),
      { status: resp.status },
    )
  }
  return resp.json()
}
async function refresh() {
  data = await api('home')
}
function showModal(html) {
  modal.innerHTML =
    '<div class="apart"><b class="brand small"><i></i>GullyFit</b>' +
    btn('dismiss', ico('close'), 'circle') +
    '</div>' +
    html
  modal.showModal()
}
const languageOptions = () =>
  Object.entries(cues)
    .map(
      ([v, c]) => '<option value="' + v + '" ' + (lang === v ? 'selected' : '') + '>' + c.name + '</option>',
    )
    .join('')
function layout(page, html, mode = '') {
  stop()
  stop = () => {}
  modal.close()
  screen = page
  document.body.className = page
  $('#top').innerHTML =
    btn('home', '<i></i>GullyFit', 'brand') +
    '<nav>' +
    [
      ['home', 'Home'],
      ['studio', 'Play'],
      ['train', 'Train'],
      ['care', 'Care'],
      ['activity', 'Activity'],
    ]
      .map(([k, t]) => btn(k, t, page === k || (page === 'edit' && mode === k) ? 'navactive' : ''))
      .join('') +
    '</nav><div class="tools"><label class="language">' +
    ico('globe') +
    '<select aria-label="Voice language" id="lang">' +
    languageOptions() +
    '</select></label>' +
    btn('activity', ico('history'), 'circle history') +
    '</div>'
  $('#lang').onchange = (e) => {
    localStorage.gfLanguage = lang = e.target.value
    notify('Spoken cues and captions · ' + cues[lang].name)
  }
  app.innerHTML = html
  $('#foot').innerHTML =
    '<span>' +
    ico('lock') +
    ' Private workspace &nbsp; / &nbsp; Camera stays on device</span>' +
    btn('privacy', 'Privacy & data', 'link')
  scrollTo(0, 0)
}
function listen(key, fn) {
  actions[key] = fn
}
function find(id) {
  return data.sessions.find((p) => p.id === id)
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]')
  if (!b || b.disabled) return
  const [k, ...args] = b.dataset.act.split(':')
  if (!actions[k]) return
  b.disabled = true
  try {
    await actions[k](...args)
  } catch (err) {
    notify(err.message || 'Please retry.')
  } finally {
    b.disabled = false
  }
})
const modes = [
  [
    'studio',
    '01',
    'Play',
    'Bowl a six-ball challenge.',
    '<circle cx="50" cy="50" r="32"/><path d="M27 27Q55 45 66 78M33 22Q61 40 72 73M9 57l-5 11m11-3L9 78"/>',
  ],
  [
    'train',
    '02',
    'Train',
    'Build a personal drill.',
    '<path d="M28 38l34 34M20 35l15-15 10 10-15 15zm35 35 15-15 10 10-15 15zM19 27l-6-6 8-8 6 6m45 62 7 7 9-9-7-7"/>',
  ],
  [
    'care',
    '03',
    'Care',
    'Guide a private routine.',
    '<path d="M50 81C-8 45 21 4 50 30 80 4 108 45 50 81ZM12 50h23l8-12 10 24 8-12h26"/>',
  ],
]
const homeCards = () =>
  '<div class="tiles">' +
  modes
    .map(([k, n, t, d, art]) =>
      btn(
        k,
        '<svg class="sketch" viewBox="0 0 100 100">' +
          art +
          '</svg><div><h3>' +
          t +
          '</h3><p>' +
          d +
          '</p></div>' +
          ico('arrow'),
        'tile ' + k,
      ),
    )
    .join('') +
  '</div>'
function resumeBanner() {
  let r = data.runs.find((r) => !r.ended && r.events.length)
  return r
    ? '<div class="resume"><b>' +
        h(find(r.sid).title) +
        ' · ' +
        r.events.length +
        ' saved</b>' +
        btn('resume:' + r.id, 'Resume ' + ico('go'), 'link') +
        '</div>'
    : ''
}
function home() {
  layout(
    'home',
    resumeBanner() +
      '<section class="hero"><div class="heroCopy"><span class="eyebrow"><i class="pulse"></i> VOICE-POWERED FITNESS</span><h1>Your voice.<br><em>Their next move.</em></h1><p>Turn a voice note into a workout. Challenge a friend, lead a drill or guide a routine in their language.</p><div class="row">' +
      btn('studio', ico('mic') + ' Create a challenge', 'lime') +
      btn('quick', ico('play') + ' Play solo', 'ghost') +
      '</div></div><div class="scene" aria-label="Illustration of a player reaching for the last catch"><img src="/assets/player.png" alt="A player reaching to her left"><svg class="flight" viewBox="0 0 400 600"><path d="M380 30Q191 6 77 171" stroke-dasharray="6 7"/><circle cx="76" cy="170" r="49" stroke-width="3"/><circle cx="76" cy="170" r="60" stroke-dasharray="2 5"/><g transform="translate(105,131)"><circle r="18" fill="#ccff51"/><path d="M-14 -11Q0 -3 6 16M-9 -15Q6 -6 11 13" stroke="#163c25"/></g></svg><div class="sceneTag">' +
      ico('wave') +
      '<span>“Last one to the left!”</span></div></div></section><div class="apart sectionHdr"><h2>Choose your session</h2>' +
      btn('pair', 'Join with code ' + ico('go'), 'link') +
      '</div>' +
      homeCards() +
      (data.sessions.length ? library('Recent sessions', data.sessions.slice(0, 3)) : ''),
  )
}
listen('home', async () => {
  await refresh()
  home()
})
listen('dismiss', () => modal.close())
listen('quick', async () => {
  const sets = ['LRHLRH', 'LLRRHL', 'HLRHRL', 'RLHRLH']
  let p = data.sessions.find((s) => s.title === 'Solo over' && s.owner && !s.retired)
  if (!p) {
    p = await api('plans', {
      title: 'Solo over',
      creator: 'Solo',
      mode: 'play',
      targets: [...sets[crypto.getRandomValues(new Uint8Array(1))[0] % sets.length]],
    })
    await refresh()
  }
  detail(p)
})
const back = () => btn('home', ico('back') + ' Home', 'link back')
function library(title, items) {
  return (
    '<section class="library"><h2>' +
    title +
    '</h2>' +
    items
      .map((s) =>
        btn(
          'open:' + s.id,
          '<div><small>' +
            cfg[s.mode][0] +
            ' · v' +
            s.rev +
            (s.retired ? ' · Archived' : '') +
            '</small><h3>' +
            h(s.title) +
            '</h3><p>' +
            h(s.creator) +
            ' · ' +
            date(s.created) +
            '</p></div>' +
            seq(s.targets) +
            ico('arrow'),
          'listrow',
        ),
      )
      .join('') +
    '</section>'
  )
}
function studio(mode, base = null, revise = false, pattern = null) {
  selected = 0
  revision++
  draft = base && !(!revise && !pattern) ? [...(pattern || base.targets)] : Array(6).fill('')
  const care = mode === 'care',
    m = cfg[mode]
  layout(
    'edit',
    back() +
      '<div class="editor"><section><div class="eyebrow">' +
      m[0] +
      ' &nbsp;/&nbsp; ' +
      (care ? 'Private rehearsal' : revise ? 'New revision' : 'Session studio') +
      '</div><h1>' +
      (revise ? 'Revise ' : base && !pattern ? 'Return ' : 'Create ') +
      m[1] +
      '.</h1><p>' +
      (care
        ? 'Design a professional-led routine with fictional instructions only. This preview does not verify credentials or provide medical guidance.'
        : 'Give six directions by voice or tap. Review the pattern before anyone moves.') +
      '</p>' +
      '<div class="panel"><div class="apart"><h3>Call your sequence</h3><small>' +
      ico('wave') +
      ' Sarvam</small></div><div class="inputrow"><textarea id="call" rows="2" maxlength="700" placeholder="Two left, two right, two high"></textarea>' +
      btn('mic', ico('mic') + '<span>Record</span>', 'mic') +
      '</div><div class="apart"><small id="speech">Audio and text go to Sarvam only when you use these controls.</small>' +
      btn('interpret', 'Apply call', 'dark') +
      '</div>' + (!care && data.sarvam ? drillTools : '') + '</div>' +
      '<div class="panel"><div class="apart"><h3>Target order</h3>' +
      btn('clear', 'Clear', 'link') +
      '</div><div id="slots"></div><div class="row pad">' +
      ['L', 'R', 'H'].map((k) => btn('set:' + k, arrows[k] + ' ' + names[k])).join('') +
      '</div><small id="hint"></small></div></section>' +
      '<section class="panel form"><h2>Session details</h2><label>Title<input id="title" maxlength="52" value="' +
      h(revise ? base.title : pattern ? 'Targeted practice' : m[2]) +
      '"></label><label>Created by<input id="creator" maxlength="30" placeholder="Display name" value="' +
      h(revise ? base.creator : localStorage.gfCreator || '') +
      '"></label><label>' +
      (care ? 'Reviewed instructions · required' : 'Notes for the player') +
      '<textarea rows="3" id="instructions" maxlength="360" placeholder="' +
      (care ? 'Use fictional information only' : 'Optional') +
      '">' +
      h(revise ? base.instructions : '') +
      '</textarea></label>' + (!care && data.sarvam ? noteTools : '') +
      (!care
        ? '<label>Time per target<select id="pace"><option value="4600">Relaxed · 4.6 seconds</option><option value="3400" selected>Regular · 3.4 seconds</option><option value="2400">Quick · 2.4 seconds</option></select></label>'
        : '') +
      (mode === 'play'
        ? '<label>Catches to win<input type="number" id="win" min="1" max="6" value="' +
          (base?.win || 4) +
          '"></label>'
        : mode === 'train'
          ? '<div class="row"><label>Rounds<input id="rounds" type="number" min="1" max="4" value="' +
            (base?.rounds || 1) +
            '"></label><label>Rest · seconds<input id="rest" type="number" min="0" max="90" value="' +
            (base?.rest ?? 10) +
            '"></label></div>'
          : '<label class="tick"><input type="checkbox" id="approved"> I reviewed the directions, side and instructions. This is a rehearsal without patient information.</label>') +
      btn('save', 'Confirm & save ' + ico('go'), 'dark wide') +
      '<small>Saved privately. Only you can create an invitation.</small></section></div>',
    mode === 'play' ? 'studio' : mode,
  )
  if ($('#pace') && base) $('#pace').value = pattern ? '4600' : base.pace
  const display = () => {
    $('#slots').innerHTML = draft
      .map(
        (k, i) =>
          '<button aria-label="Target ' +
          (i + 1) +
          ', ' +
          names[k] +
          '" class="' +
          (selected === i ? 'selected' : '') +
          '" data-act="slot:' +
          i +
          '"><small>0' +
          (i + 1) +
          '</small>' +
          arrows[k] +
          '</button>',
      )
      .join('')
    $('#hint').textContent = draft.every(Boolean)
      ? 'All six set. Select a target to replace it.'
      : 'Select a direction for target ' + (selected + 1) + '.'
  }
  display()
  listen('slot', (i) => {
    selected = +i
    display()
  })
  listen('set', (k) => {
    revision++
    draft[selected] = k
    selected = draft.indexOf('') >= 0 ? draft.indexOf('') : (selected + 1) % 6
    display()
  })
  listen('clear', () => {
    revision++
    draft.fill('')
    selected = 0
    display()
  })
  let busy = false,
    alive = true
  const tools = mountTools({api, language:()=>lang, notify,
    isBusy:()=>busy || rec?.state==='recording',
    apply:targets=>{
      revision++
      draft=targets
      selected=0
      display()
      $('#speech').textContent='Six targets loaded. Review them before saving.'
      $('#slots').scrollIntoView({block:'nearest'})
    }})
  $('#call').oninput = () => {
    revision++
  }
  async function interpret() {
    if (tools.busy() || rec?.state==='recording') return notify('Finish the recording first.')
    const spoken = $('#call').value.trim()
    if (!spoken) return notify('Record or type a direction first.')
    const v = ++revision
    $('#speech').textContent = 'Reading your directions…'
    busy = true
    try {
      const result = await api('interpret', { spoken, draft })
      if (!alive || v !== revision) {
        if (alive) $('#speech').textContent = 'Draft changed. Apply again.'
        return
      }
      const diff = draft.flatMap((k, i) => (k !== result.targets[i] ? [i + 1] : []))
      draft = result.targets
      selected = Math.max(0, draft.indexOf(''))
      display()
      $('#speech').textContent =
        (diff.length ? 'Updated ' + diff.join(', ') + '. ' : 'No changes. ') +
        (result.review ? 'Checked against your call. ' : '') +
        (draft.includes('') ? 'Complete the remaining targets.' : 'Review before saving.')
    } catch (e) {
      if (alive && v===revision) $('#speech').textContent = e.message
    } finally {
      busy = false
    }
  }
  listen('interpret', () => busy ? notify('Finish the current call first.') : interpret())
  if (!data.sarvam) $('#speech').textContent = 'Voice unavailable. Use the direction buttons.'
  let stream, rec, timer
  recording = () => {
    tools.discard()
    if (rec?.state === 'recording') {
      rec.onstop = null
      rec.stop()
      stream?.getTracks().forEach((t) => t.stop())
      clearTimeout(timer)
      $('.mic').classList.remove('on')
      $('.mic span').textContent = 'Record'
      $('#speech').textContent = 'Recording discarded when the screen closed.'
    }
  }
  stop = () => {
    alive = false
    recording = null
    tools.close()
    clearTimeout(timer)
    if (rec?.state === 'recording') rec.stop()
    stream?.getTracks().forEach((t) => t.stop())
  }
  listen('mic', async () => {
    if (rec?.state === 'recording') {
      rec.stop()
      return
    }
    if (busy || tools.busy()) return notify('Finish the current call first.')
    if (!navigator.mediaDevices || !window.MediaRecorder)
      return notify('Use a secure browser or type your call.')
    const inputLang = lang
    const v = revision
    busy=true
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }) }
    catch (error) { if (alive) $('#speech').textContent = mediaHelp(error) + ' You can type your call.'; return }
    finally { busy=false }
    if (!alive || document.hidden) {
      stream.getTracks().forEach((t) => t.stop())
      return
    }
    let parts = []
    try {
      rec = new MediaRecorder(stream)
    } catch {
      stream.getTracks().forEach((t) => t.stop())
      return notify('Voice format unavailable. Type your call.')
    }
    rec.ondataavailable = (e) => parts.push(e.data)
    rec.onstop = async () => {
      clearTimeout(timer)
      stream.getTracks().forEach((t) => t.stop())
      if (!alive) return
      $('.mic').classList.remove('on')
      $('.mic span').textContent = 'Record'
      $('#speech').textContent = 'Transcribing…'
      busy = true
      try {
        const { text } = await api('hear?lang=' + inputLang, new Blob(parts, { type: rec.mimeType }))
        if (!alive) return
        if (v !== revision) {
          $('#speech').textContent = 'Draft changed. Your edits were kept. Record again to replace them.'
          return
        }
        $('#call').value = text
        await interpret()
      } catch (e) {
        if (alive && v===revision) $('#speech').textContent = e.message
      } finally {
        busy = false
      }
    }
    rec.start()
    $('.mic').classList.add('on')
    $('.mic span').textContent = 'Stop'
    $('#speech').textContent = 'Listening for up to 15 seconds…'
    timer = setTimeout(() => {
      if (rec.state === 'recording') rec.stop()
    }, 15000)
  })
  listen('save', async () => {
    if (busy || tools.busy() || rec?.state === 'recording') return notify('Finish the call first.')
    if (draft.includes('')) return notify('Complete all six targets.')
    if (!$('#creator').value.trim() || !$('#title').value.trim())
      return notify('Enter a title and display name.')
    for (const field of app.querySelectorAll('input')) if (!field.reportValidity()) return
    const p = await api('plans', {
      mode,
      title: $('#title').value.trim(),
      creator: $('#creator').value.trim(),
      instructions: $('#instructions').value,
      approved: !!$('#approved')?.checked,
      win: +($('#win')?.value || 4),
      rounds: +($('#rounds')?.value || 1),
      rest: +($('#rest')?.value ?? 10),
      pace: +($('#pace')?.value || 3400),
      targets: draft,
      parent: base?.id || null,
      revise,
    })
    localStorage.gfCreator = p.creator
    await refresh()
    detail(p)
  })
}
for (const [k, m] of [
  ['studio', 'play'],
  ['train', 'train'],
  ['care', 'care'],
])
  listen(k, () => studio(m))
listen('open', (id) => detail(find(id)))
function boards(plan, attempt) {
  if (plan.mode !== 'play' || plan.retired) return
  stop = scoreboards({ plan, attempt, api, listen, btn, date, notify, showModal, modal })
}
function detail(p) {
  active = p
  const care = p.mode === 'care'
  const pending = data.runs.filter((r) => r.sid === p.id && !r.ended)
  const owner = p.owner && !p.retired
  layout(
    'detail',
    back() +
      '<div class="focus"><div class="eyebrow">' +
      cfg[p.mode][0] +
      ' · Version ' +
      p.rev +
      (care ? ' · Rehearsal only' : '') +
      '</div><h1>' +
      h(p.title) +
      '</h1><p>By ' +
      h(p.creator) +
      ' &nbsp; / &nbsp; ' +
      (care
        ? 'Self-paced review'
        : p.pace / 1000 +
          's per target · ' +
          (p.mode === 'play'
            ? p.win + ' catches to win'
            : p.rounds + (p.rounds === 1 ? ' round · ' : ' rounds · ') + p.rest + 's rest')) +
      '</p>' +
      seq(p.targets) +
      (p.instructions ? '<blockquote>' + h(p.instructions) + '</blockquote>' : '') +
      (p.retired
        ? '<p>This revision is archived. Saved attempts are preserved.</p>'
        : '<div class="row">' +
          (care
            ? btn('begin:guided', ico('play') + ' Start guided review', 'lime')
            : btn('begin:match', ico('camera') + ' Start camera session', 'lime')) +
          (owner ? btn('invite', ico('copy') + ' Invite someone', 'ghost') : '') +
          '</div>') +
      '</div>' +
      (p.instructions && !care && data.sarvam ? '<details class="panel noteTools" id="translateNote"></details>' : '') +
      '<div id="boards"></div>' +
      trainingVideo(p) +
      '<div class="options panel">' +
      pending
        .map((r) =>
          btn('resume:' + r.id, 'Resume ' + r.kind + ' · ' + r.events.length + ' saved ' + ico('go'), 'dark'),
        )
        .join('') +
      (!p.retired && !care
        ? btn('begin:practice', 'Slower practice') + btn('begin:walkthrough', 'Try without camera')
        : '') +
      (owner ? btn('revise', 'Create revision') : '') +
      (p.mode === 'play' ? btn('return', 'Bowl back ' + ico('go')) : '') +
      '<p>' +
      (care
        ? 'Fictional rehearsal only. Review the assigned side before starting. No clinical recommendations or patient details.'
        : 'Camera scoring runs locally. A walkthrough is unscored. Nothing is sent to another player unless you share a result.') +
      '</p></div>',
  )
  mountTranslation({api,note:p.instructions,options:languageOptions(),language:lang})
  boards(p)
}
function trainingVideo(p) {
  if (p.mode !== 'train') return ''
  if (!p.video)
    return p.owner && !p.retired
      ? '<section class="panel"><h3>Coach demonstration</h3><p>Attach an original, nonclinical clip before the first player accepts. Players can watch while their invitation is active.</p><label>MP4 or WebM · up to 3.9 MB<input id="demoFile" type="file" accept="video/mp4,video/webm"></label>' +
          btn('demoUpload', 'Attach clip') +
          '</section>'
      : ''
  return (
    '<section class="panel"><h3>Coach demonstration</h3><video id="demo" playsinline controls preload="metadata" src="/api/demo/' +
    p.id +
    '"></video><div class="row">' +
    btn('speed:0.5', 'Half speed') +
    btn('speed:1', 'Normal speed') +
    btn('loop', 'Loop off') +
    (p.owner ? btn('removeDemo', 'Remove clip', 'warn') : '') +
    '</div></section>'
  )
}
listen('demoUpload', async () => {
  const file = $('#demoFile').files[0]
  if (!file || file.size > 3900000) return notify('Choose a video under 3.9 MB.')
  await api('demo/' + active.id, file, 'PUT')
  await refresh()
  detail(find(active.id))
})
listen('speed', (v) => {
  $('#demo').playbackRate = +v
})
listen('loop', () => {
  const video = $('#demo')
  video.loop = !video.loop
  $('[data-act="loop"]').textContent = video.loop ? 'Loop on' : 'Loop off'
})
listen('removeDemo', async () => {
  if (!confirm('Remove this demonstration for everyone with the drill?')) return
  await api('demo/' + active.id, null, 'DELETE')
  await refresh()
  detail(find(active.id))
})
listen('revise', () => studio(active.mode, active, true))
listen('return', () => studio('play', active))
listen('begin', async (kind) => {
  const plan = active
  if (kind === 'match' || kind === 'practice') return beginRun(null, plan, kind)
  const r = await api('runs', { session: plan.id, kind, run: crypto.randomUUID() })
  beginRun(r, plan, kind)
})
listen('resume', async (id) => {
  await refresh()
  let r = data.runs.find((x) => x.id === id)
  if (!r) return notify('Attempt unavailable.')
  if (r.ended) return result(r)
  beginRun(r, find(r.sid))
})
function beginRun(r, s, kind = r.kind) {
  active = s
  layout('playing', '<div id="pitch"></div>')
  stop = play({
    kind,
    s,
    r,
    api,
    btn,
    ico,
    h,
    lang,
    cues,
    notify,
    done: async (r) => {
      await refresh()
      result(r)
    },
    leave: async () => {
      await refresh()
      detail(s)
    },
  })
}
const labelResult = {
  caught: 'Caught',
  missed: 'Missed',
  tap: 'Rehearsed',
  self: 'Self-reported',
  skipped: 'Skipped',
  observed: 'Observed',
  unseen: 'Unobserved',
}
function outcomes(events, total) {
  return (
    '<div class="outcomes">' +
    Array.from({ length: total }, (_, i) => {
      const e = events[i]
      return (
        '<div class="' +
        (e?.result || '') +
        '"><small>' +
        String(i + 1).padStart(2, '0') +
        '</small><strong>' +
        (e ? arrows[e.cue] : '·') +
        '</strong><small>' +
        (e ? labelResult[e.result] : 'Pending') +
        '</small></div>'
      )
    }).join('') +
    '</div>'
  )
}
function result(r) {
  run = r
  active = find(r.sid)
  const p = active,
    scored = ['match', 'practice'].includes(r.kind),
    hits = count(r),
    total = p.rounds * 6
  const practice = suggest(r, p)
  const text = !r.ended
    ? 'Saved so far'
    : r.kind === 'guided'
      ? 'Routine review'
      : r.kind === 'walkthrough'
        ? 'Walkthrough complete'
        : r.kind === 'practice' || p.mode === 'train'
          ? hits + ' of ' + total + ' targets'
          : hits >= p.win
            ? ending(p, r) === 'decider'
              ? 'Won on the last ball!'
              : 'Over won!'
            : p.win - hits + ' short of the win'
  layout(
    'result',
    back() +
      '<section class="focus"><div class="eyebrow">' +
      h(p.title) +
      ' · ' +
      r.kind +
      ' · ' +
      date(r.created) +
      '</div><h1>' +
      text +
      '</h1><p>' +
      (scored
        ? hits + ' caught · ' + (r.events.length - hits) + ' missed'
        : r.events.length + ' of ' + total + ' recorded · Unscored') +
      '</p>' +
      outcomes(r.events, total) +
      '<div class="row">' +
      (!r.ended
        ? btn('resume:' + r.id, 'Continue', 'lime')
        : scored && !p.retired
          ? btn('begin:match', p.mode === 'play' ? 'Rematch' : 'Repeat drill', 'lime')
          : '') +
      (p.mode === 'play' ? btn('return', 'Bowl back', 'ghost') : '') +
      btn('report', 'Review & share', 'ghost') +
      '</div></section>' +
      '<div id="boards"></div><div class="cols"><section class="panel"><h2>How did it feel?</h2><div class="row">' +
      ['Easy', 'Manageable', 'Too hard']
        .map((x) => btn('effort:' + x, x, r.feedback.effort === x ? 'dark' : ''))
        .join('') +
      '</div><label>Private note<textarea id="note" maxlength="360" rows="3" placeholder="' +
      (p.mode === 'care' ? 'Fictional notes only' : 'What would you change next time?') +
      '">' +
      h(r.feedback.note) +
      '</textarea></label>' +
      btn('note', 'Save note') +
      '</section>' +
      '<section class="panel">' +
      (scored && r.ended
        ? '<h2>Next practice</h2><p>' +
          practice.text +
          '</p>' +
          seq(practice.targets) +
          btn('drill', 'Review drill ' + ico('go'), 'dark')
        : '<h2>Session record</h2><p>' +
          (p.mode === 'care'
            ? 'This is a self-reported rehearsal. No camera or clinical assessment.'
            : scored
              ? 'Complete the remaining targets to review your practice plan.'
              : 'The walkthrough is separate from scored play.') +
          '</p>' +
          btn('open:' + p.id, 'Return to session')) +
      '</section></div>' +
      (r.events.some((e) => e.trace?.length)
        ? '<div class="panel"><h2>Movement replay</h2><p>Closest wrist path · normalized camera coordinates. Pick a target to review.</p><div class="row">' +
          r.events.map((e, i) => btn('trace:' + i, i + 1 + ' ' + arrows[e.cue])).join('') +
          '</div><div id="trace"></div></div>'
        : ''),
  )
  boards(p, r)
  if ($('#trace')) actions.trace(String(r.events.length - 1))
  listen('drill', () => studio('train', p, false, practice.targets))
}
listen('trace', (idx) => {
  const e = run.events[+idx],
    points = e.trace.map(([x, y]) => x * 320 + ',' + y * 320).join(' ')
  $('#trace').innerHTML =
    '<div class="replay"><svg viewBox="0 0 320 320" role="img" aria-label="Wrist movement"><path d="M160 0V320M0 160H320" stroke="#627671" stroke-dasharray="3 5"/>' +
    (e.zone
      ? '<circle cx="' +
        e.zone[0] * 320 +
        '" cy="' +
        e.zone[1] * 320 +
        '" r="28" fill="#dbff5538" stroke="#fff" stroke-width="2"/>'
      : '') +
    '<polyline fill="none" stroke="#caff48" stroke-width="4" stroke-linecap="round" pathLength="1" points="' +
    points +
    '"/></svg><div><h3>' +
    names[e.cue] +
    '</h3><p>' +
    labelResult[e.result] +
    ' · ' +
    (e.elapsed / 1000).toFixed(2) +
    's</p></div></div>'
})
async function saveNote(effort) {
  const f = { effort, note: $('#note').value.trim() }
  await api('feedback/' + run.id, f)
  run.feedback = f
}
listen('effort', async (x) => {
  await saveNote(x)
  result(run)
  notify('Saved · Practice updated')
})
listen('note', async () => {
  await saveNote(run.feedback.effort || '')
  notify('Note saved privately')
})
listen('activity', async () => {
  await refresh()
  const raw = data.runs.filter((r) => r.ended && r.kind === 'match'),
    days = new Set(
      raw
        .filter((r) => r.ended * 1000 >= new Date().setHours(0, 0, 0, 0) - 6 * 86400000)
        .map((r) => new Date(r.ended * 1000).toDateString()),
    ).size
  layout(
    'activity',
    back() +
      '<div class="apart"><h1>My activity</h1>' +
      btn('studio', ico('plus') + ' New', 'dark') +
      '</div><div class="stats">' +
      [
        [days + ' / ' + (localStorage.gfGoal || 3), 'Active days · last 7'],
        [raw.length, 'Completed matches & drills'],
        [raw.reduce((a, r) => a + count(r), 0), 'Total catches'],
      ]
        .map(([n, title]) => '<div><strong>' + n + '</strong>' + title + '</div>')
        .join('') +
      '</div>' +
      btn('goal', 'Edit weekly goal', 'link') +
      (data.runs.length
        ? '<section class="library"><h2>Attempts</h2>' +
          data.runs
            .map((r) =>
              btn(
                'result:' + r.id,
                '<div><small>' +
                  r.kind +
                  ' · ' +
                  date(r.created) +
                  '</small><h3>' +
                  h(find(r.sid).title) +
                  '</h3></div><b>' +
                  (r.ended
                    ? ['guided', 'walkthrough'].includes(r.kind)
                      ? 'Reviewed'
                      : count(r) + ' / ' + r.events.length
                    : 'Resume · ' + r.events.length + ' saved') +
                  '</b>' +
                  ico('arrow'),
                'listrow',
              ),
            )
            .join('') +
          '</section>'
        : '') +
      (data.sessions.length
        ? library('My sessions', data.sessions)
        : '<div class="panel"><h2>No sessions yet</h2><p>Create a challenge or open an invitation to get moving.</p>' +
          homeCards() +
          '</div>') +
      (data.reports.length
        ? '<section class="library"><h2>Shared with me</h2>' +
          data.reports
            .map((r) => btn('view:' + r.id, h(r.title) + ' · ' + date(r.created) + ico('arrow'), 'listrow'))
            .join('') +
          '</section>'
        : '') +
      (data.links.length
        ? '<section class="library"><h2>Private links</h2>' +
          data.links
            .map(
              (l) =>
                '<div class="listrow"><div><b>' +
                h(
                  find(l.kind === 'invite' ? l.target : data.runs.find((r) => r.id === l.target)?.sid)?.title,
                ) +
                '</b><p>' +
                l.kind +
                ' · ' +
                (l.opened ? 'Claimed' : 'Unclaimed') +
                ' · Expires ' +
                date(l.expires) +
                '</p></div>' +
                btn('revoke:' + l.id, 'Revoke') +
                '</div>',
            )
            .join('') +
          '</section>'
        : ''),
  )
})
listen('result', (id) => result(data.runs.find((r) => r.id === id)))
listen('goal', () =>
  showModal(
    '<h2>Weekly goal</h2><p>Count days with a finished camera match or drill, regardless of score.</p><input id="goal" type="number" required value="' +
      (localStorage.gfGoal || 3) +
      '" min="1" max="7">' +
      btn('setGoal', 'Save days', 'dark wide'),
  ),
)
listen('setGoal', () => {
  if ($('#goal').reportValidity()) {
    localStorage.gfGoal = $('#goal').value
    return actions.activity()
  }
})
listen('pair', () => {
  showModal(
    '<h2>Join an over</h2><p>Enter the 10 characters on the other screen. Both players must be connected to the same private GullyFit server.</p><form id="pairForm"><label>Match code<input id="pairCode" spellcheck="false" autocomplete="off" autocapitalize="characters" maxlength="14" placeholder="XXXXX XXXXX"></label>' +
      btn('claim', 'Join match', 'dark wide') +
      '</form><p class="meta">Use another browser profile on this Mac or an Android phone connected by USB port forwarding.</p>',
  )
  $('#pairForm').onsubmit = (e) => {
    e.preventDefault()
    $('#pairForm button').click()
  }
  $('#pairCode').focus()
})
listen('claim', async () => {
  const code = $('#pairCode').value.replace(/[-\s]/g, '').toUpperCase()
  if (!/^[A-HJ-NP-Z2-9]{10}$/.test(code))
    return notify('Enter the 10 characters shown alongside the invitation.')
  try {
    const { plan } = await api('open', { code })
    await refresh()
    detail(plan)
  } catch (e) {
    notify(e.status === 404 ? 'That code is expired, already claimed or belongs to this browser.' : e.message)
  }
})
listen('invite', () => shareDialog('invite'))
listen('report', async () => {
  if ($('#note')) await saveNote(run.feedback.effort || '')
  shareDialog('report')
})
function shareDialog(kind) {
  const report = kind === 'report'
  showModal(
    '<h2>' +
      (report ? 'Preview your report' : 'Private invitation') +
      '</h2><p>' +
      h(active.title) +
      ' · v' +
      active.rev +
      '</p>' +
      (report
        ? outcomes(run.events, active.rounds * 6) +
          '<label>Intended viewer<input maxlength="45" id="viewer" placeholder="Coach, friend or reviewer"></label>' +
          (run.feedback.note
            ? '<label class="tick"><input id="include" type="checkbox"> Include note · ' +
              h(run.feedback.note) +
              '</label>'
            : '') +
          '<p>Includes date, target outcomes and visible details above. Wrist paths and camera footage stay private.</p>'
        : seq(active.targets) +
          '<p>The recipient gets the confirmed instructions and a playable copy. They choose whether to send you results.</p>') +
      '<label>Expires in<select id="hours"><option value="1">1 hour</option><option value="24" selected>24 hours</option><option value="72">3 days</option></select></label><p class="meta">The first other browser to use the invitation receives access. Names are labels, not identity checks. Use fictional data for care. Use a separate browser profile or a USB-connected Android phone with forwarding enabled.</p>' +
      btn('make:' + kind, 'Create private link', 'dark wide'),
  )
}
listen('make', async (kind) => {
  const x = await api('links', {
    kind,
    target: kind === 'invite' ? active.id : run.id,
    hours: +$('#hours').value,
    recipient: $('#viewer')?.value || '',
    note: !!$('#include')?.checked,
  })
  showModal(
    (x.code
      ? '<h2>Play together</h2><div class="pairing"><b>Match ' +
        x.pitch +
        '</b><strong id="pairDisplay">' +
        x.code.slice(0, 5) +
        ' ' +
        x.code.slice(5) +
        '</strong><small>Single use · valid until ' +
        date(x.until) +
        '</small></div><p>On the other screen, choose <b>Join with code</b> on Home. Check that both match numbers agree before sharing scores.</p>'
      : '<h2>Link ready</h2>') +
      '<p>Link expires ' +
      date(x.expires) +
      '. No message was sent.</p><input id="url" readonly value="' +
      location.origin +
      '/field.html#join=' +
      x.token +
      '">' +
      btn('copy', ico('copy') + ' Copy link', 'dark wide') +
      '<p class="meta">Revoke under Activity. Already accepted invitations preserve the recipient’s session. Reports and coach videos require an active link.</p>',
  )
})
listen('copy', async () => {
  const field = $('#url')
  field.select()
  try {
    await navigator.clipboard.writeText(field.value)
    notify('Link copied')
  } catch {
    notify('Copy the selected link manually.')
  }
})
listen('revoke', async (id) => {
  await api('links/' + id, null, 'DELETE')
  await actions.activity()
  notify('Link revoked')
})
function showReport(p) {
  layout(
    'result',
    back() +
      '<section class="panel"><div class="eyebrow">Read only · ' +
      h(p.kind) +
      ' · v' +
      p.version +
      '</div><h1>' +
      h(p.title) +
      '</h1><p>For ' +
      h(p.viewer) +
      ' · ' +
      date(p.created) +
      ' · ' +
      (p.complete ? 'Finished' : 'Partial') +
      '</p>' +
      outcomes(p.outcomes, p.total) +
      (p.note ? '<blockquote>' + h(p.note) + '</blockquote>' : '') +
      '<p>Shared observations only. No evaluation of technique or recovery.</p></section>',
  )
}
listen('view', async (id) => {
  await refresh()
  let p = data.reports.find((r) => r.id === id)
  if (!p) return notify('Access expired.')
  showReport(p)
})
listen('privacy', () =>
  showModal(
    '<h2>Private by design</h2><p>Records are tied to this browser profile. Frames stay in the browser. Local storage includes outcomes and short wrist paths. Voice calls, typed edits and spoken cue synthesis use Sarvam. Search sends your query. Card import, dictation and translation send the selected image, audio or note when requested. Keep personal details out of these tools. Tap entry and muted walkthroughs need no speech service.</p><p>Deleting your history also removes all strength workouts, your runs, access and links. Accepted session copies can remain with recipients.</p>' +
      btn('forget', 'Delete my local history', 'warn'),
  ),
)
listen('forget', async () => {
  if (!confirm('Erase your sessions, results, links and any pending offline workouts? This cannot be undone.')) return
  const offline=localStorage.getItem('gf.offline')?await import('./sync.mjs'):null
  await api('personal', null, 'DELETE')
  if(offline)await offline.clearOffline({discardPending:true})
  for (const k of Object.keys(sessionStorage)) {
    if (k.startsWith('gf.live.') || k.startsWith('gf.follow.') || /^rest[a-f0-9-]{36}$/.test(k)) sessionStorage.removeItem(k)
  }
  // Notify other open training tabs on this origin to clear ephemeral fields.
  localStorage.setItem('gf.cleared', String(Date.now()))
  for (const k of Object.keys(localStorage)) if (k.startsWith('gf')) localStorage.removeItem(k)
  location.replace('/')
})
async function boot() {
  await refresh()
  const token = new URLSearchParams(location.hash.slice(1)).get('join')
  if(!token && location.hash==='#privacy'){home();return actions.privacy()}
  if(!token && location.hash==='#activity')return actions.activity()
  if(!token && location.hash==='#play')return actions.quick()
  if(!token && location.hash==='#create')return studio('play')
  if(!token && location.hash==='#care')return studio('care')
  if(!token && location.hash==='#train')return studio('train')
  if (!token) return home()
  history.replaceState({}, '', '/field.html')
  try {
    const obj = await api('open', { token })
    await refresh()
    if (obj.plan) detail(obj.plan)
    else showReport(obj.report)
  } catch (e) {
    home()
    notify(e.message)
  }
}
window.addEventListener('pagehide', () => stop())
document.addEventListener('visibilitychange', () => {
  if (document.hidden) $('#demo')?.pause()
  if (document.hidden && screen === 'edit' && recording) recording()
})
window.addEventListener('hashchange', boot)
boot().catch(() => {
  app.innerHTML = '<h2>Local server unavailable</h2><p>Reconnect, then reload this page.</p>'
})
