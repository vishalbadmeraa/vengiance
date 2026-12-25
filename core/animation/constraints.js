import { Mat4 } from '../math.js';
const Q = {
  mul:(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]+a[1]*b[3]+a[2]*b[0]-a[0]*b[2],a[3]*b[2]+a[2]*b[3]+a[0]*b[1]-a[1]*b[0],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]],
  nrm:q=>{ const l=Math.sqrt(q[0]*q[0]+q[1]*q[1]+q[2]*q[2]+q[3]*q[3])||1; return [q[0]/l,q[1]/l,q[2]/l,q[3]/l]; },
  inv:q=>[-q[0],-q[1],-q[2],q[3]],
};
function _clamp(v,a,b){ return Math.max(a,Math.min(b,v)); }
export class CopyTransformConstraint {
  constructor(targetBoneId, opts={}) {
    this.targetBoneId=targetBoneId; this.influence=opts.influence!==undefined?opts.influence:1;
    this.mixMode=opts.mixMode||'replace'; this.copyLocation=opts.copyLocation!==false;
    this.copyRotation=opts.copyRotation!==false; this.copyScale=opts.copyScale!==false;
  }
  evaluate(skeleton, boneId){
    const target=skeleton.bones[this.targetBoneId]; const bone=skeleton.bones[boneId];
    if(!target||!bone) return;
    const src=Mat4.decompose(target.localTransform), dst=Mat4.decompose(bone.localTransform);
    const t=this.influence;
    if(this.copyLocation){ dst.t=[dst.t[0]+(src.t[0]-dst.t[0])*t, dst.t[1]+(src.t[1]-dst.t[1])*t, dst.t[2]+(src.t[2]-dst.t[2])*t]; }
    if(this.copyRotation){
      let r0=dst.r, r1=src.r; let dot=r0[0]*r1[0]+r0[1]*r1[1]+r0[2]*r1[2]+r0[3]*r1[3];
      if(dot<0){ r1=[-r1[0],-r1[1],-r1[2],-r1[3]]; dot=-dot; }
      if(dot>0.9995){ dst.r=[r0[0]+t*(r1[0]-r0[0]),r0[1]+t*(r1[1]-r0[1]),r0[2]+t*(r1[2]-r0[2]),r0[3]+t*(r1[3]-r0[3])]; }
      else { const th=Math.acos(dot), st=Math.sin(th), sa=Math.sin((1-t)*th)/st, sb=Math.sin(t*th)/st; dst.r=[sa*r0[0]+sb*r1[0],sa*r0[1]+sb*r1[1],sa*r0[2]+sb*r1[2],sa*r0[3]+sb*r1[3]]; }
      dst.r=Q.nrm(dst.r);
    }
    if(this.copyScale){ dst.s=[dst.s[0]+(src.s[0]-dst.s[0])*t, dst.s[1]+(src.s[1]-dst.s[1])*t, dst.s[2]+(src.s[2]-dst.s[2])*t]; }
    bone.localTransform=Mat4.fromTRS(dst.t,dst.r,dst.s);
  }
}
export class LimitDistanceConstraint {
  constructor(targetBoneId, opts={}) {
    this.targetBoneId=targetBoneId;
    this.distance=opts.distance!==undefined?opts.distance:1;
    this.mode=opts.mode||'limitdist_inside';
    this.influence=opts.influence!==undefined?opts.influence:1;
  }
  evaluate(skeleton, boneId){
    const bone=skeleton.bones[boneId], target=skeleton.bones[this.targetBoneId];
    if(!bone||!target) return;
    const a=Mat4.decompose(bone.localTransform).t, b=Mat4.decompose(target.localTransform).t;
    const dx=a[0]-b[0], dy=a[1]-b[1], dz=a[2]-b[2]; const d=Math.sqrt(dx*dx+dy*dy+dz*dz);
    if(d<1e-6) return;
    let clamped=false, newT=a.slice();
    if(this.mode==='limitdist_inside' && d>this.distance){ const s=this.distance/d; newT=[b[0]+dx*s, b[1]+dy*s, b[2]+dz*s]; clamped=true; }
    else if(this.mode==='limitdist_outside' && d<this.distance){ const s=this.distance/d; newT=[b[0]+dx*s, b[1]+dy*s, b[2]+dz*s]; clamped=true; }
    else if(this.mode==='limitdist_onsurface'){ const s=this.distance/d; newT=[b[0]+dx*s, b[1]+dy*s, b[2]+dz*s]; clamped=true; }
    if(clamped){
      const t=this.influence; const cur=a; const nt=[cur[0]+(newT[0]-cur[0])*t, cur[1]+(newT[1]-cur[1])*t, cur[2]+(newT[2]-cur[2])*t];
      const d2=Mat4.decompose(bone.localTransform); bone.localTransform=Mat4.fromTRS(nt,d2.r,d2.s);
    }
  }
}
export class TrackToConstraint {
  constructor(targetBoneId, opts={}) {
    this.targetBoneId=targetBoneId; this.influence=opts.influence!==undefined?opts.influence:1;
    this.trackAxis=opts.trackAxis||'z'; this.upAxis=opts.upAxis||'y';
  }
  evaluate(skeleton, boneId){
    const bone=skeleton.bones[boneId], target=skeleton.bones[this.targetBoneId];
    if(!bone||!target) return;
    const bt=Mat4.decompose(bone.localTransform).t, tt=Mat4.decompose(target.localTransform).t;
    const dir=[tt[0]-bt[0],tt[1]-bt[1],tt[2]-bt[2]]; const len=Math.sqrt(dir[0]*dir[0]+dir[1]*dir[1]+dir[2]*dir[2]);
    if(len<1e-6) return;
    const ndir=[dir[0]/len,dir[1]/len,dir[2]/len];
    const up=[0,1,0]; let right=[ndir[1]*up[2]-ndir[2]*up[1], ndir[2]*up[0]-ndir[0]*up[2], ndir[0]*up[1]-ndir[1]*up[0]];
    let rl=Math.sqrt(right[0]*right[0]+right[1]*right[1]+right[2]*right[2]); if(rl<1e-6) right=[1,0,0]; else right=[right[0]/rl,right[1]/rl,right[2]/rl];
    const newUp=[right[1]*ndir[2]-right[2]*ndir[1], right[2]*ndir[0]-right[0]*ndir[2], right[0]*ndir[1]-right[1]*ndir[0]];
    const m00=right[0],m01=newUp[0],m02=ndir[0], m10=right[1],m11=newUp[1],m12=ndir[1], m20=right[2],m21=newUp[2],m22=ndir[2];
    const trace=m00+m11+m22; let q;
    if(trace>0){ const s=0.5/Math.sqrt(trace+1); q=[(m21-m12)*s,(m02-m20)*s,(m10-m01)*s,0.25/s]; }
    else if(m00>m11&&m00>m22){ const s=2*Math.sqrt(1+m00-m11-m22); q=[0.25*s,(m01+m10)/s,(m02+m20)/s,(m21-m12)/s]; }
    else if(m11>m22){ const s=2*Math.sqrt(1+m11-m00-m22); q=[(m01+m10)/s,0.25*s,(m12+m21)/s,(m02-m20)/s]; }
    else { const s=2*Math.sqrt(1+m22-m00-m11); q=[(m02+m20)/s,(m12+m21)/s,0.25*s,(m10-m01)/s]; }
    q=Q.nrm(q);
    const curR=Mat4.decompose(bone.localTransform).r;
    let dot=curR[0]*q[0]+curR[1]*q[1]+curR[2]*q[2]+curR[3]*q[3]; if(dot<0) q=[-q[0],-q[1],-q[2],-q[3]];
    const t=this.influence; let outR;
    if(t>=0.999) outR=q;
    else {
      let cq=curR, tq=q; let d=cq[0]*tq[0]+cq[1]*tq[1]+cq[2]*tq[2]+cq[3]*tq[3];
      if(Math.abs(d)>0.9995) outR=[cq[0]+t*(tq[0]-cq[0]),cq[1]+t*(tq[1]-cq[1]),cq[2]+t*(tq[2]-cq[2]),cq[3]+t*(tq[3]-cq[3])];
      else { const th=Math.acos(_clamp(d,-1,1)), st=Math.sin(th), sa=Math.sin((1-t)*th)/st, sb=Math.sin(t*th)/st; outR=[sa*cq[0]+sb*tq[0],sa*cq[1]+sb*tq[1],sa*cq[2]+sb*tq[2],sa*cq[3]+sb*tq[3]]; }
      outR=Q.nrm(outR);
    }
    const dcur=Mat4.decompose(bone.localTransform); bone.localTransform=Mat4.fromTRS(dcur.t,outR,dcur.s);
  }
}
export class ChildOfConstraint {
  constructor(targetBoneId, opts={}) {
    this.targetBoneId=targetBoneId; this.influence=opts.influence!==undefined?opts.influence:1;
    this._invTargetBind=null;
  }
  evaluate(skeleton, boneId){
    const bone=skeleton.bones[boneId], target=skeleton.bones[this.targetBoneId];
    if(!bone||!target) return;
    const tGlobal=skeleton.getGlobalTransform(this.targetBoneId);
    const bGlobal=skeleton.getGlobalTransform(boneId);
    const mixT=this.influence;
    const src=Mat4.decompose(bGlobal), dst=Mat4.decompose(tGlobal);
    const nt=[src.t[0]+(dst.t[0]-src.t[0])*mixT, src.t[1]+(dst.t[1]-src.t[1])*mixT, src.t[2]+(dst.t[2]-src.t[2])*mixT];
    let nr=src.r; if(mixT>0){
      let r0=src.r,r1=dst.r; let dot=r0[0]*r1[0]+r0[1]*r1[1]+r0[2]*r1[2]+r0[3]*r1[3]; if(dot<0){ r1=[-r1[0],-r1[1],-r1[2],-r1[3]]; }
      if(mixT>=0.999) nr=r1; else { const th=Math.acos(_clamp(dot,-1,1)), st=Math.sin(th); if(st<1e-6) nr=[r0[0]+mixT*(r1[0]-r0[0]),r0[1]+mixT*(r1[1]-r0[1]),r0[2]+mixT*(r1[2]-r0[2]),r0[3]+mixT*(r1[3]-r0[3])]; else { const sa=Math.sin((1-mixT)*th)/st, sb=Math.sin(mixT*th)/st; nr=[sa*r0[0]+sb*r1[0],sa*r0[1]+sb*r1[1],sa*r0[2]+sb*r1[2],sa*r0[3]+sb*r1[3]]; } nr=Q.nrm(nr); }
    }
    if(bone.parent>=0){
      const parentGlobal=skeleton.getGlobalTransform(bone.parent);
      const parentInv=Mat4.invert(parentGlobal);
      const combined=Mat4.fromTRS(nt,nr,src.s);
      bone.localTransform=Mat4.mul(parentInv, combined);
    } else {
      bone.localTransform=Mat4.fromTRS(nt,nr,src.s);
    }
  }
}
export class ConstraintStack {
  constructor(){ this.entries=[]; }
  add(boneId, constraint){ this.entries.push({ boneId, constraint }); return this; }
  remove(boneId, constraint){ this.entries=this.entries.filter(e=>!(e.boneId===boneId&&e.constraint===constraint)); return this; }
  evaluate(skeleton){
    for(const {boneId,constraint} of this.entries) constraint.evaluate(skeleton, boneId);
    skeleton.markDirty();
  }
  evaluateBeforeIK(skeleton){ this.evaluate(skeleton); }
}
