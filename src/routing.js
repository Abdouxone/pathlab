import { edgeSchedule, executeGraph } from './algorithms.js';
import { formatDistance } from './simulationEvents.js';

// Simple 5-station beginner network (V = 5, E = 6):
// Home -> Top -> Bridge -> Website (4 + 1 + 2 = 7) beats
// Home -> Bottom -> Bridge -> Website (2 + 6 + 2 = 10) and
// Home -> Bottom -> Website (2 + 9 = 11).
export const ROUTERS = [
  {
    index: 0,
    id: 'Home',
    shortId: 'H',
    name: 'Home Station',
    shortName: 'Start here',
    tier: 'edge',
    analogy: 'Your starting station next to your computer',
    role: 'Your message starts here with cost 0.',
    position: [-4.4, 0, 0.2],
  },
  {
    index: 1,
    id: 'Top',
    shortId: 'A',
    name: 'Top Station',
    shortName: 'Upper road',
    tier: 'isp',
    analogy: 'A fast hill road that costs 4 to reach',
    role: 'Costs more at first (4), but has a tiny shortcut (1) to the Bridge!',
    position: [-1.45, 0.35, -1.85],
  },
  {
    index: 2,
    id: 'Bottom',
    shortId: 'B',
    name: 'Bottom Station',
    shortName: 'Lower road',
    tier: 'regional',
    analogy: 'An easy road that looks cheapest at first (cost 2)',
    role: 'Cheap to reach from Home (2), but its roads onward are expensive (6 and 9).',
    position: [-1.45, 0.0, 2.05],
  },
  {
    index: 3,
    id: 'Bridge',
    shortId: 'C',
    name: 'Bridge Station',
    shortName: 'Middle hub',
    tier: 'backbone',
    analogy: 'The central station right before the website',
    role: 'Both Top and Bottom roads meet here before heading to the Website.',
    position: [1.55, 0.22, 0.15],
  },
  {
    index: 4,
    id: 'Website',
    shortId: 'W',
    name: 'Website',
    shortName: 'Goal',
    tier: 'server',
    analogy: 'The website you want your message to reach',
    role: 'Our destination! We want to reach here for the lowest total cost.',
    position: [4.45, 0, 0.15],
  },
];

export const DEFAULT_LINKS = [
  { id: 'home-bottom', u: 0, v: 2, w: 2, label: 'Home → Bottom' },
  { id: 'bottom-website', u: 2, v: 4, w: 9, label: 'Bottom → Website' },
  { id: 'bottom-bridge', u: 2, v: 3, w: 6, label: 'Bottom → Bridge' },
  { id: 'bridge-website', u: 3, v: 4, w: 2, label: 'Bridge → Website' },
  { id: 'home-top', u: 0, v: 1, w: 4, label: 'Home → Top' },
  { id: 'top-bridge', u: 1, v: 3, w: 1, label: 'Top → Bridge' },
];

// Default vertex order chosen so beginners watch the full story unfold step-by-step:
// Pass 1 discovers Bottom (2) -> Bridge (8) -> Website (10), then Top (4) -> Bridge improves 8 -> 5!
// Pass 2 carries Bridge's new cost 5 to Website, improving 10 -> 7!
export const DEFAULT_ROUTING_ORDER = [0, 2, 3, 4, 1];

export const ROUTING_PRESETS = [
  {
    id: 'full-network',
    label: 'All roads open',
    short: '5 stations · 6 roads · best cost 7',
    disabledIds: [],
  },
  {
    id: 'shortcut-closed',
    label: 'Close Top → Bridge',
    short: 'Shortcut closed · best road becomes 10',
    disabledIds: ['top-bridge'],
  },
  {
    id: 'bridge-closed',
    label: 'Close Bridge → Website',
    short: 'Only Bottom → Website open · cost 11',
    disabledIds: ['bridge-website'],
  },
  {
    id: 'website-cut',
    label: 'Website unreachable',
    short: 'Both final roads closed · no way through',
    disabledIds: ['bridge-website', 'bottom-website'],
  },
];

