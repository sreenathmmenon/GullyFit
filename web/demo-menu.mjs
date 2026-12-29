/* Top-Right Demo User Switcher Menu (Zero Interference with Personal / Google Sessions).
   Allows judges and demo viewers to switch cleanly between 4 pre-seeded realistic
   SQLite accounts (Arjun, Meera, Rohan, Priya), reset demo state, or exit back to
   their own untouched private session in 1 tap. */

import * as tactile from './tactile.mjs'

let cachedDemo = { active: null, accounts: [] }

export function getDemoInfo() {
  return cachedDemo
}

export async function refreshDemoAccounts() {
  try {
    const r = await fetch('/api/demo-users')
    if (r.ok) cachedDemo = await r.json()
  } catch {}
  return cachedDemo
}

export function demoMenuButtonHTML(demo = cachedDemo, simple = false, esc = (s) => String(s ?? '')) {
  if (simple) return ''
  const active = demo?.active ? (demo.accounts || []).find((a) => a.id === demo.active) : null
  const label = active ? `Demo: ${active.name}` : 'Demo users'
  return `<div class="demoWrap" id="demoWrap">
    <button type="button" class="demoPill ${active ? 'on' : ''}" id="demoMenuBtn" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(label)}" title="Switch pre-seeded demo test accounts">
      <span class="demoDot" aria-hidden="true"></span>
      <svg class="demoMobIcon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
      <span class="demoLabel">${esc(label)}</span>
      <svg class="demoCaret" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
    </button>
    <div class="demoPopover" id="demoPopover" role="menu" hidden></div>
  </div>`
}

export function bindDemoMenu({ esc, notice }) {
  const wrap = document.getElementById('demoWrap')
  const btn = document.getElementById('demoMenuBtn')
  const pop = document.getElementById('demoPopover')
  if (!wrap || !btn || !pop) return

  function closePop() {
    pop.hidden = true
    btn.setAttribute('aria-expanded', 'false')
  }

  function renderPop() {
    const { active, accounts } = cachedDemo
    const list = (accounts || [])
      .map((a) => {
        const isOn = active === a.id
        const init = (a.name || 'D')[0].toUpperCase()
        return `<button type="button" class="demoItem ${isOn ? 'on' : ''}" role="menuitem" data-demo-pick="${esc(a.id)}">
          <span class="demoAv" style="background:${esc(a.accent || '#14533c')}">${esc(init)}</span>
          <span class="demoInfo">
            <span class="demoRowTop"><strong>${esc(a.title)}</strong><span class="demoTag">${esc(a.tag)}</span></span>
            <small>${esc(a.summary)}</small>
          </span>
        </button>`
      })
      .join('')

    pop.innerHTML = `<div class="demoHead">
        <span class="gfTickHead" style="--tick-color:var(--domain-kinetic)">Test &amp; Demo Accounts</span>
        <small>Explore real workouts, 66-day rings, Indian Fuel &amp; wearables. Your own session stays untouched.</small>
      </div>
      <div class="demoList">${list || '<p class="demoEmpty">Loading test profiles...</p>'}</div>
      ${
        active
          ? `<div class="demoFoot">
              <button type="button" class="ghost" id="demoResetBtn">Reset demo data</button>
              <button type="button" class="primary" id="demoExitBtn">Exit to my session</button>
            </div>`
          : ''
      }`

    pop.querySelectorAll('[data-demo-pick]').forEach((el) => {
      el.onclick = async () => {
        const pid = el.dataset.demoPick
        el.disabled = true
        try {
          const r = await fetch('/api/demo-users/switch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Gullyfit': '1' },
            body: JSON.stringify({ profile: pid }),
          })
          if (!r.ok) throw new Error('Could not switch demo account')
          tactile.confirm()
          closePop()
          notice?.(`Switched to demo account: ${pid.charAt(0).toUpperCase() + pid.slice(1)}`)
          setTimeout(() => location.replace('/'), 160)
        } catch {
          el.disabled = false
          notice?.('Could not switch demo account right now.')
        }
      }
    })

    const resetBtn = pop.querySelector('#demoResetBtn')
    if (resetBtn) {
      resetBtn.onclick = async () => {
        resetBtn.disabled = true
        try {
          const r = await fetch('/api/demo-users/reset', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Gullyfit': '1' },
            body: JSON.stringify({ profile: cachedDemo.active }),
          })
          if (!r.ok) throw new Error('Reset failed')
          tactile.confirm()
          closePop()
          notice?.('Demo account reset to fresh showcase data.')
          setTimeout(() => location.replace('/'), 160)
        } catch {
          resetBtn.disabled = false
          notice?.('Could not reset demo account right now.')
        }
      }
    }

    const exitBtn = pop.querySelector('#demoExitBtn')
    if (exitBtn) {
      exitBtn.onclick = async () => {
        exitBtn.disabled = true
        try {
          await fetch('/api/demo-users/exit', { method: 'POST', headers: { 'X-Gullyfit': '1' } })
          tactile.tick()
          closePop()
          notice?.('Returned to your private session.')
          setTimeout(() => location.replace('/'), 160)
        } catch {
          exitBtn.disabled = false
          notice?.('Could not exit demo right now.')
        }
      }
    }
  }

  btn.onclick = async (e) => {
    e.stopPropagation()
    if (!pop.hidden) {
      closePop()
      return
    }
    if (!cachedDemo.accounts?.length) await refreshDemoAccounts()
    renderPop()
    pop.hidden = false
    btn.setAttribute('aria-expanded', 'true')
    tactile.tick()
  }

  if (!window.__gfDemoDocBound) {
    window.__gfDemoDocBound = true
    document.addEventListener('click', (e) => {
      const w = document.getElementById('demoWrap')
      const p = document.getElementById('demoPopover')
      const b = document.getElementById('demoMenuBtn')
      if (w && p && !p.hidden && !w.contains(e.target)) {
        p.hidden = true
        b?.setAttribute('aria-expanded', 'false')
      }
    })
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const p = document.getElementById('demoPopover')
        const b = document.getElementById('demoMenuBtn')
        if (p && !p.hidden) {
          p.hidden = true
          b?.setAttribute('aria-expanded', 'false')
        }
      }
    })
  }
}
