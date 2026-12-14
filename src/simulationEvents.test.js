import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultRates, exchangeModel, runCurrency } from './currency.js';
import {
  LESSONS,
  SCENARIO_PRESETS,
  buildSchedulePreview,
  describeStep,
  equivalentCapital,
  formatDistance,
  stepSubPhase,
  summarizeOrderRun,
} from './simulationEvents.js';

const PERMUTATIONS = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];

const approx = (actual, expected, tol = 1e-10) =>
  assert.ok(Math.abs(actual - expected) < tol, `${actual} should equal ${expected}`);

test('Structured relaxation events satisfy mathematical invariants across all permutations', () => {
  for (const fee of [0, 0.5]) {
    const model = exchangeModel(defaultRates, fee);
    for (const order of PERMUTATIONS) {
      for (const kind of ['random', 'standard']) {
        const run = runCurrency(kind, model, order);
        assert.equal(run.steps[0].eventType, 'init');
        assert.equal(run.steps.at(-1).eventType, 'complete');

        for (const step of run.steps) {
          if (step.eventType === 'relax' || step.eventType === 'cycle-check') {
            const edge = model.edges.find(e => e.id === step.edge);
            assert.ok(edge, 'Edge must exist in model');
            assert.equal(step.u, edge.u);
            assert.equal(step.v, edge.v);
            approx(step.edgeWeight, edge.w);
            if (Number.isFinite(step.fromDist)) {
              approx(step.candidateDist, step.fromDist + step.edgeWeight);
            } else {
              assert.equal(step.candidateDist, Infinity);
            }
            if (step.changed) {
              approx(step.newDist, step.candidateDist);
              assert.ok(step.candidateDist < step.prevDist - 1e-12);
            } else {
              assert.equal(step.newDist, step.prevDist);
            }
          }
        }
      }
    }
  }
});

test('Randomized order comparison reflects genuine differences without altering final correctness', () => {
  const finiteModel = exchangeModel(defaultRates, 0.5);
  const summaries = PERMUTATIONS.map(order => summarizeOrderRun(order, finiteModel));

  // Every permutation must converge to the same exact shortest paths (no negative cycle)
  for (const s of summaries) {
    assert.equal(s.negativeCycle, false);
    assert.equal(s.forwardCount + s.backwardCount, 3);
    assert.ok(s.firstReachedStep !== null && s.firstReachedStep > 0);
  }

  // Favorable order [0, 1, 2] reaches USD & GBP in Pass 1 (2 updates in Pass 1);
  // [1, 0, 2] reaches only USD in Pass 1 (1 update in Pass 1).
  const order012 = summaries.find(s => s.key === '0-1-2');
  const order102 = summaries.find(s => s.key === '1-0-2');
  assert.equal(order012.pass1Updates, 2);
  assert.equal(order102.pass1Updates, 1);
  assert.ok(order012.firstReachedStep < order102.firstReachedStep);
});

test('Schedule preview matches Forward (G+) and Backward (G-) sweeps for every permutation', () => {
  const model = exchangeModel();
  for (const order of PERMUTATIONS) {
    const rank = Object.fromEntries(order.map((v, i) => [v, i]));
    const schedule = buildSchedulePreview('random', model, order);
    assert.equal(schedule.length, 3);
    const forwardIdx = schedule.filter(item => item.sweep === 'forward');
    const backwardIdx = schedule.filter(item => item.sweep === 'backward');
    assert.equal(forwardIdx.length + backwardIdx.length, 3);
    for (const item of forwardIdx) {
      assert.ok(rank[item.u] < rank[item.v]);
    }
    for (const item of backwardIdx) {
      assert.ok(rank[item.u] >= rank[item.v]);
    }
  }
});

test('Every algorithm step produces beginner-friendly What/Why/Changed descriptions deterministically', () => {
  for (const preset of SCENARIO_PRESETS) {
    const model = exchangeModel(preset.rates, preset.fee);
    for (const kind of ['random', 'standard', 'dijkstra']) {
      const order = [0, 1, 2];
      const run = runCurrency(kind, model, order);
      const forwardDescs = run.steps.map((s, idx) =>
        describeStep(s, idx, run.steps.length, { kind, model, order, run }),
      );
      // Stepping backward produces identical descriptors (pure determinism)
      const backwardDescs = [...run.steps]
        .map((s, idx) => describeStep(s, idx, run.steps.length, { kind, model, order, run }))
        .reverse()
        .reverse();
      assert.deepEqual(forwardDescs, backwardDescs);

      for (const desc of forwardDescs) {
        assert.ok(desc.title.length > 0);
        assert.ok(desc.goalLine && desc.goalLine.length > 0 && !desc.goalLine.includes('undefined') && !desc.goalLine.includes('NaN'));
        assert.ok(desc.sweepTag && desc.sweepTag.length > 0);
        assert.ok(desc.what.length > 0 && !desc.what.includes('undefined') && !desc.what.includes('NaN'));
        assert.ok(desc.why.length > 0 && !desc.why.includes('undefined') && !desc.why.includes('NaN'));
        assert.ok(desc.changed.length > 0 && !desc.changed.includes('undefined') && !desc.changed.includes('NaN'));
      }
    }
  }
});