// 8 simple phases — each phase has its own kid-friendly definition & 3D demonstration!
export const ROUTING_PHASES = [
  {
    id: 'start-goal',
    number: 1,
    label: 'Start & Goal',
    title: 'We want to get from here to there.',
    definition:
      'Your computer on the left wants to send a message to the Website on the right. It travels through little stations called routers.',
    takeaway: 'Every station is a stop along the journey. Start at Home, reach the Website.',
    mode: 'intro',
  },
  {
    id: 'many-roads',
    number: 2,
    label: 'Many Roads',
    title: 'There are several possible roads.',
    definition:
      'Lines between stations are like roads. The little number on each road tells you how much it costs to travel on it.',
    takeaway: 'Smaller cost means a faster, easier road. Which path adds up to the smallest total?',
    mode: 'sample-flow',
  },
  {
    id: 'remember',
    number: 3,
    label: 'Remember Best',
    title: 'Remember the cheapest cost we know.',
    definition:
      'We start at Home with cost 0 because we are already there! Every other station starts at ? because we have not found a road to it yet.',
    takeaway: 'Step 0 sets Home = 0 and all other stations to ? (unknown).',
    mode: 'init',
  },
  {
    id: 'try-road',
    number: 4,
    label: 'Try a Road',
    title: 'What if we try another road?',
    definition:
      'The computer picks one road (glowing blue), sends a glowing message across it, and adds that road’s number to our starting station’s cost.',
    takeaway: 'Blue = road currently being checked. Particles show conceptual message flow.',
    mode: 'first-check',
  },
  {
    id: 'compare',
    number: 5,
    label: 'Is It Cheaper?',
    title: 'Compare the new total with the old one.',
    definition:
      'If the new total is smaller than what we remembered before, we found a better road! If not, we keep our old answer.',
    takeaway: 'Green = cheaper road found! Grey = old cost was already better.',
    mode: 'overwrite',
  },
  {
    id: 'relaxation',
    number: 6,
    label: 'Relaxation',
    title: 'Replacing an old cost is called relaxation.',
    definition:
      'When Top → Bridge finds 4 + 1 = 5 (beating 8!), we replace 8 with 5. Then in the next round, Bridge shares that savings with the Website (5 + 2 = 7)!',
    takeaway: 'Checking a road and replacing the old cost with a cheaper one is called relaxation.',
    mode: 'propagate',
  },
  {
    id: 'shuffle',
    number: 7,
    label: 'Shuffle Order',
    title: 'Check the roads in a different order.',
    definition:
      'Press Shuffle to let the computer check the stations in a brand-new random order. The steps can look different, but the best final road stays the exact same!',
    takeaway: 'Different order can change how many rounds it takes — it is not always faster, and the best answer never changes.',
    mode: 'shuffle',
  },
  {
    id: 'best-route',
    number: 8,
    label: 'Best Road!',
    title: 'Now we know the cheapest road.',
    definition:
      'After checking enough rounds with no more improvements, the glowing green path Home → Top → Bridge → Website (total cost 7) is guaranteed to be the best!',
    takeaway: 'Even though Top starts at 4 instead of 2, its 1-cost shortcut wins (4 + 1 + 2 = 7)!',
    mode: 'done',
  },
];

// Keep backwards-compatible alias
export const ROUTING_LESSONS = ROUTING_PHASES;

export function routingModel(links = DEFAULT_LINKS, disabledIds = []) {
  if (!Array.isArray(links)) throw new RangeError('Links must be an array.');
  const disabledSet = new Set(disabledIds);
  const allLinks = links.map(link => {
    if (!Number.isFinite(link.w) || link.w <= 0) {
      throw new RangeError(`Link ${link.id} cost must be a positive finite number.`);
    }
    return { ...link, disabled: disabledSet.has(link.id) };
  });
  const activeEdges = allLinks
    .filter(link => !link.disabled)
    .map(({ id, u, v, w, label }) => ({ id, u, v, w, label }));
  const labels = ROUTERS.map(r => r.id);
  const vCount = ROUTERS.length;
  const eCount = activeEdges.length;

  return {
    routers: ROUTERS,
    labels,
    allLinks,
    edges: activeEdges,
    disabledIds: [...disabledSet],
    vCount,
    eCount,
    veProduct: vCount * eCount,
    maxRelaxations: Math.max(0, vCount - 1) * eCount,
    source: 0,
    destination: vCount - 1,
  };
}

export function runRouting(kind, model, order = DEFAULT_ROUTING_ORDER) {
  return executeGraph(kind, model.labels, model.edges, order, model.source);
}

