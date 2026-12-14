import { edgeSchedule } from './algorithms.js';
import { currencies, defaultRates, money, runCurrency, signed } from './currency.js';

export const SCENARIO_PRESETS = [
  {
    id: 'real-profit',
    label: 'Real profit route (+£0.40)',
    short: '2-stop £8.80 beats Direct £8.40 · Green win',
    rates: [1.10, 0.80, 1.12],
    directRate: 0.84,
    fee: 0,
  },
  {
    id: 'arbitrage',
    label: 'Endless profit loop (Why red?)',
    short: '€10 → €10.12 forever · Loop alert',
    rates: [...defaultRates],
    directRate: null,
    fee: 0,
  },
  {
    id: 'fee-neutralized',
    label: 'With small shop fee (0.5%)',
    short: '€10 becomes €9.97 · No loop',
    rates: [...defaultRates],
    directRate: null,
    fee: 0.5,
  },
  {
    id: 'dijkstra-safe',
    label: 'All rates below 1',
    short: 'Every shop gives less · Dijkstra safe',
    rates: [0.92, 0.85, 0.95],
    directRate: null,
    fee: 0,
  },
];

// Clean 6-phase currency story where each phase has its own plain-language definition.
export const CURRENCY_PHASES = [
  {
    id: 'coins',
    number: 1,
    label: 'Three Coins',
    title: 'Each coin is a type of money.',
    definition:
      'You have €10. There are three currencies here: Euro (€), Dollar ($), and Pound (£). Each floating coin is one kind of money.',
    takeaway: 'Click any coin to take a closer look, or drag the scene to look around.',
    presetId: 'real-profit',
    targetStep: 'start',
  },
  {
    id: 'shops',
    number: 2,
    label: 'Exchange Shops',
    title: 'Arrows are shops — and there are TWO ways to buy Pounds!',
    definition:
      'You can trade Euro → Pound directly (× 0.84 = £8.40), OR go through Dollar first (× 1.10 then × 0.80 = £8.80). Which route pays more?',
    takeaway: 'Every arrow multiplies your money by its rate number.',
    presetId: 'real-profit',
    targetStep: 'start',
  },
  {
    id: 'start',
    number: 3,
    label: 'Start with €10',
    title: 'Begin with €10 in your pocket.',
    definition:
      'We start at Euro with €10.00. We have not checked Dollar or Pound yet, so those two platforms say "Not visited yet".',
    takeaway: 'Our goal: find which trade route gives us the MOST real money.',
    presetId: 'real-profit',
    targetStep: 'start',
  },
  {
    id: 'check',
    number: 4,
    label: 'Beat Direct!',
    title: 'Check one trade at a time — watch £8.80 beat £8.40!',
    definition:
      'The computer sends your money along a blue arrow, multiplies by the rate, and compares it with our old deal. If it pays more, it turns GREEN and updates!',
    takeaway: 'Blue = checking now · Green = better profit found! (Called relaxation.)',
    presetId: 'real-profit',
    targetStep: 'first-upgrade',
  },
  {
    id: 'shuffle',
    number: 5,
    label: 'Shuffle Order',
    title: 'Try checking the coins in a new order.',
    definition:
      'Press Shuffle to mix up which coin the computer checks first. The steps happen in a different order, yet Bellman–Ford ALWAYS discovers the exact same best profit!',
    takeaway: 'Random order changes the steps — it does not guarantee a faster run.',
    presetId: 'real-profit',
    targetStep: 'start',
  },
  {
    id: 'result',
    number: 6,
    label: 'Best Profit!',
    title: 'Real profit found — and it stays GREEN!',
    definition:
      'Going Euro → Dollar → Pound turns €10.00 into £8.80 instead of £8.40 (+£0.40 real extra profit!). And coming back to Euro only gives €9.86, so there is no endless loop.',
    takeaway: 'Want to see when the arrows turn RED? Switch to "Endless profit loop" above!',
    presetId: 'real-profit',
    targetStep: 'end',
  },
];

