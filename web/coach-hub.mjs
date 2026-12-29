/* Progressive Google Account Sync + Coach / Physio / Family Caregiver Hub + Small Circle */

import { clearOffline } from './sync.mjs'
import * as tactile from './tactile.mjs'

const PARENT_WA_MESSAGES = {
  'ml-IN':
    'നമസ്കാരം! വീട്ടിലിരുന്ന് എളുപ്പത്തിൽ ചെയ്യാവുന്ന കസേരയും ചുവരും ഉപയോഗിച്ചുള്ള 10 മിനിറ്റ് വ്യായാമങ്ങൾക്കായി GullyFit ലിങ്ക് ഇതാ. തറയിൽ കിടക്കേണ്ടതില്ല, മലയാളത്തിൽ നിർദ്ദേശങ്ങൾ കേൾക്കാം. ഈ ലിങ്കിൽ ഒന്ന് തൊട്ടാൽ മതി:',
  'hi-IN':
    'नमस्ते! घर पर आराम से करने के लिए कुर्सी और दीवार के सहारे 10 मिनट के आसान व्यायामों का GullyFit लिंक भेज रहा हूँ। इसमें फर्श पर बैठने या लेटने की ज़रूरत नहीं है और हिंदी में निर्देश भी सुन सकते हैं। बस इस लिंक पर टैप करें:',
  'ta-IN':
    'வணக்கம்! வீட்டிலேயே நாற்காலி மற்றும் சுவரின் உதவியுடன் எளிதாகச் செய்யக்கூடிய 10 நிமிடப் பயிற்சிகளுக்கான GullyFit இணைப்பு இதோ. தரையில் அமரத் தேவையில்லை, தமிழில் வழிகாட்டுதல் கேட்கலாம். இந்த இணைப்பைத் தொட்டுத் தொடங்குங்கள்:',
  'te-IN':
    'నమస్కారం! ఇంట్లోనే కుర్చీ మరియు గోడ సహాయంతో సులభంగా చేయగల 10 నిమిషాల వ్యాయామాల కోసం GullyFit లింక్ ఇక్కడ ఉంది. నేలపై కూర్చోవాల్సిన అవసరం లేదు, తెలుగులో సూచనలు వినవచ్చు. ఈ లింక్ పై ట్యాప్ చేయండి:',
  'kn-IN':
    'ನಮಸ್ಕಾರ! ಮನೆಯಲ್ಲಿಯೇ ಕುರ್ಚಿ ಮತ್ತು ಗೋಡೆಯ ಸಹಾಯದಿಂದ ಸುಲಭವಾಗಿ ಮಾಡಬಹುದಾದ 10 ನಿಮಿಷಗಳ ವ್ಯಾಯಾಮಕ್ಕಾಗಿ GullyFit ಲಿಂಕ್ ಇಲ್ಲಿದೆ. ನೆಲದ ಮೇಲೆ ಕೂರುವ ಅಗತ್ಯವಿಲ್ಲ, ಕನ್ನಡದಲ್ಲಿ ಸೂಚನೆಗಳನ್ನು ಕೇಳಬಹುದು. ಈ ಲಿಂಕ್ ಒತ್ತಿ ಪ್ರಾರಂಭಿಸಿ:',
  'mr-IN':
    'नमस्कार! घरच्या घरी खुर्ची आणि भिंतीच्या आधारे सहज करता येणाऱ्या 10 मिनिटांच्या व्यायामासाठी GullyFit ची लिंक पाठवत आहे. जमिनीवर बसण्याची गरज नाही आणि मराठीत सूचना ऐकता येतात. फक्त या लिंकवर टॅप करा:',
  'bn-IN':
    'নমস্কার! বাড়িতেই চেয়ার ও দেয়ালের সাহায্যে সহজে করার মতো 10 মিনিটের ব্যায়ামের জন্য GullyFit লিঙ্ক পাঠালাম। মেঝেতে বসার দরকার নেই, বাংলায় নির্দেশনা শুনতে পারবেন। শুধু এই লিঙ্কে ট্যাপ করুন:',
  'gu-IN':
    'નમસ્તે! ઘરે બેઠા ખુરશી અને દીવાલના સહારે સરળતાથી કરી શકાય તેવા 10 મિનિટના વ્યાયામ માટે GullyFit લિંક મોકલું છું. જમીન પર બેસવાની જરૂર નથી અને ગુજરાતીમાં સૂચનાઓ સાંભળી શકાય છે. બસ આ લિંક પર ટેપ કરો:',
  'pa-IN':
    'ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਘਰ ਵਿੱਚ ਕੁਰਸੀ ਅਤੇ ਕੰਧ ਦੇ ਸਹਾਰੇ ਆਸਾਨੀ ਨਾਲ ਕਰਨ ਵਾਲੀ 10 ਮਿੰਟ ਦੀ ਕਸਰਤ ਲਈ GullyFit ਲਿੰਕ ਭੇਜ ਰਿਹਾ ਹਾਂ। ਫਰਸ਼ ਤੇ ਬੈਠਣ ਦੀ ਲੋੜ ਨਹੀਂ ਅਤੇ ਪੰਜਾਬੀ ਵਿੱਚ ਹਦਾਇਤਾਂ ਸੁਣੀਆਂ ਜਾ ਸਕਦੀਆਂ ਹਨ। ਬਸ ਇਸ ਲਿੰਕ ਤੇ ਟੈਪ ਕਰੋ:',
  'od-IN':
    'ନମସ୍କାର! ଘରେ ଚେୟାର ଓ କାନ୍ଥ ସାହାଯ୍ୟରେ ସହଜରେ କରିହେବା 10 ମିନିଟର ବ୍ୟାୟାମ ପାଇଁ GullyFit ଲିଙ୍କ ପଠାଉଛି। ଚଟାଣରେ ବସିବାକୁ ପଡ଼ିବ ନାହିଁ ଏବଂ ଓଡ଼ିଆରେ ନିର୍ଦ୍ଦେଶ ଶୁଣିପାରିବେ। କେବଳ ଏହି ଲିଙ୍କରେ ଟ୍ୟାପ୍ କରନ୍ତୁ:',
  'en-IN':
    'Hi! I set up GullyFit for you in Simple Mode with gentle 10-minute Chair and Wall routines (no floor exercises) and clear voice guidance. Just tap this link to open it:',
}