export function shuffleRouterOrder(previous = DEFAULT_ROUTING_ORDER, rng = Math.random) {
  const n = previous.length;
  if (n < 2) return [...previous];
  const candidate = Array.from({ length: n }, (_, i) => i);
  for (let attempt = 0; attempt < 8; attempt++) {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.min(i, Math.floor(rng() * (i + 1)));
      [candidate[i], candidate[j]] = [candidate[j], candidate[i]];
    }
    if (candidate.some((v, idx) => v !== previous[idx])) {
      return [...candidate];
    }
  }
  [candidate[0], candidate[1]] = [candidate[1], candidate[0]];
  return [...candidate];
}

export function reconstructRoute(parents, targetIndex, edges, sourceIndex = 0) {
  const byId = new Map(edges.map(e => [e.id, e]));
  const edgeIds = [];
  const nodeIndices = [targetIndex];
  const seen = new Set([targetIndex]);
  let current = targetIndex;

  while (current !== sourceIndex) {
    const edgeId = parents[current];
    if (!edgeId || !byId.has(edgeId)) {
      return { reachable: false, nodeIndices: [], edgeIds: [] };
    }
    const edge = byId.get(edgeId);
    if (seen.has(edge.u)) {
      return { reachable: false, nodeIndices: [], edgeIds: [] };
    }
    seen.add(edge.u);
    edgeIds.unshift(edgeId);
    nodeIndices.unshift(edge.u);
    current = edge.u;
  }

  return { reachable: true, nodeIndices, edgeIds };
}

// Enumerate every simple open route from source (Home) to destination (Website) so beginners
// can visually compare why the winning path beats every alternative (greedy traps & hop count!).
export function computeAllRoutes(model) {
  const routes = [];
  const adj = Array.from({ length: model.vCount }, () => []);
  for (const edge of model.edges) {
    adj[edge.u].push(edge);
  }

  const visited = new Set([model.source]);
  const dfs = (u, nodeIndices, edgeIds, weights, totalCost) => {
    if (u === model.destination) {
      routes.push({
        id: edgeIds.join('+'),
        nodeIndices: [...nodeIndices],
        nodeLabels: nodeIndices.map(i => ROUTERS[i].id),
        edgeIds: [...edgeIds],
        weights: [...weights],
        totalCost,
        hops: edgeIds.length,
      });
      return;
    }
    for (const edge of adj[u]) {
      if (visited.has(edge.v)) continue;
      visited.add(edge.v);
      nodeIndices.push(edge.v);
      edgeIds.push(edge.id);
      weights.push(edge.w);
      dfs(edge.v, nodeIndices, edgeIds, weights, totalCost + edge.w);
      weights.pop();
      edgeIds.pop();
      nodeIndices.pop();
      visited.delete(edge.v);
    }
  };

  dfs(model.source, [model.source], [], [], 0);
  routes.sort((a, b) => a.totalCost - b.totalCost || a.hops - b.hops);

  if (routes.length === 0) return [];
  const best = routes[0];
  const minFirstHop = Math.min(...routes.map(r => r.weights[0]));
  const minHops = Math.min(...routes.map(r => r.hops));

  return routes.map(route => {
    const extraCost = route.totalCost - best.totalCost;
    const isBest = Math.abs(extraCost) < 1e-9;
    let reason;
    if (isBest) {
      if (route.weights[0] > minFirstHop && route.hops > minHops) {
        reason = `Starts pricier (${route.weights[0]} vs ${minFirstHop}) and takes ${route.hops} stops, yet its tiny shortcut (${Math.min(...route.weights)}) wins overall!`;
      } else if (route.weights[0] > minFirstHop) {
        reason = `Starts pricier (${route.weights[0]} vs ${minFirstHop}), yet later cheap roads make it the cheapest trip overall!`;
      } else {
        reason = 'Cheapest total cost across all open roads from Home to Website!';
      }
    } else if (route.hops < best.hops) {
      reason = `Fewest stops (only ${route.hops} roads!), yet still +${Math.round(extraCost * 100) / 100} more expensive — fewer hops does not mean cheaper!`;
    } else if (route.weights[0] < best.weights[0]) {
      reason = `Greedy trap! Looks cheapest at step 1 (${route.weights[0]}), but later roads push total cost to ${Math.round(route.totalCost * 100) / 100}.`;
    } else {
      reason = `Costs +${Math.round(extraCost * 100) / 100} more than the winning road.`;
    }
    return {
      ...route,
      isBest,
      extraCost,
      reason,
    };
  });
}

