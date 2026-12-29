import { t } from './i18n.mjs'
/* Opt-in Coach Check-In Calls UI:
   - Live Sarvam Samvaad Outbound Phone Calls (weekly / twice weekly / biweekly, quiet hours, Life Happens auto-pause)
   - Instant Zero-Telephony In-App Coach Voice Call (powered by Sarvam Bulbul v3 + deterministic Weekly Brief) */

import * as tactile from './tactile.mjs'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function callAlertsEntry(b, ic) {
  return b(
    'callAlerts',
    '<span><b>Coach Check-In Calls</b><small>Weekly or biweekly voice check-ins</small></span>' +
      ic('next'),
    'vwEntry',
  )
}

export async function openCallAlerts({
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
  langName,
  names = {},
  onFloorRescue,
  onLightDay,
  onReload,
}) {
  let data = {
    prefs: {
      enabled: false,
      mode: 'in_app_voice',
      cadence: 'weekly',
      days: ['Sun'],
      preferred_hour: 19,
      first_name: '',
      phone_e164: '',
      language: lang,
      coach_style: 'calm',
      skip_if_goal_met: true,
      pause_on_life_happens: true,
      consent_given: false,
    },
    samvaad_ready: false,
    next_scheduled: 'Paused',
    suppression_reason: null,
    safe_brief: null,
    logs: [],
  }

  async function load() {
    try {
      data = await api('calls/state?language=' + encodeURIComponent(lang))
    } catch {}
    render()
  }

  function openInAppCallModal(brief) {
    const voiceLang = brief?.language || lang
    const styleLabel = { calm: 'Calm Mentor', strict: 'Strict Spotter', energetic: 'Energetic Coach' }[brief?.coach_style || data.prefs?.coach_style || 'calm'] || 'Calm Mentor'
    const prompt = brief?.spoken_prompt || 'Welcome to your weekly GullyFit check-in.'
    let audioEl = null
    let audioUrl = null

    const stopAudio = () => {
      if (audioEl) {
        audioEl.pause()
        audioEl = null
      }
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl)
        audioUrl = null
      }
    }

    pop(
      'Coach Check-In Call',
      `<div class="caCallModal" id="caCallModal" lang="${esc(voiceLang)}">
        <div class="caAvatar" aria-hidden="true"><span></span><span></span><span></span></div>
        <span class="gfTickHead" style="--tick-color:var(--domain-voice)">GullyFit ${esc(styleLabel)} · ${esc(voiceLang === lang ? langName : voiceLang)}</span>
        <p class="caPrompt" id="caPrompt">${esc(prompt)}</p>
        <div class="actions" style="justify-content:center;">
          <button type="button" class="ghost" id="caPlayVoice">Play voice brief (${esc(voiceLang === lang ? langName : voiceLang)})</button>
        </div>
        <div class="caChoices">
          <button type="button" class="primary wide" data-ca-out="fresh">${esc(t(voiceLang, 'fresh'))} · ${esc(t(voiceLang, 'readyTrain'))}</button>
          <button type="button" class="ghost wide" data-ca-out="floor_rescue">${esc(t(voiceLang, 'shortSession'))} · ${brief?.floor_minutes || 10} min</button>
          <button type="button" class="ghost wide" data-ca-out="light_day">${esc(t(voiceLang, 'tired'))} · ${esc(t(voiceLang, 'lightDay'))}</button>
          <button type="button" class="ghost wide" data-ca-out="rest_day">${esc(t(voiceLang, 'markRest'))}</button>
        </div>
        <small lang="en">Your choice replaces today’s previous check-in, including a rest day. No microphone or workout logging.</small>
      </div>`,
    )

    const playBtn = document.getElementById('caPlayVoice')
    if (playBtn) {
      playBtn.onclick = async () => {
        playBtn.disabled = true
        try {
          const resp = await fetch('/api/training/speak', {
            method: 'POST',
            headers: { 'X-Gullyfit': '1', 'Content-Type': 'application/json', 'X-Training-Profile': state.profile },
            body: JSON.stringify({ text: prompt.slice(0, 220), lang: voiceLang }),
          })
          if (!resp.ok) throw new Error('offline')
          const blob = await resp.blob()
          stopAudio()
          audioUrl = URL.createObjectURL(blob)
          audioEl = new Audio(audioUrl)
          audioEl.onended = () => stopAudio()
          await audioEl.play()
        } catch {
          notice('Offline voice brief: read the check-in message above.')
        } finally {
          if (playBtn.isConnected) playBtn.disabled = false
        }
      }
    }

    document.getElementById('caCallModal').onclick = async (e) => {
      const btn = e.target.closest('[data-ca-out]')
      if (!btn) return
      const outcome = btn.dataset.caOut
      stopAudio()
      try {
        await api('calls/in-app-complete', { outcome, note: '' }, 'POST')
        tactile.confirm()
        close()
        await onReload?.()
        if (outcome === 'floor_rescue') onFloorRescue?.()
        else if (outcome === 'light_day') onLightDay?.()
        else {
          notice('Check-in recorded cleanly.')
          await load()
        }
      } catch (err) {
        notice(err.message || 'Could not record check-in.')
      }
    }
  }

  function render() {
    const pr = data.prefs
    const brief = data.safe_brief
    const selectedDays = new Set(pr.days || ['Sun'])

    page(
      'progress',
      `<div class="caWrap">
        <div class="between">
          <div>
            ${b('progress', ic('back') + ' Progress', 'link')}
            <h1>Coach Check-In Calls</h1>
          </div>
          <span class="mono">${data.samvaad_ready ? 'Samvaad configured' : 'In-App Voice Ready'}</span>
        </div>

        <section class="caHero">
          <div>
            <span class="gfTickHead" style="--tick-color:var(--domain-voice)">Check-in preference</span>
            <h2>${esc(data.next_scheduled || 'Paused')}</h2>
            <p>${esc(pr.timezone_name || 'Asia/Kolkata')} · ${pr.enabled && pr.cadence !== 'off' && pr.mode === 'samvaad_phone' && data.scheduler_ready && data.samvaad_ready && pr.consent_given ? 'Scheduled phone calls active. Availability depends on carrier delivery.' : 'Automatic calls are off. Check in here or download a calendar reminder.'}</p>
          </div>
          <div class="actions">
            <button type="button" class="primary" id="caAnswerNow">Check in now</button>
            <a class="ghost" href="/api/calls/ics" download="gullyfit-checkin-calls.ics">Download .ics reminder</a>
          </div>
        </section>

        <div class="caGrid">
          <section class="caCard">
            <span class="gfTickHead" style="--tick-color:var(--domain-kinetic)">Schedule &amp; Quiet Hours</span>
            <h3>Call cadence &amp; quiet hours</h3>
            <form id="caForm" class="caForm">
              <label class="caCheck">
                <input type="checkbox" id="caEnabled" ${pr.enabled ? 'checked' : ''}>
                <span>Enable scheduled Coach Check-In Calls</span>
              </label>

              <label>Check-in cadence
                <select id="caCadence">
                  <option value="off" ${pr.cadence === 'off' ? 'selected' : ''}>Off</option>
                  <option value="weekly" ${pr.cadence === 'weekly' ? 'selected' : ''}>Once a week (Recommended)</option>
                  <option value="twice_weekly" ${pr.cadence === 'twice_weekly' ? 'selected' : ''}>Twice a week (e.g. Wed &amp; Sun)</option>
                  <option value="biweekly" ${pr.cadence === 'biweekly' ? 'selected' : ''}>Biweekly (Every 2 weeks)</option>
                </select>
              </label>

              <div>
                <span class="mono" style="display:block;margin-bottom:6px;">Preferred day(s)</span>
                <div class="caDays" id="caDays">
                  ${DAYS.map(
                    (d) =>
                      `<button type="button" class="caDay ${selectedDays.has(d) ? 'on' : ''}" data-ca-day="${d}" aria-pressed="${selectedDays.has(d)}">${d}</button>`,
                  ).join('')}
                </div>
              </div>

              <label>Preferred daytime hour (08:00 to 21:00 quiet-hours guard)
                <select id="caHour">
                  ${Array.from({ length: 14 }, (_, i) => i + 8)
                    .map((h) => {
                      const lbl = h > 12 ? `${h - 12}:00 PM` : h === 12 ? '12:00 PM' : `${h}:00 AM`
                      return `<option value="${h}" ${Number(pr.preferred_hour) === h ? 'selected' : ''}>${lbl}</option>`
                    })
                    .join('')}
                </select>
              </label>

              <label>Check-in language
                <select id="caLang">
                  ${Object.entries(names).map(([code, name]) =>
                    `<option value="${esc(code)}" ${pr.language === code ? 'selected' : ''}>${esc(name)}</option>`).join('')}
                </select>
              </label>
              <label>Trainer personality
                <select id="caStyle">
                  <option value="calm" ${(pr.coach_style || 'calm') === 'calm' ? 'selected' : ''}>Calm Mentor (steady, encouraging)</option>
                  <option value="strict" ${pr.coach_style === 'strict' ? 'selected' : ''}>Strict Spotter (no excuses, direct)</option>
                  <option value="energetic" ${pr.coach_style === 'energetic' ? 'selected' : ''}>Energetic Coach (upbeat athletic hype)</option>
                </select>
              </label>
              <label>Delivery mode
                <select id="caMode">
                  <option value="in_app_voice" ${pr.mode === 'in_app_voice' ? 'selected' : ''}>In-app check-in (voice playback requires a connection)</option>
                  <option value="samvaad_phone" ${pr.mode === 'samvaad_phone' ? 'selected' : ''}>Sarvam Samvaad Outbound Phone Call (${data.samvaad_ready ? 'Configured' : 'Requires Samvaad + Exotel/Twilio env vars'})</option>
                </select>
              </label>

              <label>First name (used in warm greeting)
                <input type="text" id="caName" maxlength="40" placeholder="e.g. Arjun, Priya, Sreenath" value="${esc(pr.first_name || '')}">
              </label>

              <label>Phone number for Samvaad calls (E.164 format, optional)
                <input type="tel" id="caPhone" maxlength="20" placeholder="+919876543210" value="${esc(pr.phone_e164 || '')}">
              </label>

              <label class="caCheck">
                <input type="checkbox" id="caPauseLife" ${pr.pause_on_life_happens !== false ? 'checked' : ''}>
                <span>Auto-pause when Life Happens (Recovering / Travelling / Festival) is active</span>
              </label>
              <label class="caCheck">
                <input type="checkbox" id="caSkipGoal" ${pr.skip_if_goal_met !== false ? 'checked' : ''}>
                <span>Skip nudge call if weekly workout goal is already met</span>
              </label>
              <label class="caCheck">
                <input type="checkbox" id="caConsent" ${pr.consent_given ? 'checked' : ''}>
                <span>I explicitly opt in to receive scheduled check-in calls during daytime hours (08:00 to 21:00)</span>
              </label>

              <div class="actions">
                <button type="submit" class="primary">${esc(t(lang, "save"))} · ${esc(t(lang, "calls"))}</button>
                <button type="button" class="ghost" id="caTestBtn">${pr.mode === 'samvaad_phone' && data.samvaad_ready ? 'Place test call' : 'Test in-app check-in'}</button>
              </div>
            </form>
          </section>

          <aside class="caWrap">
            <section class="caCard">
              <span class="gfTickHead" style="--tick-color:var(--domain-recovery)">Privacy &amp; Preview</span>
              <h3>What the Coach Call receives</h3>
              <div class="caBriefBox">
                <strong>Spoken prompt preview:</strong>
                <p>${esc(brief?.spoken_prompt || 'Save your schedule to preview.')}</p>
              </div>
              <small>Bodyweight, measurements, meals, and session notes are never shared with phone calls.</small>
              ${data.suppression_reason ? `<div class="caStatusNote" role="status">${esc(data.suppression_reason)}</div>` : ''}
            </section>

            <section class="caCard">
              <span class="gfTickHead" style="--tick-color:var(--domain-fuel)">History</span>
              <h3>Recent check-ins (${(data.logs || []).length})</h3>
              ${
                (data.logs || []).length
                  ? data.logs
                      .slice(0, 6)
                      .map(
                        (x) => `<div class="caLogRow">
                          <div><b>${esc(x.kind.replace(/_/g, ' '))} · ${esc(x.status)}</b><small>${esc(x.summary)}</small></div>
                          <span class="mono">${new Date(x.created * 1000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                        </div>`,
                      )
                      .join('')
                  : '<small>No check-ins yet. Tap "Check in now" above to try one right away.</small>'
              }
            </section>
          </aside>
        </div>
      </div>`,
    )

    document.getElementById('caAnswerNow').onclick = () => openInAppCallModal(data.safe_brief)

    document.getElementById('caDays').onclick = (e) => {
      const btn = e.target.closest('[data-ca-day]')
      if (!btn) return
      const d = btn.dataset.caDay
      const cad = document.getElementById('caCadence').value
      const maxDays = cad === 'twice_weekly' ? 2 : 1
      if (selectedDays.has(d)) {
        if (selectedDays.size > 1) selectedDays.delete(d)
      } else {
        if (selectedDays.size >= maxDays) {
          const first = selectedDays.values().next().value
          selectedDays.delete(first)
        }
        selectedDays.add(d)
      }
      for (const bEl of document.querySelectorAll('#caDays [data-ca-day]')) {
        const on = selectedDays.has(bEl.dataset.caDay)
        bEl.classList.toggle('on', on)
        bEl.setAttribute('aria-pressed', String(on))
      }
      tactile.tick()
    }

    document.getElementById('caForm').onsubmit = async (e) => {
      e.preventDefault()
      const payload = {
        enabled: document.getElementById('caEnabled').checked,
        cadence: document.getElementById('caCadence').value,
        days: [...selectedDays],
        preferred_hour: Number(document.getElementById('caHour').value),
        mode: document.getElementById('caMode').value,
        first_name: document.getElementById('caName').value.trim(),
        phone_e164: document.getElementById('caPhone').value.trim(),
        language: document.getElementById('caLang').value || lang,
        coach_style: document.getElementById('caStyle')?.value || 'calm',
        timezone_name: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
        pause_on_life_happens: document.getElementById('caPauseLife').checked,
        skip_if_goal_met: document.getElementById('caSkipGoal').checked,
        consent_given: document.getElementById('caConsent').checked,
      }
      try {
        await api('calls/prefs', payload, 'PUT')
        tactile.confirm()
        notice('Check-in preferences saved')
        await load()
      } catch (err) {
        notice(err.message || 'Could not save call schedule.')
      }
    }

    document.getElementById('caTestBtn').onclick = async () => {
      try {
        const res = await api('calls/test', {}, 'POST')
        if (res.suppressed) {
          notice(res.reason)
        } else if (res.mode === 'in_app_voice') {
          openInAppCallModal(res.brief)
        } else {
          tactile.confirm()
          notice('Sarvam Samvaad check-in call queued!')
          await load()
        }
      } catch (err) {
        notice(err.message || 'Could not trigger test call.')
      }
    }
  }

  await load()
}