export function coachHubEntry(b, ic) {
  return b(
    'coachHub',
    '<span><b>Account, Coach &amp; Family Circle</b><small>Google sync, shareable multilingual coach packs, and care links</small></span>' +
      ic('next'),
    'vwEntry',
  )
}

export async function openCoachHub({ state, page, b, ic, esc, api, notice, reload }) {
  let authInfo = { configured: false, signed_in: false, account: null }
  let hubData = { my_shares: [], roster: [], proposals: [], cheers: [] }
  let generatedCode = ''
  let exportedPack = ''

  async function loadAll() {
    try {
      const [a, h] = await Promise.all([api('auth/status'), api('coach/hub')])
      authInfo = a
      hubData = h
    } catch {}
    render()
  }

  function render() {
    const templates = state.templates || []
    page(
      'progress',
      `<div class="chWrap">
        <div class="between">
          <div>
            ${b('progress', ic('back') + ' Progress', 'link')}
            <h1>Account, Coach &amp; Circle</h1>
          </div>
          <span class="mono">Private &amp; consent-first</span>
        </div>

        <section class="chCard">
          <span class="gfTickHead" style="--tick-color:var(--domain-kinetic)">1-Tap Indian Household Setup</span>
          <h2>Share a 1-Tap Guided Setup Link</h2>
          <p>Generate a calm 1-tap link that automatically opens GullyFit in Simple Mode, their chosen Indian language, and joint-safe Chair &amp; Wall movement guides with zero floor exercises.</p>
          <div class="actions" style="flex-wrap:wrap;">
            <select id="chParentLang" aria-label="Guided setup language" style="min-width:170px;">
              <option value="ml-IN">Malayalam (മലയാളം)</option>
              <option value="hi-IN">Hindi (हिन्दी)</option>
              <option value="ta-IN">Tamil (தமிழ்)</option>
              <option value="te-IN">Telugu (తెలుగు)</option>
              <option value="kn-IN">Kannada (ಕನ್ನಡ)</option>
              <option value="mr-IN">Marathi (मराठी)</option>
              <option value="bn-IN">Bengali (বাংলা)</option>
              <option value="gu-IN">Gujarati (ગુજરાતી)</option>
              <option value="pa-IN">Punjabi (ਪੰਜਾਬੀ)</option>
              <option value="od-IN">Odia (ଓଡ଼ିଆ)</option>
              <option value="en-IN">English</option>
            </select>
            <button type="button" class="primary" id="chCopyParent">Copy Guided Setup Link</button>
            <button type="button" class="ghost chWaBtn" id="chWaParent">Share on WhatsApp</button>
          </div>
          <small id="chParentPreview" class="mono" style="word-break:break-all;text-transform:none;letter-spacing:0;font-size:12.5px;color:var(--ink-2);"></small>
        </section>

        <div class="chGrid">
          <!-- 1. Progressive Google Account Sync -->
          <section class="chCard">
            <span class="gfTickHead" style="--tick-color:var(--domain-voice)">Account &amp; Sync</span>
            <h2>Multi-device backup &amp; Google Sign-In</h2>
            ${
              authInfo.signed_in
                ? `<p>Signed in as <b>${esc(authInfo.account?.name || authInfo.account?.email || 'Google user')}</b> (${esc(authInfo.account?.email || '')}). All workouts, habits, biometrics, and Indian Fuel logs stay bound to this account across devices.</p>
                   <button type="button" class="acctLogoutBtn" id="chSignout">Log out of Google</button>`
                : authInfo.configured
                  ? `<p>You are currently using a guest profile on this server. Sign in with Google to link your training history. Existing account settings take priority.</p>
                     <a class="primary" href="/auth/google/start">Continue with Google</a>`
                  : `<p>Running in <b>Private Local Mode</b>. Your training log stays on this server and can be exported anytime as a local JSON backup or paired across devices using a 6-digit code.</p>
                     <details class="acctAdmin">
                       <summary>Server admin: enable Google Sign-In</summary>
                       <p>Add redirect URI <code>${esc(authInfo.redirect_uri || location.origin + '/auth/google/callback')}</code> in Google Cloud Console and set <code>GF_GOOGLE_CLIENT_ID</code> and <code>GF_GOOGLE_CLIENT_SECRET</code>.</p>
                     </details>`
            }
          </section>

          <!-- 2. Shareable Multilingual Coach Routine Packs -->
          <section class="chCard">
            <span class="gfTickHead" style="--tick-color:var(--domain-kinetic)">Trainer &amp; Physio Handoff</span>
            <h2>Shareable Multilingual Coach Packs</h2>
            <p>Trainers, physios, or family members can export a routine pack. When imported, GullyFit automatically shows 3D models and spoken cues in the client’s own Indian language.</p>
            ${
              templates.length
                ? `<div class="actions">
                    <select id="chPackPick">${templates.map((t) => `<option value="${esc(t.id)}">${esc(t.title)}</option>`).join('')}</select>
                    <button type="button" class="ghost" id="chPackExport">Export pack JSON</button>
                  </div>`
                : '<small>Save any workout as a routine first to export it as a Coach Pack.</small>'
            }
            ${exportedPack ? `<textarea class="chPackArea" readonly id="chPackOut">${esc(exportedPack)}</textarea>` : ''}
            <label style="font-size:13px;font-weight:650;">Import a Coach Pack JSON
              <textarea class="chPackArea" id="chPackIn" placeholder='Paste GullyFit-CoachPack-1 JSON here…'></textarea>
            </label>
            <button type="button" class="primary" id="chPackImport">Import as reviewable routine</button>
          </section>
        </div>

        <div class="chGrid">
          <!-- 3. Client-Controlled Care / Coach Pass & Small Circle -->
          <section class="chCard">
            <span class="gfTickHead" style="--tick-color:var(--domain-recovery)">Consent-First Sharing</span>
            <h2>Share a Coach Pass or Small Circle invite</h2>
            <form id="chShareForm" class="chWrap" style="gap:10px;">
              <input type="text" id="chLabel" maxlength="40" required placeholder="Name (e.g. Coach Arjun, Priya, Rahul)" />
              <select id="chRole">
                <option value="coach">Coach / Physio / Family Caregiver (can propose drafts)</option>
                <option value="circle">Small Circle (2 to 5 close people · rhythm &amp; cheers only)</option>
              </select>
              <div class="chChecks">
                <label><input type="checkbox" id="chPermW" checked> Share latest workout title, date and recent session count</label>
                <label><input type="checkbox" id="chPermH" checked> Share latest habits and readiness</label>
                <label><input type="checkbox" id="chPermN"> Share Nutrition / Protein totals (Coach only)</label>
                <label><input type="checkbox" id="chPermM"> Share latest body measurements with coach only</label>
              </div>
              <button type="submit" class="primary">Generate 1-time invite code</button>
            </form>
            ${generatedCode ? `<div class="chCodeBox">${esc(generatedCode)}</div><small>Share this 8-character code once. You can revoke access in 1 tap below.</small>` : ''}
            ${
              hubData.my_shares.length
                ? hubData.my_shares
                    .map(
                      (s) => `<div class="chRow">
                        <div><b>${esc(s.label)} · ${esc(s.role)}</b><small>${s.connected ? 'Connected' : 'Waiting for invite code'}</small></div>
                        <button type="button" class="link" data-ch-rev="${esc(s.id)}">Revoke</button>
                      </div>`,
                    )
                    .join('')
                : ''
            }
          </section>

          <!-- 4. Coach Roster, Pending Proposals & Cheers -->
          <section class="chCard">
            <span class="gfTickHead" style="--tick-color:var(--domain-fuel)">Connected People &amp; Proposals</span>
            <h2>Coach Roster &amp; Small Circle</h2>
            <div class="actions">
              <input type="text" id="chJoinCode" maxlength="16" placeholder="Enter 8-char invite code" style="flex:1;min-height:40px;padding:0 12px;border-radius:8px;border:1px solid var(--hairline-strong);background:var(--surface-2);" />
              <button type="button" class="primary" id="chJoinBtn">Connect</button>
            </div>
            ${
              hubData.proposals.length
                ? `<div><h3>Pending coach drafts</h3>${hubData.proposals
                    .map(
                      (p) => `<div class="chRow">
                        <div><b>${esc(p.pack.title)}</b><small>Proposed by ${esc(p.pack.coach_name)} · ${p.pack.exercises.length} exercises</small></div>
                        <button type="button" class="primary" data-ch-acc="${esc(p.id)}">Accept draft</button>
                        <button type="button" class="ghost" data-ch-decline="${esc(p.id)}">Decline</button>
                        <details><summary>Review workout</summary><p>${esc(p.pack.note || '')}</p>${p.pack.exercises.map(e => `<p>${esc(e.id)} · ${e.sets} × ${e.target} ${esc(e.memo || '')}</p>`).join('')}</details>
                      </div>`,
                    )
                    .join('')}</div>`
                : ''
            }
            ${
              hubData.roster.length
                ? hubData.roster
                    .map((r) => {
                      const lw = r.snapshot?.last_workout
                      const ci = r.snapshot?.latest_checkin
                      const sizes = r.snapshot?.measurements
                      const nut = r.snapshot?.latest_nutrition
                      return `<div class="chRow">
                        <div>
                          <b>${esc(r.label)} (${esc(r.role)})</b>
                          <small>${lw ? 'Last: ' + esc(lw.title) : 'No workouts shared yet'}${ci?.readiness ? ' · ' + esc(ci.readiness) : ''}${nut ? ` · ${nut.protein_g}g P` : ''}</small>
                        </div>
                        ${sizes ? `<small>${esc(sizes.day)} · ${Object.entries(sizes.values).map(([k,v]) => esc(k + ' ' + v.amount + ' ' + v.unit)).join(' · ')}</small>` : ''}
                        ${r.role === 'coach' ? `<button type="button" class="ghost" data-ch-send="${esc(r.id)}" ${exportedPack ? '' : 'disabled'}>Propose ${exportedPack ? esc(JSON.parse(exportedPack).title) : '(export a routine above first)'}</button>` : ''}
                        <button type="button" class="ghost" data-ch-cheer="${esc(r.id)}">Cheer</button>
                      </div>`
                    })
                    .join('')
                : '<p>No connected clients or circle members yet. Paste an invite code above to follow a client or family member safely.</p>'
            }
            ${
              hubData.cheers.length
                ? `<div><span class="mono">Recent cheers</span>${hubData.cheers
                    .map((c) => `<div class="chRow"><div><b>${esc(c.message)}</b><small>From ${esc(c.sender_label)}</small></div></div>`)
                    .join('')}</div>`
                : ''
            }
          </section>
        </div>
      </div>`,
    )

    const so = document.getElementById('chSignout')
    const pLang = document.getElementById('chParentLang')
    const pPrev = document.getElementById('chParentPreview')
    const pCopy = document.getElementById('chCopyParent')
    const pWa = document.getElementById('chWaParent')
    if (pLang && pPrev && pCopy) {
      const makeParentUrl = () => `${location.origin}/?simple=1&chair=1&lang=${encodeURIComponent(pLang.value)}`
      pPrev.textContent = makeParentUrl()
      pLang.onchange = () => { pPrev.textContent = makeParentUrl() }
      pCopy.onclick = async () => {
        const u = makeParentUrl()
        try { await navigator.clipboard.writeText(u); tactile.confirm(); notice('Guided setup link copied!') }
        catch { notice('Link ready: ' + u) }
      }
      if (pWa) {
        pWa.onclick = () => {
          const u = makeParentUrl()
          const msg = PARENT_WA_MESSAGES[pLang.value] || PARENT_WA_MESSAGES['en-IN']
          const waUrl = `https://wa.me/?text=${encodeURIComponent(`${msg}\n${u}`)}`
          tactile.confirm()
          window.open(waUrl, '_blank', 'noopener,noreferrer')
        }
      }
    }
    if (so) {
      so.onclick = async () => {
        try {
          // Do not strand an account's queued workouts under a new guest profile.
          if (localStorage.getItem('gf.offline')) await clearOffline({ clearDrafts: true })
          await api('auth/signout', {}, 'POST')
          localStorage.setItem('gf.cleared', String(Date.now()))
          location.replace('/')
        } catch (e) { notice(e.message || 'Sign-out did not finish.') }
      }
    }
    const expBtn = document.getElementById('chPackExport')
    if (expBtn) {
      expBtn.onclick = () => {
        const id = document.getElementById('chPackPick').value
        const tpl = templates.find((t) => t.id === id)
        if (!tpl) return
        exportedPack = JSON.stringify(
          {
            format: 'GullyFit-CoachPack-1',
            coach_name: authInfo.account?.name || 'GullyFit Coach',
            title: tpl.title,
            rest: tpl.rest || 75,
            note: tpl.note || '',
            exercises: tpl.exercises.map((e) => ({
              id: e.id,
              sets: e.sets,
              target: e.target,
              memo: e.memo || '',
            })),
          },
          null,
          2,
        )
        tactile.tick()
        render()
      }
    }
    document.getElementById('chPackImport').onclick = async () => {
      const raw = document.getElementById('chPackIn').value.trim()
      if (!raw) return
      try {
        const pack = JSON.parse(raw)
        const res = await api('coach/import-pack', pack, 'POST')
        tactile.confirm()
        await reload()
        notice(`Imported "${res.title}" into My routines (${res.exercises} exercises)`)
      } catch (e) {
        notice(e.message || 'Check Coach Pack JSON format.')
      }
    }
    document.getElementById('chShareForm').onsubmit = async (e) => {
      e.preventDefault()
      try {
        const res = await api(
          'coach/share',
          {
            label: document.getElementById('chLabel').value.trim(),
            role: document.getElementById('chRole').value,
            share_workouts: document.getElementById('chPermW').checked,
            share_habits: document.getElementById('chPermH').checked,
            share_nutrition: document.getElementById('chPermN').checked,
            share_measurements: document.getElementById('chPermM').checked,
          },
          'POST',
        )
        generatedCode = res.code
        tactile.confirm()
        await loadAll()
        notice('Invite code generated')
      } catch (err) {
        notice(err.message || 'Could not create invite.')
      }
    }
    document.getElementById('chJoinBtn').onclick = async () => {
      const code = document.getElementById('chJoinCode').value.trim()
      if (!code) return
      try {
        await api('coach/connect', { code }, 'POST')
        tactile.confirm()
        await loadAll()
        notice('Connected!')
      } catch (e) {
        notice(e.message || 'Could not connect code.')
      }
    }
    for (const btn of document.querySelectorAll('[data-ch-rev]')) {
      btn.onclick = async () => {
        await api('coach/share/' + btn.dataset.chRev, undefined, 'DELETE')
        tactile.tick()
        await loadAll()
        notice('Access revoked')
      }
    }
    for (const btn of document.querySelectorAll('[data-ch-send], [data-ch-decline]')) {
      btn.onclick = async () => {
        const link = btn.dataset.chSend
        const recipient = hubData.roster.find(r => r.id === link)
        if (link && (!recipient || !exportedPack || !confirm('Send ' + JSON.parse(exportedPack).title + ' including your name, notes and exercise cues to ' + recipient.label + '?'))) return
        btn.disabled = true
        try {
          if (link) await api('coach/propose', { link_id: link, pack: JSON.parse(exportedPack) }, 'POST')
          else await api('coach/proposals/' + btn.dataset.chDecline + '/decline', {}, 'POST')
          exportedPack = ''
          await loadAll()
          notice(link ? 'Sent for review' : 'Draft declined')
        } catch (e) {
          btn.disabled = false
          notice(e.message || 'Could not update the draft.')
        }
      }
    }
    for (const btn of document.querySelectorAll('[data-ch-acc]')) {
      btn.onclick = async () => {
        const res = await api('coach/proposals/' + btn.dataset.chAcc + '/accept', {}, 'POST')
        tactile.confirm()
        await reload()
        await loadAll()
        notice(`Added "${res.title}" to My routines`)
      }
    }
    for (const btn of document.querySelectorAll('[data-ch-cheer]')) {
      btn.onclick = async () => {
        await api('coach/cheer', { link_id: btn.dataset.chCheer, message: 'Steady rhythm today!' }, 'POST')
        tactile.confirm()
        notice('Warm cheer sent')
      }
    }
  }

  await loadAll()
}