export function buildRoutingSchedule(kind, model, order) {
  if (kind === 'dijkstra') {
    return model.edges.map((edge, idx) => ({
      id: edge.id,
      u: edge.u,
      v: edge.v,
      fromId: ROUTERS[edge.u].id,
      toId: ROUTERS[edge.v].id,
      w: edge.w,
      phase: 'Closest station',
      sweep: 'dijkstra',
      index: idx,
    }));
  }
  return edgeSchedule(kind, model.edges, order).map(([edge, phase], idx) => ({
    id: edge.id,
    u: edge.u,
    v: edge.v,
    fromId: ROUTERS[edge.u].id,
    toId: ROUTERS[edge.v].id,
    w: edge.w,
    phase,
    sweep: phase === 'Forward sweep' ? 'forward' : phase === 'Backward sweep' ? 'backward' : 'fixed',
    index: idx,
  }));
}

export function summarizeRoutingOrder(order, model) {
  const run = runRouting('random', model, order);
  const schedule = buildRoutingSchedule('random', model, order);
  const forwardCount = schedule.filter(item => item.sweep === 'forward').length;
  const backwardCount = schedule.filter(item => item.sweep === 'backward').length;
  const finalDist = run.stats.d;
  const targetCost = finalDist[model.destination];
  const route = reconstructRoute(run.stats.parents, model.destination, model.edges, model.source);

  const firstOptimalStep = run.steps.findIndex(step =>
    step.d.every((val, idx) =>
      Number.isFinite(finalDist[idx]) ? Math.abs(val - finalDist[idx]) < 1e-9 : val === finalDist[idx],
    ),
  );
  const firstOptimalAttempt = firstOptimalStep >= 0 ? run.steps[firstOptimalStep].attempts : null;

  const passUpdates = [];
  for (let p = 1; p <= run.stats.pass; p++) {
    const count = run.steps.filter(s => s.eventType === 'relax' && s.pass === p && s.changed).length;
    passUpdates.push({ pass: p, updates: count });
  }

  return {
    key: order.join('-'),
    order: [...order],
    orderLabel: order.map(idx => ROUTERS[idx].id).join(' → '),
    forwardCount,
    backwardCount,
    passes: run.stats.pass,
    attempts: run.stats.attempts,
    updates: run.stats.updates,
    cycleChecks: run.stats.cycleChecks,
    firstOptimalStep: firstOptimalStep >= 0 ? firstOptimalStep : null,
    firstOptimalAttempt,
    targetCost,
    reachable: route.reachable && Number.isFinite(targetCost),
    routeNodes: route.nodeIndices.map(i => ROUTERS[i].id),
    finalDistances: [...finalDist],
    passUpdates,
    totalSteps: run.steps.length - 1,
    steps: run.steps,
  };
}

