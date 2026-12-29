/* Live Conversational Voice Coach ("Talk to Coach") with Real-Time Waveform Orb,
   11-Indian-Language Switcher, Interrupt / Barge-In, Sarvam Saaras v4 + 105B + Bulbul v3,
   Strict Fact-Grounding Badge, and 1-Tap Executable Coach Actions. */

import { audioFormat, mediaHelp } from './media-access.mjs'
import * as tactile from './tactile.mjs'

const EXTRA_INDIAN_LANGS = {
  'as-IN': 'Assamese · অসমীয়া',
  'brx-IN': 'Bodo · बड़ो',
  'doi-IN': 'Dogri · डोगरी',
  'kok-IN': 'Konkani · कोंकणी',
  'ks-IN': 'Kashmiri · कॉशुर',
  'mai-IN': 'Maithili · मैथिली',
  'mni-IN': 'Manipuri · মৈতৈলোন্',
  'ne-IN': 'Nepali · नेपाली',
  'sa-IN': 'Sanskrit · संस्कृतम्',
  'sat-IN': 'Santali · ᱥᱟᱱᱛᱟᱲᱤ',
  'sd-IN': 'Sindhi · سنڌي',
}

const COACH_PROMPTS = {
  'en-IN': [
    'My knees ache today, give me a 10-min chair plan',
    'Bench press 60 kg 8 reps done',
    'How do I hit 90g Indian veg protein today?',
    'I only have 10 minutes today, save my rhythm',
  ],
  'hi-IN': [
    'मेरे घुटने में हल्का दर्द है, 10 मिनट चेयर वर्कआउट दो',
    'बेंच प्रेस 60 kg 8 reps पूरे हुए',
    'आज 90g वेज प्रोटीन कैसे पूरा करूं?',
    'सिर्फ 10 मिनट हैं, छोटा सेशन शुरू करो',
  ],
  'ml-IN': [
    'കാൽമുട്ടിന് ചെറിയ വേദനയുണ്ട്, 10 മിനിറ്റ് കസേര വ്യായാമം തരൂ',
    'Bench press 60 kg 8 reps done',
    'ഇന്ന് പ്രോട്ടീൻ എങ്ങനെ കൂട്ടാം?',
    'ഇന്ന് 10 മിനിറ്റ് മാത്രമേ ഉള്ളൂ',
  ],
}

