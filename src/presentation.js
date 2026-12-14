import {currencies, duration, money, presentationAt} from './currency.js';

export const teachingStops = [0, 4, 7, 12, 17, 22, 23.7, 26.4, 28, duration];
export const smooth = value => {
  const t = Math.max(0, Math.min(1, value));
  if(t<1e-12)return 0;
  if(t>1-1e-12)return 1;
  return Math.max(0, Math.min(1, t * t * t * (t * (t * 6 - 15) + 10)));
};
const mix = (from, to, progress) => from.map((value, i) => value + (to[i] - value) * progress);

// Camera poses depend on presentation time, never on the previous rendered frame.
// Pausing or seeking therefore produces exactly the same composition.
const shots = [
  {at: 0, position: [1.1, 9.0, 17.2], target: [0, .65, -.2]},
  {at: 4, position: [0, 8.3, 16.2], target: [0, .65, -.2]},
  {at: 6, position: [-1.2, 7.2, 15.3], target: [-.85, .85, .2]},
  {at: 7, position: [-1.2, 7.2, 15.3], target: [-.85, .85, .2]},
  {at: 11, position: [.15, 6.9, 15.2], target: [0, 1.0, -.7]},
  {at: 12, position: [.15, 6.9, 15.2], target: [0, 1.0, -.7]},
  {at: 16, position: [1.2, 7.2, 15.3], target: [.85, .85, .2]},
  {at: 17, position: [1.2, 7.2, 15.3], target: [.85, .85, .2]},
  {at: 21, position: [0, 8.3, 16.2], target: [0, .65, -.2]},
  {at: 23.7, position: [0, 3.2, 16.4], target: [0, 1.45, 0]},
  {at: 27.8, position: [0, 3.2, 16.4], target: [0, 1.45, 0]},
  {at: 29.6, position: [0, 8.3, 16.2], target: [0, .65, -.2]},
  {at: 32, position: [0, 8.3, 16.2], target: [0, .65, -.2]},
];

export function cameraAt(time, reducedMotion = false) {
  if (reducedMotion) return {position: [0, 6.5, 17.5], target: [0, 1.1, 0]};
  const t = Math.max(0, Math.min(duration, time));
  const end = shots.findIndex(shot => shot.at > t);
  if (end < 0) return {position: [...shots.at(-1).position], target: [...shots.at(-1).target]};
  const from = shots[Math.max(0, end - 1)], to = shots[end];
  const progress = smooth((t - from.at) / (to.at - from.at));
  return {position: mix(from.position, to.position, progress), target: mix(from.target, to.target, progress)};
}

export function graphBlendAt(time, reducedMotion = false) {
  if (reducedMotion) return time >= 22 && time < 28 ? 1 : 0;
  return smooth((time - 21.6) / 2.1) * (1 - smooth((time - 27.8) / 1.8));
}

export function algorithmStepAt(time, steps) {
  const firstCheck = steps.findIndex(step => step.phase === 'Cycle check');
  const mainEnd = firstCheck < 0 ? steps.length - 2 : firstCheck - 1;
  if (time < 23.7) return 0;
  if (time < 26.4) return Math.min(mainEnd, Math.floor((time - 23.7) / 2.7 * (mainEnd + 1)));
  if (time >= 27.8) return steps.length - 1;
  const start = Math.max(0, firstCheck);
  return Math.min(steps.length - 1, start + Math.floor((time - 26.4) / 1.4 * (steps.length - start)));
}

export function nextTeachingStop(time) {
  return teachingStops.find(stop => stop > time + 1e-6) ?? duration;
}

export function advancePresentation(time, elapsed, speed = 1, guided = false) {
  const boundary = guided ? nextTeachingStop(time) : duration;
  const next = Math.min(boundary, time + Math.max(0, elapsed) * speed);
  return {time: next, paused: next >= boundary};
}

export function explanationAt(time, model, hasArbitrage) {
  const playback = presentationAt(time, model);
  const {scene, leg} = playback;
  if (scene === 0) return {
    key: 'introduction', eyebrow: 'A guided study', title: 'Currency exchange & arbitrage.',
    copy: 'Follow the same capital through three currencies. What matters is how many euros return at the end.',
    takeaway: 'Every arrow is a directed exchange. All rates are simulated.',
  };
  if (scene === 1) return {
    key: 'capital', eyebrow: 'Start with euros', title: 'One starting balance.',
    copy: `Place ${money(model.initial)} at the EUR node. We will exchange it three times and return to euros.`,
    takeaway: 'Compare the final balance with this initial capital.',
  };
  if (leg >= 0) {
    const from = currencies[leg], to = currencies[(leg + 1) % 3];
    return {
      key: `conversion-${leg}`, eyebrow: `Exchange ${leg + 1} of 3`,
      title: ['Euros become dollars.', 'Dollars become pounds.', 'The capital returns to euros.'][leg],
      copy: `One ${from.code} buys ${model.rates[leg].toFixed(4)} ${to.code}. ${model.effective[leg] !== model.rates[leg] ? 'Deduct the fee before applying the rate.' : 'Multiply the balance by this exchange rate.'}`,
      takeaway: leg === 2 ? 'Returning to EUR makes the starting and ending balances directly comparable.' : 'The currency changes; the entire balance continues to the next exchange.',
    };
  }
  if (scene === 5 && time < 23.7) return {
    key: 'transform', eyebrow: 'The mathematics · transform', title: 'Turn products into sums.',
    copy: 'Map each net rate to −ln(rate). Products become sums: a lower path weight means a better combined exchange rate.',
    takeaway: 'A negative edge alone is not arbitrage. The complete cycle matters.',
  };
  if (scene === 5 && time < 26.4) return {
    key: 'relax', eyebrow: 'The algorithm · relax', title: 'Try a better route.',
    copy: 'Randomized Bellman–Ford shuffles the vertex order. Forward and backward sweeps keep routes with lower logarithmic distances.',
    takeaway: 'These are the actual relaxation operations for the current rates and order.',
  };
  if (scene === 5) return {
    key: 'check', eyebrow: 'The algorithm · verify', title: 'Can a distance still improve?',
    copy: 'Check every edge after V − 1 passes. If a distance still improves, a reachable negative cycle exists.',
    takeaway: hasArbitrage ? 'Affected shortest paths are unbounded (−∞). There is no finite optimum.' : 'No further improvement: this network has no reachable negative cycle.',
  };
  return {
    key: 'result', eyebrow: 'The conclusion', title: hasArbitrage ? 'More euros came back.' : 'The opportunity disappears.',
    copy: hasArbitrage
      ? `The cycle multiplies capital by ${model.multiplier.toFixed(4)}. Both Bellman–Ford variants detect its negative total weight.`
      : 'The net exchange product is at most 1. The current rates and fees leave no profitable round trip.',
    takeaway: 'This is one theoretical round trip. Real execution costs and liquidity are not modeled.',
  };
}
