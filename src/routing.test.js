import test from 'node:test';
import assert from 'node:assert/strict';
import { executeGraph } from './algorithms.js';
import {
  DEFAULT_LINKS,
  DEFAULT_ROUTING_ORDER,
  ROUTERS,
  ROUTING_PHASES,
  ROUTING_PRESETS,
  computeAllRoutes,
  computeComplexityMetrics,
  describeRoutingStep,
  passBoundaries,
  reconstructRoute,
  routingModel,
  runRouting,
  shuffleRouterOrder,
  stepForPhase,
  summarizeRoutingOrder,
} from './routing.js';

const EXPECTED_DISTANCES = [0, 4, 2, 5, 7];
const EXPECTED_ROUTE_IDS = ['Home', 'Top', 'Bridge', 'Website'];

test('Simple 5-station, 6-road network converges to optimal cost 7 across all algorithms', () => {
  const model = routingModel();
  assert.equal(model.vCount, 5);
  assert.equal(model.eCount, 6);
  assert.equal(model.veProduct, 30);
  assert.ok(model.edges.every(e => e.w > 0), 'All default routing road costs must be positive');

  for (const kind of ['random', 'standard', 'dijkstra']) {
    const run = runRouting(kind, model, DEFAULT_ROUTING_ORDER);
    assert.equal(run.supported, true);
    assert.equal(run.negativeCycle, false);
    assert.deepEqual(run.stats.d, EXPECTED_DISTANCES);
    const route = reconstructRoute(run.stats.parents, model.destination, model.edges, model.source);
    assert.equal(route.reachable, true);
    assert.deepEqual(
      route.nodeIndices.map(i => ROUTERS[i].id),
      EXPECTED_ROUTE_IDS,
    );
  }
});

test('20 randomized checking orders all yield identical best route (cost 7) with differing pass counts', () => {
  const model = routingModel();
  let seed = 17;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  let current = [...DEFAULT_ROUTING_ORDER];
  const passCounts = new Set();

  for (let i = 0; i < 20; i++) {
    current = shuffleRouterOrder(current, rng);
    assert.equal(current.length, 5);
    assert.deepEqual([...current].sort((a, b) => a - b), [0, 1, 2, 3, 4]);
    const summary = summarizeRoutingOrder(current, model);
    assert.deepEqual(summary.finalDistances, EXPECTED_DISTANCES);
    assert.deepEqual(summary.routeNodes, EXPECTED_ROUTE_IDS);
    assert.equal(summary.reachable, true);
    passCounts.add(summary.passes);
  }

  assert.ok(passCounts.size >= 2, 'Randomized orders should produce varying pass counts');
});

test('Default execution demonstrates real relaxations: Bridge 8 -> 5 and Website 11 -> 10 -> 7', () => {
  const model = routingModel();
  const run = runRouting('random', model, DEFAULT_ROUTING_ORDER);

  for (const step of run.steps) {
    if (step.eventType === 'relax' || step.eventType === 'cycle-check') {
      if (Number.isFinite(step.fromDist)) {
        assert.equal(step.candidateDist, step.fromDist + step.edgeWeight);
      } else {
        assert.equal(step.candidateDist, Infinity);
      }
      assert.equal(step.newDist, step.changed ? step.candidateDist : step.prevDist);
    }
  }

  const bridgeImprove = run.steps.find(
    s => s.eventType === 'relax' && s.edge === 'top-bridge' && s.changed && s.prevDist === 8 && s.newDist === 5,
  );
  const webImprove = run.steps.find(
    s => s.eventType === 'relax' && s.edge === 'bridge-website' && s.changed && s.prevDist === 10 && s.newDist === 7,
  );
  assert.ok(bridgeImprove, 'Must relax Top -> Bridge improving Bridge from 8 to 5');
  assert.ok(webImprove, 'Must relax Bridge -> Website improving Website from 10 to 7');
});

test('Closing roads reroutes cleanly and handles unreachable website without errors', () => {
  // Close Top -> Bridge => best route becomes Home -> Bottom -> Bridge -> Website (10)
  const noShortcut = routingModel(DEFAULT_LINKS, ['top-bridge']);
  const run10 = runRouting('random', noShortcut, DEFAULT_ROUTING_ORDER);
  assert.equal(run10.stats.d[4], 10);
  assert.deepEqual(
    reconstructRoute(run10.stats.parents, 4, noShortcut.edges).nodeIndices.map(i => ROUTERS[i].id),
    ['Home', 'Bottom', 'Bridge', 'Website'],
  );

  // Close Bridge -> Website => only Home -> Bottom -> Website (11) remains
  const directOnly = routingModel(DEFAULT_LINKS, ['bridge-website']);
  const run11 = runRouting('random', directOnly, DEFAULT_ROUTING_ORDER);
  assert.equal(run11.stats.d[4], 11);

  // Close both roads into Website => unreachable (Infinity)
  const isolated = routingModel(DEFAULT_LINKS, ['bridge-website', 'bottom-website']);
  const runInf = runRouting('random', isolated, DEFAULT_ROUTING_ORDER);
  assert.equal(runInf.negativeCycle, false);
  assert.equal(runInf.stats.d[4], Infinity);
  assert.equal(reconstructRoute(runInf.stats.parents, 4, isolated.edges).reachable, false);
});

