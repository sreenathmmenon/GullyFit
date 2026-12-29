/* GullyFit 6-Stop Interactive Guided Tour
   Zero-clutter floating showcase triggered strictly on click via the Guided tour pill. */

const STOPS = [
  {
    step: '1 / 6',
    title: 'Today Command Stage & Real Athlete Lineup',
    body: 'Asymmetric 2-column training command in Silk Gallery Daylight and Evening Slate Dark, with 5 real-athlete session cards, Kinetic Pulse 4-arc dial, and 1-tap theme toggle.',
    actionLabel: 'Toggle Dark / Light',
    action: 'theme',
  },
  {
    step: '2 / 6',
    title: '12-Move Real-Person Pose Studio + Photo Calibration',
    body: '100% real filmed athlete HD videos across 12 movements (zero stick figures), AR joint-angle HUD, half-rep detection, and local on-device 1-photo body-proportion calibration.',
    actionLabel: 'Open Pose Studio',
    action: 'pose',
  },
  {
    step: '3 / 6',
    title: 'Live Sarvam Voice Coach (11 Languages + 3 Styles)',
    body: 'Two-way barge-in voice coaching powered by Saaras v4, Sarvam 105B, and Bulbul v3 with Calm Mentor, Strict Spotter, and Energetic Coach styles plus spoken set edits.',
    actionLabel: 'Open Live Coach',
    action: 'coach',
  },
  {
    step: '4 / 6',
    title: '274-Dish Indian Fuel & Natural-Language Meal Parser',
    body: 'Log Indian meals naturally ("2 idli, 1 bowl sambar, 2 boiled eggs") across 274 regional staples with automatic protein targets and daily Fuel ring sync.',
    actionLabel: 'Open Indian Fuel',
    action: 'fuel',
  },
  {
    step: '5 / 6',
    title: 'Watch HUD, Wearables Sync & Coach Check-In Calls',
    body: 'Cross-platform Apple Health Shortcuts, Android Health Connect webhook, BLE heart-rate monitor, and weekly/bi-weekly accountability coach check-in calls.',
    actionLabel: 'Open Wearables & Calls',
    action: 'progress',
  },
  {
    step: '6 / 6',
    title: '66-Day Habit Horizon & 30-Day Live Proof Preview',
    body: 'Anti-guilt 3-phase habit architecture (Spark, Rhythm, Identity) plus an instant 30-day sample preview with 156 sets and 1080x1920 shareable Proof Cards.',
    actionLabel: 'Try 30-day Demo',
    action: 'demo',
  },
]

let idx = 0

export function openGuidedTour({ onRunAction }) {
  idx = 0
  let box = document.getElementById('gfTourBox')
  if (!box) {
    box = document.createElement('aside')
    box.id = 'gfTourBox'
    box.className = 'gfTourBox'
    box.setAttribute('aria-label', 'Guided product tour')
    document.body.appendChild(box)
  }

  function draw() {
    const s = STOPS[idx]
    box.innerHTML = `
      <div class="gfTourTop">
        <span class="gfTourStep">INTERACTIVE TOUR · ${s.step}</span>
        <button type="button" class="gfTourClose" id="gfTourClose" aria-label="Close tour">×</button>
      </div>
      <h3>${s.title}</h3>
      <p>${s.body}</p>
      <div class="gfTourFoot">
        <button type="button" class="ghost gfTourTry" id="gfTourTry">${s.actionLabel}</button>
        <div class="gfTourNav">
          ${idx > 0 ? '<button type="button" class="ghost" id="gfTourPrev">Back</button>' : ''}
          <button type="button" class="primary" id="gfTourNext">${idx === STOPS.length - 1 ? 'Done' : 'Next'}</button>
        </div>
      </div>`
    box.querySelector('#gfTourClose').onclick = () => box.remove()
    box.querySelector('#gfTourTry').onclick = () => onRunAction?.(s.action)
    const prev = box.querySelector('#gfTourPrev')
    if (prev) prev.onclick = () => { idx = Math.max(0, idx - 1); draw() }
    box.querySelector('#gfTourNext').onclick = () => {
      if (idx >= STOPS.length - 1) box.remove()
      else { idx += 1; draw() }
    }
  }
  draw()
}