export function describeRoutingStep(step, stepIndex, totalSteps, { kind, model, order }) {
  const activePathEdges = (step.parents || []).filter(Boolean);
  const edge = step.edge ? model.edges.find(e => e.id === step.edge) : null;
  const finalRoute = reconstructRoute(step.parents || [], model.destination, model.edges, model.source);
  const fmtSimple = val => (Number.isFinite(val) ? String(Math.round(val * 100) / 100) : '?');

  if (step.eventType === 'init' || stepIndex === 0) {
    return {
      title: 'Ready at Home (cost 0).',
      badge: `Start · Step 0 of ${totalSteps - 1}`,
      sweepTag: kind === 'random' ? `Line-up: ${order.map(i => ROUTERS[i].id).join(' → ')}` : 'Fixed order',
      goalLine: 'Goal: Find the CHEAPEST total road from Home (0) to Website.',
      outcome: 'init',
      simpleLine: 'Home starts at 0. Every other station is ? because we haven’t checked any roads yet.',
      takeaway: 'Press Play or Next Step — watch the computer check one road at a time!',
      what: 'Home starts at 0. Top, Bottom, Bridge, and Website all start at ? (not visited yet).',
      why: 'Reaching where you already stand costs 0. Other stations need a road from Home.',
      changed: `Checking order: ${order.map(i => ROUTERS[i].id).join(' → ')}.`,
      formula: null,
      activePathEdges: [],
      highlightPathEdges: [],
      finalRoute,
    };
  }

  if (step.eventType === 'select') {
    const router = ROUTERS[step.u];
    return {
      title: `Pick ${router.id} (cheapest stop so far).`,
      badge: `Round ${step.pass}`,
      sweepTag: 'Dijkstra greedy pick',
      goalLine: `Goal: Lock in ${router.id} (cost ${fmtSimple(step.fromDist)}) and check its outgoing roads.`,
      outcome: 'select',
      simpleLine: `${router.id} has the smallest cost so far (${fmtSimple(step.fromDist)}). Let’s check roads leaving ${router.id}.`,
      takeaway: 'With positive road costs, this station’s cost is now locked in.',
      what: `Choose ${router.id} at cost ${fmtSimple(step.fromDist)}.`,
      why: 'No unvisited station is cheaper right now.',
      changed: `${router.id} is finalized. Next, check its outgoing roads.`,
      formula: null,
      activePathEdges,
      highlightPathEdges: reconstructRoute(step.parents, step.u, model.edges, model.source).edgeIds,
      finalRoute,
    };
  }

  if ((step.eventType === 'relax' || step.eventType === 'cycle-check') && edge) {
    const from = ROUTERS[edge.u];
    const to = ROUTERS[edge.v];
    const isCycleCheck = step.eventType === 'cycle-check';
    const reachable = Number.isFinite(step.fromDist);
    const sweepTag = isCycleCheck
      ? `Safety check ${step.cycleChecks}/${model.eCount}`
      : step.sweep === 'forward'
        ? `Round ${step.pass} · Forward walk (G⁺)`
        : step.sweep === 'backward'
          ? `Round ${step.pass} · Backward walk (G⁻)`
          : `Round ${step.pass}`;

    const formula = {
      edgeId: edge.id,
      u: edge.u,
      v: edge.v,
      fromId: from.id,
      toId: to.id,
      fromName: from.name,
      toName: to.name,
      fromDist: step.fromDist,
      edgeWeight: step.edgeWeight,
      candidateDist: step.candidateDist,
      prevDist: step.prevDist,
      newDist: step.newDist,
      improved: step.changed,
      reachable,
      isCycleCheck,
      fromLabel: fmtSimple(step.fromDist),
      weightLabel: fmtSimple(step.edgeWeight),
      candidateLabel: fmtSimple(step.candidateDist),
      prevLabel: fmtSimple(step.prevDist),
      newLabel: fmtSimple(step.newDist),
    };

    if (isCycleCheck) {
      return {
        title: `Safety check: ${from.id} → ${to.id} is good.`,
        badge: `Final safety check · ${step.cycleChecks}/${model.eCount}`,
        sweepTag,
        goalLine: `Goal: Double-check ${from.id} → ${to.id} once more to confirm no cheaper shortcut or endless loop exists.`,
        outcome: step.changed ? 'cycle-hit' : 'unchanged',
        simpleLine: step.changed
          ? `Whoa — ${from.id} → ${to.id} still got cheaper! That means an endless loop exists.`
          : `${formula.candidateLabel} does not beat ${to.id}’s cost (${formula.prevLabel}). Our answer is safe!`,
        takeaway: 'Every Bellman–Ford run ends with this quick safety pass to prove the answer is truly optimal.',
        what: `Double-check road ${from.id} → ${to.id} (cost ${formula.weightLabel}).`,
        why: 'Confirm no road can get any cheaper now.',
        changed: step.changed ? 'Still improved — loop warning!' : `${to.id} stays at ${formula.prevLabel}.`,
        formula,
        activePathEdges,
        highlightPathEdges: [],
        finalRoute,
      };
    }

    if (!reachable) {
      return {
        title: `Skip ${from.id} → ${to.id} for now.`,
        badge: `Round ${step.pass}`,
        sweepTag,
        goalLine: `Goal: Try ${from.id} → ${to.id}, but we haven’t reached ${from.id} yet — skip and revisit next round.`,
        outcome: 'unreachable',
        simpleLine: `We haven’t reached ${from.id} yet in this checking order, so we can’t drive this road yet.`,
        takeaway: `${to.id} stays at ${formula.prevLabel} for now. We’ll come back once we reach ${from.id}!`,
        what: `Checked ${from.id} → ${to.id}, but ${from.id} is still ?.`,
        why: 'We have not reached the start of this road yet in the current order.',
        changed: `Nothing changed — ${to.id} stays at ${formula.prevLabel}.`,
        formula,
        activePathEdges,
        highlightPathEdges: [],
        finalRoute,
      };
    }

    if (step.changed) {
      const routeToTarget = reconstructRoute(step.parents, edge.v, model.edges, model.source);
      const replaced = Number.isFinite(step.prevDist);
      return {
        title: replaced
          ? `Shortcut to ${to.id}! (${formula.prevLabel} → ${formula.newLabel})`
          : `First road to ${to.id}! (cost ${formula.newLabel})`,
        badge: `Round ${step.pass} · Green win!`,
        sweepTag,
        goalLine: replaced
          ? `Goal: See if ${from.id} → ${to.id} beats ${to.id}’s old cost (${formula.prevLabel}) — YES! Replace it!`
          : `Goal: Discover our first route to ${to.id} by adding road cost (${formula.weightLabel}).`,
        outcome: 'improved',
        simpleLine: replaced
          ? `${from.id} (${formula.fromLabel}) + road (${formula.weightLabel}) = ${formula.candidateLabel}. That beats ${formula.prevLabel}, so update ${to.id} to ${formula.newLabel}!`
          : `${from.id} (${formula.fromLabel}) + road (${formula.weightLabel}) = ${formula.candidateLabel}. Save ${formula.newLabel} at ${to.id}!`,
        takeaway: replaced
          ? 'Replacing an old cost with a cheaper one is called relaxation!'
          : `Remember ${to.id} = ${formula.newLabel} and keep looking for an even cheaper shortcut.`,
        what: `Sent message along ${from.id} → ${to.id}: ${formula.fromLabel} + ${formula.weightLabel} = ${formula.candidateLabel}.`,
        why: replaced
          ? `${formula.candidateLabel} is smaller than our old answer ${formula.prevLabel}.`
          : `${to.id} was unknown (?), so cost ${formula.candidateLabel} is our first route.`,
        changed: `Updated ${to.id} from ${formula.prevLabel} to ${formula.newLabel}!`,
        formula,
        activePathEdges,
        highlightPathEdges: routeToTarget.edgeIds,
        finalRoute,
      };
    }

    return {
      title: `Keep ${to.id} at ${formula.prevLabel}.`,
      badge: `Round ${step.pass} · Kept old`,
      sweepTag,
      goalLine: `Goal: Test if ${from.id} → ${to.id} beats ${formula.prevLabel} — No, so keep our cheaper road!`,
      outcome: 'unchanged',
      simpleLine: `${from.id} (${formula.fromLabel}) + road (${formula.weightLabel}) = ${formula.candidateLabel}, which is not cheaper than ${formula.prevLabel}. Keep ${formula.prevLabel}!`,
      takeaway: 'Old answer stays! Testing roads that lose helps prove our final path is unbeatable.',
      what: `Tried ${from.id} → ${to.id}: ${formula.fromLabel} + ${formula.weightLabel} = ${formula.candidateLabel}.`,
      why: `Compare ${formula.candidateLabel} against ${to.id}’s saved cost ${formula.prevLabel}.`,
      changed: `Kept ${to.id} = ${formula.prevLabel} (unchanged).`,
      formula,
      activePathEdges,
      highlightPathEdges: [],
      finalRoute,
    };
  }

  // Final result
  if (!finalRoute.reachable) {
    return {
      title: 'No road reaches the Website!',
      badge: 'Finished · Blocked',
      sweepTag: `${step.pass} rounds · ${step.attempts} checks`,
      goalLine: 'Goal reached: Bellman–Ford proved no open road reaches the Website.',
      outcome: 'unreachable',
      simpleLine: 'Because the final roads are closed, no message can get from Home to the Website.',
      takeaway: 'Re-open a closed road (click a red × road) to reconnect the Website.',
      what: 'All open roads were checked, and Website is still unreachable (?).',
      why: 'Closed links cut off every path to Website.',
      changed: 'Website stays unreachable until a road re-opens.',
      formula: null,
      activePathEdges,
      highlightPathEdges: activePathEdges,
      finalRoute,
    };
  }

  const routeNames = finalRoute.nodeIndices.map(i => ROUTERS[i].id).join(' → ');
  const totalCost = Math.round(step.d[model.destination] * 100) / 100;
  return {
    title: `Cheapest road found! Total cost: ${totalCost}`,
    badge: `Finished · ${step.pass} round${step.pass === 1 ? '' : 's'}`,
    sweepTag: `${step.attempts} road checks (max ${(model.vCount - 1) * model.eCount})`,
    goalLine: `Goal reached! Guaranteed cheapest route locked in GREEN (cost ${totalCost}).`,
    outcome: 'finite-done',
    simpleLine: `The winning green path is ${routeNames} with total cost ${totalCost}. No cheaper route exists!`,
    takeaway: `Used ${step.attempts} checks (${step.updates} updates) inside O(V × E). Press Shuffle to try a new order!`,
    what: `Best route: ${routeNames} (total cost ${totalCost}).`,
    why: 'Every road was checked and no cheaper path exists anywhere in the network.',
    changed: `Locked in best route in ${step.pass} round${step.pass === 1 ? '' : 's'}.`,
    formula: null,
    activePathEdges,
    highlightPathEdges: finalRoute.edgeIds,
    finalRoute,
  };
}

