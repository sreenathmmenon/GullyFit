// A stack is written from the centre of the bar toward a single sleeve.
// Count each removal and addition once per side. Never round a planned load.
import { changeBar, discs, rackOf } from './warmup.mjs'
export const totalOnBar = (bar, plates) => bar + 2 * plates.reduce((sum, m) => sum + m, 0)
export function changes(start, end) {
  let i = 0
  while (i < Math.min(start.length, end.length) && start[i] === end[i]) i++
  return {
    keep: start.slice(0, i),
    remove: start.slice(i).reverse(),
    add: end.slice(i),
    each: end.slice(),
    cost: start.length + end.length - 2 * i,
  }
}
function valid(rack, stack) {
  if (!rack || !rackOf(rack.bar, rack.counts) || !Array.isArray(stack)) return false
  const available = rack.counts.slice()
  return stack.every(
    (v, i) => (!i || v <= stack[i - 1]) && discs.includes(v) && --available[discs.indexOf(v)] >= 0,
  )
}
// Integer quarter-kg units on ONE side. Limit both work and memory on large racks.
function options(rack, load, budget) {
  const goal = (load - rack.bar) * 2
  if (goal < 0 || !Number.isInteger(goal)) return []
  const capacity = Array(discs.length + 1).fill(0)
  for (let i = discs.length - 1; i >= 0; i--)
    capacity[i] = capacity[i + 1] + rack.counts[i] * discs[i] * 4
  const sets = [],
    stack = []
  function visit(i, left) {
    if (--budget.visits < 0 || sets.length >= 220) return false
    if (left === 0) {
      sets.push([...stack])
      return true
    }
    if (i >= discs.length || left > capacity[i]) return true
    const step = discs[i] * 4
    const start = stack.length
    for (let n = Math.min(rack.counts[i], Math.floor(left / step)); n >= 0; n--) {
      for (let j = 0; j < n; j++) stack.push(discs[i])
      if (!visit(i + 1, left - n * step)) return false
      stack.length = start
    }
    return true
  }
  return visit(0, goal) ? sets : null
}
function stepwise(rack, targets, start) {
  const rows = []
  let prior = start
  for (const kg of targets) {
    if (totalOnBar(rack.bar, prior) === kg) {
      rows.push({ ...changes(prior, prior), kg })
      continue
    }
    const next = changeBar(rack, kg, prior)
    if (!next?.exact) break
    rows.push({ ...changes(prior, next.each), kg })
    prior = next.each
  }
  return rows
}
export function plateRoute(inventory, targets, start = []) {
  if (
    !valid(inventory, start) ||
    !Array.isArray(targets) ||
    !targets.length ||
    targets.length > 15 ||
    targets.some((kg) => !Number.isFinite(kg) || kg < 0 || kg > 1500)
  )
    return null
  const rack = rackOf(inventory.bar, inventory.counts)
  const budget = { visits: 50000 }
  const cache = new Map()
  let previous = [{ each: start, score: 0, prior: null }],
    complete = true,
    planned = 0
  for (const kg of targets) {
    if (!cache.has(kg)) cache.set(kg, options(rack, kg, budget))
    const variants = cache.get(kg)
    if (!variants) {
      complete = false
      break
    }
    if (!variants.length) break
    // Each candidate can only inherit the inner prefix of the previous stack.
    // Retain the cheapest path to each stack, breaking ties by total plates used.
    const layer = []
    for (const each of variants) {
      let prior,
        score = Infinity
      for (const node of previous) {
        let common = 0
        while (common < each.length && node.each[common] === each[common]) common++
        const cost = node.each.length + each.length - 2 * common
        // 15 layers, each <= 90 plates. A single extra operation outweighs all tie-breaks.
        const value = node.score + cost * 2048 + each.length
        if (value < score) {
          score = value
          prior = node
        }
      }
      layer.push({ each, score, prior })
    }
    previous = layer
    planned++
  }
  const rows = []
  if (complete) {
    let node = previous.reduce((a, b) => (a.score <= b.score ? a : b))
    while (node.prior) {
      rows.unshift({ ...changes(node.prior.each, node.each), kg: targets[--planned] })
      node = node.prior
    }
  } else rows.push(...stepwise(rack, targets, start))
  return {
    rows,
    minimum: complete,
    operations: rows.reduce((n, r) => n + r.cost, 0),
    blocked: targets[rows.length] ?? null,
  }
}

export function pendingLoads(row, entry) {
  if (
    !row ||
    row.logs.length >= row.sets ||
    !Number.isFinite(entry) ||
    entry <= 0 ||
    entry > 1500 ||
    Math.round(entry * 100) / 100 !== entry
  )
    return []
  const loads = [entry]
  for (let i = row.logs.length + 1; i < row.sets; i++) {
    const kg = row.steps?.[i]?.kg
    if (!(kg > 0)) break
    loads.push(kg)
  }
  return loads
}