export function getCurrencyPhases(model, run) {
  const dc = model.directComparison;
  const hasLoop = Boolean(run?.negativeCycle);
  return CURRENCY_PHASES.map(phase => {
    if (phase.id === 'shops' && !dc) {
      return {
        ...phase,
        title: 'Arrows are shops that trade your money.',
        definition:
          'Each curved arrow lets you trade one currency for another. The number on the arrow tells you how much new money you get for every 1 unit you trade.',
        takeaway: `Example: × ${model.effective[0].toFixed(2)} turns ${money(model.initial, 0)} into ${money(model.balances[1], 1)}!`,
      };
    }
    if (phase.id === 'shops' && dc) {
      return {
        ...phase,
        title: 'Two ways to get Pounds: Direct vs 2-Stop!',
        definition: `You can trade Euro → Pound directly (× ${dc.effectiveDirect.toFixed(2)} = ${money(dc.directPounds, 2)}), OR trade via Dollar first (× ${model.effective[0].toFixed(2)} then × ${model.effective[1].toFixed(2)} = ${money(dc.twoStopPounds, 2)}).`,
        takeaway: 'Bellman–Ford checks EVERY arrow automatically so you never miss the better deal.',
      };
    }
    if (phase.id === 'check' && !dc) {
      return {
        ...phase,
        label: 'Check a Trade',
        title: 'Check one arrow at a time.',
        definition:
          'The computer sends your money along a blue arrow, multiplies by the shop’s rate, and checks if that beats the best amount we already knew.',
        takeaway: 'Blue = checking now · Green = better deal found! (Called relaxation in computer science.)',
      };
    }
    if (phase.id === 'result') {
      if (hasLoop) {
        return {
          ...phase,
          label: 'Why Red?',
          title: `Why is this loop RED? (${money(model.initial, 0)} → ${money(model.balances[3], 0)})`,
          definition: `Not because making money is bad! Going around the circle adds +${money(model.profit, 0)} EVERY lap (${money(model.initial, 0)} → ${money(model.balances[3], 0)} → ${money(model.balances[3] * model.multiplier, 0)} → ∞). Because it never stops growing, there is NO single finished answer — red is Bellman–Ford’s Loop Alert so it stops safely instead of running forever!`,
          takeaway: 'Switch to "Real profit route" above to see a normal GREEN profit trade (+£0.40) that finishes cleanly!',
        };
      }
      if (dc) {
        const extraAbs = Math.abs(dc.extraPounds);
        const viaWins = dc.winner === 'two-stop';
        return {
          ...phase,
          label: 'Best Profit!',
          title: viaWins
            ? `Real profit! ${money(dc.twoStopPounds, 2)} beats ${money(dc.directPounds, 2)} (+${money(extraAbs, 2)})`
            : `Direct shop wins! ${money(dc.directPounds, 2)} beats ${money(dc.twoStopPounds, 2)}`,
          definition: viaWins
            ? `Going Euro → Dollar → Pound gives ${money(dc.twoStopPounds, 2)} instead of ${money(dc.directPounds, 2)} direct — a real +${money(extraAbs, 2)} profit (+${dc.extraPercent.toFixed(1)}%)! It stays GREEN because coming back to Euro only gives ${money(model.balances[3], 0)} (no endless loop).`
            : `Here the direct Euro → Pound shop (${money(dc.directPounds, 2)}) beats going through Dollar (${money(dc.twoStopPounds, 2)}), and it stays GREEN with no endless loop.`,
          takeaway: 'Bellman–Ford found the extra profit AND worked with rate ×1.10 (where Dijkstra breaks!).',
        };
      }
      return {
        ...phase,
        label: 'Best Deals',
        title: `Finished in GREEN — no endless loop (${money(model.balances[3], 0)}).`,
        definition: `Going all the way around returns ${money(model.balances[3], 0)}, which is not more than ${money(model.initial, 0)}. So there is no endless loop — green arrows show the best finite trade to each coin!`,
        takeaway: 'Try "Real profit route" to compare Direct vs 2-Stop trades, or "Endless profit loop" to trigger the red Loop Alert.',
      };
    }
    return phase;
  });
}

