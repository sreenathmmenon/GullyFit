/* Wearables & Tracker Integrations UI (Apple Watch via iOS Shortcuts, Apple Health XML/ZIP,
   Garmin / Strava / Polar .FIT / .TCX / .GPX local importers, and Recovery Biometrics timeline) */

import * as tactile from './tactile.mjs'

export function integrationsEntry(days = [], b, ic) {
  const latest = days[0]
  const sub = latest
    ? [
        latest.steps ? latest.steps.toLocaleString('en-IN') + ' steps' : '',
        latest.sleep_minutes ? (latest.sleep_minutes / 60).toFixed(1) + 'h sleep' : '',
        latest.resting_hr ? latest.resting_hr + ' bpm RHR' : '',
      ]
        .filter(Boolean)
        .join(' · ') || 'iOS, Android Health Connect, Garmin, Strava, Samsung, Fitbit, Oura & WHOOP'
    : 'Apple Watch, Health Connect, Garmin, Strava & more'
  return b(
    'integrations',
    '<span><b>Wearables &amp; tracker sync</b><small>' + sub + '</small></span>' + ic('next'),
    'vwEntry',
  )
}

export function openIntegrations({ state, page, b, ic, esc, api, notice, reload }) {
  let tokenPlain = ''
  let connected = false
  let pendingFile = null
  let pendingPreview = null

  async function refreshStatus() {
    try {
      const res = await api('training/biometrics')
      state.biometrics = res.days || []
      connected = Boolean(res.shortcuts_connected)
    } catch {}
    render()
  }

  function render() {
    const endpoint = location.origin + '/api/integrations/webhook'
    const bioRows = (state.biometrics || []).slice(0, 14)
    page(
      'progress',
      `<div class="intWrap">
        <div class="between">
          <div>
            ${b('progress', ic('back') + ' Progress', 'link')}
            <h1>Wearables &amp; sync</h1>
          </div>
          <span class="mono">iOS · Android · All Trackers</span>
        </div>

        <div class="intGrid">
          <section class="intCard">
            <span class="gfTickHead" style="--tick-color:var(--domain-recovery)">Automatic Sync · iOS &amp; Android</span>
            <h2>Automatic daily sync (Apple Watch, Wear OS, Galaxy, Pixel, Oura, WHOOP)</h2>
            <p>Web browsers cannot read Apple HealthKit or Android Health Connect directly. This private webhook lets <b>iOS Shortcuts</b> (iPhone / Apple Watch) OR <b>Android Tasker / MacroDroid / Health Connect Sync / Home Assistant</b> push daily steps, sleep, resting HR, HRV, and bodyweight straight into your GullyFit log.</p>
            <div class="actions">
              <button type="button" class="primary" id="intGenTok">${connected ? 'Rotate sync key' : 'Generate sync key'}</button>
              ${connected ? '<button type="button" class="ghost" id="intRevTok">Revoke key</button>' : ''}
            </div>
            ${
              tokenPlain
                ? `<div class="intCode" id="intTokBox">URL: ${esc(endpoint)}<br/>Header: X-GullyFit-Sync: ${esc(tokenPlain)}<br/>JSON: {"source": "health_connect", "steps": 8400, "sleep_minutes": 445, "resting_hr": 58, "hrv_ms": 54, "weight_kg": 72.4}</div>`
                : connected
                  ? '<small>Sync key active. Works with iOS Shortcuts, Android Health Connect automations, or personal Garmin/Oura/WHOOP scripts.</small>'
                  : ''
            }
            <ol class="intSteps">
              <li><b>Android (Wear OS / Pixel / Galaxy / Fitbit / Amazfit):</b> Use Tasker, MacroDroid, or a Health Connect webhook sync app to POST daily JSON with <code>source: "health_connect"</code> (plus live BLE HR works directly in Chrome via Watch HUD).</li>
              <li><b>iOS (iPhone / Apple Watch):</b> In Apple <b>Shortcuts</b> -> <b>Automation</b> -> <b>Find Health Samples</b> -> <b>Get Contents of URL (POST)</b> with header <code>X-GullyFit-Sync</code>.</li>
              <li><b>Garmin / Oura / WHOOP / Home Assistant:</b> POST your personal API summary to the same endpoint once daily.</li>
            </ol>
          </section>

          <section class="intCard">
            <span class="gfTickHead" style="--tick-color:var(--domain-kinetic)">Direct File Import</span>
            <h2>Import any tracker file locally</h2>
            <p>Import <b>Apple Health</b> (<code>.xml</code> / <code>.zip</code>), <b>Garmin / Strava / Polar / Coros / Wahoo</b> (<code>.fit</code>, <code>.tcx</code>, <code>.gpx</code>), or <b>Samsung Health / Google Health Connect / Fitbit / Oura / WHOOP / Zepp</b> (<code>.csv</code>, <code>.json</code>). Parsed locally with zero cloud resale.</p>
            <label>Lookback window (Apple Health XML)
              <select id="intDays">
                <option value="30">Last 30 days</option>
                <option value="90" selected>Last 90 days</option>
                <option value="365">Last 1 year</option>
              </select>
            </label>
            <div class="intDropWell">
              <label for="intFile" class="intDropLabel"><strong>Choose tracker file</strong><small>Supports .xml, .zip, .fit, .tcx, .gpx, .csv, .json</small></label>
              <input type="file" id="intFile" accept=".xml,.zip,.gpx,.tcx,.fit,.csv,.json" />
            </div>
            <div id="intPreviewBox">
              ${
                pendingPreview
                  ? `<div class="intPreview">
                      <strong>Ready to import (${esc(pendingPreview.format.toUpperCase())})</strong>
                      <small>${pendingPreview.activities} workouts · ${pendingPreview.duplicates || 0} duplicates to skip · ${pendingPreview.step_overlaps || 0} overlapping step samples reconciled · ${pendingPreview.biometric_days} biometric days · ${pendingPreview.weight_days} bodyweight logs</small>
                      <button type="button" class="primary" id="intCommit">Import into GullyFit</button>
                    </div>`
                  : ''
              }
            </div>
          </section>
        </div>

        <section class="intCard">
          <div class="between">
            <div>
              <span class="gfTickHead" style="--tick-color:var(--domain-recovery)">Synced recovery history</span>
              <h2>Recent biometrics</h2>
            </div>
            <span class="mono">${bioRows.length} days</span>
          </div>
          ${
            bioRows.length
              ? bioRows
                  .map(
                    (d) => `<div class="intBioRow">
                      <div><b>${esc(d.day)}</b><small>${esc((d.source || 'manual').replace('_', ' '))}</small></div>
                      <div class="intBioMetrics">
                        ${d.steps != null ? `<span>${d.steps.toLocaleString('en-IN')} steps</span>` : ''}
                        ${d.sleep_minutes != null ? `<span>${(d.sleep_minutes / 60).toFixed(1)}h sleep</span>` : ''}
                        ${d.resting_hr != null ? `<span>RHR ${d.resting_hr}</span>` : ''}
                        ${d.hrv_ms != null ? `<span>HRV ${d.hrv_ms}ms</span>` : ''}
                        ${d.avg_workout_hr != null ? `<span>Avg HR ${d.avg_workout_hr}</span>` : ''}
                      </div>
                    </div>`,
                  )
                  .join('')
              : '<p>No wearable metrics synced yet. Connect Apple Watch via iOS Shortcuts or import a .GPX, .TCX, .FIT, or Apple Health file above.</p>'
          }
        </section>

        <div class="intHonest">
          <b>Note on wrist calories &amp; live HR:</b> GullyFit imports steps, sleep, resting HR, HRV, and workouts to guide recovery and readiness, while skipping wrist calorie-burn estimates when calculating nutrition targets. For live gym heart rate on Android or desktop Chrome, open <b>Watch HUD</b> during any workout and tap <b>HR strap</b>.
        </div>
      </div>`,
    )

    document.getElementById('intGenTok').onclick = async () => {
      try {
        const res = await api('integrations/shortcuts-token', {}, 'POST')
        tokenPlain = res.token || ''
        connected = true
        tactile.confirm()
        render()
        notice('Personal Shortcuts sync key generated')
      } catch (e) {
        notice(e.message || 'Could not generate sync key.')
      }
    }
    const rev = document.getElementById('intRevTok')
    if (rev) {
      rev.onclick = async () => {
        try {
          await api('integrations/shortcuts-token?revoke=true', {}, 'POST')
          tokenPlain = ''
          connected = false
          tactile.tick()
          render()
          notice('Shortcuts sync key revoked')
        } catch (e) {
          notice(e.message || 'Could not revoke key.')
        }
      }
    }
    const fileInput = document.getElementById('intFile')
    fileInput.onchange = async () => {
      const f = fileInput.files?.[0]
      if (!f) return
      pendingFile = f
      const fd = new FormData()
      fd.append('file', f)
      fd.append('lookback_days', document.getElementById('intDays').value)
      fd.append('commit', 'false')
      try {
        const res = await fetch('/api/integrations/import', {
          method: 'POST',
          headers: { 'x-gullyfit': '1', 'X-Training-Profile': state.profile },
          body: fd,
        })
        const data = await res.json()
        if (!res.ok) throw Error(data.detail || 'Could not read tracker file.')
        pendingPreview = data
        tactile.tick()
        render()
      } catch (e) {
        notice(e.message)
      }
    }
    const commitBtn = document.getElementById('intCommit')
    if (commitBtn && pendingFile) {
      commitBtn.onclick = async () => {
        commitBtn.disabled = true
        const fd = new FormData()
        fd.append('file', pendingFile)
        fd.append('lookback_days', document.getElementById('intDays').value)
        fd.append('commit', 'true')
        try {
          const res = await fetch('/api/integrations/import', {
            method: 'POST',
            headers: { 'x-gullyfit': '1', 'X-Training-Profile': state.profile },
            body: fd,
          })
          const data = await res.json()
          if (!res.ok) throw Error(data.detail || 'Import failed.')
          pendingFile = null
          pendingPreview = null
          tactile.confirm()
          await reload()
          await refreshStatus()
          notice(`Imported ${data.activities_added} workouts and ${data.biometric_days} biometric days`)
        } catch (e) {
          notice(e.message)
          commitBtn.disabled = false
        }
      }
    }
  }

  render()
  void refreshStatus()
}
