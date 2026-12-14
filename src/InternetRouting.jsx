import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import RoutingScene from './RoutingScene.jsx';
import { ComplexityExplorer, ComplexityStrip, RealInternetGuide } from './ComplexityExplorer.jsx';
import {
  DEFAULT_LINKS,
  DEFAULT_ROUTING_ORDER,
  ROUTERS,
  ROUTING_PHASES,
  ROUTING_PRESETS,
  computeAllRoutes,
  describeRoutingStep,
  routingModel,
  runRouting,
  shuffleRouterOrder,
  stepForPhase,
  summarizeRoutingOrder,
} from './routing.js';
import './currency.css';
import './routing.css';

const ALGORITHMS = {
  random: 'Randomized Bellman–Ford',
  standard: 'Bellman–Ford',
  dijkstra: 'Dijkstra',
};

const ICON_PATHS = {
  graph: <><circle cx="5" cy="6" r="2" /><circle cx="19" cy="5" r="2" /><circle cx="13" cy="19" r="2" /><path d="m7 6 10-1M6 8l6 9m6-10-4 10" /></>,
  play: <path d="m9 5 11 7-11 7V5Z" />,
  pause: <path d="M9 5v14M15 5v14" />,
  prev: <path d="m15 6-6 6 6 6" />,
  next: <path d="m9 6 6 6-6 6" />,
  reset: <><path d="M3 12a9 9 0 1 1 3 6.7M3 4v8h8" /></>,
  shuffle: <><path d="M3 6h3c5 0 7 12 12 12h3M3 18h3c2 0 4-3 6-6s4-6 6-6h3m-4-4 4 4-4 4m0 4 4 4-4 4" /></>,
  expand: <path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" />,
  close: <path d="m6 6 12 12M6 18 18 6" />,
  cube: <path d="m12 3 9 5v8l-9 5-9-5V8l9-5Zm0 9 9-4m-9 4L3 8m9 4v9" />,
  camera: <><path d="M12 5a7 7 0 1 0 6.7 9" /><path d="M19 5v5h-5" /></>,
  sliders: <><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M2 14h4M10 8h4M18 16h4" /></>,
  chevron: <path d="m6 9 6 6 6-6" />,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
  cpu: <><rect x="6" y="6" width="12" height="12" rx="2" /><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" /></>,
  zap: <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />,
};

