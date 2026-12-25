import { Skeleton, SkinWeights } from '../animation/skeletal.js';
import { Mat4 } from '../math.js';
function _trs(t, r, s){
  r=r||[0,0,0,1]; s=s||[1,1,1];
  const qm=[1-2*(r[1]*r[1]+r[2]*r[2]),2*(r[0]*r[1]+r[2]*r[3]),2*(r[0]*r[2]-r[1]*r[3]),0, 2*(r[0]*r[1]-r[2]*r[3]),1-2*(r[0]*r[0]+r[2]*r[2]),2*(r[1]*r[2]+r[0]*r[3]),0, 2*(r[0]*r[2]+r[1]*r[3]),2*(r[1]*r[2]-r[0]*r[3]),1-2*(r[0]*r[0]+r[1]*r[1]),0, t[0],t[1],t[2],1];
  return qm;
}
function _bonePos(skeleton, boneId){
  const m=skeleton.getGlobalTransform(boneId); return [m[12],m[13],m[14]];
}
function _autoWeights(skeleton, vertices, falloff=2.5, maxInfluences=4){
  const vc=vertices.length/3; const skin=new SkinWeights(vc);
  const bonePos=[]; for(let i=0;i<skeleton.bones.length;i++) bonePos.push(_bonePos(skeleton,i));
  for(let v=0;v<vc;v++){
    const vx=vertices[v*3],vy=vertices[v*3+1],vz=vertices[v*3+2];
    const dists=[]; for(let b=0;b<bonePos.length;b++){
      const dx=vx-bonePos[b][0],dy=vy-bonePos[b][1],dz=vz-bonePos[b][2];
      const d=Math.sqrt(dx*dx+dy*dy+dz*dz)||1e-6; dists.push({b,d,w:1/Math.pow(d,falloff)}); }
    dists.sort((a,b)=>b.w-a.w); const top=dists.slice(0,maxInfluences);
    let sum=0; for(const t of top) sum+=t.w;
    for(let k=0;k<4;k++){ const e=top[k]; if(e) skin.setWeight(v,k,e.b,e.w/sum); else skin.setWeight(v,k,0,0); }
    const s=top.slice(0,4).reduce((a,c)=>a+c.w,0)||1; for(let k=0;k<4;k++){ const e=top[k]; if(e) skin.weights[v*4+k]=e.w/s; }
  }
  skin.normalize(); return skin;
}
export function createHumanoidSkeleton(vertices=null){
  const skel=new Skeleton();
  const root=skel.addBone('hips',-1); root.localTransform=_trs([0,0.95,0]);
  const spine=skel.addBone('spine',0); spine.localTransform=_trs([0,0.15,0]);
  const chest=skel.addBone('chest',1); chest.localTransform=_trs([0,0.2,0]);
  const neck=skel.addBone('neck',2); neck.localTransform=_trs([0,0.25,0]);
  const head=skel.addBone('head',3); head.localTransform=_trs([0,0.12,0]);
  const headTop=skel.addBone('headTop',4); headTop.localTransform=_trs([0,0.1,0]);
  const addSide=(prefix,parent,offs)=>{
    const clav=skel.addBone(prefix+'_clavicle',parent); clav.localTransform=_trs([offs*0.12,0.08,0]);
    const upper=skel.addBone(prefix+'_upperArm',clav.id); upper.localTransform=_trs([offs*0.2,0,0]);
    const lower=skel.addBone(prefix+'_lowerArm',upper.id); lower.localTransform=_trs([offs*0.25,0,0]);
    const hand=skel.addBone(prefix+'_hand',lower.id); hand.localTransform=_trs([offs*0.2,0,0]);
    const thumb0=skel.addBone(prefix+'_thumb0',hand.id); thumb0.localTransform=_trs([offs*0.04,0,0.02]);
    const thumb1=skel.addBone(prefix+'_thumb1',thumb0.id); thumb1.localTransform=_trs([offs*0.03,0,0]);
    const thumb2=skel.addBone(prefix+'_thumb2',thumb1.id); thumb2.localTransform=_trs([offs*0.03,0,0]);
    for(let f=0;f<4;f++){
      const f0=skel.addBone(prefix+'_finger'+f+'_0',hand.id); f0.localTransform=_trs([offs*0.08,0,0.02-f*0.015]);
      const f1=skel.addBone(prefix+'_finger'+f+'_1',f0.id); f1.localTransform=_trs([offs*0.04,0,0]);
      const f2=skel.addBone(prefix+'_finger'+f+'_2',f1.id); f2.localTransform=_trs([offs*0.03,0,0]);
    }
  };
  addSide('l',2,1); addSide('r',2,-1);
  const addLeg=(prefix,offs)=>{
    const upper=skel.addBone(prefix+'_upperLeg',0); upper.localTransform=_trs([offs*0.1,-0.1,0]);
    const lower=skel.addBone(prefix+'_lowerLeg',upper.id); lower.localTransform=_trs([0,-0.4,0]);
    const foot=skel.addBone(prefix+'_foot',lower.id); foot.localTransform=_trs([0,-0.4,0.05]);
    const toe=skel.addBone(prefix+'_toe',foot.id); toe.localTransform=_trs([0,0,0.12]);
  };
  addLeg('l',1); addLeg('r',-1);
  skel.computeInverseBindPose();
  let skin=null;
  if(vertices) skin=_autoWeights(skel, vertices, 2.2, 4);
  else { skin=new SkinWeights(1); skin.setWeight(0,0,0,1); }
  return { skeleton:skel, skin, boneCount:skel.bones.length };
}
export function createQuadrupedSkeleton(vertices=null){
  const skel=new Skeleton();
  const root=skel.addBone('hips',-1); root.localTransform=_trs([0,0.6,0]);
  const spine0=skel.addBone('spine0',0); spine0.localTransform=_trs([0,0.1,0.2]);
  const spine1=skel.addBone('spine1',1); spine1.localTransform=_trs([0,0,0.25]);
  const chest=skel.addBone('chest',2); chest.localTransform=_trs([0,0,0.2]);
  const neck=skel.addBone('neck',3); neck.localTransform=_trs([0,0.1,0.15]);
  const head=skel.addBone('head',4); head.localTransform=_trs([0,0.05,0.15]);
  const jaw=skel.addBone('jaw',5); jaw.localTransform=_trs([0,-0.04,0.08]);
  const earL=skel.addBone('earL',5); earL.localTransform=_trs([0.04,0.06,0]);
  const earR=skel.addBone('earR',5); earR.localTransform=_trs([-0.04,0.06,0]);
  const tail0=skel.addBone('tail0',0); tail0.localTransform=_trs([0,0,-0.15]);
  const tail1=skel.addBone('tail1',9); tail1.localTransform=_trs([0,0,-0.12]);
  const tail2=skel.addBone('tail2',10); tail2.localTransform=_trs([0,0,-0.1]);
  const tail3=skel.addBone('tail3',11); tail3.localTransform=_trs([0,0,-0.08]);
  function addLeg(prefix,parent,offX,offZ,side){
    const upper=skel.addBone(prefix+'_upper',parent); upper.localTransform=_trs([side*offX,-0.15,offZ]);
    const lower=skel.addBone(prefix+'_lower',upper.id); lower.localTransform=_trs([0,-0.25,0]);
    const foot=skel.addBone(prefix+'_foot',lower.id); foot.localTransform=_trs([0,-0.15,0.02]);
    const toe=skel.addBone(prefix+'_toe',foot.id); toe.localTransform=_trs([0,0,0.06]);
  }
  addLeg('frontL',3,0.12,0.08,1); addLeg('frontR',3,0.12,0.08,-1);
  addLeg('hindL',0,0.1,-0.08,1); addLeg('hindR',0,0.1,-0.08,-1);
  for(let i=0;i<4;i++){ const extra=skel.addBone('spine_extra'+i,i<2?i+1:2); extra.localTransform=_trs([0,0,0.05]); }
  while(skel.bones.length<38){ const p=Math.max(0,skel.bones.length-3); const b=skel.addBone('quad_extra_'+skel.bones.length,p); b.localTransform=_trs([0,0,0]); }
  skel.bones.length=Math.min(skel.bones.length,38); skel._dirty=true;
  skel.computeInverseBindPose();
  let skin=null;
  if(vertices) skin=_autoWeights(skel, vertices, 2.0, 4);
  else { skin=new SkinWeights(1); skin.setWeight(0,0,0,1); }
  return { skeleton:skel, skin, boneCount:skel.bones.length };
}
export function createBirdSkeleton(vertices=null){
  const skel=new Skeleton();
  const root=skel.addBone('body',-1); root.localTransform=_trs([0,0.5,0]);
  const spine=skel.addBone('spine',0); spine.localTransform=_trs([0,0,0.12]);
  const neck0=skel.addBone('neck0',1); neck0.localTransform=_trs([0,0.05,0.1]);
  const neck1=skel.addBone('neck1',2); neck1.localTransform=_trs([0,0.05,0.08]);
  const head=skel.addBone('head',3); head.localTransform=_trs([0,0.03,0.08]);
  const beakUpper=skel.addBone('beakUpper',4); beakUpper.localTransform=_trs([0,0,0.07]);
  const beakLower=skel.addBone('beakLower',4); beakLower.localTransform=_trs([0,-0.02,0.06]);
  const tail0=skel.addBone('tail0',0); tail0.localTransform=_trs([0,0,-0.15]);
  const tail1=skel.addBone('tail1',7); tail1.localTransform=_trs([0,0,-0.08]);
  function addWing(prefix,side){
    const shoulder=skel.addBone(prefix+'_shoulder',1); shoulder.localTransform=_trs([side*0.08,0.02,0]);
    const upper=skel.addBone(prefix+'_upperWing',shoulder.id); upper.localTransform=_trs([side*0.15,0,0]);
    const lower=skel.addBone(prefix+'_lowerWing',upper.id); lower.localTransform=_trs([side*0.18,0,0]);
    const primaries=skel.addBone(prefix+'_primaries',lower.id); primaries.localTransform=_trs([side*0.15,0,0]);
    const alula=skel.addBone(prefix+'_alula',upper.id); alula.localTransform=_trs([side*0.05,0,0.04]);
  }
  addWing('l',1); addWing('r',-1);
  function addLeg(prefix,side){
    const thigh=skel.addBone(prefix+'_thigh',0); thigh.localTransform=_trs([side*0.05,-0.08,0]);
    const shin=skel.addBone(prefix+'_shin',thigh.id); shin.localTransform=_trs([0,-0.12,0]);
    const foot=skel.addBone(prefix+'_foot',shin.id); foot.localTransform=_trs([0,-0.1,0.02]);
    const toeFront=skel.addBone(prefix+'_toeFront',foot.id); toeFront.localTransform=_trs([0,0,0.05]);
    const toeBack=skel.addBone(prefix+'_toeBack',foot.id); toeBack.localTransform=_trs([0,0,-0.03]);
  }
  addLeg('l',1); addLeg('r',-1);
  while(skel.bones.length<32){ const p=Math.max(0,skel.bones.length-2); const b=skel.addBone('bird_extra_'+skel.bones.length,p); b.localTransform=_trs([0,0,0]); }
  skel.bones.length=Math.min(skel.bones.length,32); skel._dirty=true;
  skel.computeInverseBindPose();
  let skin=null;
  if(vertices) skin=_autoWeights(skel, vertices, 2.0, 4);
  else { skin=new SkinWeights(1); skin.setWeight(0,0,0,1); }
  return { skeleton:skel, skin, boneCount:skel.bones.length };
}
export function createPreset(type, vertices=null){
  switch(type){
    case 'humanoid': return createHumanoidSkeleton(vertices);
    case 'quadruped': return createQuadrupedSkeleton(vertices);
    case 'bird': return createBirdSkeleton(vertices);
    default: return createHumanoidSkeleton(vertices);
  }
}
