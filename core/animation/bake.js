import { AnimationClip, Keyframe } from './skeletal.js';
import { Mat4 } from '../math.js';
function _cloneVal(v){ if(Array.isArray(v)) return v.slice(); if(v&&typeof v==='object') return JSON.parse(JSON.stringify(v)); return v; }
function _distance(a,b){
  if(Array.isArray(a)&&Array.isArray(b)){
    let s=0; for(let i=0;i<Math.min(a.length,b.length);i++) s+=(a[i]-b[i])*(a[i]-b[i]); return Math.sqrt(s);
  }
  if(typeof a==='number'&&typeof b==='number') return Math.abs(a-b);
  return 1;
}
function _lerpVal(a,b,t){
  if(Array.isArray(a)){
    if(a.length===4){ let dot=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]; if(dot<0) b=[-b[0],-b[1],-b[2],-b[3]]; if(dot>0.9995) return [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),a[2]+t*(b[2]-a[2]),a[3]+t*(b[3]-a[3])]; const th=Math.acos(Math.max(-1,Math.min(1,dot))); const st=Math.sin(th), sa=Math.sin((1-t)*th)/st, sb=Math.sin(t*th)/st; return [sa*a[0]+sb*b[0],sa*a[1]+sb*b[1],sa*a[2]+sb*b[2],sa*a[3]+sb*b[3]]; }
    return a.map((v,i)=>v+(b[i]-v)*t);
  }
  if(typeof a==='number') return a+(b-a)*t;
  return a;
}
function _perpDistance(point, lineStart, lineEnd){
  if(Array.isArray(point)){
    const interp=_lerpVal(lineStart, lineEnd, 0.5);
    const d1=_distance(point, _lerpVal(lineStart,lineEnd,0.5));
    return d1;
  }
  return Math.abs(point - (lineStart+lineEnd)*0.5);
}
function douglasPeucker(keyframes, epsilon){
  if(keyframes.length<=2) return keyframes.slice();
  let maxDist=0, idx=0;
  for(let i=1;i<keyframes.length-1;i++){
    const t=(keyframes[i].time - keyframes[0].time)/(keyframes[keyframes.length-1].time - keyframes[0].time);
    const interp=_lerpVal(keyframes[0].value, keyframes[keyframes.length-1].value, t);
    const dist=_distance(keyframes[i].value, interp);
    if(dist>maxDist){ maxDist=dist; idx=i; }
  }
  if(maxDist>epsilon){
    const left=douglasPeucker(keyframes.slice(0,idx+1), epsilon);
    const right=douglasPeucker(keyframes.slice(idx), epsilon);
    return left.slice(0,-1).concat(right);
  }
  return [keyframes[0], keyframes[keyframes.length-1]];
}
export function bakeAnimation(skeleton, opts={}){
  const fps=opts.fps||30, duration=opts.duration||1, epsilon=opts.epsilon!==undefined?opts.epsilon:0.01;
  const ikSolver=opts.ikSolver||null, constraintStack=opts.constraintStack||null;
  const sampleCount=Math.ceil(duration*fps)+1;
  const boneChannels=new Map();
  for(let f=0;f<sampleCount;f++){
    const t=f/fps;
    if(constraintStack) constraintStack.evaluateBeforeIK(skeleton);
    if(ikSolver && opts.ikTargets){
      for(const tgt of opts.ikTargets){
        if(ikSolver.solve) ikSolver.solve(skeleton, tgt.chain, tgt.target, tgt.opts);
      }
    }
    if(opts.poseFn) opts.poseFn(skeleton, t);
    skeleton._rebuildGlobalCache();
    for(let b=0;b<skeleton.bones.length;b++){
      const local=skeleton.bones[b].localTransform;
      const {t:pos,r,scl}=Mat4.decompose(local);
      if(!boneChannels.has(b)) boneChannels.set(b,{ position:[], rotation:[], scale:[] });
      const ch=boneChannels.get(b);
      ch.position.push(new Keyframe(t, pos.slice()));
      ch.rotation.push(new Keyframe(t, r.slice()));
      ch.scale.push(new Keyframe(t, scl.slice()));
    }
  }
  const clip=new AnimationClip(opts.name||'baked', duration, fps);
  for(const [boneId, ch] of boneChannels){
    const posReduced=douglasPeucker(ch.position, epsilon);
    const rotReduced=douglasPeucker(ch.rotation, epsilon*2);
    const sclReduced=douglasPeucker(ch.scale, epsilon);
    if(posReduced.length>1) clip.addChannel(boneId,'position',posReduced);
    if(rotReduced.length>1) clip.addChannel(boneId,'rotation',rotReduced);
    const scaleVaries=sclReduced.some(k=>Math.abs(k.value[0]-1)>1e-4||Math.abs(k.value[1]-1)>1e-4||Math.abs(k.value[2]-1)>1e-4);
    if(scaleVaries && sclReduced.length>1) clip.addChannel(boneId,'scale',sclReduced);
  }
  return clip;
}
export function bakeWithKeyReduction(channels, epsilon=0.01){
  return channels.map(ch=>({ ...ch, keyframes:douglasPeucker(ch.keyframes, epsilon) }));
}
export { douglasPeucker };