// Preserved 5-lesson export for backwards compatibility with existing unit tests
export const LESSONS = [
  {
    id: 'graph',
    number: 1,
    shortTitle: 'The Graph',
    title: 'Understanding the currency graph',
    summary: 'Each floating coin is a currency. Each curved arrow is a shop that trades one money for another.',
    goal: 'Look at Euro, Dollar, and Pound connected by simple exchange arrows.',
    cue: 'Coin = money · Arrow = shop · Number = how much you get',
    recommendedAlgorithm: 'random',
    presetId: 'arbitrage',
    defaultStep: 0,
    highlightMode: 'graph',
  },
  {
    id: 'paths',
    number: 2,
    shortTitle: 'Shortest Paths',
    title: 'Following exchange routes',
    summary: 'You can trade Euro into Dollar and then Dollar into Pound. With a 0.5% shop fee, there is one best deal for each coin.',
    goal: 'Step forward to watch the best trade route appear in green.',
    cue: 'Compare routes to see which path gives the most money.',
    recommendedAlgorithm: 'random',
    presetId: 'fee-neutralized',
    defaultStep: 0,
    highlightMode: 'paths',
  },
  {
    id: 'bellman-ford',
    number: 3,
    shortTitle: 'Bellman–Ford',
    title: 'Checking one trade at a time',
    summary: 'Start with €10 at Euro. Check each arrow: if a new route gives more money, replace our old best deal!',
    goal: 'Blue means checking, green means a better deal was found.',
    cue: 'Replacing an old answer with a better one is called relaxation.',
    recommendedAlgorithm: 'random',
    presetId: 'fee-neutralized',
    defaultStep: 0,
    highlightMode: 'relax',
  },
  {
    id: 'randomization',
    number: 4,
    shortTitle: 'Randomization',
    title: 'Checking in a shuffled order',
    summary: 'The computer can check the coins in a different order. Press Shuffle to watch the steps change while the final truth stays the same.',
    goal: 'Press Shuffle and compare two orders side by side.',
    cue: 'Shuffling changes the steps, not the final answer.',
    recommendedAlgorithm: 'random',
    presetId: 'fee-neutralized',
    defaultStep: 0,
    highlightMode: 'random',
  },
  {
    id: 'arbitrage',
    number: 5,
    shortTitle: 'Arbitrage',
    title: 'Finding a repeating profit loop',
    summary: 'When Euro → Dollar → Pound → Euro brings back €10.12 instead of €10.00, repeating the circle makes more every lap.',
    goal: 'Run to the final check: the red warning highlights the profit loop (negative cycle).',
    cue: 'Red warning = a loop that brings back more money than you started with.',
    recommendedAlgorithm: 'random',
    presetId: 'arbitrage',
    defaultStep: 0,
    highlightMode: 'arbitrage',
  },
];

export function formatDistance(value, digits = 4) {
  if (value === Infinity) return '∞';
  if (value === -Infinity) return '−∞';
  if (!Number.isFinite(value)) return '—';
  const normalized = Math.abs(value) < 0.5 * Math.pow(10, -digits) ? 0 : value;
  return `${normalized < 0 ? '−' : ''}${Math.abs(normalized).toFixed(digits)}`;
}

export function formatSignedWeight(value, digits = 4) {
  if (!Number.isFinite(value)) return '—';
  return signed(value, digits);
}

export function equivalentCapital(dist, currencyIndex, initial = 1000) {
  if (dist === Infinity) return null;
  if (dist === -Infinity) return { unbounded: true, label: 'Keeps growing!' };
  const multiplier = Math.exp(-dist);
  const amount = initial * multiplier;
  return {
    unbounded: false,
    multiplier,
    amount,
    label: money(amount, currencyIndex),
  };
}

