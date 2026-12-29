/* Voice-First Indian Food Nutrition, Protein Targets, ICMR-NIN Asian BMI / WHtR,
   and MacroFactor-Style Adaptive TDEE Module (Opt-in Fuel Tab). */

import { iso } from './program.mjs'
import { series } from './measurements.mjs'
import { todayCheckin } from './habit-engine.mjs'
import {
  computeBMI,
  computeWHtR,
  nutritionTargets,
  foodAllowedForDiet,
  proteinSuggestions,
} from './energy-engine.mjs'
import { setFuelEnabled } from './vitality-rings.mjs'
import { readGuards, readHydration, saveHydration } from './comfort.mjs'
import * as tactile from './tactile.mjs'

const OIL_ADD = {
  light: { label: 'Home light (+0)', kcal: 0, fat: 0 },
  normal: { label: 'Normal tadka (+45)', kcal: 45, fat: 5 },
  rich: { label: 'Rich ghee / hotel (+120)', kcal: 120, fat: 13.3 },
}

let catalogCache = null
async function loadFoods() {
  if (catalogCache) return catalogCache
  const res = await fetch('/foods-india.json')
  catalogCache = await res.json()
  return catalogCache
}

function recalcItem(item) {
  const add = item.oil_sensitive ? OIL_ADD[item.oil_level || 'light'] : OIL_ADD.light
  return {
    ...item,
    kcal: Math.round((item.base_kcal * item.qty + add.kcal) * 10) / 10,
    protein_g: Math.round(item.base_protein_g * item.qty * 10) / 10,
    carbs_g: Math.round(item.base_carbs_g * item.qty * 10) / 10,
    fat_g: Math.round((item.base_fat_g * item.qty + add.fat) * 10) / 10,
  }
}

