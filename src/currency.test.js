import test from 'node:test';
import assert from 'node:assert/strict';
import {executeGraph} from './algorithms.js';
import {defaultRates,duration,chapters,exchangeModel,presentationAt,runCurrency,shuffleCurrencyOrder} from './currency.js';

const permutations=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
const approx=(actual,expected,tolerance=1e-10)=>assert.ok(Math.abs(actual-expected)<tolerance,`${actual} should equal ${expected}`);
test('Currency model calculates the requested round trip from rates',()=>{
 const model=exchangeModel();
 model.balances.forEach((balance,i)=>approx(balance,[1000,1100,880,1012][i]));
 approx(model.profit,12);approx(model.returnPercent,1.2);approx(model.multiplier,1.012);
 model.edges.forEach((edge,i)=>approx(edge.w,-Math.log(defaultRates[i])));
 assert.ok(model.edges[0].w<0);assert.ok(model.edges[1].w>0);
 approx(model.weightSum,-Math.log(model.multiplier));assert.ok(model.weightSum<0);
});
test('Both Bellman–Ford variants detect the cycle for every vertex permutation',()=>{
 const model=exchangeModel();
 for(const order of permutations)for(const kind of ['random','standard']){
  const result=runCurrency(kind,model,order),end=result.stats;
  assert.equal(result.negativeCycle,true);assert.deepEqual(end.d,[-Infinity,-Infinity,-Infinity]);
  assert.equal(result.cycle.length,3);assert.deepEqual(new Set(result.cycle),new Set(model.edges.map(e=>e.id)));
  approx(result.cycle.reduce((sum,id)=>sum+model.edges.find(e=>e.id===id).w,0),model.weightSum);
  assert.equal(end.cycleChecks,3);assert.equal(end.attempts,6);assert.equal(end.pass,2);
  assert.equal(result.steps.filter(s=>s.edge&&s.phase!=='Cycle check').length,end.attempts);
  assert.equal(result.steps.filter(s=>s.changed&&s.phase!=='Cycle check').length,end.updates);
  assert.ok(end.done);assert.deepEqual(result.affected,[0,1,2]);
 }
});
test('Per-conversion fees remove arbitrage and restore finite shortest paths',()=>{
 const model=exchangeModel(defaultRates,.5);
 approx(model.balances[3],1012*Math.pow(.995,3));
 assert.ok(model.profit<0);assert.ok(model.weightSum>0);
 for(const order of permutations)for(const kind of ['random','standard']){
  const result=runCurrency(kind,model,order);
  assert.equal(result.negativeCycle,false);assert.deepEqual(result.affected,[]);
  approx(result.stats.d[0],0);approx(result.stats.d[1],-Math.log(1.10*.995));approx(result.stats.d[2],-Math.log(1.10*.995*.8*.995));
 }
});
test('Break-even fee and exact neutral cycles do not fabricate arbitrage',()=>{
 const base=exchangeModel(),neutral=exchangeModel(defaultRates,base.breakEvenFee);
 approx(neutral.profit,0);approx(neutral.weightSum,0);
 for(const kind of ['standard','random'])assert.equal(runCurrency(kind,neutral,[2,0,1]).negativeCycle,false);
 const exact=exchangeModel([2,.5,1]);
 for(const kind of ['standard','random'])assert.equal(runCurrency(kind,exact,[0,2,1]).negativeCycle,false);
});
test('Changing a rate updates the result and cycle classification',()=>{
 const rates=[1.10,.80,1.10],model=exchangeModel(rates);
 approx(model.profit,-32);assert.equal(runCurrency('random',model,[0,1,2]).negativeCycle,false);
 const profitable=exchangeModel([1.2,.9,1.1],.2);
 approx(profitable.balances[3],1000*1.2*.9*1.1*Math.pow(.998,3));assert.equal(runCurrency('random',profitable,[2,0,1]).negativeCycle,true);
});
test('Dijkstra refuses negative weights and runs genuinely on nonnegative weights',()=>{
 const unsupported=runCurrency('dijkstra',exchangeModel(),[0,1,2]);
 assert.equal(unsupported.supported,false);assert.equal(unsupported.negativeCycle,null);assert.equal(unsupported.stats.attempts,0);assert.equal(unsupported.stats.phase,'Unsupported');
 const model=exchangeModel([.9,.8,.7]),result=runCurrency('dijkstra',model,[0,1,2]);
 assert.equal(result.supported,true);assert.equal(result.negativeCycle,false);
 approx(result.stats.d[1],-Math.log(.9));approx(result.stats.d[2],-Math.log(.9*.8));assert.equal(result.stats.attempts,2);assert.equal(result.stats.pass,3);
});
test('An unreachable negative cycle is ignored; downstream vertices are affected',()=>{
 const labels=['S','A','B','C','D'],edges=[{id:'sa',u:0,v:1,w:2},{id:'bc',u:2,v:3,w:-2},{id:'cb',u:3,v:2,w:1},{id:'cd',u:3,v:4,w:4}];
 for(const kind of ['standard','random']){
  const unreachable=executeGraph(kind,labels,edges);
  assert.equal(unreachable.negativeCycle,false);assert.deepEqual(unreachable.stats.d,[0,2,Infinity,Infinity,Infinity]);
  const reachable=executeGraph(kind,labels,[...edges,{id:'ab',u:1,v:2,w:3}]);
  assert.equal(reachable.negativeCycle,true);assert.deepEqual(reachable.affected,[2,3,4]);assert.deepEqual(reachable.stats.d,[0,2,-Infinity,-Infinity,-Infinity]);
  assert.deepEqual(new Set(reachable.cycle),new Set(['bc','cb']));
 }
});
test('Negative edges without negative cycles converge with correct finite distances',()=>{
 const labels=['S','A','B','C'],edges=[{id:'sa',u:0,v:1,w:4},{id:'sb',u:0,v:2,w:2},{id:'ab',u:1,v:2,w:-3},{id:'bc',u:2,v:3,w:2}];
 for(const kind of ['random','standard']){
  const run=executeGraph(kind,labels,edges,[3,2,1,0]);
  assert.equal(run.negativeCycle,false);assert.deepEqual(run.stats.d,[0,4,1,3]);
 }
});
test('Single-vertex graphs handle both finite and negative self-loop cases',()=>{
 for(const kind of ['random','standard']){
  assert.deepEqual(executeGraph(kind,['S'],[]).stats.d,[0]);
  const run=executeGraph(kind,['S'],[{id:'ss',u:0,v:0,w:-.1}]);
  assert.equal(run.negativeCycle,true);assert.deepEqual(run.cycle,['ss']);assert.deepEqual(run.stats.d,[-Infinity]);
 }
});
test('Different permutations report different actual updates, without speed claims',()=>{
 const model=exchangeModel(),runs=permutations.map(order=>runCurrency('random',model,order));
 assert.ok(new Set(runs.map(run=>run.stats.updates)).size>1);
 assert.equal(new Set(runs.map(run=>run.stats.attempts)).size,1);
 for(const previous of permutations){
  const observed=new Set();
  for(let i=0;i<5;i++){
   const next=shuffleCurrencyOrder(previous,()=>i/5);assert.notDeepEqual(next,previous);assert.deepEqual([...next].sort(),[0,1,2]);observed.add(next.join(''));
  }
  assert.equal(observed.size,5);
 }
});
test('The 32-second timeline contains seven continuous scenes and accurate balances',()=>{
 const model=exchangeModel();assert.equal(duration,32);assert.equal(chapters.length,7);
 chapters.forEach((chapter,i)=>{if(i)assert.equal(chapters[i-1].end,chapter.start);assert.equal(presentationAt(chapter.start,model).scene,i);});
 for(const [time,index,balance] of [[0,0,1000],[11,1,1100],[16,2,880],[21,0,1012],[32,0,1012]]){
  const playback=presentationAt(time,model);assert.equal(playback.index,index);approx(playback.amount,balance);
 }
 assert.equal(presentationAt(25,model).graph,true);assert.equal(presentationAt(32,model).graph,false);
 assert.equal(presentationAt(-1,model).scene,0);assert.equal(presentationAt(100,model).scene,6);
 for(const time of [7.5,9,10.5,12.5,14,15.5,17.5,19,20.5]){
  const playback=presentationAt(time,model),leg=playback.leg;
  approx(playback.holdings[leg]+playback.holdings[(leg+1)%3]/model.effective[leg],model.balances[leg]);
  assert.ok(playback.holdings[leg]>0);assert.ok(playback.holdings[(leg+1)%3]>0);
 }
});
test('Real profit route (4 edges with Direct EUR -> GBP) beats direct trade in GREEN with no negative cycle',()=>{
 const model=exchangeModel([1.10,0.80,1.12],0,10,0.84);
 assert.equal(model.edges.length,4);
 assert.ok(model.directComparison);
 approx(model.directComparison.directPounds,8.40);
 approx(model.directComparison.twoStopPounds,8.80);
 approx(model.directComparison.extraPounds,0.40);
 assert.equal(model.directComparison.winner,'two-stop');
 // Dijkstra must refuse because -ln(1.10) < 0, while Bellman-Ford solves cleanly across all 6 orders!
 assert.equal(runCurrency('dijkstra',model,[0,2,1]).supported,false);
 for(const order of permutations)for(const kind of ['random','standard']){
  const run=runCurrency(kind,model,order);
  assert.equal(run.supported,true);
  assert.equal(run.negativeCycle,false);
  approx(run.stats.d[0],0);
  approx(run.stats.d[1],-Math.log(1.10));
  approx(run.stats.d[2],-Math.log(1.10*0.80));
  assert.equal(run.stats.parents[2],'usd-gbp');
 }
 // Verify order [0,2,1] explicitly relaxes GBP from direct £8.40 -> £8.80!
 const defaultRun=runCurrency('random',model,[0,2,1]);
 const gbpUpgrade=defaultRun.steps.find(s=>s.eventType==='relax'&&s.edge==='usd-gbp'&&s.changed);
 assert.ok(gbpUpgrade);
 approx(gbpUpgrade.prevDist,-Math.log(0.84));
 approx(gbpUpgrade.newDist,-Math.log(0.88));
});
test('Reject invalid rates, fees, capital, graph edges and orders',()=>{
 for(const rates of [[0,1,1],[-1,1,1],[NaN,1,1],[Infinity,1,1],[1,1]])assert.throws(()=>exchangeModel(rates),RangeError);
 for(const fee of [-1,100,Infinity,NaN])assert.throws(()=>exchangeModel(defaultRates,fee),RangeError);
 for(const capital of [0,-1,NaN])assert.throws(()=>exchangeModel(defaultRates,0,capital),RangeError);
 for(const direct of [0,-0.5,NaN,Infinity])assert.throws(()=>exchangeModel(defaultRates,0,10,direct),RangeError);
 assert.throws(()=>executeGraph('random',['A','B'],[],[0,0]),RangeError);
 assert.throws(()=>executeGraph('random',['A'],[{id:'x',u:0,v:1,w:1}]),RangeError);
});