export function buildSchedulePreview(kind, model, order) {
  if (kind === 'dijkstra') {
    return model.edges.map((edge, idx) => ({
      id: edge.id,
      u: edge.u,
      v: edge.v,
      fromCode: currencies[edge.u].code,
      toCode: currencies[edge.v].code,
      rate: edge.rate,
      weight: edge.w,
      phase: 'Greedy outgoing',
      sweep: 'dijkstra',
      index: idx,
    }));
  }
  return edgeSchedule(kind, model.edges, order).map(([edge, phase], idx) => ({
    id: edge.id,
    u: edge.u,
    v: edge.v,
    fromCode: currencies[edge.u].code,
    toCode: currencies[edge.v].code,
    rate: edge.rate,
    weight: edge.w,
    phase,
    sweep: phase === 'Forward sweep' ? 'forward' : phase === 'Backward sweep' ? 'backward' : 'fixed',
    index: idx,
  }));
}

export function tracePathEdges(parents, targetVertex, edges) {
  const byId = new Map(edges.map(edge => [edge.id, edge]));
  const path = [];
  const seen = new Set();
  let current = targetVertex;
  while (current !== null && current !== undefined && !seen.has(current)) {
    seen.add(current);
    const edgeId = parents[current];
    if (!edgeId || !byId.has(edgeId)) break;
    path.unshift(edgeId);
    const edge = byId.get(edgeId);
    current = edge.u;
    if (current === 0 && seen.has(0)) break;
  }
  return path;
}

