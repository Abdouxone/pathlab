import React, { useMemo, useState } from 'react';
import { computeComplexityMetrics } from './routing.js';

const SIZE_CARDS = [
  {
    name: 'Tiny town (this example)',
    v: 5,
    e: 6,
    desc: 'Only 5 stations and 6 roads — the computer finishes in a blink!',
  },
  {
    name: 'Medium city',
    v: 10,
    e: 18,
    desc: 'Twice as many stations and 3× as many roads means 6× more checks.',
  },
  {
    name: 'Big country',
    v: 30,
    e: 80,
    desc: 'Lots of stations and roads — the computer has thousands of checks to do!',
  },
];

export function ComplexityStrip({
  v,
  e,
  entityName = 'stations',
  edgeName = 'roads',
  actualAttempts = null,
  actualPasses = null,
  actualCycleChecks = null,
}) {
  const maxRelax = Math.max(0, v - 1) * e;
  const maxTotal = v * e;
  return (
    <section className="pl-proof-card pl-complexity-card" aria-label="Algorithm time and space complexity">
      <div className="pl-proof-head">
        <h3>Algorithm Complexity — How much work does Randomized Bellman–Ford do?</h3>
        <span className="pl-cx-live-pill tabular">
          V = {v} {entityName} · E = {e} {edgeName}
        </span>
      </div>
      <div className="pl-cx-summary-grid">
        <div className="pl-cx-box is-blue">
          <div className="pl-cx-box-top">
            <span>Time Complexity</span>
            <strong className="tabular">O(V × E)</strong>
          </div>
          <p className="pl-cx-simple">
            Checks every arrow up to <b>V − 1</b> rounds, plus <b>1</b> final safety check for endless loops.
          </p>
          <div className="pl-cx-live tabular">
            Here: ({v} − 1) × {e} = <b>{maxRelax}</b> max checks + <b>{e}</b> safety = <b>{maxTotal}</b> worst-case
            {actualAttempts !== null
              ? ` · This run used ${actualAttempts} checks${actualCycleChecks ? ` + ${actualCycleChecks} safety` : ''} (${actualPasses} round${actualPasses === 1 ? '' : 's'})`
              : ''}
          </div>
        </div>

        <div className="pl-cx-box is-green">
          <div className="pl-cx-box-top">
            <span>Space (Memory)</span>
            <strong className="tabular">O(V + E)</strong>
          </div>
          <p className="pl-cx-simple">
            Remembers the best cost &amp; parent arrow for each of the <b>V</b> {entityName}, plus the <b>E</b> {edgeName}.
          </p>
          <div className="pl-cx-live tabular">
            Here: stores <b>{v}</b> {entityName} + <b>{e}</b> {edgeName} = linear in map size.
          </div>
        </div>

        <div className="pl-cx-box is-slate">
          <div className="pl-cx-box-top">
            <span>Shuffling Effect</span>
            <strong className="tabular">G⁺ &amp; G⁻ Sweeps</strong>
          </div>
          <p className="pl-cx-simple">
            Shuffles the {entityName} once in <b>O(V)</b>, then walks <b>Forward</b> (#1→#{v}) and <b>Backward</b> (#{v}→#1).
          </p>
          <div className="pl-cx-live">
            Worst-case stays <b>O(V × E)</b> — shuffling often needs fewer rounds in practice, never guarantees faster worst-case Big-O.
          </div>
        </div>
      </div>
    </section>
  );
}

export function ComplexityExplorer({ liveV = 5, liveE = 6, actualAttempts = null, actualPasses = null }) {
  const [v, setV] = useState(liveV);
  const [e, setE] = useState(liveE);
  const [showFormal, setShowFormal] = useState(false);

  const maxEdges = Math.min(240, v * (v - 1));
  const clampedE = Math.min(e, maxEdges);
  const metrics = useMemo(() => computeComplexityMetrics(v, clampedE), [v, clampedE]);

  const chartW = 520;
  const chartH = 200;
  const padL = 48;
  const padR = 18;
  const padT = 18;
  const padB = 30;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const maxV = 40;
  const maxCurveOps = maxV * Math.round(maxV * 3.5);
  const maxY = Math.ceil(Math.max(maxCurveOps, metrics.veProduct * 1.15) / 1000) * 1000;

  const mapX = vx => padL + ((vx - 3) / (maxV - 3)) * plotW;
  const mapY = ops => padT + plotH - (Math.min(maxY, ops) / maxY) * plotH;

  const sparsePoints = [];
  const mediumPoints = [];
  for (let vx = 3; vx <= maxV; vx += 2) {
    sparsePoints.push(`${mapX(vx).toFixed(1)},${mapY(vx * Math.round(vx * 1.5)).toFixed(1)}`);
    mediumPoints.push(`${mapX(vx).toFixed(1)},${mapY(vx * Math.round(vx * 3.5)).toFixed(1)}`);
  }

  const userX = mapX(Math.max(3, Math.min(maxV, metrics.v)));
  const userY = mapY(metrics.veProduct);
  const labelText = `V=${metrics.v}, E=${metrics.e} (${metrics.veProduct.toLocaleString()})`;
  const pillW = Math.max(108, labelText.length * 6.4 + 14);
  const pillX = userX > chartW - pillW - 22 ? userX - pillW - 8 : userX + 8;
  const pillY = Math.max(padT + 2, Math.min(padT + plotH - 26, userY - 26));

  return (
    <div className="rt-complexity">
      {/* 1. Kid-friendly visual intuition FIRST */}
      <div className="rt-complexity-intro">
        <div>
          <h3>If we add more stations and roads, the computer has more things to check.</h3>
          <p>
            Click any network size below to see how quickly the number of road checks grows!
          </p>
        </div>
        <button
          type="button"
          className="pl-mini-action"
          onClick={() => {
            setV(liveV);
            setE(liveE);
          }}
        >
          Match 3D map ({liveV} stations, {liveE} roads)
        </button>
      </div>

      <div className="rt-size-ladder">
        {SIZE_CARDS.map(card => {
          const ops = card.v * card.e;
          const active = v === card.v && clampedE === card.e;
          return (
            <button
              key={card.name}
              type="button"
              className={'rt-size-card' + (active ? ' is-active' : '')}
              onClick={() => {
                setV(card.v);
                setE(card.e);
              }}
            >
              <strong>{card.name}</strong>
              <span className="rt-size-counts">
                {card.v} stations · {card.e} roads
              </span>
              <div className="rt-size-bar">
                <span style={{ width: `${Math.max(6, Math.min(100, (ops / 2400) * 100))}%` }} />
              </div>
              <em className="tabular">~{ops.toLocaleString()} road checks</em>
              <small>{card.desc}</small>
            </button>
          );
        })}
      </div>

      {/* 2. Interactive sliders + Growth chart */}
      <div className="rt-cx-explorer">
        <div className="rt-cx-controls">
          <div className="rt-cx-slider-row">
            <div className="rt-cx-slider-head">
              <label htmlFor="cx-routers">
                <strong>V</strong> · Stations (routers)
              </label>
              <span className="tabular">{metrics.v} stations</span>
            </div>
            <input
              id="cx-routers"
              type="range"
              min="3"
              max="40"
              step="1"
              value={v}
              onChange={ev => {
                const nextV = Number(ev.target.value);
                setV(nextV);
                setE(prev => Math.min(prev, Math.min(240, nextV * (nextV - 1))));
              }}
              className="pl-slider"
            />
          </div>

          <div className="rt-cx-slider-row">
            <div className="rt-cx-slider-head">
              <label htmlFor="cx-edges">
                <strong>E</strong> · Roads (connections)
              </label>
              <span className="tabular">{metrics.e} roads</span>
            </div>
            <input
              id="cx-edges"
              type="range"
              min={Math.max(3, v - 1)}
              max={maxEdges}
              step="1"
              value={clampedE}
              onChange={ev => setE(Number(ev.target.value))}
              className="pl-slider"
            />
          </div>

          <div className="rt-cx-cards">
            <div className="rt-cx-card is-accent">
              <span>Simple workload model (V × E)</span>
              <strong className="tabular">
                {metrics.v} × {metrics.e} = {metrics.veProduct.toLocaleString()}
              </strong>
              <small>Illustrative check count, not real clock time</small>
            </div>
            <div className="rt-cx-card">
              <span>Worst-case road checks</span>
              <strong className="tabular">
                ({metrics.v} − 1) × {metrics.e} = {metrics.maxRelaxAttempts.toLocaleString()}
              </strong>
              <small>
                + {metrics.cycleCheckOps} final double-checks
                {actualAttempts !== null && v === liveV && clampedE === liveE
                  ? ` · Current run used ${actualAttempts} (${actualPasses} rounds)`
                  : ''}
              </small>
            </div>
            <div className="rt-cx-card">
              <span>Memory needed · O(V + E)</span>
              <strong className="tabular">~{metrics.graphStorageUnits} slots</strong>
              <small>Stations + roads stored in memory</small>
            </div>
          </div>
        </div>

        <div className="rt-cx-chart-card">
          <div className="rt-cx-chart-head">
            <strong>How workload grows as the map gets bigger</strong>
            <div className="rt-cx-legend">
              <span>
                <i className="is-sparse" /> Few roads (E ≈ 1.5V)
              </span>
              <span>
                <i className="is-dense" /> Many roads (E ≈ 3.5V)
              </span>
            </div>
          </div>
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="rt-cx-svg"
            role="img"
            aria-label="Chart showing Bellman-Ford workload growing as stations and roads increase"
          >
            {[0, 0.5, 1].map(frac => {
              const y = padT + plotH * (1 - frac);
              const val = Math.round(maxY * frac);
              return (
                <g key={frac}>
                  <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#e7edf2" strokeWidth="1" />
                  <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#7d8d9b">
                    {val}
                  </text>
                </g>
              );
            })}
            {[8, 16, 24, 32, 40].map(vx => (
              <text key={vx} x={mapX(vx)} y={chartH - 9} textAnchor="middle" fontSize="10" fill="#7d8d9b">
                V={vx}
              </text>
            ))}
            <polyline fill="none" stroke="#85accf" strokeWidth="2" points={mediumPoints.join(' ')} />
            <polyline fill="none" stroke="#2f8d72" strokeWidth="2.4" points={sparsePoints.join(' ')} />
            <line
              x1={userX}
              y1={userY}
              x2={userX}
              y2={padT + plotH}
              stroke="#2b6cb0"
              strokeDasharray="3 3"
              strokeWidth="1.2"
            />
            <circle cx={userX} cy={userY} r="5.5" fill="#2b6cb0" stroke="#ffffff" strokeWidth="2" />
            <rect
              x={pillX}
              y={pillY}
              width={pillW}
              height="20"
              rx="5"
              fill="#ffffff"
              fillOpacity="0.94"
              stroke="#c5d9ec"
              strokeWidth="1"
            />
            <text
              x={pillX + pillW / 2}
              y={pillY + 13.5}
              fontSize="10.5"
              fontWeight="600"
              fill="#1f4d78"
              textAnchor="middle"
            >
              {labelText}
            </text>
          </svg>
        </div>
      </div>

      {/* 3. Optional formal computer-science explanation */}
      <div className="rt-formal-toggle-row">
        <button type="button" className="pl-inline-link" onClick={() => setShowFormal(v => !v)}>
          {showFormal ? 'Hide formal Big-O explanation' : 'Want the formal computer science formula (O(V × E))?'}
        </button>
      </div>

      {showFormal && (
        <div className="rt-cx-derivation">
          <div>
            <h4>Time complexity · O(V × E)</h4>
            <p>
              Bellman–Ford performs at most <code>V − 1</code> relaxation rounds, checking all <code>E</code> connections
              in each round: <code>(V − 1) × E = O(V × E)</code>. A separate final pass of <code>E</code> checks
              verifies whether a negative cycle exists (<code>O(E)</code>).
            </p>
          </div>
          <div>
            <h4>Space complexity · O(V + E)</h4>
            <p>
              Core graph storage holds <code>V</code> stations (distances, parents, vertex order) plus <code>E</code>{' '}
              connections: <code>O(V + E)</code>. Recording every animation frame for interactive replay uses separate
              temporary history memory.
            </p>
          </div>
          <div>
            <h4>Randomization overhead (actual code)</h4>
            <p>
              Pathlab performs one <code>O(V)</code> Fisher–Yates vertex shuffle and builds the forward/backward sweep
              order in <code>O(E log E)</code> (reducible to <code>O(V + E)</code> with bucket sort): full expression{' '}
              <code>O(V + E log E + (V − 1)E + E) = O(V × E)</code>. Randomization does <strong>not</strong> improve
              worst-case asymptotic complexity; Bannister &amp; Eppstein (2012) show an expected constant-factor pass
              reduction under Yen’s sweeps, not a lower Big-O class.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export function RealInternetGuide() {
  return (
    <div className="rt-realworld">
      <div className="rt-rw-header">
        <h3>How does this relate to the real internet?</h3>
        <span className="rt-rw-badge">Real protocol · RIP</span>
      </div>
      <p className="rt-rw-lead">
        Real internet routers talk to their neighbors to learn the best roads for your messages. A classic protocol called{' '}
        <strong>RIP (Routing Information Protocol)</strong> uses these exact Bellman–Ford ideas!
      </p>

      <div className="rt-rw-grid">
        <div className="rt-rw-card">
          <h4>What RIP does</h4>
          <ul>
            <li>Each router shares its list of distances with the stations right next to it.</li>
            <li>When a neighbor knows a shorter route, the router updates its routing table.</li>
            <li>
              RIP counts <strong>hops</strong> (stations passed through) and sets a{' '}
              <strong>maximum distance of 15 hops</strong> (16 means unreachable).
            </li>
          </ul>
        </div>

        <div className="rt-rw-card is-distinction">
          <h4>What Pathlab simplifies (honest note)</h4>
          <ul>
            <li>
              <strong>Shuffling is for learning:</strong> Pathlab’s random checking order demonstrates Randomized
              Bellman–Ford — <strong>RIP itself does not run Randomized Bellman–Ford.</strong>
            </li>
            <li>
              <strong>Simple glowing messages:</strong> Moving particles show ideas and routes, not real TCP/IP packets.
            </li>
            <li>
              <strong>Real internet protocols do more:</strong> Real networks also handle timers, loop guards, OSPF, and
              BGP.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