export function openLiveCoach({
  lang,
  names,
  context,
  api,
  esc,
  ic,
  notice,
  onAction,
  onLangChange,
}) {
  let dlg = document.getElementById('lcDialog')
  if (!dlg) {
    dlg = document.createElement('dialog')
    dlg.id = 'lcDialog'
    dlg.className = 'lcDialog'
    dlg.setAttribute('aria-label', 'Live Voice Coach')
    document.body.appendChild(dlg)
  }

  let curLang = lang || 'en-IN'
  let curStyle = 'calm'
  let speaking = false
  let listening = false
  let busy = false
  let audioEl = null
  let recorder = null
  let stream = null
  let chunks = []
  let rafId = 0
  let phase = 0
  let history = []
  let activeAudioUrl = null

  function stopPlayback() {
    speaking = false
    if (audioEl) {
      try {
        audioEl.pause()
        audioEl.currentTime = 0
      } catch {}
      audioEl = null
    }
    if (activeAudioUrl) {
      URL.revokeObjectURL(activeAudioUrl)
      activeAudioUrl = null
    }
    try {
      window.speechSynthesis?.cancel()
    } catch {}
    updateOrbState()
  }

  function stopMic() {
    listening = false
    if (recorder && recorder.state === 'recording') {
      try {
        recorder.stop()
      } catch {}
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop())
      stream = null
    }
    updateOrbState()
  }

  function cleanup() {
    stopPlayback()
    stopMic()
    if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
  }

  const promptsFor = (code) => COACH_PROMPTS[code] || COACH_PROMPTS['en-IN']

  dlg.innerHTML = `<div class="lcShell">
    <header class="lcHead">
      <div>
        <span class="gfTickHead" style="--tick-color:var(--domain-voice)">Live Sarvam Voice Coach · Barge-In Ready</span>
        <h2>Talk to GullyFit</h2>
      </div>
      <div class="lcHeadRight">
        <select id="lcLang" aria-label="Coach language">
          ${Object.entries({ ...(names || { 'en-IN': 'English' }), ...EXTRA_INDIAN_LANGS })
            .map(([k, v]) => `<option value="${esc(k)}" ${k === curLang ? 'selected' : ''}>${esc(v)}</option>`)
            .join('')}
        </select>
        <button type="button" class="ghost" id="lcClose">Close</button>
      </div>
    </header>

    <div class="lcStage">
      <div class="lcOrbWrap">
        <canvas id="lcOrb" width="220" height="84" aria-hidden="true"></canvas>
        <div class="lcStatusRow">
          <span id="lcStateBadge" class="lcStateBadge">Ready to talk</span>
          <span class="lcGroundBadge">Fact-grounded · Zero hallucination</span>
        </div>
      </div>
      <div class="lcControls">
        <button type="button" class="primary" id="lcMicBtn">${ic('mic')} <span id="lcMicTxt">Hold / Tap to speak</span></button>
        <button type="button" class="ghost" id="lcInterrupt" hidden>Interrupt coach</button>
        <label class="lcMute"><input type="checkbox" id="lcAutoSpeak" checked> Speak replies aloud</label>
      </div>
    </div>

    <div class="lcStyleBar" role="radiogroup" aria-label="Coach personality style">
      <span class="lcStyleLabel">Coach style</span>
      <button type="button" class="lcStyleBtn on" data-style="calm" aria-pressed="true">Calm Mentor</button>
      <button type="button" class="lcStyleBtn" data-style="strict" aria-pressed="false">Strict Spotter</button>
      <button type="button" class="lcStyleBtn" data-style="energetic" aria-pressed="false">Energetic Coach</button>
    </div>

    <div class="lcPrompts" id="lcPrompts" aria-label="Instant coach conversation starters"></div>

    <div class="lcFeed" id="lcFeed" role="log" aria-live="polite">
      <div class="lcMsg coach">
        <p>Ask me anything about today’s workout, joint comfort, spoken sets, or Indian protein. Tap a starter above or speak in any of 22 Indian languages.</p>
      </div>
    </div>

    <form class="lcInputBar" id="lcForm">
      <input type="text" id="lcInput" placeholder="Ask your coach (e.g. Bench press 60 kg 8 reps, or 10 min chair workout)..." autocomplete="off" />
      <button type="submit" class="primary" id="lcSend">Send</button>
    </form>
  </div>`

  const orbCanvas = dlg.querySelector('#lcOrb')
  const orbCtx = orbCanvas?.getContext('2d')
  const stateBadge = dlg.querySelector('#lcStateBadge')
  const micBtn = dlg.querySelector('#lcMicBtn')
  const micTxt = dlg.querySelector('#lcMicTxt')
  const interruptBtn = dlg.querySelector('#lcInterrupt')
  const autoSpeak = dlg.querySelector('#lcAutoSpeak')
  const feedEl = dlg.querySelector('#lcFeed')
  const promptsEl = dlg.querySelector('#lcPrompts')
  const inputEl = dlg.querySelector('#lcInput')
  const langSel = dlg.querySelector('#lcLang')

  function renderPrompts() {
    promptsEl.innerHTML = promptsFor(curLang)
      .map((p) => `<button type="button" class="lcPromptChip">${esc(p)}</button>`)
      .join('')
  }

  function updateOrbState() {
    if (!stateBadge) return
    if (listening) {
      stateBadge.textContent = 'Listening live...'
      stateBadge.className = 'lcStateBadge listening'
      if (micTxt) micTxt.textContent = 'Tap when done'
      if (interruptBtn) interruptBtn.hidden = true
    } else if (busy) {
      stateBadge.textContent = 'Thinking with your training log...'
      stateBadge.className = 'lcStateBadge busy'
      if (micTxt) micTxt.textContent = 'Working...'
      if (interruptBtn) interruptBtn.hidden = true
    } else if (speaking) {
      stateBadge.textContent = 'Coach speaking (tap Interrupt anytime)'
      stateBadge.className = 'lcStateBadge speaking'
      if (micTxt) micTxt.textContent = 'Interrupt & speak'
      if (interruptBtn) interruptBtn.hidden = false
    } else {
      stateBadge.textContent = 'Ready to talk'
      stateBadge.className = 'lcStateBadge'
      if (micTxt) micTxt.textContent = 'Tap to speak'
      if (interruptBtn) interruptBtn.hidden = true
    }
  }

  function drawOrb() {
    if (!orbCtx || !dlg.open) return
    const w = orbCanvas.width
    const h = orbCanvas.height
    orbCtx.clearRect(0, 0, w, h)
    const dark = document.documentElement.dataset.theme === 'dark'
    const bars = 26
    const gap = w / (bars + 2)
    phase += listening ? 0.22 : speaking ? 0.18 : busy ? 0.12 : 0.04
    for (let i = 0; i < bars; i++) {
      const norm = Math.sin((i / (bars - 1)) * Math.PI)
      const amp = listening ? 32 : speaking ? 28 : busy ? 18 : 7
      const wave = Math.abs(Math.sin(phase + i * 0.42)) * amp * norm + 5
      const x = gap * (i + 1.2)
      const y = (h - wave) / 2
      orbCtx.fillStyle = listening
        ? '#e05a2b'
        : speaking
          ? dark
            ? '#bdf95a'
            : '#143d2c'
          : dark
            ? 'rgba(167,139,250,0.65)'
            : 'rgba(109,74,255,0.52)'
      orbCtx.beginPath()
      orbCtx.roundRect(x, y, 4.5, wave, 3)
      orbCtx.fill()
    }
    rafId = requestAnimationFrame(drawOrb)
  }

  function appendMsg(role, text, meta = {}) {
    const div = document.createElement('div')
    div.className = `lcMsg ${role}`
    let html = `<p>${esc(text)}</p>`
    if (meta.facts?.length) {
      html += `<small class="lcFacts">Verified from your log: ${esc(meta.facts.slice(0, 3).join(' · '))}</small>`
    }
    if (meta.action) {
      html += `<div class="lcActRow"><button type="button" class="primary lcActBtn">${esc(meta.action.label)}</button></div>`
    }
    div.innerHTML = html
    if (meta.action) {
      div.querySelector('.lcActBtn').onclick = () => {
        tactile.confirm()
        cleanup()
        dlg.close()
        onAction?.(meta.action)
      }
    }
    feedEl.appendChild(div)
    feedEl.scrollTop = feedEl.scrollHeight
  }

  async function speakReply(text, ttsAvailable = false) {
    if (!autoSpeak?.checked || !text) return
    stopPlayback()
    speaking = true
    updateOrbState()
    if (ttsAvailable) {
      try {
        const res = await fetch('/api/training/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-gullyfit': '1' },
          body: JSON.stringify({ text: text.slice(0, 260), lang: curLang }),
        })
        if (res.ok && (res.headers.get('content-type') || '').includes('audio')) {
          const blob = await res.blob()
          activeAudioUrl = URL.createObjectURL(blob)
          audioEl = new Audio(activeAudioUrl)
          audioEl.onended = () => stopPlayback()
          audioEl.onerror = () => stopPlayback()
          await audioEl.play()
          return
        }
      } catch {}
    }
    // Clean browser Web Speech fallback (zero error when Sarvam TTS is offline)
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const u = new SpeechSynthesisUtterance(text)
        u.lang = curLang
        u.rate = 1.02
        u.onend = () => stopPlayback()
        u.onerror = () => stopPlayback()
        window.speechSynthesis.speak(u)
        return
      } catch {}
    }
    speaking = false
    updateOrbState()
  }

  async function sendTextTurn(text) {
    const clean = (text || '').trim()
    if (!clean || busy) return
    stopPlayback()
    appendMsg('user', clean)
    history.push({ role: 'user', content: clean })
    busy = true
    updateOrbState()
    try {
      const res = await api(
        'coach/turn',
        { text: clean, lang: curLang, style: curStyle, history: history.slice(-6), context },
        'POST',
      )
      busy = false
      const reply = res.reply || 'Ready whenever you are.'
      history.push({ role: 'assistant', content: reply })
      appendMsg('coach', reply, { action: res.action, facts: res.facts })
      tactile.confirm()
      updateOrbState()
      void speakReply(reply, Boolean(res.tts_available))
    } catch (err) {
      busy = false
      updateOrbState()
      appendMsg('coach', err?.message || 'Could not reach the coach right now. Try again.')
    }
  }

  async function toggleMic() {
    if (speaking) stopPlayback()
    if (listening) {
      stopMic()
      return
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      notice?.('Microphone capture is unavailable here. Tap any quick prompt or type below.')
      return
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const fmt = audioFormat()
      recorder = fmt ? new MediaRecorder(stream, { mimeType: fmt.mime }) : new MediaRecorder(stream)
      chunks = []
      recorder.ondataavailable = (e) => {
        if (e.data?.size) chunks.push(e.data)
      }
      recorder.onstop = async () => {
        const blob = new Blob(chunks, { type: recorder?.mimeType || 'audio/webm' })
        if (stream) {
          stream.getTracks().forEach((t) => t.stop())
          stream = null
        }
        if (!blob.size) return
        busy = true
        updateOrbState()
        try {
          const fd = new FormData()
          fd.append('file', blob, 'coach-turn.webm')
          fd.append('lang', curLang)
          fd.append('style', curStyle)
          fd.append('context_json', JSON.stringify(context || {}))
          fd.append('history_json', JSON.stringify(history.slice(-6)))
          const resp = await fetch('/api/coach/voice-turn', {
            method: 'POST',
            headers: { 'x-gullyfit': '1' },
            body: fd,
          })
          const res = await resp.json()
          busy = false
          if (res.transcript) {
            appendMsg('user', res.transcript)
            history.push({ role: 'user', content: res.transcript })
          }
          const reply = res.reply || 'Tap a quick prompt or type your question.'
          history.push({ role: 'assistant', content: reply })
          appendMsg('coach', reply, { action: res.action, facts: res.facts })
          tactile.confirm()
          updateOrbState()
          void speakReply(reply, Boolean(res.tts_available))
        } catch {
          busy = false
          updateOrbState()
          notice?.('Voice upload failed. Tap a prompt or type below.')
        }
      }
      recorder.start()
      listening = true
      tactile.tick()
      updateOrbState()
      setTimeout(() => {
        if (listening) stopMic()
      }, 15000)
    } catch (err) {
      listening = false
      updateOrbState()
      notice?.(mediaHelp ? mediaHelp(err) : 'Allow microphone access or type below.')
    }
  }

  dlg.querySelector('#lcClose').onclick = () => {
    cleanup()
    dlg.close()
  }
  dlg.oncancel = () => cleanup()
  dlg.onclick = (e) => {
    if (e.target === dlg) {
      cleanup()
      dlg.close()
    }
  }
  micBtn.onclick = () => void toggleMic()
  interruptBtn.onclick = () => {
    tactile.tick()
    stopPlayback()
  }
  langSel.onchange = (e) => {
    curLang = e.target.value
    renderPrompts()
    onLangChange?.(curLang)
    tactile.tick()
  }
  dlg.querySelector('.lcStyleBar')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.lcStyleBtn')
    if (!btn) return
    curStyle = btn.dataset.style || 'calm'
    dlg.querySelectorAll('.lcStyleBtn').forEach((b) => {
      const active = b === btn
      b.classList.toggle('on', active)
      b.setAttribute('aria-pressed', active ? 'true' : 'false')
    })
    tactile.tick()
  })
  promptsEl.onclick = (e) => {
    const chip = e.target.closest('.lcPromptChip')
    if (!chip) return
    tactile.tick()
    void sendTextTurn(chip.textContent)
  }
  dlg.querySelector('#lcForm').onsubmit = (e) => {
    e.preventDefault()
    const v = inputEl.value.trim()
    if (!v) return
    inputEl.value = ''
    void sendTextTurn(v)
  }

  renderPrompts()
  updateOrbState()
  if (typeof dlg.showModal === 'function') {
    if (!dlg.open) dlg.showModal()
  } else {
    dlg.setAttribute('open', '')
  }
  rafId = requestAnimationFrame(drawOrb)
}