export function describeStep(step, stepIndex, totalSteps, { kind, model, order }) {
  const orderText = order.map(idx => currencies[idx].name.split(' ').at(-1)).join(' → ');
  const activePathEdges = (step.parents || []).filter(Boolean);
  const edge = step.edge ? model.edges.find(item => item.id === step.edge) : null;

  if (step.eventType === 'unsupported' || step.phase === 'Unsupported') {
    return {
      title: 'Dijkstra stopped!',
      badge: 'Stopped',
      sweepTag: 'Blocked by negative weight',
      goalLine: 'Goal: Find the best trade — but Dijkstra cannot handle rates above 1.',
      outcome: 'unsupported',
      simpleLine: 'Rate ×1.10 grows your money, which creates a negative weight (−ln < 0). Switch to Bellman–Ford to solve it!',
      takeaway: 'That is why we use Bellman–Ford for currency exchange!',
      what: 'Dijkstra paused because a shop rate above 1 creates a negative computer weight.',
      why: 'Dijkstra assumes once a currency is locked in, no later trade can improve it.',
      changed: 'Switch to Randomized Bellman–Ford or try the "All rates below 1" preset.',
      formula: null,
      activePathEdges: [],
      highlightPathEdges: [],
    };
  }

  if (step.eventType === 'init' || stepIndex === 0) {
    const dc = model.directComparison;
    return {
      title: `Start with ${money(model.initial, 0)} at Euro.`,
      badge: `Start · Step 0 of ${totalSteps - 1}`,
      sweepTag: kind === 'random' ? `Line-up: ${orderText}` : 'Fixed order',
      goalLine: dc
        ? `Goal: Turn ${money(model.initial, 0)} into the MOST Pounds (£) — and verify no endless loop exists.`
        : `Goal: Follow the arrows from ${money(model.initial, 0)} to find the best deals (or catch an endless profit loop).`,
      outcome: 'init',
      simpleLine: `You hold ${money(model.initial, 0)} at Euro. Dollar and Pound are ? because we haven’t checked any shops yet.`,
      takeaway: 'Press Play or Next Step — watch how the algorithm tests one arrow at a time!',
      what: `Start at Euro with ${money(model.initial, 0)}. Dollar and Pound are not visited yet.`,
      why: 'Every search begins with the money already in your pocket.',
      changed: kind === 'random' ? `Checking order: ${orderText}.` : 'Ready to check each exchange arrow.',
      formula: null,
      activePathEdges: [],
      highlightPathEdges: [],
    };
  }

  if (step.eventType === 'select') {
    const chosen = currencies[step.u];
    const eq = equivalentCapital(step.fromDist, step.u, model.initial);
    return {
      title: `Pick ${chosen.name} (${eq ? eq.label : 'Start'}).`,
      badge: `Round ${step.pass}`,
      sweepTag: 'Dijkstra greedy pick',
      goalLine: `Goal: Lock in ${chosen.name} and test its outgoing shop.`,
      outcome: 'select',
      simpleLine: `${chosen.name} is the best unvisited coin right now. Let’s check its outgoing exchange arrow.`,
      takeaway: 'All rates are below 1, so this amount is now locked in.',
      what: `Selected ${chosen.code} (${eq ? eq.label : '0'}).`,
      why: 'It is the best unvisited currency available.',
      changed: `${chosen.code} is finalized.`,
      formula: null,
      activePathEdges,
      highlightPathEdges: tracePathEdges(step.parents, step.u, model.edges),
    };
  }

  if ((step.eventType === 'relax' || step.eventType === 'cycle-check') && edge) {
    const from = currencies[edge.u];
    const to = currencies[edge.v];
    const fromShort = from.name.split(' ').at(-1);
    const toShort = to.name.split(' ').at(-1);
    const isCycleCheck = step.eventType === 'cycle-check';
    const reachable = Number.isFinite(step.fromDist);
    const fromEq = Number.isFinite(step.fromDist) ? equivalentCapital(step.fromDist, edge.u, model.initial) : null;
    const candidateEq = Number.isFinite(step.candidateDist)
      ? equivalentCapital(step.candidateDist, edge.v, model.initial)
      : null;
    const prevEq = Number.isFinite(step.prevDist) ? equivalentCapital(step.prevDist, edge.v, model.initial) : null;
    const sweepTag = isCycleCheck
      ? `Safety check ${step.cycleChecks}/${model.edges.length}`
      : step.sweep === 'forward'
        ? `Round ${step.pass} · Forward walk (G⁺)`
        : step.sweep === 'backward'
          ? `Round ${step.pass} · Backward walk (G⁻)`
          : `Round ${step.pass}`;

    const formula = {
      edgeId: edge.id,
      u: edge.u,
      v: edge.v,
      fromCode: from.code,
      toCode: to.code,
      fromName: from.name,
      toName: to.name,
      fromDist: step.fromDist,
      edgeWeight: step.edgeWeight,
      candidateDist: step.candidateDist,
      prevDist: step.prevDist,
      newDist: step.newDist,
      improved: step.changed,
      reachable,
      rate: edge.rawRate,
      effectiveRate: edge.rate,
      fromMoney: fromEq && !fromEq.unbounded ? fromEq.label : null,
      candidateMoney: candidateEq && !candidateEq.unbounded ? candidateEq.label : null,
      prevMoney: prevEq && !prevEq.unbounded ? prevEq.label : null,
      isCycleCheck,
    };

    if (isCycleCheck) {
      return {
        title: step.changed
          ? `Loop caught on ${fromShort} → ${toShort}!`
          : `Safety check: ${fromShort} → ${toShort} is safe.`,
        badge: step.changed ? 'Red Alert · Endless loop!' : 'Final safety check',
        sweepTag,
        goalLine: `Goal: Double-check ${fromShort} → ${toShort} once more — if it STILL grows, an endless money loop exists!`,
        outcome: step.changed ? 'cycle-hit' : 'unchanged',
        simpleLine: step.changed
          ? `Whoa! ${formula.candidateMoney} STILL beats ${formula.prevMoney} after all rounds — that proves an endless profit loop!`
          : `${formula.candidateMoney ?? 'Not reached'} does not beat ${formula.prevMoney ?? 'unknown'}. No endless loop on this arrow!`,
        takeaway: step.changed
          ? 'Red = Bellman–Ford caught an endless loop so it stops safely instead of running forever.'
          : 'This arrow passed the safety check.',
        what: `Double-check trade ${from.code} → ${to.code} (rate ×${edge.rate.toFixed(2)}).`,
        why: 'One extra pass checks whether going around a circle keeps increasing your money.',
        changed: step.changed
          ? `${to.code} STILL grew from ${formula.prevMoney} to ${formula.candidateMoney} — profit loop proven!`
          : `No better deal on ${from.code} → ${to.code}.`,
        formula,
        activePathEdges,
        highlightPathEdges: step.changed ? [edge.id] : [],
      };
    }

    if (!reachable) {
      return {
        title: `Skip ${fromShort} → ${toShort} for now.`,
        badge: `Round ${step.pass}`,
        sweepTag,
        goalLine: `Goal: Try ${fromShort} → ${toShort}, but we don’t have any ${fromShort} yet — skip and try again later.`,
        outcome: 'unreachable',
        simpleLine: `We haven’t reached ${fromShort} yet in this checking order, so we can’t use this arrow yet.`,
        takeaway: 'Wait until we reach this coin — Bellman–Ford will check this arrow again!',
        what: `Checked ${from.code} → ${to.code}, but we have not reached ${from.code} yet.`,
        why: 'The current checking order visited this arrow before reaching its starting coin.',
        changed: `Nothing changed yet — ${to.code} stays ${formula.prevMoney ?? 'unvisited'}.`,
        formula,
        activePathEdges,
        highlightPathEdges: [],
      };
    }

    if (step.changed) {
      const highlightPathEdges = tracePathEdges(step.parents, edge.v, model.edges);
      const grewOld = Boolean(formula.prevMoney);
      return {
        title: grewOld
          ? `Better deal! ${toShort}: ${formula.prevMoney} → ${formula.candidateMoney}`
          : `First deal at ${toShort}: ${formula.candidateMoney}!`,
        badge: `Round ${step.pass} · Green win!`,
        sweepTag,
        goalLine: grewOld
          ? `Goal: Check if ${fromShort} → ${toShort} pays MORE than our old ${formula.prevMoney} — YES!`
          : `Goal: See how much ${toShort} we get by trading from ${fromShort}.`,
        outcome: 'improved',
        simpleLine: grewOld
          ? `${formula.fromMoney} × ${edge.rate.toFixed(2)} = ${formula.candidateMoney}. That beats ${formula.prevMoney}, so replace it!`
          : `${formula.fromMoney} × ${edge.rate.toFixed(2)} = ${formula.candidateMoney}. Save this as our best deal at ${toShort}!`,
        takeaway: grewOld
          ? 'Replacing an old deal with a better one is called relaxation!'
          : `Remember ${formula.candidateMoney} at ${toShort} and keep checking for an even better deal.`,
        what: `Traded ${formula.fromMoney} at ×${edge.rate.toFixed(2)} to get ${formula.candidateMoney}.`,
        why: grewOld
          ? `${formula.candidateMoney} is more money than our earlier ${formula.prevMoney}.`
          : `This is our first route reaching ${to.code}.`,
        changed: `${to.code} updated to ${formula.candidateMoney}!`,
        formula,
        activePathEdges,
        highlightPathEdges,
      };
    }

    return {
      title: `Keep ${toShort} at ${formula.prevMoney}.`,
      badge: `Round ${step.pass} · Kept old`,
      sweepTag,
      goalLine: `Goal: Test if ${fromShort} → ${toShort} beats ${formula.prevMoney} — No, so keep our better deal!`,
      outcome: 'unchanged',
      simpleLine: `${formula.fromMoney} × ${edge.rate.toFixed(2)} = ${formula.candidateMoney}, which does not beat ${formula.prevMoney}. Keep ${formula.prevMoney}!`,
      takeaway: 'Never trade down! Keeping the better amount protects our best answer.',
      what: `Tried ${from.code} → ${to.code}: ${formula.fromMoney} × ${edge.rate.toFixed(2)} = ${formula.candidateMoney}.`,
      why: `Compare ${formula.candidateMoney} with our saved ${formula.prevMoney}.`,
      changed: `Kept ${to.code} at ${formula.prevMoney} (unchanged).`,
      formula,
      activePathEdges,
      highlightPathEdges: [],
    };
  }

  // Complete step — compute exact cycle path & multiplier dynamically from step.cycle!
  if (step.negativeCycle) {
    const cycleEdges = (step.cycle || []).map(id => model.edges.find(e => e.id === id)).filter(Boolean);
    const cycleMult = cycleEdges.length > 0 ? cycleEdges.reduce((p, e) => p * e.rate, 1) : model.multiplier;
    const endAmount = model.initial * cycleMult;
    const cycleProfit = endAmount - model.initial;
    const cycleNames =
      cycleEdges.length > 0
        ? [...cycleEdges.map(e => currencies[e.u].name.split(' ').at(-1)), currencies[cycleEdges.at(-1).v].name.split(' ').at(-1)].join(' → ')
        : 'Euro → Dollar → Pound → Euro';

    return {
      title: `Loop Alert (Why Red?): ${money(model.initial, 0)} → ${money(endAmount, 0)} forever`,
      badge: 'Loop Alert · Negative cycle',
      sweepTag: `${step.attempts} checks + ${step.cycleChecks} safety checks`,
      goalLine: 'Goal reached: Bellman–Ford caught an endless profit loop and stopped safely!',
      outcome: 'cycle-found',
      simpleLine: `Why red? Not because profit is bad! ${cycleNames} adds +${money(cycleProfit, 0)} EVERY lap (${money(model.initial, 0)} → ${money(endAmount, 0)} → ∞). Red is the Loop Alert stopping an infinite circle!`,
      takeaway: 'Switch to "Real Profit (+£0.40)" above to see a normal GREEN profit trade that finishes cleanly!',
      what: `One lap around ${cycleNames} turns ${money(model.initial, 0)} into ${money(endAmount, 0)} (${signed((cycleMult - 1) * 100, 2)}%).`,
      why: 'Because the extra safety pass still found a better deal, repeating the circle grows forever.',
      changed: 'Negative cycle (arbitrage loop) detected cleanly without hanging.',
      formula: null,
      activePathEdges,
      highlightPathEdges: [...(step.cycle || [])],
    };
  }

  const usdLabel = equivalentCapital(step.d[1], 1, model.initial)?.label ?? '—';
  const gbpLabel = equivalentCapital(step.d[2], 2, model.initial)?.label ?? '—';
  const dc = model.directComparison;
  if (dc) {
    const viaWins = dc.winner === 'two-stop';
    const extraAbs = Math.abs(dc.extraPounds);
    return {
      title: viaWins
        ? `Real profit! ${money(dc.twoStopPounds, 2)} beats ${money(dc.directPounds, 2)} (+${money(extraAbs, 2)})`
        : `Direct trade wins! ${money(dc.directPounds, 2)} beats ${money(dc.twoStopPounds, 2)}`,
      badge: 'Finished · Real profit in GREEN',
      sweepTag: `${step.pass} rounds · ${step.attempts} checks`,
      goalLine: 'Goal reached! Best real-profit route locked in GREEN with zero endless loops.',
      outcome: 'finite-done',
      simpleLine: viaWins
        ? `Euro → Dollar → Pound gives ${money(dc.twoStopPounds, 2)} instead of ${money(dc.directPounds, 2)} direct (+${money(extraAbs, 2)} real profit!). Stays GREEN because no endless loop exists.`
        : `Direct Euro → Pound (${money(dc.directPounds, 2)}) beats going via Dollar (${money(dc.twoStopPounds, 2)}). Best deals: Dollar = ${usdLabel}, Pound = ${gbpLabel}.`,
      takeaway: 'Bellman–Ford solved this in O(V × E) even with rate ×1.10 (where Dijkstra breaks!).',
      what: viaWins
        ? `2-stop route yields ${money(dc.twoStopPounds, 2)} vs direct ${money(dc.directPounds, 2)} (+${money(extraAbs, 2)} real profit).`
        : `Direct trade yields ${money(dc.directPounds, 2)} vs 2-stop ${money(dc.twoStopPounds, 2)}.`,
      why: 'All routes were checked and the final safety pass proved there is no endless negative cycle.',
      changed: `Best finite deals locked in: USD = ${usdLabel}, GBP = ${gbpLabel}.`,
      formula: null,
      activePathEdges,
      highlightPathEdges: activePathEdges,
    };
  }

  return {
    title: `Finished in GREEN — no endless loop (${money(model.initial, 0)} → ${money(model.balances[3], 0)}).`,
    badge: 'Finished · Best deals found',
    sweepTag: `${step.pass} rounds · ${step.attempts} checks`,
    goalLine: 'Goal reached! Best finite trades found and proven loop-free.',
    outcome: 'finite-done',
    simpleLine: `Going all the way around only returns ${money(model.balances[3], 0)}, not more than ${money(model.initial, 0)}. Best trades: Dollar = ${usdLabel}, Pound = ${gbpLabel}.`,
    takeaway: 'Green arrows show the best route to each coin with no endless profit loop.',
    what: `Round trip returns ${money(model.balances[3], 0)} (${signed(model.returnPercent, 2)}%).`,
    why: 'No trade improved on the final double-check.',
    changed: `Best deals locked in: USD = ${usdLabel}, GBP = ${gbpLabel}.`,
    formula: null,
    activePathEdges,
    highlightPathEdges: activePathEdges,
  };
}

