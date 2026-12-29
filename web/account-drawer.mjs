/* Progressive Account Pill & Account Drawer (Zero Day-1 Wall):
   - Local-first Guest Mode with editable Display Name
   - 1-tap Google Sign-In (minimal openid email profile scope) with 22-table atomic merge
   - 1-tap Google Calendar deep link (zero OAuth verification warning)
   - Zero-cloud device pairing & backup shortcuts */

import { buildGoogleCalendarURL } from './resolution.mjs'
import * as tactile from './tactile.mjs'

let cachedAuth = {
  configured: false,
  signed_in: false,
  display_name: '',
  devices_count: 1,
  redirect_uri: '',
  account: null,
}

export function getAuthInfo() {
  return cachedAuth
}

export async function refreshAuthStatus() {
  try {
    const r = await fetch('/api/auth/status')
    if (r.ok) {
      cachedAuth = await r.json()
    }
  } catch {}
  return cachedAuth
}

export function firstNameOf(auth = cachedAuth) {
  const raw = (auth?.display_name || auth?.account?.name || '').trim()
  if (!raw) return ''
  return raw.split(/\s+/)[0].slice(0, 16)
}

export function accountPillHTML(auth = cachedAuth, simple = false, esc = (s) => String(s ?? '')) {
  if (simple) return ''
  const signed = !!auth?.signed_in
  const first = firstNameOf(auth)
  const initial = (first || (signed ? auth?.account?.email : '') || 'G')[0].toUpperCase()
  const label = signed ? first || 'Synced' : first || 'Account'
  return `<button type="button" class="acctPill ${signed ? 'signed' : ''}" id="acctBtn" data-do="openAccount" aria-label="${signed ? 'Google account synced' : 'Account and cloud backup'}">
    <span class="acctAvatar" aria-hidden="true">${esc(initial)}<i class="acctDot"></i></span>
    <span class="acctText">${esc(label)}</span>
  </button>`
}

export function recapAccountNudgeHTML(auth = cachedAuth, simple = false) {
  if (simple || auth?.signed_in) return ''
  return `<section class="acctNudge" aria-label="Save progress across devices">
    <div>
      <span class="gfTickHead" style="--tick-color:var(--domain-voice)">Keep Your History Safe</span>
      <strong>Back up this session across phone and laptop</strong>
      <small>${auth?.configured ? 'Connect Google in one tap to keep every workout, habit, and 66-day seal synced with zero data loss.' : 'Set your display name, download a local backup, or pair a second device with a 6-digit code.'}</small>
    </div>
    <button type="button" class="primary" data-do="openAccount">${auth?.configured ? 'Save with Google' : 'Account & backup'}</button>
  </section>`
}