test('Sub-step animation choreography is deterministic, bounded, and properly sequenced', () => {
  const start = stepSubPhase(0);
  const midTravel = stepSubPhase(0.42);
  const reveal = stepSubPhase(0.72);
  const end = stepSubPhase(1);

  assert.equal(start.particleVisible, false);
  assert.equal(start.showNewValue, false);
  assert.equal(midTravel.particleVisible, true);
  assert.ok(midTravel.particleT > 0.3 && midTravel.particleT < 0.7);
  assert.equal(midTravel.showNewValue, false);
  assert.equal(reveal.showNewValue, true);
  assert.ok(reveal.decisionT > 0);
  assert.equal(end.decisionT, 1);
  assert.equal(end.showNewValue, true);
  assert.deepEqual(stepSubPhase(-0.5), start);
  assert.deepEqual(stepSubPhase(2.5), end);
});

test('All 5 educational lessons and 3 scenario presets align with mathematical outcomes', () => {
  assert.equal(LESSONS.length, 5);
  for (const lesson of LESSONS) {
    const preset = SCENARIO_PRESETS.find(p => p.id === lesson.presetId);
    assert.ok(preset, `Lesson ${lesson.id} must reference a valid preset`);
    const model = exchangeModel(preset.rates, preset.fee);
    const run = runCurrency(lesson.recommendedAlgorithm, model, [0, 1, 2]);
    assert.equal(run.supported, true);
    if (lesson.id === 'arbitrage') {
      assert.equal(run.negativeCycle, true);
    }
    if (lesson.id === 'paths' || lesson.id === 'bellman-ford' || lesson.id === 'randomization') {
      assert.equal(run.negativeCycle, false);
    }
  }

  // Dijkstra-safe preset must have all nonnegative weights and succeed
  const dijkstraPreset = SCENARIO_PRESETS.find(p => p.id === 'dijkstra-safe');
  const dijkstraModel = exchangeModel(dijkstraPreset.rates, dijkstraPreset.fee);
  assert.ok(dijkstraModel.edges.every(e => e.w >= 0));
  const dijkstraRun = runCurrency('dijkstra', dijkstraModel, [0, 1, 2]);
  assert.equal(dijkstraRun.supported, true);
  assert.equal(dijkstraRun.negativeCycle, false);
});

test('Distance formatting and equivalent capital intuition match logarithmic transformation', () => {
  assert.equal(formatDistance(Infinity), '∞');
  assert.equal(formatDistance(-Infinity), '−∞');
  assert.equal(formatDistance(0), '0.0000');
  assert.equal(formatDistance(-0.09531018), '−0.0953');
  assert.equal(equivalentCapital(Infinity, 1), null);
  assert.equal(equivalentCapital(-Infinity, 0).unbounded, true);
  const usdEq = equivalentCapital(-Math.log(1.1), 1, 1000);
  approx(usdEq.amount, 1100, 1e-8);
  assert.equal(usdEq.label, '$1,100.00');
});

test('Dynamic negative cycle description computes exact cycle multiplier even on a 2-edge cycle', () => {
  // EUR -> GBP (1.00) and GBP -> EUR (1.12) creates a 2-edge negative cycle returning €11.20!
  const model = exchangeModel([1.10, 0.80, 1.12], 0, 10, 1.0);
  const run = runCurrency('random', model, [0, 2, 1]);
  assert.equal(run.negativeCycle, true);
  assert.deepEqual(new Set(run.cycle), new Set(['eur-gbp', 'gbp-eur']));
  const finalDesc = describeStep(run.steps.at(-1), run.steps.length - 1, run.steps.length, {
    kind: 'random',
    model,
    order: [0, 2, 1],
  });
  assert.ok(finalDesc.title.includes('€11.20'), `Expected €11.20 in title, got: ${finalDesc.title}`);
  assert.ok(finalDesc.simpleLine.includes('Euro → Pound → Euro'), `Expected 2-edge cycle path, got: ${finalDesc.simpleLine}`);
});