export function summarizeOrderRun(order, model) {
  const run = runCurrency('random', model, order);
  const schedule = buildSchedulePreview('random', model, order);
  const forwardCount = schedule.filter(item => item.sweep === 'forward').length;
  const backwardCount = schedule.filter(item => item.sweep === 'backward').length;
  const pass1Updates = run.steps.filter(step => step.eventType === 'relax' && step.pass === 1 && step.changed).length;
  const firstReachedAll = run.steps.findIndex(step => Number.isFinite(step.d[1]) && Number.isFinite(step.d[2]));
  return {
    key: order.join('-'),
    order: [...order],
    orderLabel: order.map(idx => currencies[idx].code).join(' → '),
    scheduleLabels: schedule.map(item => `${item.fromCode}→${item.toCode} (${item.sweep === 'forward' ? 'G⁺' : 'G⁻'})`),
    forwardCount,
    backwardCount,
    attempts: run.stats.attempts,
    updates: run.stats.updates,
    pass: run.stats.pass,
    cycleChecks: run.stats.cycleChecks,
    pass1Updates,
    firstReachedStep: firstReachedAll < 0 ? null : firstReachedAll,
    negativeCycle: run.negativeCycle,
  };
}

const clamp01 = value => Math.max(0, Math.min(1, value));
const easeInOutCubic = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);

export function stepSubPhase(progress) {
  const p = clamp01(progress);
  const sourceEmphasis =
    p < 0.16 ? easeOutCubic(p / 0.16) : p < 0.82 ? 1 : 1 - easeInOutCubic((p - 0.82) / 0.18) * 0.35;
  const edgeGlow = p < 0.12 ? 0 : p < 0.28 ? easeOutCubic((p - 0.12) / 0.16) : 1;
  const rawParticleT = clamp01((p - 0.16) / 0.52);
  const particleT = easeInOutCubic(rawParticleT);
  const particleVisible = p >= 0.16 && p <= 0.72;
  const decisionT = easeOutCubic(clamp01((p - 0.68) / 0.32));
  const showNewValue = p >= 0.7;
  return {
    progress: p,
    sourceEmphasis,
    edgeGlow,
    particleT,
    particleVisible,
    decisionT,
    showNewValue,
  };
}
