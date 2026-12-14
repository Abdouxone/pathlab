import { executeGraph } from './algorithms.js';

export const currencies = [
 {code:'EUR',name:'Euro',symbol:'€'},
 {code:'USD',name:'US Dollar',symbol:'$'},
 {code:'GBP',name:'British Pound',symbol:'£'},
];
export const defaultRates = [1.10,0.80,1.15];
export const duration=32;
export const chapters=[
 {start:0,end:4,title:'Currency exchange & arbitrage.',label:'Introduction',copy:'Three currencies. One round trip. A different way to see shortest paths.'},
 {start:4,end:7,title:'Every journey starts with capital.',label:'Initial capital',copy:'Begin in euros and follow the capital through a directed exchange network.'},
 {start:7,end:12,title:'From euros to dollars.',label:'EUR → USD',copy:'Apply the first exchange rate. The capital moves with the conversion.'},
 {start:12,end:17,title:'A second exchange. A new balance.',label:'USD → GBP',copy:'Convert the dollar balance to pounds, after the per-conversion fee.'},
 {start:17,end:22,title:'Back where we started. With more?',label:'GBP → EUR',copy:'Complete the cycle and compare the ending balance with the initial capital.'},
 {start:22,end:28,title:'The exchange becomes a graph.',label:'Inside the algorithm',copy:'Transform rates with −ln(r). Relax edges in forward and backward vertex order.'},
 {start:28,end:32,title:'An opportunity, detected.',label:'The result',copy:'A negative cycle reveals a theoretical arbitrage opportunity.'},
];
export function exchangeModel(rates=defaultRates,fee=0,initial=1000,directRate=null) {
 if(rates.length!==3||rates.some(r=>!Number.isFinite(r)||r<=0))throw new RangeError('Exchange rates must be positive finite numbers.');
 if(!Number.isFinite(fee)||fee<0||fee>=100)throw new RangeError('Fee must be at least 0 and below 100%.');
 if(!Number.isFinite(initial)||initial<=0)throw new RangeError('Initial capital must be positive.');
 if(directRate!==null&&(!Number.isFinite(directRate)||directRate<=0))throw new RangeError('Direct exchange rate must be a positive finite number.');
 const effective=rates.map(r=>r*(1-fee/100));
 const edges=effective.map((rate,i)=>({id:['eur-usd','usd-gbp','gbp-eur'][i],u:i,v:(i+1)%3,w:-Math.log(rate),rate,rawRate:rates[i]}));
 let directComparison=null;
 if(directRate!==null){
  const effectiveDirect=directRate*(1-fee/100);
  edges.push({id:'eur-gbp',u:0,v:2,w:-Math.log(effectiveDirect),rate:effectiveDirect,rawRate:directRate,direct:true});
  const directPounds=initial*effectiveDirect;
  const twoStopPounds=initial*effective[0]*effective[1];
  const extraPounds=twoStopPounds-directPounds;
  directComparison={
   directRate,
   effectiveDirect,
   directPounds,
   twoStopPounds,
   extraPounds,
   extraPercent:((twoStopPounds/directPounds)-1)*100,
   winner:twoStopPounds>directPounds+1e-9?'two-stop':directPounds>twoStopPounds+1e-9?'direct':'tie',
  };
 }
 const balances=[initial];effective.forEach(r=>balances.push(balances.at(-1)*r));
 const multiplier=effective.reduce((p,r)=>p*r,1),profit=balances[3]-initial;
 return {rates,effective,edges,balances,initial,multiplier,profit,returnPercent:(multiplier-1)*100,weightSum:edges.slice(0,3).reduce((s,e)=>s+e.w,0),breakEvenFee:(1-Math.pow(rates.reduce((p,r)=>p*r,1),-1/3))*100,directRate,directComparison};
}
export const runCurrency=(kind,model,order)=>executeGraph(kind,currencies.map(c=>c.code),model.edges,order);
export function shuffleCurrencyOrder(previous=[0,1,2],rng=Math.random) {
 const permutations=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
 const candidates=permutations.filter(a=>!a.every((v,i)=>v===previous[i]));
 return [...candidates[Math.min(candidates.length-1,Math.floor(rng()*candidates.length))]];
}
export const money=(value,index=0)=>new Intl.NumberFormat('en-IE',{style:'currency',currency:currencies[index].code,currencyDisplay:'narrowSymbol',minimumFractionDigits:2,maximumFractionDigits:2}).format(value);
export const signed=(value,digits=4)=>{const rounded=Math.abs(value)<.5*Math.pow(10,-digits)?0:value;return `${rounded<0?'−':rounded>0?'+':''}${Math.abs(rounded).toFixed(digits)}`;};
export function presentationAt(time,model) {
 const t=Math.max(0,Math.min(duration,time)),chapter=chapters.findIndex(c=>t<c.end),scene=chapter<0?6:chapter;
 let leg=-1,progress=0,completed=0;
 if(t>=7&&t<22){leg=t<12?0:t<17?1:2;progress=Math.max(0,Math.min(1,(t-[7,12,17][leg])/4));completed=progress>=1?leg+1:leg;}
 else if(t>=22)completed=3;
 const index=completed%3,amount=model.balances[completed],holdings=[0,0,0];
 if(leg>=0&&progress<1){const eased=progress*progress*(3-2*progress);holdings[leg]=model.balances[leg]*(1-eased);holdings[(leg+1)%3]=model.balances[leg+1]*eased;}
 else holdings[index]=amount;
 return {scene,chapter:chapters[scene],leg,progress,completed,index,amount,holdings,graph:scene===5};
}
