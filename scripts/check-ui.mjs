import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

// Server-render smoke check covering BOTH simplified ELI5 Pathlab scenarios.
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  globalThis.window = { matchMedia: () => ({ matches: false }) };

  // 1. Currency Exchange workspace
  const { default: CurrencyWorkspace } = await server.ssrLoadModule('/src/CurrencyExchange.jsx');
  const currencyHtml = renderToStaticMarkup(React.createElement(CurrencyWorkspace, { onNavigate() {}, onBack() {} }));
  for (const text of [
    'Pathlab',
    'Currency Exchange',
    'Internet Routing',
    'Make screen bigger',
    '€10.00',
    '£8.80',
    '£8.40',
    'Real Profit (+£0.40)',
    'Endless Loop (Why Red?)',
    'Three Coins',
    'Exchange Shops',
    'Beat Direct!',
    'Shuffle Order',
    'Best Profit!',
    'Why use Bellman–Ford here?',
    'Algorithm Complexity',
    'O(V × E)',
    'O(V + E)',
    'Goal:',
    'Previous',
    'Next Step',
    'Shuffle',
    'Reset view',
    'How does the computer calculate this?',
    'Simulated educational exchange rates',
  ]) {
    assert.ok(currencyHtml.includes(text), `Currency UI should contain "${text}"`);
  }
  for (const bad of ['NaN', 'undefined', 'â€', 'Ã—', 'Â·']) {
    assert.ok(!currencyHtml.includes(bad), `Unexpected Currency UI content: ${bad}`);
  }
  const currencyIds = [...currencyHtml.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(currencyIds).size, currencyIds.length, 'Currency element IDs must be unique');
  assert.equal((currencyHtml.match(/type="number"/g) || []).length, 5, 'Four rate inputs (including Direct) and one fee input');

  // 2. Internet Routing workspace
  const { default: RoutingWorkspace } = await server.ssrLoadModule('/src/InternetRouting.jsx');
  const routingHtml = renderToStaticMarkup(React.createElement(RoutingWorkspace, { onNavigate() {} }));
  for (const text of [
    'Pathlab',
    'Currency Exchange',
    'Internet Routing',
    'Make screen bigger',
    'Start &amp; Goal',
    'Many Roads',
    'Remember Best',
    'Try a Road',
    'Relaxation',
    'Best Road!',
    'Home',
    'Top',
    'Bottom',
    'Bridge',
    'Website',
    'cost 7',
    'cost 10',
    'cost 11',
    'Why use Bellman–Ford here?',
    'Algorithm Complexity',
    'O(V × E)',
    'O(V + E)',
    'Goal:',
    'Tiny town',
    'Medium city',
    'Big country',
    'RIP',
    '15 hops',
    'Shuffle',
    'Previous',
    'Next Step',
    'Reset view',
  ]) {
    assert.ok(routingHtml.includes(text), `Routing UI should contain "${text}"`);
  }
  for (const bad of ['NaN', 'undefined', 'â€', 'Ã—', 'Â·']) {
    assert.ok(!routingHtml.includes(bad), `Unexpected Routing UI content: ${bad}`);
  }
  const routingIds = [...routingHtml.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(routingIds).size, routingIds.length, 'Routing element IDs must be unique');

  console.log(
    'React render smoke check passed for BOTH simplified Currency Exchange (€10 story) & 5-station Internet Routing: per-phase definitions, Make screen bigger, ELI5 explanations, complexity ladder, RIP guide, UTF-8 text, and unique IDs.',
  );
} finally {
  delete globalThis.window;
  await server.close();
}
