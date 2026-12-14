import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CurrencyScene from './CurrencyScene.jsx';
import { ComplexityExplorer, ComplexityStrip } from './ComplexityExplorer.jsx';
import {
  currencies,
  defaultRates,
  exchangeModel,
  money,
  runCurrency,
  shuffleCurrencyOrder,
  signed,
} from './currency.js';
import {
  SCENARIO_PRESETS,
  describeStep,
  equivalentCapital,
  formatDistance,
  getCurrencyPhases,
  summarizeOrderRun,
} from './simulationEvents.js';
import './currency.css';
import './routing.css';

const ALGORITHMS = {
  random: 'Randomized Bellman–Ford',
  standard: 'Bellman–Ford',
  dijkstra: 'Dijkstra',
};

const STRATEGIES = {
  random: 'Checks roads in a shuffled coin order.',
  standard: 'Checks roads in the same fixed order every round.',
  dijkstra: 'Always locks in the best unvisited coin (needs rates ≤ 1).',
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
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-8v.1" /></>,
  layers: <path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5" />,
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

function RateControls({ model, rates, directRate, fee, onRate, onDirectRate, onFee, onPreset, onReset }) {
  const [draft, setDraft] = useState(() => rates.map(String));
  const [directDraft, setDirectDraft] = useState(() => (directRate !== null ? String(directRate) : ''));
  const [feeDraft, setFeeDraft] = useState(() => String(fee));
  const [errors, setErrors] = useState({});

  useEffect(() => {
    setDraft(prev => prev.map((v, i) => (v.trim() !== '' && Number(v) === rates[i] ? v : String(rates[i]))));
    setDirectDraft(prev =>
      directRate === null
        ? ''
        : prev.trim() !== '' && Number(prev) === directRate
          ? prev
          : String(directRate),
    );
    setFeeDraft(prev => (prev.trim() !== '' && Number(prev) === fee ? prev : String(fee)));
    setErrors({});
  }, [rates, directRate, fee]);

  const handleRate = (value, index) => {
    const next = [...draft];
    next[index] = value;
    setDraft(next);
    const parsed = Number(value);
    const valid = value.trim() !== '' && Number.isFinite(parsed) && parsed >= 0.0001 && parsed <= 1000;
    setErrors(prev => ({ ...prev, [index]: !valid }));
    if (valid) onRate(index, parsed);
  };

  const handleDirectInput = value => {
    setDirectDraft(value);
    const parsed = Number(value);
    const valid = value.trim() !== '' && Number.isFinite(parsed) && parsed >= 0.0001 && parsed <= 1000;
    setErrors(prev => ({ ...prev, direct: !valid }));
    if (valid) onDirectRate(parsed);
  };

  const handleFeeInput = value => {
    setFeeDraft(value);
    const parsed = Number(value);
    const valid = value.trim() !== '' && Number.isFinite(parsed) && parsed >= 0 && parsed <= 99.99;
    setErrors(prev => ({ ...prev, fee: !valid }));
    if (valid) onFee(parsed);
  };

  return (
    <div className="pl-rates-panel">
      <div className="pl-preset-row">
        <span className="pl-sub-label">Quick stories</span>
        <div className="pl-preset-pills">
          {SCENARIO_PRESETS.map(preset => {
            const active =
              Math.abs(preset.fee - fee) < 1e-6 &&
              preset.rates.every((r, idx) => Math.abs(r - rates[idx]) < 1e-6) &&
              ((preset.directRate ?? null) === directRate ||
                (preset.directRate !== null && directRate !== null && Math.abs(preset.directRate - directRate) < 1e-6));
            return (
              <button
                key={preset.id}
                type="button"
                className={'pl-pill-btn' + (active ? ' is-active' : '')}
                onClick={() => onPreset(preset)}
              >
                <strong>{preset.label}</strong>
                <span>{preset.short}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="pl-rates-grid">
        {model.edges.map((edge, i) => {
          const isDirect = Boolean(edge.direct);
          return (
            <div key={edge.id} className="pl-rate-field">
              <label htmlFor={`pl-rate-${edge.id}`}>
                <span className="pl-rate-sym">{currencies[edge.u].symbol}</span>
                {currencies[edge.u].code} → {currencies[edge.v].code}
                {isDirect ? ' (Direct)' : ''}
              </label>
              <div className="pl-input-group">
                <input
                  id={`pl-rate-${edge.id}`}
                  aria-label={`${currencies[edge.u].code} to ${currencies[edge.v].code}${isDirect ? ' direct' : ''} exchange rate`}
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.0001"
                  max="1000"
                  value={isDirect ? directDraft : draft[i]}
                  onChange={e => (isDirect ? handleDirectInput(e.target.value) : handleRate(e.target.value, i))}
                  onBlur={() => {
                    if (isDirect) {
                      if (!errors.direct && directRate !== null) setDirectDraft(directRate.toFixed(2));
                    } else if (!errors[i]) {
                      setDraft(prev => prev.map((v, j) => (i === j ? rates[i].toFixed(2) : v)));
                    }
                  }}
                  aria-invalid={Boolean(isDirect ? errors.direct : errors[i])}
                />
                <span>{currencies[edge.v].code}</span>
              </div>
              {(isDirect ? errors.direct : errors[i]) && (
                <p className="pl-field-error">Use a rate between 0.0001 and 1,000.</p>
              )}
            </div>
          );
        })}

        <div className="pl-fee-field">
          <div className="pl-fee-top">
            <label htmlFor="pl-fee-input">Shop fee</label>
            <div className="pl-fee-num">
              <input
                id="pl-fee-input"
                type="number"
                inputMode="decimal"
                aria-label="Transaction fee percent"
                min="0"
                max="99.99"
                step="0.05"
                value={feeDraft}
                onChange={e => handleFeeInput(e.target.value)}
                aria-invalid={Boolean(errors.fee)}
              />
              <span>%</span>
            </div>
          </div>
          <input
            className="pl-slider"
            aria-label="Adjust transaction fee"
            type="range"
            min="0"
            max="2"
            step="0.01"
            value={Math.min(fee, 2)}
            onChange={e => onFee(Number(e.target.value))}
          />
          <div className="pl-fee-meta">
            <span>
              {model.breakEvenFee > 0 ? (
                <>
                  No-profit fee:{' '}
                  <button
                    type="button"
                    className="pl-inline-link"
                    onClick={() => onFee(Math.min(99.99, Math.max(0, Math.ceil(model.breakEvenFee * 100) / 100)))}
                  >
                    {model.breakEvenFee.toFixed(3)}%
                  </button>
                </>
              ) : (
                'No profit loop right now'
              )}
            </span>
            <button type="button" className="pl-inline-link" onClick={onReset}>
              Reset
            </button>
          </div>
          {errors.fee && <p className="pl-field-error">Use a fee from 0% to 99.99%.</p>}
        </div>
      </div>
    </div>
  );
}

const REAL_PROFIT_PRESET = SCENARIO_PRESETS[0];
const ARBITRAGE_PRESET = SCENARIO_PRESETS[1];

export default function CurrencyExchange({ onBack, onNavigate }) {
  // Default to Real Profit Route (+£0.40, GREEN win!) so students first see real profit without red error confusion!
  const [rates, setRates] = useState(() => [...REAL_PROFIT_PRESET.rates]);
  const [directRate, setDirectRate] = useState(REAL_PROFIT_PRESET.directRate);
  const [fee, setFee] = useState(0);
  const [kind, setKind] = useState('random');
  const [order, setOrder] = useState([0, 2, 1]);
  const [orderHistory, setOrderHistory] = useState(() => [[0, 2, 1], [0, 1, 2]]);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [view, setView] = useState('3d');
  const [selected, setSelected] = useState(-1);
  const [previewRoute, setPreviewRoute] = useState(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [shuffleToken, setShuffleToken] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [stepSettled, setStepSettled] = useState(true);

  const stageRef = useRef(null);
  const stepProgressRef = useRef(1);
  const animatingSingleRef = useRef(false);
  const singleStepRafRef = useRef(0);
  const reducedMotion = useReducedMotion();

  // Simple €10 starting story (4-edge Real Profit: €10 -> £8.80 vs Direct £8.40; or 3-edge Arbitrage Loop: €10 -> €10.12)
  const model = useMemo(() => exchangeModel(rates, fee, 10, directRate), [rates, fee, directRate]);
  const runs = useMemo(
    () => Object.fromEntries(Object.keys(ALGORITHMS).map(key => [key, runCurrency(key, model, order)])),
    [model, order],
  );
  const run = runs[kind];
  const maxStep = run.steps.length - 1;
  const safeStep = Math.min(step, maxStep);
  const currentState = run.steps[safeStep];
  const phases = useMemo(() => getCurrencyPhases(model, run), [model, run]);
  const activePhase = phases[phaseIdx];

  const stepDescriptor = useMemo(
    () => describeStep(currentState, safeStep, run.steps.length, { kind, model, order }),
    [currentState, safeStep, run.steps.length, kind, model, order],
  );

  const orderComparisons = useMemo(
    () => orderHistory.map(ord => summarizeOrderRun(ord, model)),
    [orderHistory, model],
  );

  const stopSingleStepAnim = useCallback(() => {
    animatingSingleRef.current = false;
    if (singleStepRafRef.current) {
      cancelAnimationFrame(singleStepRafRef.current);
      singleStepRafRef.current = 0;
    }
  }, []);

  const animateCurrentStepOnce = useCallback(
    (targetStepIndex, activeRun) => {
      stopSingleStepAnim();
      const s = activeRun.steps[targetStepIndex];
      const isEdge = s && (s.eventType === 'relax' || s.eventType === 'cycle-check');
      if (reducedMotion || !isEdge) {
        stepProgressRef.current = 1;
        setStepSettled(true);
        return;
      }
      stepProgressRef.current = 0;
      setStepSettled(false);
      animatingSingleRef.current = true;
      const durationMs = 1150 / speed;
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
        if (p < 1) {
          singleStepRafRef.current = requestAnimationFrame(tick);
        } else {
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
    if (reducedMotion) {
      stepProgressRef.current = 1;
      setStepSettled(true);
      const timer = setTimeout(() => setStep(prev => Math.min(maxStep, prev + 1)), 950 / speed);
      return () => clearTimeout(timer);
    }

    const s = run.steps[safeStep];
    const isEdge = s.eventType === 'relax' || s.eventType === 'cycle-check';
    const durationMs = (isEdge ? 1450 : 850) / speed;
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

  // Keep active phase pill synced while stepping through the algorithm
  useEffect(() => {
    if (safeStep === maxStep && maxStep > 0) setPhaseIdx(5);
    else if (safeStep > 0) setPhaseIdx(3);
  }, [safeStep, maxStep]);

  const jumpToStep = useCallback(
    (target, animate = false) => {
      setPlaying(false);
      setPreviewRoute(null);
      stopSingleStepAnim();
      const clamped = Math.max(0, Math.min(maxStep, target));
      setStep(clamped);
      if (animate) animateCurrentStepOnce(clamped, run);
      else {
        stepProgressRef.current = 1;
        setStepSettled(true);
      }
    },
    [maxStep, run, animateCurrentStepOnce, stopSingleStepAnim],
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
    if (!run.supported) return;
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
  }, [playing, run.supported, safeStep, maxStep, stopSingleStepAnim]);

  const handleShuffle = useCallback(() => {
    setPlaying(false);
    setPreviewRoute(null);
    stopSingleStepAnim();
    if (kind !== 'random') setKind('random');
    const nextOrder = shuffleCurrencyOrder(order);
    setOrder(nextOrder);
    setOrderHistory(prev => {
      const key = nextOrder.join('-');
      return prev.some(item => item.join('-') === key) ? prev : [nextOrder, ...prev].slice(0, 6);
    });
    setPhaseIdx(4);
    setStep(0);
    stepProgressRef.current = 1;
    setStepSettled(true);
    setShuffleToken(t => t + 1);
  }, [kind, order, stopSingleStepAnim]);

  const handleSelectPhase = useCallback(
    idx => {
      const targetPhase = phases[idx];
      setPhaseIdx(idx);
      setPlaying(false);
      stopSingleStepAnim();
      setSelected(-1);
      setPreviewRoute(null);
      if (targetPhase.id === 'shuffle') {
        setShuffleToken(t => t + 1);
        setStep(0);
        stepProgressRef.current = 1;
        setStepSettled(true);
      } else if (targetPhase.targetStep === 'first-upgrade' || targetPhase.targetStep === 'first-improve') {
        // Prefer an actual replacement relaxation (old finite value replaced by better deal!)
        const upgradeHit = run.steps.findIndex(
          s => s.eventType === 'relax' && s.changed && Number.isFinite(s.prevDist),
        );
        const firstHit = run.steps.findIndex(s => s.eventType === 'relax' && s.changed);
        const pick = upgradeHit > 0 ? upgradeHit : firstHit > 0 ? firstHit : 1;
        jumpToStep(pick, true);
      } else if (targetPhase.targetStep === 'end') {
        jumpToStep(maxStep, false);
      } else {
        jumpToStep(0, false);
      }
    },
    [phases, run, maxStep, jumpToStep, stopSingleStepAnim],
  );

  const applyStoryMode = useCallback(
    (preset, jumpToEnd = false) => {
      setPlaying(false);
      stopSingleStepAnim();
      setPreviewRoute(null);
      setSelected(-1);
      setRates([...preset.rates]);
      setDirectRate(preset.directRate ?? null);
      setFee(preset.fee);
      const bestOrder = preset.directRate !== null && preset.directRate !== undefined ? [0, 2, 1] : [0, 1, 2];
      setOrder(bestOrder);
      if (jumpToEnd) {
        setPhaseIdx(5);
        setStep(999); // clamped cleanly to maxStep of next model
      } else {
        setPhaseIdx(0);
        setStep(0);
      }
      stepProgressRef.current = 1;
      setStepSettled(true);
    },
    [stopSingleStepAnim],
  );

  const handleResetCamera = useCallback(() => {
    setSelected(-1);
    setResetSignal(v => v + 1);
  }, []);

  const toggleFullscreen = async () => {
    if (!fullscreen) {
      setFullscreen(true);
      if (stageRef.current?.requestFullscreen) {
        try {
          await stageRef.current.requestFullscreen();
        } catch {
          // Expanded CSS mode works cleanly if native fullscreen is unavailable.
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
  const showingIntroPhase = safeStep === 0 && (phaseIdx === 0 || phaseIdx === 1 || phaseIdx === 2 || phaseIdx === 4);
  const storyTitle = showingIntroPhase ? activePhase.title : stepDescriptor.title;
  const storyLine = showingIntroPhase ? activePhase.definition : stepDescriptor.simpleLine;
  const storyTakeaway = showingIntroPhase ? activePhase.takeaway : stepDescriptor.takeaway;
  const storyEyebrow = showingIntroPhase
    ? `Phase ${activePhase.number} of ${phases.length} · ${activePhase.label}`
    : stepDescriptor.badge;

  const isRealProfitMode = directRate !== null && !runs.random.negativeCycle;
  const isLoopMode = Boolean(runs.random.negativeCycle);
  const dc = model.directComparison;
  const previewEdges =
    previewRoute === 'two-stop'
      ? ['eur-usd', 'usd-gbp']
      : previewRoute === 'direct'
        ? ['eur-gbp']
        : null;

  return (
    <div className="pl-app">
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
            <button type="button" className="pl-nav-pill is-active" aria-current="page">
              Currency Exchange
            </button>
            <button
              type="button"
              className="pl-nav-pill"
              onClick={() => (onNavigate ? onNavigate('routing') : onBack?.())}
            >
              Internet Routing
            </button>
            <button
              type="button"
              className="pl-nav-pill pl-nav-subtle"
              onClick={() => (onNavigate ? onNavigate('graph') : onBack?.())}
            >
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
        {/* Clean Original Front Editorial Hero + 2-Story Mode Switcher */}
        <section className="pl-hero">
          <div>
            <h1>
              Currency exchange<span>.</span>
            </h1>
            <p>
              {dc
                ? `You have ${money(model.initial, 0)} and want Pounds (£). Compare Direct vs via Dollar to earn real profit!`
                : `You have ${money(model.initial, 0)}. Follow Euro → Dollar → Pound → Euro to see why endless loops trigger a Red Alert.`}
            </p>
          </div>
          <div className="pl-hero-right">
            <div className="pl-story-switcher" role="group" aria-label="Choose currency example">
              <button
                type="button"
                className={'pl-mode-pill is-profit' + (isRealProfitMode ? ' is-active' : '')}
                aria-pressed={isRealProfitMode}
                onClick={() => applyStoryMode(REAL_PROFIT_PRESET, false)}
              >
                <i />
                <span>Real Profit (+£0.40)</span>
              </button>
              <button
                type="button"
                className={'pl-mode-pill is-loop-mode' + (isLoopMode ? ' is-active' : '')}
                aria-pressed={isLoopMode}
                onClick={() => applyStoryMode(ARBITRAGE_PRESET, true)}
              >
                <i />
                <span>Endless Loop (Why Red?)</span>
              </button>
            </div>
          </div>
        </section>

        {/* Composed Stage: Unobstructed 3D World + Side-by-Side Phase Story */}
        <section
          ref={stageRef}
          className={'pl-workspace-card' + (fullscreen ? ' is-fullscreen' : '')}
          aria-label="Interactive 3D Currency Exchange studio"
        >
          <div className="pl-composed-stage">
            {/* Clean 3D Canvas — ZERO text covering the coins! */}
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
                  title={fullscreen ? 'Exit big screen (Esc)' : 'Make screen bigger'}
                >
                  <Icon name={fullscreen ? 'close' : 'expand'} size={13} />
                  {fullscreen ? 'Exit' : 'Bigger'}
                </button>
              </div>

              <CurrencyScene
                model={model}
                state={currentState}
                stepProgressRef={stepProgressRef}
                stepSettled={stepSettled}
                stepDescriptor={stepDescriptor}
                order={order}
                kind={kind}
                playing={playing}
                shuffleToken={shuffleToken}
                selected={selected}
                resetSignal={resetSignal}
                reducedMotion={reducedMotion}
                view={view}
                highlightMode={phaseIdx === 0 || phaseIdx === 1 ? 'graph' : 'relax'}
                previewEdges={previewEdges}
                onSelect={idx => setSelected(prev => (prev === idx ? -1 : idx))}
              />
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
                    `Turn ${money(model.initial, 0)} into the most money and check for endless loops.`}
                </div>
                {stepDescriptor.sweepTag && (
                  <span className="pl-sweep-tag tabular">{stepDescriptor.sweepTag}</span>
                )}
              </div>

              <h2 className="pl-story-title">{storyTitle}</h2>
              <p className="pl-story-copy">{storyLine}</p>

              {/* Simple Color Key */}
              <div className="pl-color-key" aria-label="Color guide">
                <span>
                  <i className="k-blue" /> Checking
                </span>
                <span>
                  <i className="k-green" /> Better
                </span>
                <span>
                  <i className="k-grey" /> Same
                </span>
                <span>
                  <i className="k-red" /> Loop!
                </span>
              </div>

              {/* Simple Visual Evidence Box */}
              <div className="pl-story-box">
                {formula ? (
                  <>
                    <div className="pl-simple-eq">
                      {formula.reachable ? (
                        <>
                          <strong>{formula.fromMoney}</strong>
                          <span>× {formula.effectiveRate.toFixed(2)}</span>
                          <span>=</span>
                          <strong className="is-blue">{formula.candidateMoney}</strong>
                        </>
                      ) : (
                        <span>We have not reached {formula.fromName} yet.</span>
                      )}
                    </div>
                    <div className="pl-compare-pair">
                      <div className="pl-pair-cell">
                        <span>Old best at {formula.toCode}</span>
                        <strong>{formula.prevMoney ?? '?'}</strong>
                      </div>
                      <div
                        className={
                          'pl-pair-cell ' +
                          (stepSettled
                            ? formula.improved
                              ? formula.isCycleCheck
                                ? 'is-red'
                                : 'is-green'
                              : 'is-grey'
                            : 'is-blue')
                        }
                      >
                        <span>New try</span>
                        <strong>{formula.candidateMoney ?? '?'}</strong>
                      </div>
                    </div>
                    <div
                      className={
                        'pl-verdict-bar ' +
                        (!stepSettled
                          ? 'is-blue'
                          : formula.improved
                            ? formula.isCycleCheck
                              ? 'is-red'
                              : 'is-green'
                            : 'is-grey')
                      }
                    >
                      {!stepSettled
                        ? 'Checking this trade…'
                        : !formula.reachable
                          ? `Wait — we don’t have ${formula.fromCode} yet.`
                          : formula.improved
                            ? formula.isCycleCheck
                              ? 'Still growing! Profit loop warning!'
                              : `Better deal! Save ${formula.candidateMoney}`
                            : `Not better — keep ${formula.prevMoney}`}
                    </div>
                  </>
                ) : (
                  <div className="pl-wallet-list">
                    {currencies.map((c, idx) => {
                      const eq = equivalentCapital(currentState.d[idx], idx, model.initial);
                      const isLoop = Boolean(currentState.negativeCycle && currentState.done);
                      return (
                        <div
                          key={c.code}
                          className={'pl-wallet-row' + (isLoop ? ' is-red' : eq ? ' is-green' : '')}
                        >
                          <span>
                            {c.symbol} {c.name}
                          </span>
                          <strong>{eq ? eq.label : 'Not visited yet'}</strong>
                        </div>
                      );
                    })}
                    {kind === 'random' && (
                      <div className="pl-order-mini">
                        <span>Checking order:</span>
                        <strong>{order.map(i => currencies[i].code).join(' → ')}</strong>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="pl-story-takeaway">{storyTakeaway}</div>
            </aside>
          </div>

          {/* Clickable Phase Track (Each Phase Has Its Own Definition!) + Simple Playback Bar */}
          <div className="pl-playback">
            <div className="pl-phase-track" role="tablist" aria-label="Learning phases">
              {phases.map((phase, idx) => (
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
                <button
                  type="button"
                  className="pl-btn pl-btn-primary"
                  disabled={!run.supported}
                  onClick={handlePlayPause}
                >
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
                  title="Check the coins in a new random order"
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

        {/* Clear Route Proof & Algorithm Benefits Showcase */}
        <section className="pl-proof-card" aria-label="Why this route wins and why Bellman–Ford helps">
          {dc && !runs.random.negativeCycle ? (
            <div className="pl-proof-grid">
              <div className="pl-proof-col">
                <div className="pl-proof-head">
                  <h3>Why this route wins (click a route to highlight in 3D)</h3>
                  {previewRoute && (
                    <button type="button" className="pl-inline-link" onClick={() => setPreviewRoute(null)}>
                      Clear highlight
                    </button>
                  )}
                </div>
                <div className="pl-route-cards">
                  <button
                    type="button"
                    className={
                      'pl-route-option' +
                      (dc.winner === 'two-stop' ? ' is-winner' : '') +
                      (previewRoute === 'two-stop' ? ' is-previewing' : '')
                    }
                    onClick={() => setPreviewRoute(prev => (prev === 'two-stop' ? null : 'two-stop'))}
                  >
                    <div className="pl-route-top">
                      <strong>Euro → Dollar → Pound</strong>
                      <span className={'pl-route-badge ' + (dc.winner === 'two-stop' ? 'is-green' : 'is-grey')}>
                        {dc.winner === 'two-stop'
                          ? `Best! +${money(Math.abs(dc.extraPounds), 2)} extra (+${dc.extraPercent.toFixed(1)}%)`
                          : `${money(Math.abs(dc.extraPounds), 2)} less`}
                      </span>
                    </div>
                    <div className="pl-route-math tabular">
                      {money(model.initial, 0)} × {model.effective[0].toFixed(2)} × {model.effective[1].toFixed(2)} ={' '}
                      <b>{money(dc.twoStopPounds, 2)}</b>
                    </div>
                    <p className="pl-route-note">
                      Takes 2 steps instead of 1, yet puts <b>+{money(Math.abs(dc.extraPounds), 2)}</b> more real Pounds in
                      your pocket! (That’s +{money(Math.abs(dc.extraPounds) * 100, 2)} extra on €1,000.)
                    </p>
                  </button>

                  <button
                    type="button"
                    className={
                      'pl-route-option' +
                      (dc.winner === 'direct' ? ' is-winner' : '') +
                      (previewRoute === 'direct' ? ' is-previewing' : '')
                    }
                    onClick={() => setPreviewRoute(prev => (prev === 'direct' ? null : 'direct'))}
                  >
                    <div className="pl-route-top">
                      <strong>Euro → Pound (Direct shop)</strong>
                      <span className={'pl-route-badge ' + (dc.winner === 'direct' ? 'is-green' : 'is-grey')}>
                        {dc.winner === 'direct'
                          ? `Best! +${money(Math.abs(dc.extraPounds), 2)} extra`
                          : `${money(Math.abs(dc.extraPounds), 2)} less`}
                      </span>
                    </div>
                    <div className="pl-route-math tabular">
                      {money(model.initial, 0)} × {dc.effectiveDirect.toFixed(2)} = <b>{money(dc.directPounds, 2)}</b>
                    </div>
                    <p className="pl-route-note">
                      Looks simpler because it’s only 1 trade — but you lose {money(Math.abs(dc.extraPounds), 2)} compared
                      to going via Dollar!
                    </p>
                  </button>
                </div>
              </div>

              <div className="pl-proof-col">
                <div className="pl-proof-head">
                  <h3>Why use Bellman–Ford here?</h3>
                </div>
                <ul className="pl-benefit-list">
                  <li>
                    <span className="pl-benefit-dot is-green" />
                    <div>
                      <strong>Finds real hidden profit automatically.</strong> Checks indirect routes like{' '}
                      <em>Euro → Dollar → Pound</em> instead of settling for the first direct shop.
                    </div>
                  </li>
                  <li>
                    <span className="pl-benefit-dot is-blue" />
                    <div>
                      <strong>Works when Dijkstra breaks!</strong> Because rate <code>×{model.effective[0].toFixed(2)}</code>{' '}
                      grows your money, its computer weight is negative (<code>−ln</code> &lt; 0). Dijkstra refuses to run —
                      Bellman–Ford solves it cleanly.
                    </div>
                  </li>
                  <li>
                    <span className="pl-benefit-dot is-green" />
                    <div>
                      <strong>Stays GREEN when safe, turns RED only for endless loops.</strong> Returning{' '}
                      {money(dc.twoStopPounds, 2)} × {model.effective[2].toFixed(2)} = {money(model.balances[3], 0)} is below{' '}
                      {money(model.initial, 0)}, so there is no infinite loop.
                    </div>
                  </li>
                </ul>
              </div>
            </div>
          ) : runs.random.negativeCycle ? (
            <div className="pl-proof-grid">
              <div className="pl-proof-col">
                <div className="pl-proof-head">
                  <h3>Why is this loop staying RED?</h3>
                </div>
                <div className="pl-red-explainer">
                  <p>
                    <strong>Red does NOT mean making money is bad!</strong> Every time you go around{' '}
                    <b>Euro → Dollar → Pound → Euro</b>, your money grows by{' '}
                    <b>+{money(model.profit, 0)}</b> forever:
                  </p>
                  <div className="pl-lap-strip tabular">
                    <span>Start: {money(model.initial, 0)}</span>
                    <span>→ Lap 1: {money(model.balances[3], 0)}</span>
                    <span>→ Lap 2: {money(model.balances[3] * model.multiplier, 0)}</span>
                    <span>→ ∞ (Never ends!)</span>
                  </div>
                  <p>
                    Because there is <strong>no single final best number</strong>, Bellman–Ford flashes{' '}
                    <strong>RED as a Loop Alert</strong> to catch the endless profit loop (arbitrage) and stop safely
                    instead of looping forever.
                  </p>
                  <button
                    type="button"
                    className="pl-btn pl-btn-profit-cta"
                    onClick={() => applyStoryMode(REAL_PROFIT_PRESET, false)}
                  >
                    See a Real Profit Route that stays GREEN (+£0.40) →
                  </button>
                </div>
              </div>

              <div className="pl-proof-col">
                <div className="pl-proof-head">
                  <h3>Why use Bellman–Ford here?</h3>
                </div>
                <ul className="pl-benefit-list">
                  <li>
                    <span className="pl-benefit-dot is-red" />
                    <div>
                      <strong>Catches arbitrage loops automatically.</strong> Runs one extra check at the end: if any
                      currency still grows, a profit loop exists!
                    </div>
                  </li>
                  <li>
                    <span className="pl-benefit-dot is-blue" />
                    <div>
                      <strong>Prevents infinite crashes.</strong> Simple pathfinders either fail on rates &gt; 1 (Dijkstra)
                      or spin forever chasing infinite money.
                    </div>
                  </li>
                  <li>
                    <span className="pl-benefit-dot is-green" />
                    <div>
                      <strong>Always honest under any checking order.</strong> Press Shuffle — even in a new order,
                      Bellman–Ford still proves the exact same loop.
                    </div>
                  </li>
                </ul>
              </div>
            </div>
          ) : (
            <div className="pl-proof-grid">
              <div className="pl-proof-col">
                <div className="pl-proof-head">
                  <h3>No endless loop — finished cleanly in GREEN!</h3>
                </div>
                <p className="pl-muted-copy">
                  Going all the way around returns <strong>{money(model.balances[3], 0)}</strong> (not more than{' '}
                  {money(model.initial, 0)}), so Bellman–Ford locks in the best finite trade for each coin in green.
                </p>
                <button
                  type="button"
                  className="pl-btn pl-btn-profit-cta"
                  onClick={() => applyStoryMode(REAL_PROFIT_PRESET, false)}
                >
                  Compare Direct vs 2-Stop Real Profit (+£0.40) →
                </button>
              </div>
              <div className="pl-proof-col">
                <div className="pl-proof-head">
                  <h3>Why use Bellman–Ford here?</h3>
                </div>
                <ul className="pl-benefit-list">
                  <li>
                    <span className="pl-benefit-dot is-green" />
                    <div>
                      <strong>Proves there is no free-money loop</strong> when shop fees or lower rates remove arbitrage.
                    </div>
                  </li>
                  <li>
                    <span className="pl-benefit-dot is-blue" />
                    <div>
                      <strong>Still handles rates above 1</strong> where Dijkstra refuses to run.
                    </div>
                  </li>
                </ul>
              </div>
            </div>
          )}
        </section>

        {/* Always-Visible Simple Complexity Card (Time O(V×E), Space O(V+E), Shuffling) */}
        <ComplexityStrip
          v={currencies.length}
          e={model.edges.length}
          entityName="coins"
          edgeName="arrows"
          actualAttempts={run.stats.attempts}
          actualPasses={run.stats.pass}
          actualCycleChecks={run.stats.cycleChecks}
        />

        {/* Optional Collapsed Advanced Drawers (Hidden until opened!) */}
        <section className="pl-drawers" aria-label="Optional settings and math details">
          <details className="pl-drawer">
            <summary>
              <div className="pl-drawer-title">
                <Icon name="layers" size={16} />
                <span>Explore how workload grows (Interactive Complexity)</span>
                <small>Tiny vs Medium vs Big + O(V × E) chart</small>
              </div>
              <Icon name="chevron" size={16} />
            </summary>
            <div className="pl-drawer-body">
              <ComplexityExplorer
                liveV={currencies.length}
                liveE={model.edges.length}
                actualAttempts={run.stats.attempts}
                actualPasses={run.stats.pass}
              />
            </div>
          </details>

          <details className="pl-drawer">
            <summary>
              <div className="pl-drawer-title">
                <Icon name="sliders" size={16} />
                <span>Edit exchange rates & shop fee</span>
                <small>
                  ×{rates[0].toFixed(2)} · ×{rates[1].toFixed(2)} · ×{rates[2].toFixed(2)}
                  {directRate !== null ? ` · Direct ×${directRate.toFixed(2)}` : ''} · Fee {fee.toFixed(2)}%
                </small>
              </div>
              <Icon name="chevron" size={16} />
            </summary>
            <div className="pl-drawer-body">
              <RateControls
                model={model}
                rates={rates}
                directRate={directRate}
                fee={fee}
                onRate={(idx, val) => {
                  jumpToStep(0, false);
                  setRates(prev => prev.map((r, i) => (i === idx ? val : r)));
                }}
                onDirectRate={val => {
                  jumpToStep(0, false);
                  setDirectRate(val);
                }}
                onFee={val => {
                  jumpToStep(0, false);
                  setFee(val);
                }}
                onPreset={preset => applyStoryMode(preset, false)}
                onReset={() => applyStoryMode(REAL_PROFIT_PRESET, false)}
              />
            </div>
          </details>

          <details className="pl-drawer">
            <summary>
              <div className="pl-drawer-title">
                <Icon name="shuffle" size={16} />
                <span>Compare different checking orders</span>
                <small>{orderComparisons.length} orders tracked</small>
              </div>
              <Icon name="chevron" size={16} />
            </summary>
            <div className="pl-drawer-body">
              <p className="pl-muted-copy">
                The computer can check the coins in a different order. The steps can look different, but the final answer
                always stays the same. Randomization does not guarantee a faster run.
              </p>
              <div className="pl-table-scroll">
                <table className="pl-table">
                  <thead>
                    <tr>
                      <th>Checking order</th>
                      <th>Round 1 updates</th>
                      <th>Total updates</th>
                      <th>Loop found?</th>
                      <th>Try it</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orderComparisons.map(row => {
                      const active = row.key === order.join('-') && kind === 'random';
                      return (
                        <tr key={row.key} className={active ? 'is-highlight' : ''}>
                          <td>
                            <strong>{row.orderLabel}</strong>
                          </td>
                          <td className="tabular">{row.pass1Updates}</td>
                          <td className="tabular">{row.updates}</td>
                          <td>{row.negativeCycle ? 'Yes (profit loop)' : 'No'}</td>
                          <td>
                            <button
                              type="button"
                              className="pl-inline-link"
                              disabled={active}
                              onClick={() => {
                                setKind('random');
                                setOrder([...row.order]);
                                jumpToStep(0, false);
                                setShuffleToken(t => t + 1);
                              }}
                            >
                              {active ? 'Active' : 'Load'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </details>

          <details className="pl-drawer">
            <summary>
              <div className="pl-drawer-title">
                <Icon name="info" size={16} />
                <span>How does the computer calculate this? (Logarithms, algorithms & step log)</span>
                <small>Optional math details · Switch algorithm</small>
              </div>
              <Icon name="chevron" size={16} />
            </summary>
            <div className="pl-drawer-body">
              <div className="pl-adv-algo-row">
                <span className="pl-sub-label">Choose algorithm</span>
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

              <div className="pl-math-note">
                <div>
                  <strong>Why logarithms?</strong> Multiplying exchange rates (<code>1.10 × 0.80 × 1.15 = 1.012</code>)
                  becomes adding weights when the computer uses <code>w = −ln(net rate)</code>. A product above 1 turns
                  into a negative total sum (<code>Σw = {signed(model.weightSum, 5)}</code>) — a{' '}
                  <strong>negative cycle</strong>!
                </div>
              </div>

              <div className="pl-details-grid pl-mt-14">
                <div className="pl-subcard">
                  <h3>Algorithm comparison & distances</h3>
                  <table className="pl-table">
                    <thead>
                      <tr>
                        <th>Algorithm</th>
                        <th>Checks</th>
                        <th>Updates</th>
                        <th>Result</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(ALGORITHMS).map(([key, name]) => (
                        <tr key={key} className={key === kind ? 'is-highlight' : ''}>
                          <td>
                            <strong>{name}</strong>
                            <small className="pl-order-sched">{STRATEGIES[key]}</small>
                          </td>
                          <td className="tabular">{runs[key].stats.attempts}</td>
                          <td className="tabular">{runs[key].stats.updates}</td>
                          <td>
                            {!runs[key].supported
                              ? 'Needs rates ≤ 1'
                              : runs[key].negativeCycle
                                ? 'Negative cycle'
                                : 'Best deals'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <h3 className="pl-subhead-mt">Computer distance values (−ln)</h3>
                  <table className="pl-table">
                    <thead>
                      <tr>
                        <th>Currency</th>
                        <th>Distance d</th>
                        <th>Money</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currencies.map((c, idx) => {
                        const eq = equivalentCapital(currentState.d[idx], idx, model.initial);
                        return (
                          <tr key={c.code}>
                            <td>
                              <strong>{c.code}</strong>
                            </td>
                            <td className="tabular">{formatDistance(currentState.d[idx], 4)}</td>
                            <td className="tabular">{eq ? eq.label : '?'}</td>
                          </tr>
                        );
                      })}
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
          <span>Simulated educational exchange rates · Not live market data</span>
          <span>Pathlab · Interactive Bellman–Ford learning studio</span>
        </footer>
      </main>
    </div>
  );
}
