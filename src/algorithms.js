export const vertices=['S','A','B','C'];
export const reference=negative=>negative?[0,4,1,3]:[0,4,2,4];
export const edgesFor=negative=>[{id:'sa',u:0,v:1,w:4},{id:'sb',u:0,v:2,w:2},{id:'ab',u:1,v:2,w:negative?-3:3},{id:'bc',u:2,v:3,w:2}];
export function shuffle(){const a=[1,2,3];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return [0,...a];}
export const fmt=x=>Number.isFinite(x)?String(x):'∞';
export const logisticsEdges=credit=>[{id:"sa",u:0,v:1,w:10},{id:"sb",u:0,v:2,w:8},{id:"ac",u:1,v:3,w:credit?-3:3},{id:"bc",u:2,v:3,w:5}];
export const logisticsReference=credit=>[0,10,8,credit?7:13];
// Shared forward/backward sweep schedule used by both teaching workspaces.
export function edgeSchedule(kind, edges, order) {
 const rank=Object.fromEntries(order.map((v,i)=>[v,i]));
 return kind==='random'
  ? [...edges.filter(e=>rank[e.u]<rank[e.v]).sort((a,b)=>rank[a.u]-rank[b.u]).map(e=>[e,'Forward sweep']),
     ...edges.filter(e=>rank[e.u]>=rank[e.v]).sort((a,b)=>rank[b.u]-rank[a.u]).map(e=>[e,'Backward sweep'])]
  : [...edges].reverse().map(e=>[e,'Fixed edge order']);
}
export function trace(kind,negative=true,order=[0,1,2,3],scenario="graph"){
 const edges=scenario==="logistics"?logisticsEdges(negative):edgesFor(negative),target=scenario==="logistics"?logisticsReference(negative):reference(negative),d=[0,Infinity,Infinity,Infinity],parents=[null,null,null,null],visited=[],steps=[];let attempts=0,updates=0,pass=0;
 const push=(message,edge=null,changed=false,phase='Ready',done=false)=>steps.push({message,edge,changed,phase,done,pass,attempts,updates,d:[...d],parents:[...parents],visited:[...visited]});
 push('Start at S. All other distances are unknown.');
 function relax(e,phase){attempts++;const old=d[e.v],candidate=d[e.u]+e.w,changed=candidate<old;if(changed){d[e.v]=candidate;parents[e.v]=e.id;updates++;}push(`${vertices[e.u]} → ${vertices[e.v]}: ${fmt(d[e.u])} + (${e.w}) = ${fmt(candidate)}. ${changed?`Update ${vertices[e.v]} from ${fmt(old)} to ${fmt(candidate)}.`:`Keep ${vertices[e.v]} = ${fmt(old)}.`}`,e.id,changed,phase);return changed;}
 if(kind==='dijkstra'){
  for(let i=0;i<4;i++){let u=-1;for(let j=0;j<4;j++)if(!visited.includes(j)&&(u===-1||d[j]<d[u]))u=j;if(u===-1||!Number.isFinite(d[u]))break;visited.push(u);pass++;push(`Finalize ${vertices[u]}: smallest tentative distance is ${d[u]}.`,null,false,'Select closest');for(const e of edges.filter(e=>e.u===u)){if(visited.includes(e.v)){attempts++;push(`${vertices[e.u]} → ${vertices[e.v]}: ${vertices[e.v]} is already finalized; skip.`,e.id,false,'Finalized target');}else relax(e,'Relax edge');}}
 }else{
  const schedule=edgeSchedule(kind,edges,order);
  for(let i=0;i<3;i++){pass++;let changed=false;for(const [e,phase] of schedule)changed=relax(e,phase)||changed;if(!changed)break;}
 }
 const correct=d.every((v,i)=>v===target[i]);push(correct?'Finished. All distances match the shortest paths.':'Finished. A negative edge invalidated Dijkstra’s finalized distances.',null,false,'Finished',true);return steps;
}
export function firstCorrect(steps,negative,scenario="graph"){const target=scenario==="logistics"?logisticsReference(negative):reference(negative);return steps.find(s=>s.d.every((v,i)=>v===target[i]))?.attempts??null;}

