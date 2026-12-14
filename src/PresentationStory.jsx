import React from 'react';
import {currencies, money, signed} from './currency.js';
import {explanationAt} from './presentation.js';

const distance = value => value === -Infinity ? '−∞' : value === Infinity ? '∞' : value.toFixed(4);

export default function PresentationStory({time, playback, model, run, state, order, guided, playing, onContinue}) {
  const story = explanationAt(time, model, run.negativeCycle);
  const {scene, leg, progress} = playback;
  const arriving = leg >= 0 ? (leg + 1) % 3 : 0;
  const transferAmount = leg >= 0 ? playback.holdings[arriving] : 0;
  const feePercent = (1 - model.effective[0] / model.rates[0]) * 100;

  return <section className="fx-story" aria-labelledby="fx-story-title" tabIndex="0" data-scroll-region>
    <div className="fx-story-copy" key={story.key}>
      <div className="fx-story-eyebrow"><span>{story.eyebrow}</span><span>{String(scene + 1).padStart(2, '0')} / 07</span></div>
      <h3 id="fx-story-title">{story.title}</h3>
      <p>{story.copy}</p>
    </div>
    <div className="fx-story-evidence">
      {scene < 2 && <div className="fx-story-capital">
        <span>Initial capital</span><strong>{money(model.initial)}</strong>
        <div className="fx-story-route" aria-label="Exchange route"><span className="current">EUR</span><b>→</b><span>USD</span><b>→</b><span>GBP</span><b>→</b><span>EUR</span></div>
      </div>}
      {leg >= 0 && <div className="fx-story-conversion">
        <div className="fx-story-balance"><span>{progress < 1 ? `Arriving in ${currencies[arriving].code}` : 'Conversion complete'}</span><strong>{money(transferAmount, arriving)}</strong></div>
        <div className="fx-story-equation"><span>{money(model.balances[leg], leg)}</span><b>×</b><span>{model.effective[leg].toFixed(4)}</span><b>=</b><strong>{money(model.balances[leg + 1], arriving)}</strong></div>
        <div className="fx-transfer-meter" role="progressbar" aria-label={`${currencies[leg].code} to ${currencies[arriving].code} transfer`} aria-valuenow={Math.round(progress * 100)} aria-valuemin="0" aria-valuemax="100"><span style={{transform: `scaleX(${progress * progress * (3 - 2 * progress)})`}}/></div>
        <small>{feePercent > 1e-9 ? `${feePercent.toFixed(2)}% fee applied to this conversion` : 'No transaction fee applied'}</small>
      </div>}
      {story.key === 'transform' && <div className="fx-story-transform">
        <div className="fx-story-formula">w = −ln(r<sub>net</sub>)</div>
        <table><thead><tr><th>Exchange</th><th>Net rate</th><th>Weight</th></tr></thead><tbody>{model.edges.map(edge => <tr key={edge.id}><td>{currencies[edge.u].code} → {currencies[edge.v].code}</td><td>{edge.rate.toFixed(4)}</td><td className={edge.w < 0 ? 'fx-positive' : ''}>{signed(edge.w, 4)}</td></tr>)}</tbody></table>
      </div>}
      {(story.key === 'relax' || story.key === 'check') && <div className="fx-story-algorithm">
        <div className="fx-story-order"><span>Vertex order</span><strong>{order.map(index => currencies[index].code).join(' → ')}</strong></div>
        <div className="fx-story-operation"><span>{state.phase}{state.pass > 0 ? ` · pass ${state.pass}` : ''}</span><p>{state.message}</p></div>
        <div className="fx-story-distances">{currencies.map((currency, index) => <div key={currency.code}><span>{currency.code}</span><strong>{distance(state.d[index])}</strong></div>)}</div>
        <small>{state.attempts} relax attempts <span>·</span> {state.cycleChecks} cycle checks</small>
      </div>}
      {scene === 6 && <div className="fx-story-result">
        <div className="fx-story-balance"><span>Final capital</span><strong>{money(model.balances[3])}</strong></div>
        <div className="fx-story-result-detail"><div><span>Theoretical profit</span><strong className={run.negativeCycle ? 'fx-positive' : ''}>{model.profit > 0 ? '+' : ''}{money(model.profit)}</strong></div><div><span>Return</span><strong className={run.negativeCycle ? 'fx-positive' : ''}>{signed(model.returnPercent, 2)}%</strong></div></div>
        <div className={'fx-story-verdict ' + (run.negativeCycle ? 'positive' : '')}><span/>{run.negativeCycle ? 'Negative cycle detected' : 'No negative cycle'}<small>Σw = {signed(model.weightSum, 6)}</small></div>
      </div>}
    </div>
    <div className="fx-story-takeaway"><span>{story.takeaway}</span>{guided && !playing && time < 32 && <button onClick={onContinue}>Continue</button>}</div>
  </section>;
}