export async function openFuel({ state, page, b, ic, esc, api, notice, lang, home }) {
  const today = iso(Date.now())
  const foods = await loadFoods()
  try {
    const res = await api('nutrition/state')
    state.nutrition_profile = res.profile || null
    state.nutrition_logs = res.logs || []
    state.nutrition_presets = res.presets || []
  } catch {}

  let draft = []
  let review = ''
  let mealSlot = new Date().getHours() < 11 ? 'breakfast' : new Date().getHours() < 16 ? 'lunch' : new Date().getHours() < 19 ? 'snack' : 'dinner'
  let search = ''
  let regionFilter = 'All'

  function latestWaistCm() {
    const pts = series(state.measurements || [], 'waist', 'cm', { end: today, days: 180 })
    return pts.length ? pts[pts.length - 1].value : null
  }

  function render() {
    const prof = {
      sex: 'unspecified',
      goal: 'maintain',
      protein_mode: 'strength',
      diet: 'veg',
      bmi_standard: 'icmr',
      ...(state.nutrition_profile || {}),
    }
    const waistCm = latestWaistCm()
    const targets = nutritionTargets(state, today)
    const age = targets?.age
    const adaptive = targets?.adaptive
    const targetKcal = targets?.kcal
    const targetProtein = targets?.protein_g
    state.nutrition_targets = targets
    const todayLogs = (state.nutrition_logs || []).filter((m) => m.day === today)
    const eatenKcal = Math.round(todayLogs.reduce((s, m) => s + (m.kcal || 0), 0))
    const eatenProtein = Math.round(todayLogs.reduce((s, m) => s + (m.protein_g || 0), 0))
    const proteinGap = targets ? Math.max(0, targetProtein - eatenProtein) : 0

    const curCheckin = todayCheckin(state.checkins || [], today)
    const mindfulMode = curCheckin.life_status === 'festival' || curCheckin.life_status === 'recovering'
    const guards = readGuards()
    const seniorMode = age >= 60 || guards.seniorNutrition
    const glasses = readHydration(today, state.profile)

    const bmi = targets && computeBMI(targets.weightKg, prof.height_cm)
    const whtr = targets && waistCm ? computeWHtR(waistCm, prof.height_cm, prof.sex) : null
    const swaps = targets ? proteinSuggestions(proteinGap, prof.diet, foods) : []

    const filteredFoods = foods
      .filter((f) => {
        if (!foodAllowedForDiet(f, prof.diet)) return false
        if (regionFilter === 'High Protein' && (f.protein_g || 0) < 12) return false
        if (['South', 'North', 'West', 'East'].includes(regionFilter) && f.region !== regionFilter) return false
        if (!search.trim()) return true
        const q = search.trim().toLowerCase()
        return (
          f.name.toLowerCase().includes(q) ||
          (f.aliases || []).some((a) => a.toLowerCase().includes(q)) ||
          f.region.toLowerCase().includes(q)
        )
      })
      .slice(0, 24)

    page(
      'fuel',
      `<div class="flWrap">
        <div class="between">
          <div>
            <span class="gfTickHead" style="--tick-color:var(--domain-fuel)">Indian Nutrition</span>
            <h1>Fuel &amp; body targets</h1>
          </div>
          <button type="button" class="ghost" id="flHide">Hide Fuel tab</button>
        </div>

        ${
          mindfulMode
            ? `<div class="flMindful" role="status"><b>Zero-guilt mindful mode (${esc(curCheckin.life_status)}):</b> Deficit pressure is paused today. Focus on enjoying your day, hydration, and gentle protein when convenient.</div>`
            : ''
        }
        ${
          seniorMode
            ? `<div class="flMindful" role="status"><b>Muscle-preserving gentle nutrition focus:</b> Aggressive calorie deficits are avoided to protect strength and recovery. Prioritize digestible Indian protein (dal, curd, paneer, eggs, fish, milk, sattu), hydration, and a 10-minute walk after meals.</div>`
            : ''
        }

        <section class="cmHydro" aria-label="Hydration and post-meal walk">
          <div>
            <span class="mono">Daily hydration · Water / Chaas / Moru</span>
            <div class="cmHydroGlass">${glasses} / 8 glasses</div>
          </div>
          <div class="actions">
            <button type="button" class="ghost" id="flHydroMinus" aria-label="Remove glass">−1</button>
            <button type="button" class="primary" id="flHydroPlus">+1 glass</button>
            <button type="button" class="ghost" data-do="postMealWalk">10-min post-meal walk</button>
          </div>
        </section>

        <section class="flHero">
          <article class="flTile pro">
            <span class="mono">Protein · ${esc(prof.protein_mode)}</span>
            <strong>${eatenProtein}g${targets ? ' / ' + targetProtein + 'g' : ''}</strong>
            <div class="flProgTrack"><div class="flProgFill" style="width:${targets ? Math.min(100, Math.round((eatenProtein / Math.max(1, targetProtein)) * 100)) : Math.min(100, eatenProtein)}%"></div></div>
            <small>${!targets ? 'Protein logged' : proteinGap > 0 ? proteinGap + 'g remaining today' : 'Protein target reached'}</small>
          </article>
          <article class="flTile">
            <span class="mono">${!targets ? 'Energy logged' : adaptive.ready ? 'Adaptive TDEE' : 'Starting Budget'}</span>
            <strong>${eatenKcal.toLocaleString('en-IN')} kcal${targets ? ' / ' + targetKcal.toLocaleString('en-IN') : ''}</strong>
            <div class="flProgTrack"><div class="flProgFill" style="background:var(--domain-fuel);width:${targets ? Math.min(100, Math.round((eatenKcal / Math.max(1, targetKcal)) * 100)) : Math.min(100, Math.round(eatenKcal / 20))}%"></div></div>
            <small>${!targets ? 'Diary only' : adaptive.ready ? `Estimated TDEE ~${adaptive.tdee} kcal (${adaptive.weeklyDeltaKg >= 0 ? '+' : ''}${adaptive.weeklyDeltaKg} kg/wk)` : `Log ${adaptive.needDays} more days + ${adaptive.needWeights} weigh-ins for Adaptive TDEE`}</small>
          </article>
          <article class="flTile body">
            <span class="mono">${prof.bmi_standard === 'icmr' ? 'ICMR-NIN Asian BMI' : 'WHO Global BMI'}</span>
            <strong>${bmi ? bmi.bmi : 'Off'}</strong>
            <small>${bmi ? esc(prof.bmi_standard === 'icmr' ? bmi.asianCategory : bmi.globalCategory) : 'Enable adult estimates below'}${whtr ? ` · WHtR ${whtr.ratio}` : ''}</small>
          </article>
        </section>

        ${targets ? '' : `<div class="flDiaryNote"><p>Keep a diary without targets. For adult estimates, add a weight from the last 90 days and enter height and birth year in <a href="#flProfForm">preferences</a>.</p><button type="button" class="ghost" data-do="measurements">Record weight</button></div>`}
        <div class="flGrid">
          <div class="flWrap">
            <section class="flCard">
              <span class="gfTickHead" style="--tick-color:var(--domain-voice)">Natural Indian Meal Log</span>
              <h2>Describe or pick your meal</h2>
              ${review ? `<p role="status">${esc(review)}</p>` : ''}
              <div class="flInputRow">
                <select id="flSlot" aria-label="Meal slot">
                  ${['breakfast', 'lunch', 'dinner', 'snack']
                    .map((s) => `<option value="${s}" ${mealSlot === s ? 'selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`)
                    .join('')}
                </select>
                <input type="text" id="flParseInput" placeholder="e.g. 2 phulka, 1 katori toor dal, 100g paneer bhurji" />
                <button type="button" class="primary" id="flParseBtn">Parse meal</button>
              </div>
              <small>Type dish names and portions, then review quantities and oil before saving.</small>

              ${
                draft.length
                  ? `<div id="flDraftBox">
                      ${draft
                        .map(
                          (item, idx) => `<div class="flDraftRow">
                            <div class="flDraftTop">
                              <div><b>${esc(item.name)}</b><small>${item.qty} × ${esc(item.unit)} · ${Math.round(item.kcal)} kcal · ${item.protein_g}g P</small></div>
                              <button type="button" class="link" data-fl-rm="${idx}">Remove</button>
                            </div>
                            <div class="flChips">
                              ${[0.5, 1, 1.5, 2]
                                .map(
                                  (q) =>
                                    `<button type="button" class="flChip ${Math.abs(item.qty - q) < 0.01 ? 'on' : ''}" data-fl-qty="${idx}:${q}">${q}×</button>`,
                                )
                                .join('')}
                              ${
                                item.oil_sensitive
                                  ? Object.entries(OIL_ADD)
                                      .map(
                                        ([k, meta]) =>
                                          `<button type="button" class="flChip ${item.oil_level === k ? 'on' : ''}" data-fl-oil="${idx}:${k}">${meta.label}</button>`,
                                      )
                                      .join('')
                                  : ''
                              }
                            </div>
                          </div>`,
                        )
                        .join('')}
                      <div class="actions" style="margin-top:10px;">
                        <button type="button" class="primary" id="flCommitMeal">Confirm ${esc(mealSlot)} · ${Math.round(draft.reduce((s, i) => s + i.kcal, 0))} kcal · ${Math.round(draft.reduce((s, i) => s + i.protein_g, 0))}g P</button>
                        <button type="button" class="ghost" id="flSavePreset">Save as 1-tap meal</button>
                      </div>
                    </div>`
                  : ''
              }
            </section>

            <section class="flCard">
              <div class="between">
                <h3>Today’s confirmed meals</h3>
                <span class="mono">${todayLogs.length} ${todayLogs.length === 1 ? 'entry' : 'entries'}</span>
              </div>
              ${
                todayLogs.length
                  ? todayLogs
                      .map(
                        (m) => `<div class="flMealRow">
                          <div>
                            <b>${esc(m.meal[0].toUpperCase() + m.meal.slice(1))} · ${Math.round(m.kcal)} kcal · ${Math.round(m.protein_g)}g P</b>
                            <small>${esc(m.items.map((i) => `${i.qty}× ${i.name}`).join(', '))}</small>
                          </div>
                          <button type="button" class="link" data-fl-del="${esc(m.id)}">Delete</button>
                        </div>`,
                      )
                      .join('')
                  : '<p>No meals logged yet today. Parse a meal above or tap any dish from the Indian catalog.</p>'
              }
            </section>

            <section class="flCard">
              <div class="between">
                <h3>Indian food catalog (${foods.length} staples)</h3>
                <span class="mono">Diet: ${esc(prof.diet)}</span>
              </div>
              <div class="flChips" id="flRegChips" role="group" aria-label="Filter Indian dishes">
                ${['All', 'High Protein', 'South', 'North', 'West', 'East']
                  .map(
                    (rf) =>
                      `<button type="button" class="flChip ${regionFilter === rf ? 'on' : ''}" data-fl-reg="${rf}">${rf === 'High Protein' ? 'High protein (12g+)' : rf}</button>`,
                  )
                  .join('')}
              </div>
              <input type="text" id="flCatalogSearch" value="${esc(search)}" placeholder="Search idli, puttu, phulka, dal, paneer, sattu, fish, soya, thali…" />
              <div class="flCatalogList">
                ${filteredFoods
                  .map(
                    (f) => `<button type="button" class="flCatalogRow" data-fl-add="${esc(f.id)}">
                      <div><b>${esc(f.name)}</b><small>${esc(f.unit)} · ${esc(f.region)}</small></div>
                      <span class="mono">${f.kcal} kcal · ${f.protein_g}g P</span>
                    </button>`,
                  )
                  .join('')}
              </div>
            </section>
          </div>

          <aside class="flWrap">
            ${
              (state.nutrition_presets || []).length
                ? `<section class="flCard">
                    <span class="gfTickHead" style="--tick-color:var(--domain-kinetic)">1-Tap Saved Tiffins</span>
                    ${state.nutrition_presets
                      .map(
                        (pr) => `<div class="flSwap">
                          <div><b>${esc(pr.title)}</b><small>${Math.round(pr.items.reduce((s, i) => s + i.kcal, 0))} kcal · ${Math.round(pr.items.reduce((s, i) => s + i.protein_g, 0))}g P</small></div>
                          <button type="button" class="ghost" data-fl-preset="${esc(pr.id)}">+ Log</button>
                        </div>`,
                      )
                      .join('')}
                  </section>`
                : ''
            }

            ${
              swaps.length
                ? `<section class="flCard">
                    <span class="gfTickHead" style="--tick-color:var(--domain-kinetic)">Close your ${proteinGap}g protein gap</span>
                    <small>Real Indian whole-food options matching your ${esc(prof.diet)} preference:</small>
                    ${swaps
                      .map(
                        (s) => `<div class="flSwap">
                          <div><b>${esc(s.name)}</b><small>${esc(s.unit)} · ${s.kcal} kcal</small></div>
                          <button type="button" class="ghost" data-fl-add="${esc(s.id)}">+${s.protein_g}g P</button>
                        </div>`,
                      )
                      .join('')}
                  </section>`
                : ''
            }

            <section class="flCard">
              <span class="gfTickHead" style="--tick-color:var(--domain-recovery)">Body Targets</span>
              <h3>Body targets &amp; BMI</h3>
              <form id="flProfForm" class="flProfileForm">
                <label><input type="checkbox" id="fpTargets" ${prof.targets_enabled ? 'checked' : ''}> I’m 20 or older and want estimated adult targets and BMI</label>
                <label>Height (cm)<input type="number" id="fpHeight" min="90" max="250" step="0.5" value="${prof.height_cm ?? ''}"></label>
                <label>Birth year<input type="number" id="fpYear" min="1920" max="2020" value="${prof.birth_year ?? ''}"></label>
                <label>Goal<select id="fpGoal">
                  <option value="lose" ${prof.goal === 'lose' ? 'selected' : ''}>Lose fat gently</option>
                  <option value="maintain" ${prof.goal === 'maintain' ? 'selected' : ''}>Maintain / recomp</option>
                  <option value="gain" ${prof.goal === 'gain' ? 'selected' : ''}>Build muscle slowly</option>
                </select></label>
                <label>Protein mode<select id="fpProt">
                  <option value="icmr" ${prof.protein_mode === 'icmr' ? 'selected' : ''}>ICMR baseline (0.9 g/kg)</option>
                  <option value="active" ${prof.protein_mode === 'active' ? 'selected' : ''}>Active (1.35 g/kg)</option>
                  <option value="strength" ${prof.protein_mode === 'strength' ? 'selected' : ''}>Strength (1.65 g/kg)</option>
                </select></label>
                <label>Indian diet filter<select id="fpDiet">
                  <option value="veg" ${prof.diet === 'veg' ? 'selected' : ''}>Vegetarian</option>
                  <option value="egg" ${prof.diet === 'egg' ? 'selected' : ''}>Eggetarian</option>
                  <option value="nonveg" ${prof.diet === 'nonveg' ? 'selected' : ''}>Non-Veg</option>
                  <option value="vegan" ${prof.diet === 'vegan' ? 'selected' : ''}>Vegan</option>
                  <option value="jain" ${prof.diet === 'jain' ? 'selected' : ''}>Jain-friendly</option>
                </select></label>
                <label>BMI reference<select id="fpBmi">
                  <option value="icmr" ${prof.bmi_standard === 'icmr' ? 'selected' : ''}>Asian Indian (ICMR-NIN 2024)</option>
                  <option value="who" ${prof.bmi_standard === 'who' ? 'selected' : ''}>Global (WHO)</option>
                </select></label>
                <button type="submit" class="primary" style="grid-column:1 / -1;">Save targets</button>
              </form>
              <small>${whtr ? esc(whtr.status + ' · ' + whtr.waistNote) : 'Waist-to-height ratio requires a recent waist measurement and adult estimates enabled.'}</small>
            </section>
          </aside>
        </div>
      </div>`,
    )

    document.getElementById('flHide').onclick = () => {
      setFuelEnabled(false)
      tactile.tick()
      home()
      notice('Fuel tab hidden. Re-enable anytime from Today.')
    }
    document.getElementById('flHydroPlus').onclick = () => {
      saveHydration(readHydration(today, state.profile) + 1, today, state.profile)
      tactile.confirm()
      render()
    }
    document.getElementById('flHydroMinus').onclick = () => {
      saveHydration(Math.max(0, readHydration(today, state.profile) - 1), today, state.profile)
      tactile.tick()
      render()
    }
    document.getElementById('flSlot').onchange = (e) => {
      mealSlot = e.target.value
    }
    document.getElementById('flParseBtn').onclick = async () => {
      const text = document.getElementById('flParseInput').value.trim()
      if (!text) return
      try {
        const res = await api('nutrition/parse', { text, lang }, 'POST')
        if (!res.items?.length) {
          notice('No catalog items matched. Try simpler names like "2 phulka, 1 katori dal, 100g paneer".')
          return
        }
        review = 'Check against “' + text + '”. ' + (res.unmatched?.length ? 'Not added: ' + res.unmatched.join(', ') : 'Verify each portion before saving.')
        draft = [...draft, ...res.items]
        tactile.tick()
        render()
      } catch (e) {
        notice(e.message || 'Could not parse meal.')
      }
    }
    document.getElementById('flCatalogSearch').oninput = (e) => {
      search = e.target.value
      render()
      const inp = document.getElementById('flCatalogSearch')
      inp?.focus()
      inp?.setSelectionRange(search.length, search.length)
    }
    const regChips = document.getElementById('flRegChips')
    if (regChips) {
      regChips.onclick = (e) => {
        const chip = e.target.closest('[data-fl-reg]')
        if (!chip) return
        regionFilter = chip.dataset.flReg
        tactile.tick()
        render()
      }
    }

    for (const btn of document.querySelectorAll('[data-fl-add]')) {
      btn.onclick = () => {
        const f = foods.find((x) => x.id === btn.dataset.flAdd)
        if (!f) return
        draft.push(
          recalcItem({
            food_id: f.id,
            name: f.name,
            qty: 1,
            unit: f.unit,
            oil_level: 'light',
            oil_sensitive: Boolean(f.oil_sensitive),
            base_kcal: f.kcal,
            base_protein_g: f.protein_g,
            base_carbs_g: f.carbs_g,
            base_fat_g: f.fat_g,
          }),
        )
        tactile.tick()
        render()
      }
    }
    for (const btn of document.querySelectorAll('[data-fl-rm]')) {
      btn.onclick = () => {
        draft.splice(Number(btn.dataset.flRm), 1)
        tactile.tick()
        render()
      }
    }
    for (const btn of document.querySelectorAll('[data-fl-qty]')) {
      btn.onclick = () => {
        const [i, q] = btn.dataset.flQty.split(':')
        draft[Number(i)] = recalcItem({ ...draft[Number(i)], qty: Number(q) })
        tactile.tick()
        render()
      }
    }
    for (const btn of document.querySelectorAll('[data-fl-oil]')) {
      btn.onclick = () => {
        const [i, oil] = btn.dataset.flOil.split(':')
        draft[Number(i)] = recalcItem({ ...draft[Number(i)], oil_level: oil })
        tactile.tick()
        render()
      }
    }
    const commitBtn = document.getElementById('flCommitMeal')
    if (commitBtn) {
      commitBtn.onclick = async () => {
        commitBtn.disabled = true
        try {
          const saved = await api(
            'nutrition/meals',
            {
              day: today,
              meal: mealSlot,
              source: 'manual',
              items: draft.map((i) => ({
                food_id: i.food_id,
                name: i.name,
                qty: i.qty,
                unit: i.unit,
                oil_level: i.oil_level || 'light',
                kcal: i.kcal,
                protein_g: i.protein_g,
                carbs_g: i.carbs_g,
                fat_g: i.fat_g,
              })),
            },
            'POST',
          )
          state.nutrition_logs = [saved, ...(state.nutrition_logs || [])]
          draft = []
          review = ''
          tactile.confirm()
          render()
          notice('Meal saved to today’s Fuel log')
        } catch (e) {
          notice(e.message || 'Could not save meal.')
          commitBtn.disabled = false
        }
      }
    }
    const presetBtn = document.getElementById('flSavePreset')
    if (presetBtn) {
      presetBtn.onclick = async () => {
        const title = prompt('Name this 1-tap saved meal (e.g. Weekday Breakfast):')
        if (!title?.trim()) return
        try {
          const saved = await api(
            'nutrition/presets',
            {
              title: title.trim().slice(0, 60),
              meal: mealSlot,
              items: draft.map((i) => ({
                food_id: i.food_id,
                name: i.name,
                qty: i.qty,
                unit: i.unit,
                oil_level: i.oil_level || 'light',
                kcal: i.kcal,
                protein_g: i.protein_g,
                carbs_g: i.carbs_g,
                fat_g: i.fat_g,
              })),
            },
            'POST',
          )
          state.nutrition_presets = [saved, ...(state.nutrition_presets || [])]
          tactile.confirm()
          render()
          notice('Saved 1-tap meal preset')
        } catch (e) {
          notice(e.message || 'Could not save preset.')
        }
      }
    }
    for (const btn of document.querySelectorAll('[data-fl-preset]')) {
      btn.onclick = async () => {
        const pr = (state.nutrition_presets || []).find((x) => x.id === btn.dataset.flPreset)
        if (!pr) return
        try {
          const saved = await api(
            'nutrition/meals',
            { day: today, meal: pr.meal, source: 'preset', items: pr.items },
            'POST',
          )
          state.nutrition_logs = [saved, ...(state.nutrition_logs || [])]
          tactile.confirm()
          render()
          notice(`Logged ${pr.title}`)
        } catch (e) {
          notice(e.message || 'Could not log preset.')
        }
      }
    }
    for (const btn of document.querySelectorAll('[data-fl-del]')) {
      btn.onclick = async () => {
        const id = btn.dataset.flDel
        try {
          await api('nutrition/meals/' + id, undefined, 'DELETE')
          state.nutrition_logs = (state.nutrition_logs || []).filter((x) => x.id !== id)
          tactile.tick()
          render()
        } catch (e) {
          notice(e.message || 'Could not delete entry.')
        }
      }
    }
    document.getElementById('flProfForm').onsubmit = async (e) => {
      e.preventDefault()
      const payload = {
        targets_enabled: document.getElementById('fpTargets').checked,
        height_cm: Number(document.getElementById('fpHeight').value) || null,
        birth_year: Number(document.getElementById('fpYear').value) || null,
        target_kcal: prof.target_kcal ?? null,
        target_protein_g: prof.target_protein_g ?? null,
        sex: prof.sex || 'unspecified',
        goal: document.getElementById('fpGoal').value,
        protein_mode: document.getElementById('fpProt').value,
        diet: document.getElementById('fpDiet').value,
        bmi_standard: document.getElementById('fpBmi').value,
      }
      try {
        state.nutrition_profile = await api('nutrition/profile', payload, 'PUT')
        tactile.confirm()
        render()
        notice('Nutrition preferences saved')
      } catch (err) {
        notice(err.message || 'Could not update targets.')
      }
    }
  }

  render()
}