export async function openAccountDrawer({
  state,
  pop,
  close,
  notice,
  esc,
  onUpdated,
  openCoachHub,
  openPrefs,
}) {
  const auth = await refreshAuthStatus()
  const workoutsCount = (state.workouts || []).filter((w) => w.finished && !w.template).length
  const checkinsCount = (state.checkins || []).length
  const currentName = auth.display_name || auth.account?.name || ''
  const redirectUri = auth.redirect_uri || `${location.origin}/auth/google/callback`

  const googleSvg = `<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
  </svg>`

  const logoutSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`

  const authBlock = auth.signed_in
    ? `<div class="acctMergeBanner">
        <strong>Synced with Google</strong>
        <small>${esc(auth.account?.name || 'Google user')} (${esc(auth.account?.email || '')}) · ${auth.devices_count || 1} ${(auth.devices_count || 1) === 1 ? 'browser' : 'devices'} linked. All workouts, habits, wearable tokens, call alerts, and Indian Fuel logs stay synchronized automatically.</small>
      </div>
      <div class="acctAuthActions">
        <a class="ghost acctSwitchBtn" href="/auth/google/start">${googleSvg} Switch Google account</a>
        <button type="button" class="acctLogoutBtn" id="acctSignout">${logoutSvg} Log out of Google</button>
      </div>`
    : auth.configured
      ? `<p class="acctCopy">You are training in <strong>Private Guest Mode</strong> (${workoutsCount} workouts, ${checkinsCount} check-ins on this browser). Connect Google anytime to sync your workouts, habits, nutrition logs, and schedule across devices without losing history.</p>
        <a class="googleBtn" href="/auth/google/start">${googleSvg} Continue with Google</a>
        <div class="acctNote"><strong>Minimal privacy scopes:</strong> Requests only name, email, and avatar (<code>openid email profile</code>). Never requests Gmail, Drive, or Calendar write permissions.</div>`
      : `<p class="acctCopy">You are training in <strong>Private Local Mode</strong> (${workoutsCount} workouts, ${checkinsCount} check-ins stored privately on this server). You can back up locally or pair a second device with a 6-digit code without needing a cloud account.</p>
        <details class="acctAdmin">
          <summary>Enable Google Sign-In on this server (2-min setup)</summary>
          <p>In Google Cloud Console (Credentials &rarr; OAuth 2.0 Web Client), add this Authorized Redirect URI:</p>
          <code class="acctCode">${esc(redirectUri)}</code>
          <p>Then set <code>GF_GOOGLE_CLIENT_ID</code> and <code>GF_GOOGLE_CLIENT_SECRET</code> in your server environment and restart.</p>
        </details>`

  pop(
    'Your GullyFit Account',
    `<div class="acctDrawer">
      <span class="gfTickHead" style="--tick-color:var(--domain-voice)">Account &amp; Sync</span>
      ${authBlock}

      <div class="acctDivider">Personalization</div>
      <form id="acctNameForm" class="acctNameRow">
        <label for="acctNameInput">Display name (greets you on Today, works even in Guest Mode)</label>
        <div class="acctInputJoin">
          <input id="acctNameInput" type="text" maxlength="48" placeholder="e.g. Arjun, Priya, Sreenath" value="${esc(currentName)}" />
          <button type="submit" class="primary">Save</button>
        </div>
      </form>

      <div class="acctDivider">Quick Tools</div>
      <div class="acctTools">
        <button type="button" class="ghost" id="acctGcal">Google Calendar 66d Cue</button>
        <button type="button" class="ghost" id="acctCircle">Quick-Start Link &amp; Circle</button>
        <button type="button" class="ghost acctWide" id="acctPrefs">Local Backup &amp; Device Pairing</button>
      </div>
    </div>`,
  )

  const form = document.getElementById('acctNameForm')
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault()
      const val = (document.getElementById('acctNameInput')?.value || '').trim()
      try {
        const res = await fetch('/api/auth/profile', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', 'X-Gullyfit': '1' },
          body: JSON.stringify({ display_name: val }),
        })
        if (!res.ok) throw new Error('Could not save name')
        await refreshAuthStatus()
        tactile.confirm()
        onUpdated?.()
        notice(val ? `Saved name: ${val}` : 'Display name cleared')
      } catch (err) {
        notice(err.message || 'Could not save display name')
      }
    }
  }

  const signoutBtn = document.getElementById('acctSignout')
  if (signoutBtn) {
    signoutBtn.onclick = async () => {
      signoutBtn.disabled = true
      try {
        const res = await fetch('/api/auth/signout', { method: 'POST', headers: { 'X-Gullyfit': '1' } })
        if (!res.ok) throw new Error('Could not log out')
        try { localStorage.setItem('gf.cleared', String(Date.now())) } catch {}
        tactile.tick()
        close()
        notice('Logged out of Google. Starting a fresh private session...')
        setTimeout(() => {
          location.replace('/')
        }, 220)
      } catch {
        signoutBtn.disabled = false
        notice('Could not log out right now')
      }
    }
  }

  const gcalBtn = document.getElementById('acctGcal')
  if (gcalBtn) {
    gcalBtn.onclick = () => {
      const url = buildGoogleCalendarURL(
        state.resolution || {
          title: 'Build steady strength for 66 days',
          cue_anchor: 'Right after morning coffee',
          target_days_per_week: 3,
          reminder_time: '07:30',
          floor_minutes: 10,
        },
      )
      window.open(url, '_blank', 'noopener,noreferrer')
      tactile.tick()
      notice('Opened Google Calendar anchor (zero extra permissions)')
    }
  }

  const circleBtn = document.getElementById('acctCircle')
  if (circleBtn) {
    circleBtn.onclick = () => {
      close()
      openCoachHub?.()
    }
  }

  const prefsBtn = document.getElementById('acctPrefs')
  if (prefsBtn) {
    prefsBtn.onclick = () => {
      close()
      openPrefs?.()
    }
  }
}