// General graph execution. A final Vth pass detects only source-reachable cycles.
// `attempts` counts relaxation attempts; `cycleChecks` counts the detection scan.
export function executeGraph(kind, labels, edges, order=labels.map((_,i)=>i), source=0) {
 if(!['random','standard','dijkstra'].includes(kind))throw new RangeError('Unknown algorithm');
 const n=labels.length;
 if(order.length!==n || new Set(order).size!==n || order.some(v=>!Number.isInteger(v)||v<0||v>=n))throw new RangeError('Invalid vertex permutation');
 if(!Number.isInteger(source)||source<0||source>=n)throw new RangeError('Invalid source');
 if(edges.some(e=>!Number.isFinite(e.w)||!Number.isInteger(e.u)||!Number.isInteger(e.v)||e.u<0||e.v<0||e.u>=n||e.v>=n))throw new RangeError('Invalid graph edge');
 if(edges.some(e=>typeof e.id!=='string')||new Set(edges.map(e=>e.id)).size!==edges.length)throw new RangeError('Edge IDs must be unique strings');
 const d=Array(n).fill(Infinity),parents=Array(n).fill(null),steps=[],visited=new Set();
 let attempts=0,updates=0,pass=0,cycleChecks=0,negativeCycle=false,cycle=[],affected=[];
 d[source]=0;
 const num=v=>v===Infinity?'∞':v===-Infinity?'−∞':v.toFixed(6);
 const push=(phase,message,edge=null,changed=false,done=false,meta={})=>steps.push({phase,message,edge,changed,done,d:[...d],parents:[...parents],visited:[...visited],attempts,updates,pass,cycleChecks,negativeCycle,cycle:[...cycle],affected:[...affected],...meta});
 const improves=e=>Number.isFinite(d[e.u]) && d[e.u]+e.w<d[e.v]-1e-12;
 push('Ready',`Initialize ${labels[source]} = 0; other distances = ∞.`,null,false,false,{eventType:'init',u:source,v:source,edgeWeight:null,fromDist:0,prevDist:0,candidateDist:0,newDist:0,sweep:null});
 if(kind==='dijkstra' && edges.some(e=>e.w<0)) {
  push('Unsupported','Dijkstra requires nonnegative weights. This transformed graph contains negative weights; execution is blocked.',null,false,true,{eventType:'unsupported',u:null,v:null,edgeWeight:null,fromDist:null,prevDist:null,candidateDist:null,newDist:null,sweep:null});
  return {steps,supported:false,negativeCycle:null,cycle:[],affected:[],stats:steps.at(-1)};
 }
 const relax=(e,phase)=>{
  attempts++;
  const prevDist=d[e.v],fromDist=d[e.u],candidateDist=Number.isFinite(fromDist)?fromDist+e.w:Infinity,changed=improves(e);
  if(changed){d[e.v]=candidateDist;parents[e.v]=e.id;updates++;}
  const newDist=d[e.v];
  const sweep=phase==='Forward sweep'?'forward':phase==='Backward sweep'?'backward':phase==='Fixed edge order'?'fixed':'dijkstra';
  push(phase,`${labels[e.u]} → ${labels[e.v]}: ${num(fromDist)} + (${num(e.w)}) = ${num(candidateDist)}. ${changed?`Update ${labels[e.v]} from ${num(prevDist)}.`:'Keep current distance.'}`,e.id,changed,false,{eventType:'relax',u:e.u,v:e.v,edgeWeight:e.w,fromDist,prevDist,candidateDist,newDist,sweep});
  return changed;
 };
 if(kind==='dijkstra') {
  for(let i=0;i<n;i++) {
   let u=-1;
   for(let j=0;j<n;j++)if(!visited.has(j)&&(u<0||d[j]<d[u]))u=j;
   if(u<0||!Number.isFinite(d[u]))break;
   visited.add(u);pass++;
   push('Select closest',`Finalize ${labels[u]} at ${num(d[u])}.`,null,false,false,{eventType:'select',u,v:u,edgeWeight:null,fromDist:d[u],prevDist:d[u],candidateDist:d[u],newDist:d[u],sweep:'dijkstra'});
   for(const e of edges.filter(e=>e.u===u)){if(!visited.has(e.v))relax(e,'Relax edge');}
  }
 } else {
  const schedule=edgeSchedule(kind,edges,order);
  for(let i=0;i<n-1;i++) {
   pass++;let changed=false;
   for(const [e,phase] of schedule)changed=relax(e,phase)||changed;
   if(!changed)break;
  }
  const seeds=[];
  for(const e of edges) {
   cycleChecks++;
   const prevDist=d[e.v],fromDist=d[e.u],candidateDist=Number.isFinite(fromDist)?fromDist+e.w:Infinity,changed=improves(e);
   if(changed){d[e.v]=candidateDist;parents[e.v]=e.id;seeds.push(e.v);}
   const newDist=d[e.v];
   push('Cycle check',`${labels[e.u]} → ${labels[e.v]}: ${changed?'still improves after V − 1 passes; reachable negative cycle.':'no further improvement.'}`,e.id,changed,false,{eventType:'cycle-check',u:e.u,v:e.v,edgeWeight:e.w,fromDist,prevDist,candidateDist,newDist,sweep:'cycle-check'});
  }
  negativeCycle=seeds.length>0;
  if(negativeCycle) {
   const byId=new Map(edges.map(e=>[e.id,e]));
   let v=seeds.at(-1);
   for(let i=0;i<n;i++){const parentId=parents[v];if(!parentId||!byId.has(parentId))break;v=byId.get(parentId).u;}
   const start=v;
   do {const parentId=parents[v];if(!parentId||!byId.has(parentId))break;const e=byId.get(parentId);cycle.push(e.id);v=e.u;}while(v!==start&&cycle.length<=n);
   cycle.reverse();
   const reached=new Set(seeds),queue=[...seeds];
   for(let i=0;i<queue.length;i++)for(const e of edges)if(e.u===queue[i]&&!reached.has(e.v)){reached.add(e.v);queue.push(e.v);}
   affected=[...reached].sort((a,b)=>a-b);
   affected.forEach(v=>{d[v]=-Infinity;});
  }
 }
 push(negativeCycle?'Negative cycle detected':'Finite shortest paths',negativeCycle?`The reachable cycle has negative total weight. ${affected.map(v=>labels[v]).join(', ')} have no finite shortest path (−∞).`:'Execution complete. No reachable negative cycle; all reachable distances are finite.',null,false,true,{eventType:'complete',u:null,v:null,edgeWeight:null,fromDist:null,prevDist:null,candidateDist:null,newDist:null,sweep:null});
 return {steps,supported:true,negativeCycle,cycle,affected,stats:steps.at(-1)};
}