function Icon({ name, size = 16 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

const fmtSimple = val => (Number.isFinite(val) ? String(Math.round(val * 100) / 100) : '?');
const FAST_ORDER = [0, 1, 2, 3, 4];

export default function InternetRouting({ onNavigate }) {
  const [links, setLinks] = useState(() => DEFAULT_LINKS.map(l => ({ ...l })));
  const [disabledIds, setDisabledIds] = useState([]);
  const [kind, setKind] = useState('random');
  const [order, setOrder] = useState(() => [...DEFAULT_ROUTING_ORDER]);
  const [orderHistory, setOrderHistory] = useState(() => [[...DEFAULT_ROUTING_ORDER], [...FAST_ORDER]]);
  const [compareAKey, setCompareAKey] = useState(() => DEFAULT_ROUTING_ORDER.join('-'));
  const [compareBKey, setCompareBKey] = useState(() => FAST_ORDER.join('-'));
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [view, setView] = useState('3d');
  const [selectedRouter, setSelectedRouter] = useState(-1);
  const [selectedLink, setSelectedLink] = useState(null);
  const [previewRouteId, setPreviewRouteId] = useState(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [shuffleToken, setShuffleToken] = useState(0);
  const [introToken, setIntroToken] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [stepSettled, setStepSettled] = useState(true);

  const stageRef = useRef(null);
  const stepProgressRef = useRef(1);
  const animatingSingleRef = useRef(false);
  const singleStepRafRef = useRef(0);
  const reducedMotion = useReducedMotion();

  const model = useMemo(() => routingModel(links, disabledIds), [links, disabledIds]);
  const runs = useMemo(
    () => Object.fromEntries(Object.keys(ALGORITHMS).map(key => [key, runRouting(key, model, order)])),
    [model, order],
  );
  const run = runs[kind];
  const maxStep = run.steps.length - 1;
  const safeStep = Math.min(step, maxStep);
  const currentState = run.steps[safeStep];
  const activePhase = ROUTING_PHASES[phaseIdx];

  const stepDescriptor = useMemo(
    () => describeRoutingStep(currentState, safeStep, run.steps.length, { kind, model, order }),
    [currentState, safeStep, run.steps.length, kind, model, order],
  );

  const orderSummaries = useMemo(
    () => orderHistory.map(ord => summarizeRoutingOrder(ord, model)),
    [orderHistory, model],
  );
  const allRoutes = useMemo(() => computeAllRoutes(model), [model]);
  const activePreviewRoute = allRoutes.find(r => r.id === previewRouteId) || null;
  const previewEdges = activePreviewRoute ? activePreviewRoute.edgeIds : null;
  const summaryA = orderSummaries.find(s => s.key === compareAKey) || orderSummaries[0];
  const summaryB = orderSummaries.find(s => s.key === compareBKey) || orderSummaries[1] || orderSummaries[0];

  const finalRunDescriptor = useMemo(
    () =>
      describeRoutingStep(runs.random.stats, runs.random.steps.length - 1, runs.random.steps.length, {
        kind: 'random',
        model,
        order,
      }),
    [runs.random, model, order],
  );

  const stopSingleStepAnim = useCallback(() => {
    animatingSingleRef.current = false;
    if (singleStepRafRef.current) {
      cancelAnimationFrame(singleStepRafRef.current);
      singleStepRafRef.current = 0;
    }
  }, []);

  const animateStepOnce = useCallback(
    (targetIdx, activeRun) => {
      stopSingleStepAnim();
      const s = activeRun.steps[targetIdx];
      const isEdge = s && (s.eventType === 'relax' || s.eventType === 'cycle-check');
      if (reducedMotion || !isEdge) {
        stepProgressRef.current = 1;
        setStepSettled(true);
        return;
      }
      stepProgressRef.current = 0;
      setStepSettled(false);
      animatingSingleRef.current = true;
      const durationMs = (s.changed ? 1200 : Number.isFinite(s.fromDist) ? 850 : 540) / speed;
      const start = performance.now();
      let revealed = false;

      const tick = now => {
        if (!animatingSingleRef.current) return;
        const p = Math.min(1, (now - start) / durationMs);
        stepProgressRef.current = p;
        if (!revealed && p >= 0.7) {
          revealed = true;
          setStepSettled(true);
        }
        if (p < 1) singleStepRafRef.current = requestAnimationFrame(tick);
        else {
          animatingSingleRef.current = false;
          singleStepRafRef.current = 0;
        }
      };
      singleStepRafRef.current = requestAnimationFrame(tick);
    },
    [reducedMotion, speed, stopSingleStepAnim],
  );

  useEffect(() => () => stopSingleStepAnim(), [stopSingleStepAnim]);

  useEffect(() => {
    if (!playing) return;
    stopSingleStepAnim();
    if (!run.supported || safeStep >= maxStep) {
      setPlaying(false);
      stepProgressRef.current = 1;
      setStepSettled(true);
      return;
    }

    const s = run.steps[safeStep];
    const isEdge = s.eventType === 'relax' || s.eventType === 'cycle-check';

    if (reducedMotion) {
      stepProgressRef.current = 1;
      setStepSettled(true);
      const timer = setTimeout(() => setStep(prev => Math.min(maxStep, prev + 1)), (s.changed ? 950 : 480) / speed);
      return () => clearTimeout(timer);
    }

    const baseMs = !isEdge
      ? 720
      : s.eventType === 'cycle-check'
        ? 300
        : s.changed
          ? 1350
          : Number.isFinite(s.fromDist)
            ? 780
            : 360;
    const durationMs = baseMs / speed;
    stepProgressRef.current = isEdge ? 0 : 1;
    setStepSettled(!isEdge);

    let rafId = 0;
    let startMs = performance.now();
    let revealed = !isEdge;

    const tick = now => {
      if (document.hidden) {
        startMs = now - stepProgressRef.current * durationMs;
        rafId = requestAnimationFrame(tick);
        return;
      }
      const p = Math.min(1, (now - startMs) / durationMs);
      stepProgressRef.current = isEdge ? p : 1;
      if (!revealed && p >= 0.7) {
        revealed = true;
        setStepSettled(true);
      }
      if (p >= 1) {
        if (safeStep < maxStep) setStep(safeStep + 1);
        else setPlaying(false);
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, safeStep, maxStep, run, speed, reducedMotion, stopSingleStepAnim]);

  // Keep active phase track in sync with algorithm progression
  useEffect(() => {
    if (safeStep === maxStep && maxStep > 0) setPhaseIdx(7);
    else if (safeStep > 0) {
      if (currentState.changed && Number.isFinite(currentState.prevDist)) setPhaseIdx(5);
      else if (currentState.eventType === 'relax') setPhaseIdx(currentState.changed ? 4 : 3);
    }
  }, [safeStep, maxStep, currentState]);

  const jumpToStep = useCallback(
    (target, animate = false) => {
      setPlaying(false);
      setPreviewRouteId(null);
      stopSingleStepAnim();
      const clamped = Math.max(0, Math.min(maxStep, target));
      setStep(clamped);
      if (animate) animateStepOnce(clamped, run);
      else {
        stepProgressRef.current = 1;
        setStepSettled(true);
      }
    },
    [maxStep, run, animateStepOnce, stopSingleStepAnim],
  );

  const handlePrev = useCallback(() => {
    if (safeStep > 0) jumpToStep(safeStep - 1, false);
  }, [safeStep, jumpToStep]);

  const handleNext = useCallback(() => {
    if (safeStep < maxStep) jumpToStep(safeStep + 1, true);
  }, [safeStep, maxStep, jumpToStep]);

  const handleReset = useCallback(() => {
    setPhaseIdx(2);
    jumpToStep(0, false);
  }, [jumpToStep]);

  const handlePlayPause = useCallback(() => {
    stopSingleStepAnim();
    if (playing) {
      setPlaying(false);
      return;
    }
    if (safeStep >= maxStep) {
      setStep(0);
      stepProgressRef.current = 0;
      setStepSettled(false);
      setPlaying(true);
      return;
    }
    if (safeStep === 0 && maxStep > 0) setStep(1);
    setPlaying(true);
  }, [playing, safeStep, maxStep, stopSingleStepAnim]);

  const handleShuffle = useCallback(() => {
    setPlaying(false);
    setPreviewRouteId(null);
    stopSingleStepAnim();
    if (kind !== 'random') setKind('random');
    const nextOrder = shuffleRouterOrder(order);
    const nextKey = nextOrder.join('-');
    setOrder(nextOrder);
    setOrderHistory(prev => (prev.some(item => item.join('-') === nextKey) ? prev : [nextOrder, ...prev].slice(0, 8)));
    setCompareBKey(compareAKey);
    setCompareAKey(nextKey);
    setPhaseIdx(6);
    setStep(0);
    stepProgressRef.current = 1;
    setStepSettled(true);
    setShuffleToken(t => t + 1);
  }, [kind, order, compareAKey, stopSingleStepAnim]);

  const handleSelectPhase = useCallback(
    idx => {
      const target = ROUTING_PHASES[idx];
      setPhaseIdx(idx);
      setPlaying(false);
      stopSingleStepAnim();
      setSelectedRouter(-1);
      setSelectedLink(null);
      if (target.id === 'start-goal') {
        setStep(0);
        setIntroToken(t => t + 1);
        stepProgressRef.current = 1;
        setStepSettled(true);
      } else if (target.id === 'shuffle') {
        setStep(0);
        setShuffleToken(t => t + 1);
        stepProgressRef.current = 1;
        setStepSettled(true);
      } else {
        const sIdx = stepForPhase(target.id, run, model);
        jumpToStep(sIdx, sIdx > 0 && sIdx < maxStep);
      }
    },
    [run, model, maxStep, jumpToStep, stopSingleStepAnim],
  );

  const handleToggleLink = useCallback(
    linkId => {
      jumpToStep(0, false);
      setDisabledIds(prev => (prev.includes(linkId) ? prev.filter(id => id !== linkId) : [...prev, linkId]));
    },
    [jumpToStep],
  );

  const handleResetCamera = useCallback(() => {
    setSelectedRouter(-1);
    setSelectedLink(null);
    setResetSignal(v => v + 1);
  }, []);

  const toggleFullscreen = async () => {
    if (!fullscreen) {
      setFullscreen(true);
      if (stageRef.current?.requestFullscreen) {
        try {
          await stageRef.current.requestFullscreen();
        } catch {
          // Expanded CSS fallback works cleanly.
        }
      }
    } else {
      setFullscreen(false);
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          // Ignore exit errors.
        }
      }
    }
  };

  useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement) setFullscreen(false);
    };
    const onKey = event => {
      if (event.target.closest('input, select, textarea, [contenteditable="true"]')) return;
      if (event.key === 'Escape' && fullscreen) setFullscreen(false);
      else if (event.code === 'Space' && !event.target.closest('button, a, summary')) {
        event.preventDefault();
        handlePlayPause();
      } else if (event.key === 'ArrowRight' && !event.target.closest('input[type="range"]')) {
        event.preventDefault();
        handleNext();
      } else if (event.key === 'ArrowLeft' && !event.target.closest('input[type="range"]')) {
        event.preventDefault();
        handlePrev();
      } else if ((event.key === 'r' || event.key === 'R') && !event.metaKey && !event.ctrlKey) {
        handleResetCamera();
      }
    };
    document.addEventListener('fullscreenchange', onFs);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('keydown', onKey);
    };
  }, [fullscreen, handlePlayPause, handleNext, handlePrev, handleResetCamera]);

  const formula = stepDescriptor.formula;
  const inspectedRouter = selectedRouter >= 0 ? ROUTERS[selectedRouter] : null;
  const inspectedLink = selectedLink ? model.allLinks.find(l => l.id === selectedLink) : null;
  const optimalRoute = finalRunDescriptor.finalRoute;
  const optimalCost = runs.random.stats.d[model.destination];

  const showingIntroPhase = safeStep === 0 && (phaseIdx === 0 || phaseIdx === 1 || phaseIdx === 2 || phaseIdx === 6);
  const storyTitle = showingIntroPhase ? activePhase.title : stepDescriptor.title;
  const storyLine = showingIntroPhase ? activePhase.definition : stepDescriptor.simpleLine;
  const storyTakeaway = showingIntroPhase ? activePhase.takeaway : stepDescriptor.takeaway;
  const storyEyebrow = showingIntroPhase
    ? `Phase ${activePhase.number} of ${ROUTING_PHASES.length} · ${activePhase.label}`
    : stepDescriptor.badge;

  return (
    <div className="pl-app rt-app">
      {/* Minimal Unified Header */}
      <header className="pl-header">
        <div className="pl-header-left">
          <div className="pl-brand">
            <span className="pl-brand-mark">
              <Icon name="graph" size={18} />
            </span>
            <strong>Pathlab</strong>
          </div>
          <span className="pl-divider" aria-hidden="true" />
          <nav className="pl-nav" aria-label="Scenario selector">
            <button type="button" className="pl-nav-pill" onClick={() => onNavigate('currency')}>
              Currency Exchange
            </button>
            <button type="button" className="pl-nav-pill is-active" aria-current="page">
              Internet Routing
            </button>
            <button type="button" className="pl-nav-pill pl-nav-subtle" onClick={() => onNavigate('graph')}>
              Graph Lab
            </button>
          </nav>
        </div>

        <div className="pl-header-right">
          <button type="button" className="pl-btn pl-btn-primary pl-bigscreen-btn" onClick={toggleFullscreen}>
            <Icon name={fullscreen ? 'close' : 'expand'} size={15} />
            <span>{fullscreen ? 'Exit big screen' : 'Make screen bigger'}</span>
          </button>
        </div>
      </header>

      <main className="pl-main">
        {/* Clean Original Front Editorial Hero */}
        <section className="pl-hero">
          <div>
            <h1>
              Internet routing<span>.</span>
            </h1>
            <p>
              Send a message from your PC to a website and find the cheapest road.
            </p>
          </div>
          <div className="pl-hero-right">
            <span className={'pl-status-pill ' + (optimalRoute.reachable ? 'is-arb' : 'is-warn-pill')}>
              <i />
              <span className="pl-status-text">
                {optimalRoute.reachable
                  ? `Best road: ${optimalRoute.nodeIndices.map(i => ROUTERS[i].id).join(' → ')} (cost ${fmtSimple(optimalCost)})`
                  : 'Website is cut off (no open road)'}
              </span>
            </span>
          </div>
        </section>

        {/* Composed Stage: Unobstructed 3D World + Side-by-Side Phase Definition Story */}
        <section
          ref={stageRef}
          className={'pl-workspace-card' + (fullscreen ? ' is-fullscreen' : '')}
          aria-label="Interactive 3D Internet Routing studio"
        >
          <div className="pl-composed-stage">
            {/* Pure, Uncluttered 3D Network Canvas */}
            <div className="pl-canvas-pane">
              <div className="pl-corner-tools">
                <div className="pl-view-toggle" role="group" aria-label="View mode">
                  <button
                    type="button"
                    aria-pressed={view === '3d'}
                    className={view === '3d' ? 'is-active' : ''}
                    onClick={() => setView('3d')}
                  >
                    <Icon name="cube" size={13} />
                    3D
                  </button>
                  <button
                    type="button"
                    aria-pressed={view === 'graph'}
                    className={view === 'graph' ? 'is-active' : ''}
                    onClick={() => setView('graph')}
                  >
                    <Icon name="graph" size={13} />
                    2D
                  </button>
                </div>
                {view === '3d' && (
                  <button
                    type="button"
                    className="pl-chip-btn"
                    onClick={handleResetCamera}
                    title="Reset camera view (R)"
                  >
                    <Icon name="camera" size={13} />
                    Reset view
                  </button>
                )}
                <button
                  type="button"
                  className="pl-chip-btn"
                  onClick={toggleFullscreen}
                  aria-label={fullscreen ? 'Exit big screen' : 'Make screen bigger'}
                >
                  <Icon name={fullscreen ? 'close' : 'expand'} size={13} />
                  {fullscreen ? 'Exit' : 'Bigger'}
                </button>
              </div>

              <RoutingScene
                model={model}
                state={currentState}
                stepProgressRef={stepProgressRef}
                stepSettled={stepSettled}
                stepDescriptor={stepDescriptor}
                order={order}
                kind={kind}
                shuffleToken={shuffleToken}
                introToken={introToken}
                selectedRouter={selectedRouter}
                selectedLink={selectedLink}
                resetSignal={resetSignal}
                reducedMotion={reducedMotion}
                view={view}
                highlightMode={activePhase.mode}
                previewEdges={previewEdges}
                onSelectRouter={idx => {
                  setSelectedLink(null);
                  setSelectedRouter(prev => (prev === idx ? -1 : idx));
                }}
                onSelectLink={linkId => {
                  setSelectedRouter(-1);
                  setSelectedLink(prev => (prev === linkId ? null : linkId));
                }}
              />

              {/* Compact Popover ONLY when user explicitly clicks a station or road */}
              {inspectedRouter && (
                <div className="pl-inspect-popover" role="region" aria-label={`Inspecting ${inspectedRouter.name}`}>
                  <div className="pl-inspect-head">
                    <strong>{inspectedRouter.name}</strong>
                    <button type="button" onClick={handleResetCamera} aria-label="Close">
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                  <p className="rt-inspect-analogy">{inspectedRouter.analogy}</p>
                  <div className="pl-inspect-stats">
                    <div>
                      <span>Cheapest cost so far</span>
                      <strong>{fmtSimple(currentState.d[inspectedRouter.index])}</strong>
                    </div>
                  </div>
                  <p className="rt-inspect-desc">{inspectedRouter.role}</p>
                </div>
              )}

              {inspectedLink && (
                <div className="pl-inspect-popover" role="region" aria-label={`Inspecting road ${inspectedLink.label}`}>
                  <div className="pl-inspect-head">
                    <strong>{inspectedLink.label}</strong>
                    <button type="button" onClick={handleResetCamera} aria-label="Close">
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                  <div className="pl-inspect-stats">
                    <div>
                      <span>Road cost</span>
                      <strong>{inspectedLink.w}</strong>
                    </div>
                    <div>
                      <span>Status</span>
                      <strong>{inspectedLink.disabled ? 'Closed' : 'Open'}</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={'pl-mini-action rt-inspect-btn' + (inspectedLink.disabled ? ' is-primary' : '')}
                    onClick={() => handleToggleLink(inspectedLink.id)}
                  >
                    <Icon name="zap" size={13} />
                    {inspectedLink.disabled ? 'Re-open this road' : 'Close this road (see reroute!)'}
                  </button>
                </div>
              )}
            </div>

            {/* Dedicated Side-by-Side Phase Definition & Live Step Story Panel */}
            <aside className="pl-story-pane" aria-live={playing ? 'off' : 'polite'}>
              <div className="pl-story-eyebrow">
                <span>{storyEyebrow}</span>
                <span>
                  Step {safeStep} / {maxStep}
                </span>
              </div>

              {/* Crystal-clear per-step Algorithm Goal + Forward/Backward Sweep Tag */}
              <div className="pl-goal-bar">
                <div className="pl-goal-line">
                  <strong>Goal:</strong>{' '}
                  {stepDescriptor.goalLine?.replace(/^Goal:\s*/i, '') ||
                    'Find the cheapest total road from Home (0) to Website.'}
                </div>
                {stepDescriptor.sweepTag && (
                  <span className="pl-sweep-tag tabular">{stepDescriptor.sweepTag}</span>
                )}
              </div>

              <h2 className="pl-story-title">{storyTitle}</h2>
              <p className="pl-story-copy">{storyLine}</p>

              {/* Simple Visual Color Key */}
              <div className="pl-color-key" aria-label="Color guide">
                <span>
                  <i className="k-blue" /> Checking
                </span>
                <span>
                  <i className="k-green" /> Better road!
                </span>
                <span>
                  <i className="k-grey" /> Kept old
                </span>
              </div>

              {/* Simple Visual Comparison Box */}
              <div className="pl-story-box">
                {formula ? (
                  <>
                    <div className="pl-simple-eq">
                      {formula.reachable ? (
                        <>
                          <strong>
                            {formula.fromId} ({formula.fromLabel})
                          </strong>
                          <span>+ road ({formula.weightLabel})</span>
                          <span>=</span>
                          <strong className="is-blue">{formula.candidateLabel}</strong>
                        </>
                      ) : (
                        <span>We have not reached {formula.fromId} yet.</span>
                      )}
                    </div>
                    <div className="pl-compare-pair">
                      <div className="pl-pair-cell">
                        <span>Old cost at {formula.toId}</span>
                        <strong>{formula.prevLabel}</strong>
                      </div>
                      <div
                        className={
                          'pl-pair-cell ' +
                          (stepSettled ? (formula.improved ? 'is-green' : 'is-grey') : 'is-blue')
                        }
                      >
                        <span>New try</span>
                        <strong>{formula.candidateLabel}</strong>
                      </div>
                    </div>
                    <div
                      className={
                        'pl-verdict-bar ' +
                        (!stepSettled ? 'is-blue' : formula.improved ? 'is-green' : 'is-grey')
                      }
                    >
                      {!stepSettled
                        ? 'Checking if this road is cheaper…'
                        : !formula.reachable
                          ? `Wait — we haven’t reached ${formula.fromId} yet.`
                          : formula.improved
                            ? `${formula.candidateLabel} is cheaper! Replace ${formula.prevLabel} → ${formula.newLabel}`
                            : `Not cheaper — keep ${formula.prevLabel}`}
                    </div>
                  </>
                ) : (
                  <div className="pl-wallet-list">
                    {ROUTERS.map((r, idx) => {
                      const onRoute = currentState.done && stepDescriptor.finalRoute.nodeIndices.includes(idx);
                      const reached = Number.isFinite(currentState.d[idx]);
                      return (
                        <div
                          key={r.id}
                          className={'pl-wallet-row' + (onRoute ? ' is-green' : reached ? ' is-reached' : '')}
                        >
                          <span>
                            {r.id} <small>({r.shortName})</small>
                          </span>
                          <strong>{reached ? `cost ${fmtSimple(currentState.d[idx])}` : '?'}</strong>
                        </div>
                      );
                    })}
                    {kind === 'random' && (
                      <div className="pl-order-mini">
                        <span>Checking order:</span>
                        <strong>{order.map(i => ROUTERS[i].id).join(' → ')}</strong>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="pl-story-takeaway">{storyTakeaway}</div>
            </aside>
          </div>

          {/* Clickable Phase Track (Each Phase Has Its Own Definition!) + Simple Playback Controls */}
          <div className="pl-playback">
            <div className="pl-phase-track is-8" role="tablist" aria-label="Learning phases">
              {ROUTING_PHASES.map((phase, idx) => (
                <button
                  key={phase.id}
                  type="button"
                  role="tab"
                  aria-selected={phaseIdx === idx}
                  className={'pl-phase-btn' + (phaseIdx === idx ? ' is-active' : '')}
                  onClick={() => handleSelectPhase(idx)}
                >
                  <em>{phase.number}</em>
                  <span>{phase.label}</span>
                </button>
              ))}
            </div>

            <input
              className="pl-scrubber"
              type="range"
              aria-label="Algorithm execution step"
              min="0"
              max={maxStep}
              value={safeStep}
              style={{ '--pl-progress': `${maxStep > 0 ? (safeStep / maxStep) * 100 : 100}%` }}
              onChange={e => jumpToStep(Number(e.target.value), false)}
            />

            <div className="pl-transport">
              <div className="pl-transport-group">
                <button
                  type="button"
                  className="pl-btn pl-btn-icon"
                  onClick={handleReset}
                  title="Reset to start"
                  aria-label="Reset"
                >
                  <Icon name="reset" size={16} />
                </button>
                <button
                  type="button"
                  className="pl-btn"
                  disabled={safeStep <= 0}
                  onClick={handlePrev}
                  aria-label="Previous step"
                >
                  <Icon name="prev" size={16} />
                  <span>Previous</span>
                </button>
                <button type="button" className="pl-btn pl-btn-primary" onClick={handlePlayPause}>
                  <Icon name={playing ? 'pause' : 'play'} size={15} />
                  <span>{playing ? 'Pause' : safeStep >= maxStep ? 'Replay' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  className="pl-btn"
                  disabled={safeStep >= maxStep}
                  onClick={handleNext}
                  aria-label="Next step"
                >
                  <span>Next Step</span>
                  <Icon name="next" size={16} />
                </button>
              </div>

              <div className="pl-transport-right">
                <button
                  type="button"
                  className="pl-btn pl-btn-shuffle"
                  onClick={handleShuffle}
                  title="Check the stations in a new random order"
                >
                  <Icon name="shuffle" size={15} />
                  <span>Shuffle</span>
                </button>

                <label className="pl-select-wrap pl-speed-control">
                  <span className="sr-only">Animation speed</span>
                  <select aria-label="Animation speed" value={speed} onChange={e => setSpeed(Number(e.target.value))}>
                    <option value={0.5}>0.5×</option>
                    <option value={1}>1×</option>
                    <option value={2}>2×</option>
                  </select>
                </label>
              </div>
            </div>
          </div>
        </section>

        {/* Clear Route Proof ("Why THIS path?") & Algorithm Benefits Showcase */}
        <section className="pl-proof-card" aria-label="Why this path wins and why Bellman–Ford helps">
          <div className="pl-proof-grid">
            <div className="pl-proof-col">
              <div className="pl-proof-head">
                <h3>
                  {allRoutes.length > 0
                    ? `Why ${optimalRoute.nodeIndices.map(i => ROUTERS[i].id).join(' → ')} (cost ${fmtSimple(optimalCost)})? Click any route to see it in 3D`
                    : 'No open path to Website'}
                </h3>
                {activePreviewRoute && (
                  <button type="button" className="pl-inline-link" onClick={() => setPreviewRouteId(null)}>
                    Clear highlight
                  </button>
                )}
              </div>
              {allRoutes.length > 0 ? (
                <div className="pl-route-cards">
                  {allRoutes.map(route => {
                    const isPreviewing = previewRouteId === route.id;
                    return (
                      <button
                        key={route.id}
                        type="button"
                        className={
                          'pl-route-option' +
                          (route.isBest ? ' is-winner' : '') +
                          (isPreviewing ? ' is-previewing' : '')
                        }
                        onClick={() => setPreviewRouteId(prev => (prev === route.id ? null : route.id))}
                      >
                        <div className="pl-route-top">
                          <strong>{route.nodeLabels.join(' → ')}</strong>
                          <span className={'pl-route-badge ' + (route.isBest ? 'is-green' : 'is-grey')}>
                            {route.isBest
                              ? `Cheapest! (cost ${fmtSimple(route.totalCost)})`
                              : `cost ${fmtSimple(route.totalCost)} (+${fmtSimple(route.extraCost)} costlier)`}
                          </span>
                        </div>
                        <div className="pl-route-math tabular">
                          {route.weights.map(w => fmtSimple(w)).join(' + ')} = <b>{fmtSimple(route.totalCost)}</b> ·{' '}
                          <span>{route.hops} roads</span>
                        </div>
                        <p className="pl-route-note">{route.reason}</p>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="pl-red-explainer">
                  <p>
                    <strong>All roads into Website are closed!</strong> Bellman–Ford finishes cleanly and proves the
                    Website is unreachable (<code>?</code>) instead of guessing a broken path.
                  </p>
                </div>
              )}
            </div>

            <div className="pl-proof-col">
              <div className="pl-proof-head">
                <h3>Why use Bellman–Ford here?</h3>
              </div>
              <ul className="pl-benefit-list">
                <li>
                  <span className="pl-benefit-dot is-green" />
                  <div>
                    <strong>Doesn’t fall for traps or fewer-hop myths.</strong> Going <em>Home → Bottom</em> looks
                    cheapest at step 1 (<code>2</code> vs <code>4</code>), and <em>Home → Bottom → Website</em> has only
                    2 hops (cost <code>11</code>). Bellman–Ford keeps checking and discovers the{' '}
                    <code>Top → Bridge (1)</code> shortcut so <strong>cost 7</strong> wins!
                  </div>
                </li>
                <li>
                  <span className="pl-benefit-dot is-blue" />
                  <div>
                    <strong>Reroutes automatically if a road breaks.</strong> Click any 3D road (or use the road editor
                    below) to close it — Bellman–Ford immediately computes the new best route, or tells you honestly if
                    no path exists.
                  </div>
                </li>
                <li>
                  <span className="pl-benefit-dot is-green" />
                  <div>
                    <strong>Works on tricky networks &amp; any checking order.</strong> Unlike Dijkstra, Bellman–Ford
                    still works even if roads have credits/discounts (negative weights), catches loops safely, and always
                    finds the exact same best cost (<strong>{fmtSimple(optimalCost)}</strong>) no matter how you press{' '}
                    <strong>Shuffle</strong>.
                  </div>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Always-Visible Simple Complexity Card (Time O(V×E), Space O(V+E), Shuffling) */}
        <ComplexityStrip
          v={model.vCount}
          e={model.eCount}
          entityName="stations"
          edgeName="roads"
          actualAttempts={run.stats.attempts}
          actualPasses={run.stats.pass}
          actualCycleChecks={run.stats.cycleChecks}
        />

        {/* Optional Collapsed Advanced Drawers (Hidden by Default — Zero Clutter!) */}
        <section className="pl-drawers" aria-label="Optional exploration and deeper details">
          <details className="pl-drawer">
            <summary>
              <div className="pl-drawer-title">
                <Icon name="shuffle" size={16} />
                <span>Compare different checking orders</span>
                <small>{orderSummaries.length} orders compared side-by-side</small>
              </div>
              <Icon name="chevron" size={16} />
            </summary>
            <div className="pl-drawer-body">
              <div className="rt-compare-top">
                <p className="pl-muted-copy">
                  The computer can check the roads in a different order. Notice how the number of rounds and checks can
                  change, while the final cheapest road (<strong>cost {fmtSimple(optimalCost)}</strong>) always stays
                  identical! Shuffling does not guarantee a faster run.
                </p>
                <button type="button" className="pl-mini-action" onClick={handleShuffle}>
                  <Icon name="shuffle" size={13} />
                  Shuffle new order
                </button>
              </div>

              <div className="rt-compare-grid">
                {[
                  { label: 'Order A', summary: summaryA, selectedKey: compareAKey, onChange: setCompareAKey },
                  { label: 'Order B', summary: summaryB, selectedKey: compareBKey, onChange: setCompareBKey },
                ].map(slot => (
                  <div key={slot.label} className="rt-compare-card">
                    <div className="rt-compare-card-head">
                      <strong>{slot.label}</strong>
                      <select
                        aria-label={`Select order for ${slot.label}`}
                        value={slot.selectedKey}
                        onChange={e => slot.onChange(e.target.value)}
                      >
                        {orderSummaries.map((s, idx) => (
                          <option key={s.key} value={s.key}>
                            Order #{idx + 1} · {s.passes} rounds ({s.attempts} checks)
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="pl-inline-link"
                        onClick={() => {
                          setKind('random');
                          setOrder([...slot.summary.order]);
                          jumpToStep(0, false);
                          setShuffleToken(t => t + 1);
                        }}
                      >
                        Load in 3D
                      </button>
                    </div>
                    <div className="rt-compare-order">{slot.summary.orderLabel}</div>
                    <div className="rt-compare-metrics">
                      <div>
                        <span>Rounds</span>
                        <strong>{slot.summary.passes}</strong>
                      </div>
                      <div>
                        <span>Checks</span>
                        <strong>{slot.summary.attempts}</strong>
                      </div>
                      <div>
                        <span>Updates</span>
                        <strong>{slot.summary.updates}</strong>
                      </div>
                      <div>
                        <span>Final cost</span>
                        <strong>{fmtSimple(slot.summary.targetCost)}</strong>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </details>

          <details className="pl-drawer">
            <summary>
              <div className="pl-drawer-title">
                <Icon name="cpu" size={16} />
                <span>What if the network gets bigger? (Complexity)</span>
                <small>Tiny vs Medium vs Big + optional O(V × E) explorer</small>
              </div>
              <Icon name="chevron" size={16} />
            </summary>
            <div className="pl-drawer-body">
              <ComplexityExplorer
                liveV={model.vCount}
                liveE={model.eCount}
                actualAttempts={run.stats.attempts}
                actualPasses={run.stats.pass}
              />
            </div>
          </details>

          <details className="pl-drawer">
            <summary>
              <div className="pl-drawer-title">
                <Icon name="globe" size={16} />
                <span>How does this relate to the real internet? (RIP)</span>
                <small>Simple guide to real router protocols & 15-hop limit</small>
              </div>
              <Icon name="chevron" size={16} />
            </summary>
            <div className="pl-drawer-body">
              <RealInternetGuide />
            </div>
          </details>

          <details className="pl-drawer">
            <summary>
              <div className="pl-drawer-title">
                <Icon name="sliders" size={16} />
                <span>Edit road costs, close a road, switch algorithm & step log</span>
                <small>
                  {model.eCount}/{model.allLinks.length} roads open · {ALGORITHMS[kind]}
                </small>
              </div>
              <Icon name="chevron" size={16} />
            </summary>
            <div className="pl-drawer-body rt-topology-body">
              <div className="pl-adv-algo-row">
                <span className="pl-sub-label">Algorithm</span>
                <div className="pl-algo-switcher" role="group" aria-label="Choose algorithm">
                  {Object.entries(ALGORITHMS).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={kind === key}
                      className={'pl-algo-btn' + (kind === key ? ' is-active' : '')}
                      onClick={() => {
                        setKind(key);
                        jumpToStep(0, false);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pl-preset-row">
                <span className="pl-sub-label">Try road closures</span>
                <div className="pl-preset-pills">
                  {ROUTING_PRESETS.map(preset => {
                    const active =
                      preset.disabledIds.length === disabledIds.length &&
                      preset.disabledIds.every(id => disabledIds.includes(id));
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        className={'pl-pill-btn' + (active ? ' is-active' : '')}
                        onClick={() => {
                          jumpToStep(0, false);
                          setLinks(DEFAULT_LINKS.map(l => ({ ...l })));
                          setDisabledIds([...preset.disabledIds]);
                        }}
                      >
                        <strong>{preset.label}</strong>
                        <span>{preset.short}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rt-links-editor">
                {model.allLinks.map(link => (
                  <div key={link.id} className={'rt-link-editor-item' + (link.disabled ? ' is-disabled' : '')}>
                    <button
                      type="button"
                      className="rt-link-toggle"
                      onClick={() => handleToggleLink(link.id)}
                      title={link.disabled ? 'Re-open road' : 'Close road'}
                    >
                      <span className={'rt-dot ' + (link.disabled ? 'is-off' : 'is-on')} />
                      <strong>
                        {ROUTERS[link.u].id}→{ROUTERS[link.v].id}
                      </strong>
                    </button>
                    <input
                      type="number"
                      min="1"
                      max="99"
                      step="1"
                      aria-label={`Cost of ${ROUTERS[link.u].id} to ${ROUTERS[link.v].id}`}
                      value={link.w}
                      disabled={link.disabled}
                      onChange={e => {
                        const val = Number(e.target.value);
                        if (!Number.isFinite(val) || val < 1 || val > 99) return;
                        jumpToStep(0, false);
                        setLinks(prev => prev.map(l => (l.id === link.id ? { ...l, w: val } : l)));
                      }}
                    />
                  </div>
                ))}
              </div>

              <div className="pl-details-grid">
                <div className="pl-subcard">
                  <h3>Station cost table</h3>
                  <table className="pl-table">
                    <thead>
                      <tr>
                        <th>Station</th>
                        <th>Cheapest cost</th>
                        <th>Came from</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ROUTERS.map((r, idx) => (
                        <tr key={r.id}>
                          <td>
                            <strong>{r.id}</strong> <small className="pl-muted-inline">({r.shortName})</small>
                          </td>
                          <td className="tabular">{fmtSimple(currentState.d[idx])}</td>
                          <td>{currentState.parents[idx] ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="pl-subcard">
                  <h3>Full step log (click any step to jump)</h3>
                  <ol className="pl-trace-list">
                    {run.steps.map((s, idx) => (
                      <li key={idx}>
                        <button
                          type="button"
                          className={'pl-trace-row' + (idx === safeStep ? ' is-now' : '')}
                          onClick={() => jumpToStep(idx, idx > safeStep)}
                        >
                          <span className="pl-trace-idx">{idx}</span>
                          <span className="pl-trace-phase">{s.phase}</span>
                          <span className="pl-trace-msg">{s.message}</span>
                        </button>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </div>
          </details>
        </section>

        <footer className="pl-footer">
          <span>Simple educational routing model · Glowing particles show conceptual message flow</span>
          <span>Pathlab · Interactive Bellman–Ford learning studio</span>
        </footer>
      </main>
    </div>
  );
}