test('Negative-edge and negative-cycle correctness verified on general graphs', () => {
  const labels = ['S', 'A', 'B', 'C'];
  const acyclicNeg = [
    { id: 'e1', u: 0, v: 1, w: 5 },
    { id: 'e2', u: 0, v: 2, w: 4 },
    { id: 'e3', u: 1, v: 2, w: -3 },
    { id: 'e4', u: 2, v: 3, w: 2 },
  ];
  const okRun = executeGraph('random', labels, acyclicNeg, [0, 3, 1, 2], 0);
  assert.equal(okRun.negativeCycle, false);
  assert.deepEqual(okRun.stats.d, [0, 5, 2, 4]);

  const negCycle = [
    { id: 'e1', u: 0, v: 1, w: 2 },
    { id: 'e2', u: 1, v: 2, w: -4 },
    { id: 'e3', u: 2, v: 1, w: 1 },
    { id: 'e4', u: 2, v: 3, w: 3 },
  ];
  const cycRun = executeGraph('random', labels, negCycle, [3, 2, 1, 0], 0);
  assert.equal(cycRun.negativeCycle, true);
  assert.deepEqual(cycRun.affected, [1, 2, 3]);
  assert.equal(cycRun.stats.d[0], 0);
  assert.equal(cycRun.stats.d[3], -Infinity);
});

test('All 8 phases and step descriptions are deterministic and clean for beginners', () => {
  const model = routingModel();
  assert.equal(ROUTING_PHASES.length, 8);
  assert.equal(ROUTING_PRESETS.length, 4);

  for (const kind of ['random', 'standard', 'dijkstra']) {
    const run = runRouting(kind, model, DEFAULT_ROUTING_ORDER);
    assert.ok(passBoundaries(run.steps).length >= 3);

    for (const phase of ROUTING_PHASES) {
      const idx = stepForPhase(phase.id, run, model);
      assert.ok(idx >= 0 && idx < run.steps.length);
    }

    const forward = run.steps.map((s, idx) =>
      describeRoutingStep(s, idx, run.steps.length, { kind, model, order: DEFAULT_ROUTING_ORDER }),
    );
    const backward = [...run.steps]
      .map((s, idx) => describeRoutingStep(s, idx, run.steps.length, { kind, model, order: DEFAULT_ROUTING_ORDER }))
      .reverse()
      .reverse();
    assert.deepEqual(forward, backward);

    for (const d of forward) {
      assert.ok(d.simpleLine.length > 0 && !d.simpleLine.includes('undefined') && !d.simpleLine.includes('NaN'));
      assert.ok(d.takeaway.length > 0 && !d.takeaway.includes('undefined') && !d.takeaway.includes('NaN'));
    }
  }
});

test('Complexity explorer metrics work accurately across tiny, medium, and large networks', () => {
  const tiny = computeComplexityMetrics(5, 6);
  assert.equal(tiny.veProduct, 30);
  assert.equal(tiny.maxRelaxAttempts, 24);
  assert.equal(tiny.cycleCheckOps, 6);

  const medium = computeComplexityMetrics(10, 18);
  assert.equal(medium.veProduct, 180);

  const big = computeComplexityMetrics(30, 80);
  assert.equal(big.veProduct, 2400);
  assert.throws(() => routingModel([{ id: 'bad', u: 0, v: 1, w: 0 }]), RangeError);
});

test('computeAllRoutes accurately ranks all 3 routes and updates live when roads close', () => {
  const full = routingModel();
  const routes = computeAllRoutes(full);
  assert.equal(routes.length, 3);
  assert.deepEqual(routes.map(r => r.totalCost), [7, 10, 11]);
  assert.deepEqual(routes[0].nodeLabels, ['Home', 'Top', 'Bridge', 'Website']);
  assert.equal(routes[0].isBest, true);
  assert.equal(routes[1].extraCost, 3);
  assert.equal(routes[2].hops, 2);
  assert.equal(routes[2].extraCost, 4);

  const noShortcut = routingModel(DEFAULT_LINKS, ['top-bridge']);
  const rerouted = computeAllRoutes(noShortcut);
  assert.equal(rerouted.length, 2);
  assert.deepEqual(rerouted.map(r => r.totalCost), [10, 11]);
  assert.equal(rerouted[0].isBest, true);

  const isolated = routingModel(DEFAULT_LINKS, ['bridge-website', 'bottom-website']);
  assert.equal(computeAllRoutes(isolated).length, 0);
});
