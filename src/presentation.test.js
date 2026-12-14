import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {defaultRates,exchangeModel,runCurrency} from './currency.js';
import {advancePresentation,algorithmStepAt,cameraAt,explanationAt,graphBlendAt,nextTeachingStop,smooth,teachingStops} from './presentation.js';
import {placeSceneLabels} from './sceneLabels.js';

test('Camera sampling is deterministic, finite, and continuous through every scene',()=>{
  for(let time=0;time<=32;time+=.05){
    const pose=cameraAt(time);
    assert.ok([...pose.position,...pose.target].every(Number.isFinite));
    cameraAt(31-time); // A backwards seek must not influence a later sample.
    assert.deepEqual(cameraAt(time),pose);
    const next=cameraAt(time+.001);
    assert.ok(Math.hypot(...pose.position.map((value,i)=>value-next.position[i]))<.03);
  }
  assert.deepEqual(cameraAt(-10),cameraAt(0));
  assert.deepEqual(cameraAt(100),cameraAt(32));
});

test('Graph morph and camera respect reduced motion',()=>{
  assert.equal(graphBlendAt(0),0);assert.equal(graphBlendAt(21.6),0);
  assert.equal(graphBlendAt(23.7),1);assert.equal(graphBlendAt(27.8),1);assert.equal(graphBlendAt(29.6),0);
  for(let time=0;time<=32;time+=.1){
    const value=graphBlendAt(time);assert.ok(value>=0&&value<=1);
    assert.deepEqual(cameraAt(time,true),cameraAt(0,true));
    assert.ok([0,1].includes(graphBlendAt(time,true)));
  }
  assert.equal(smooth(-1),0);assert.equal(smooth(2),1);
});

test('Every currency stays in the camera frame throughout the directed morph',()=>{
  const financial=[[-3.35,1.15,1.15],[0,1.15,-2.65],[3.35,1.15,1.15]];
  const graph=[[-3.35,.6,0],[0,3.2,0],[3.35,.6,0]];
  for(const [width,height] of [[800,440],[343,410],[832,560],[500,260],[294,290],[334,317],[364,343],[404,378],[320,175],[390,260],[367,160],[464,200]]){
    const camera=new THREE.PerspectiveCamera(THREE.MathUtils.clamp(37/Math.min(1,(width/height)/1.38),37,64),width/height,.1,80);
    for(let time=0;time<=32;time+=.25){
      const pose=cameraAt(time),blend=graphBlendAt(time);
      camera.position.fromArray(pose.position);camera.lookAt(new THREE.Vector3(...pose.target));camera.updateMatrixWorld();
      for(let i=0;i<3;i++){
        const center=new THREE.Vector3(...financial[i]).lerp(new THREE.Vector3(...graph[i]),blend);
        for(const [dx,dy] of [[-.95,0],[.95,0],[0,-.95],[0,.95]]){
          const point=center.clone().add(new THREE.Vector3(dx,dy,0)).project(camera);
          assert.ok(Math.abs(point.x)<.98&&Math.abs(point.y)<.98&&point.z<1,`Currency ${i} clipped at ${time}s in ${width}×${height}`);
        }
      }
    }
  }
});

test('Guided playback stops exactly at teaching points without skipping explanations',()=>{
  assert.deepEqual(advancePresentation(3.9,.5,1,true),{time:4,paused:true});
  assert.deepEqual(advancePresentation(4,.1,1,true),{time:4.1,paused:false});
  assert.deepEqual(advancePresentation(23.6,.2,1,true),{time:23.7,paused:true});
  assert.equal(advancePresentation(26,.5,2,true).time,26.4);
  assert.deepEqual(advancePresentation(31.9,1,1,false),{time:32,paused:true});
  assert.equal(advancePresentation(3.9,.5,1,false).paused,false);
  for(const stop of teachingStops.slice(0,-1))assert.ok(nextTeachingStop(stop)>stop);
});

test('Algorithm storytelling uses actual traces and separates transform, relaxation, detection',()=>{
  for(const order of [[0,1,2],[2,0,1],[1,2,0]])for(const fee of [0,.5]){
    const run=runCurrency('random',exchangeModel(defaultRates,fee),order);
    assert.equal(algorithmStepAt(22,run.steps),0);
    assert.notEqual(run.steps[algorithmStepAt(26.3,run.steps)].phase,'Cycle check');
    assert.equal(run.steps[algorithmStepAt(26.4,run.steps)].phase,'Cycle check');
    assert.equal(run.steps[algorithmStepAt(27.8,run.steps)].done,true);
    const observed=[];
    for(let time=23.7;time<=28;time+=.01)observed.push(algorithmStepAt(time,run.steps));
    assert.deepEqual([...new Set(observed)],run.steps.map((_,index)=>index));
  }
});

test('Explanations follow changed rates, fees, and the actual cycle result',()=>{
  const model=exchangeModel(),loss=exchangeModel(defaultRates,.5);
  assert.equal(explanationAt(22,model,true).key,'transform');
  assert.equal(explanationAt(24,model,true).key,'relax');
  assert.equal(explanationAt(27,model,true).key,'check');
  assert.match(explanationAt(27,model,true).takeaway,/unbounded/);
  assert.match(explanationAt(27,loss,false).takeaway,/no reachable negative cycle/);
  assert.match(explanationAt(30,model,true).copy,/1\.0120/);
  assert.match(explanationAt(30,loss,false).title,/disappears/);
  assert.match(explanationAt(8,loss,false).copy,/Deduct the fee/);
});

test('Projected labels stay readable around coins on a narrow stage',()=>{
  const labels=[
    {key:'node0',x:90,y:270,width:110,height:34},
    {key:'node1',x:172,y:105,width:100,height:34},
    {key:'node2',x:253,y:270,width:100,height:34},
    {key:'edge0',x:130,y:220,width:85,height:45},
    {key:'edge1',x:210,y:220,width:85,height:45},
    {key:'edge2',x:172,y:290,width:85,height:45},
  ];
  const obstacles=[{left:64,right:114,top:200,bottom:250},{left:147,right:197,top:135,bottom:185},{left:228,right:278,top:200,bottom:250}];
  const placed=placeSceneLabels(labels,343,410,obstacles);
  assert.deepEqual(placeSceneLabels(labels,343,410,obstacles),placed);
  const rectangles=placed.map(label=>({left:label.x-label.width/2,right:label.x+label.width/2,top:label.y-label.height/2,bottom:label.y+label.height/2}));
  for(let i=0;i<rectangles.length;i++){
    const a=rectangles[i];assert.ok(a.left>=10&&a.right<=333&&a.top>=42&&a.bottom<=383);
    for(const b of [...rectangles.slice(i+1),...obstacles])assert.ok(a.right<=b.left||a.left>=b.right||a.bottom<=b.top||a.top>=b.bottom,'Labels must not overlap each other or the currency faces');
  }
});