export function computeComplexityMetrics(v, e) {
  const vertices = Math.max(2, Math.round(v));
  const maxDirectedEdges = vertices * (vertices - 1);
  const edges = Math.max(0, Math.min(maxDirectedEdges, Math.round(e)));
  const maxPasses = vertices - 1;
  const veProduct = vertices * edges;
  const maxRelaxAttempts = maxPasses * edges;
  const cycleCheckOps = edges;
  const totalWorstCaseChecks = maxRelaxAttempts + cycleCheckOps;
  const shuffleWorkPerRun = vertices;
  const scheduleSortWork = edges > 1 ? Math.round(edges * Math.log2(edges)) : edges;
  const graphStorageUnits = vertices * 3 + edges;

  return {
    v: vertices,
    e: edges,
    maxPasses,
    veProduct,
    maxRelaxAttempts,
    cycleCheckOps,
    totalWorstCaseChecks,
    shuffleWorkPerRun,
    scheduleSortWork,
    graphStorageUnits,
  };
}

export function passBoundaries(steps) {
  const seen = new Map();
  steps.forEach((step, idx) => {
    if (step.eventType === 'init' && !seen.has('Start')) {
      seen.set('Start', { label: 'Start', stepIndex: idx, kind: 'init' });
    } else if (step.eventType === 'relax' && !seen.has(`Round ${step.pass}`)) {
      seen.set(`Round ${step.pass}`, { label: `Round ${step.pass}`, stepIndex: idx, kind: 'pass' });
    } else if (step.eventType === 'select' && !seen.has('Run')) {
      seen.set('Run', { label: 'Run', stepIndex: idx, kind: 'pass' });
    } else if (step.eventType === 'cycle-check' && !seen.has('Double-check')) {
      seen.set('Double-check', { label: 'Double-check', stepIndex: idx, kind: 'verify' });
    } else if (step.eventType === 'complete' && !seen.has('Best road')) {
      seen.set('Best road', { label: 'Best road', stepIndex: idx, kind: 'done' });
    }
  });
  return [...seen.values()];
}

export function stepForPhase(phaseId, run, model) {
  if (!run?.steps?.length) return 0;
  const last = run.steps.length - 1;
  if (phaseId === 'start-goal' || phaseId === 'many-roads' || phaseId === 'remember' || phaseId === 'shuffle') {
    return 0;
  }
  if (phaseId === 'try-road') {
    const firstRelax = run.steps.findIndex(s => s.eventType === 'relax' && Number.isFinite(s.fromDist));
    return firstRelax >= 0 ? firstRelax : Math.min(1, last);
  }
  if (phaseId === 'compare') {
    const overwrite = run.steps.findIndex(
      s => s.eventType === 'relax' && s.changed && Number.isFinite(s.prevDist),
    );
    return overwrite >= 0 ? overwrite : Math.min(3, last);
  }
  if (phaseId === 'relaxation') {
    const bridgeWin = run.steps.findIndex(
      s => s.eventType === 'relax' && s.edge === 'top-bridge' && s.changed,
    );
    if (bridgeWin >= 0) return bridgeWin;
    const secondPassUpdate = run.steps.findIndex(s => s.eventType === 'relax' && s.pass >= 2 && s.changed);
    return secondPassUpdate >= 0 ? secondPassUpdate : Math.min(4, last);
  }
  return last;
}
