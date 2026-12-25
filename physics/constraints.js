import { Vec3, Quat, Mat4 } from '../core/math.js';
const V = {
  add: (a, b) => new Vec3(a.x + b.x, a.y + b.y, a.z + b.z),
  sub: (a, b) => new Vec3(a.x - b.x, a.y - b.y, a.z - b.z),
  scale: (v, s) => new Vec3(v.x * s, v.y * s, v.z * s),
  dot: (a, b) => a.x * b.x + a.y * b.y + a.z * b.z,
  cross: (a, b) => new Vec3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x),
  len: (v) => Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z),
  lenSq: (v) => v.x * v.x + v.y * v.y + v.z * v.z,
  norm: (v) => { const l = Math.sqrt(v.x*v.x+v.y*v.y+v.z*v.z); return l>1e-8?new Vec3(v.x/l,v.y/l,v.z/l):new Vec3(); },
  lerp: (a,b,t) => new Vec3(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t),
  mulQV: (q,v) => { const x=v.x,y=v.y,z=v.z,qx=q.x,qy=q.y,qz=q.z,qw=q.w; const ix=qw*x+qy*z-qz*y,iy=qw*y+qz*x-qx*z,iz=qw*z+qx*y-qy*x,iw=-qx*x-qy*y-qz*z; return new Vec3(ix*qw+iw*-qx+iy*-qz-iz*-qy,iy*qw+iw*-qy+iz*-qx-ix*-qz,iz*qw+iw*-qz+ix*-qy-iy*-qx); },
};
function _clamp(v,a,b){ return Math.max(a,Math.min(b,v)); }
class ConstraintBase {
  constructor(bodyA, bodyB, opts={}) {
    this.bodyA = bodyA; this.bodyB = bodyB;
    this.breakingImpulse = opts.breakingImpulse || Infinity;
    this.enabled = true; this._broken = false;
    this._accumImpulse = new Vec3(); this._accumAngular = new Vec3();
  }
  _applyImpulse(impulse, rA, rB) {
    const a=this.bodyA,b=this.bodyB;
    if (!a.isStatic) { a.linearVelocity.add(V.scale(impulse, a.inverseMass)); a.angularVelocity.add(a._worldInvInertia(V.cross(rA, impulse))); }
    if (!b.isStatic) { b.linearVelocity.sub(V.scale(impulse, b.inverseMass)); b.angularVelocity.sub(b._worldInvInertia(V.cross(rB, impulse))); }
  }
  warmStart() {
    if (!this.enabled||this._broken) return;
    const l=V.len(this._accumImpulse); if(l>1e-6) { const imp=V.scale(this._accumImpulse,0.85); this._applyImpulse(imp,new Vec3(),new Vec3()); }
  }
  checkBreak(){ if(V.len(this._accumImpulse)>this.breakingImpulse) this._broken=true; }
}
export class HingeConstraint extends ConstraintBase {
  constructor(bodyA, bodyB, opts={}) {
    super(bodyA, bodyB, opts);
    this.pivotA = opts.pivotA?opts.pivotA.clone():new Vec3();
    this.pivotB = opts.pivotB?opts.pivotB.clone():new Vec3();
    this.axisA = opts.axisA?opts.axisA.clone():new Vec3(0,1,0);
    this.axisB = opts.axisB?opts.axisB.clone():new Vec3(0,1,0);
    this.limits = opts.limits?{min:opts.limits.min,max:opts.limits.max}:{min:-Math.PI,max:Math.PI};
    this.motorEnabled=false; this.motorTargetVelocity=0; this.maxMotorImpulse=10;
    this._accumLimitImpulse=0; this._accumMotorImpulse=0;
  }
  enableMotor(targetVelocity, maxImpulse=10){ this.motorEnabled=true; this.motorTargetVelocity=targetVelocity; this.maxMotorImpulse=maxImpulse; }
  disableMotor(){ this.motorEnabled=false; this._accumMotorImpulse=0; }
  setLimits(min,max){ this.limits={min,max}; }
  solve(dt){
    if(!this.enabled||this._broken) return;
    const a=this.bodyA,b=this.bodyB;
    const wA=V.add(a.position,V.mulQV(a.rotation,this.pivotA)), wB=V.add(b.position,V.mulQV(b.rotation,this.pivotB));
    const err=V.sub(wB,wA); const errLen=V.len(err);
    if(errLen>1e-6){ const n=V.scale(err,1/errLen); const bias=0.2*errLen/Math.max(dt,1e-6); const effMass=1/(a.inverseMass+b.inverseMass+1e-6); let imp=effMass*(bias); const impVec=V.scale(n,imp); this._applyImpulse(impVec,V.sub(wA,a.position),V.sub(wB,b.position)); }
    const worldAxisA=V.mulQV(a.rotation,this.axisA), worldAxisB=V.mulQV(b.rotation,this.axisB);
    const hingeDot=V.dot(worldAxisA,worldAxisB); const angle=Math.acos(_clamp(hingeDot,-1,1));
    const angleAxis=V.cross(worldAxisA,worldAxisB); const alen=V.len(angleAxis);
    if(alen>1e-6){ const n=V.scale(angleAxis,1/alen); const bias=0.3*angle/Math.max(dt,1e-6); const effMass=0.5; const imp=V.scale(n,bias*effMass*dt); if(!a.isStatic) a.angularVelocity.add(V.scale(imp,0.5)); if(!b.isStatic) b.angularVelocity.sub(V.scale(imp,0.5)); }
    const relAngVel=V.sub(a.angularVelocity,b.angularVelocity); const angAlongAxis=V.dot(relAngVel,worldAxisA);
    let currentAngle=Math.atan2(V.len(V.cross(worldAxisA,worldAxisB)),V.dot(worldAxisA,worldAxisB));
    if(currentAngle<this.limits.min){ const corr=this.limits.min-currentAngle; const imp=corr*8*dt; const impVec=V.scale(worldAxisA,imp); if(!a.isStatic) a.angularVelocity.add(impVec); if(!b.isStatic) b.angularVelocity.sub(impVec); }
    else if(currentAngle>this.limits.max){ const corr=this.limits.max-currentAngle; const imp=corr*8*dt; const impVec=V.scale(worldAxisA,imp); if(!a.isStatic) a.angularVelocity.add(impVec); if(!b.isStatic) b.angularVelocity.sub(impVec); }
    if(this.motorEnabled){ const relVelMotor=angAlongAxis; const err=this.motorTargetVelocity-relVelMotor; let imp=err*4*dt; const old=this._accumMotorImpulse; this._accumMotorImpulse=_clamp(this._accumMotorImpulse+imp,-this.maxMotorImpulse,this.maxMotorImpulse); imp=this._accumMotorImpulse-old; const impVec=V.scale(worldAxisA,imp); if(!a.isStatic) a.angularVelocity.add(V.scale(impVec,a.inverseMass>0?1:0)); if(!b.isStatic) b.angularVelocity.sub(V.scale(impVec,b.inverseMass>0?1:0)); }
    this._accumImpulse.add(V.scale(err,0.01)); this.checkBreak();
  }
}
export class SliderConstraint extends ConstraintBase {
  constructor(bodyA, bodyB, opts={}) {
    super(bodyA, bodyB, opts);
    this.pivotA=opts.pivotA?opts.pivotA.clone():new Vec3();
    this.pivotB=opts.pivotB?opts.pivotB.clone():new Vec3();
    this.axis=opts.axis?opts.axis.clone():new Vec3(1,0,0);
    this.limits=opts.limits?{min:opts.limits.min,max:opts.limits.max}:{min:-1,max:1};
    this.motorEnabled=false; this.motorTargetVelocity=0; this.maxMotorForce=100;
    this._accumLimitImpulse=0; this._accumMotorImpulse=0;
  }
  enableMotor(tv,maxF=100){ this.motorEnabled=true; this.motorTargetVelocity=tv; this.maxMotorForce=maxF; }
  disableMotor(){ this.motorEnabled=false; }
  solve(dt){
    if(!this.enabled||this._broken) return;
    const a=this.bodyA,b=this.bodyB;
    const wA=V.add(a.position,V.mulQV(a.rotation,this.pivotA)), wB=V.add(b.position,V.mulQV(b.rotation,this.pivotB));
    const err=V.sub(wB,wA);
    const worldAxis=V.mulQV(a.rotation,this.axis); worldAxis.normalize();
    const proj=V.dot(err,worldAxis);
    const clamped=_clamp(proj,this.limits.min,this.limits.max);
    const limitErr=proj-clamped;
    if(Math.abs(limitErr)>1e-6){ const effMass=1/(a.inverseMass+b.inverseMass+1e-6); const imp=limitErr*4*effMass; const impVec=V.scale(worldAxis,imp); this._applyImpulse(impVec,V.sub(wA,a.position),V.sub(wB,b.position)); }
    const lateral=V.sub(err,V.scale(worldAxis,proj)); const latLen=V.len(lateral);
    if(latLen>1e-6){ const n=V.scale(lateral,1/latLen); const effMass=1/(a.inverseMass+b.inverseMass+1e-6); const imp=latLen*6*effMass; this._applyImpulse(V.scale(n,imp),new Vec3(),new Vec3()); }
    if(this.motorEnabled){ const velA=V.dot(a.linearVelocity,worldAxis), velB=V.dot(b.linearVelocity,worldAxis); const relVel=velB-velA; const err=this.motorTargetVelocity-relVel; let imp=err*this.maxMotorForce*dt*0.01; imp=_clamp(imp,-this.maxMotorForce*dt,this.maxMotorForce*dt); const impVec=V.scale(worldAxis,imp); this._applyImpulse(impVec,new Vec3(),new Vec3()); }
  }
}
export class SpringConstraint extends ConstraintBase {
  constructor(bodyA, bodyB, opts={}) {
    super(bodyA,bodyB,opts);
    this.pivotA=opts.pivotA?opts.pivotA.clone():new Vec3();
    this.pivotB=opts.pivotB?opts.pivotB.clone():new Vec3();
    this.restLength=opts.restLength!==undefined?opts.restLength:1;
    this.stiffness=opts.stiffness!==undefined?opts.stiffness:50;
    this.damping=opts.damping!==undefined?opts.damping:4;
  }
  solve(dt){
    if(!this.enabled||this._broken) return;
    const a=this.bodyA,b=this.bodyB;
    const wA=V.add(a.position,V.mulQV(a.rotation,this.pivotA)), wB=V.add(b.position,V.mulQV(b.rotation,this.pivotB));
    const delta=V.sub(wB,wA); const dist=V.len(delta); if(dist<1e-6) return;
    const n=V.scale(delta,1/dist);
    const springForce=(dist-this.restLength)*this.stiffness;
    const relVel=V.sub(b.linearVelocity,a.linearVelocity); const relVelN=V.dot(relVel,n);
    const dampingForce=relVelN*this.damping;
    const totalForce=springForce+dampingForce;
    const impulse=V.scale(n,totalForce*dt);
    if(!a.isStatic) a.linearVelocity.add(V.scale(impulse,a.inverseMass));
    if(!b.isStatic) b.linearVelocity.sub(V.scale(impulse,b.inverseMass));
    this._accumImpulse.add(impulse);
  }
}
export class RopeConstraint extends ConstraintBase {
  constructor(bodyA, bodyB, opts={}) {
    super(bodyA,bodyB,opts);
    this.pivotA=opts.pivotA?opts.pivotA.clone():new Vec3();
    this.pivotB=opts.pivotB?opts.pivotB.clone():new Vec3();
    this.maxLength=opts.maxLength!==undefined?opts.maxLength:2;
    this._accumImpulseLen=0;
  }
  solve(dt){
    if(!this.enabled||this._broken) return;
    const a=this.bodyA,b=this.bodyB;
    const wA=V.add(a.position,V.mulQV(a.rotation,this.pivotA)), wB=V.add(b.position,V.mulQV(b.rotation,this.pivotB));
    const delta=V.sub(wB,wA); const dist=V.len(delta); if(dist<=this.maxLength) return;
    const n=V.scale(delta,1/dist); const penetration=dist-this.maxLength;
    const effMass=1/(a.inverseMass+b.inverseMass+1e-6);
    const bias=0.4*penetration/Math.max(dt,1e-6);
    const relVel=V.dot(V.sub(b.linearVelocity,a.linearVelocity),n);
    let imp=effMass*(-relVel+bias)*dt;
    const old=this._accumImpulseLen; this._accumImpulseLen=Math.max(0,this._accumImpulseLen+imp); imp=this._accumImpulseLen-old;
    const impVec=V.scale(n,imp);
    if(!a.isStatic) a.linearVelocity.sub(V.scale(impVec,a.inverseMass));
    if(!b.isStatic) b.linearVelocity.add(V.scale(impVec,b.inverseMass));
    this._accumImpulse.add(impVec);
  }
}
export class PointToPointConstraint extends ConstraintBase {
  constructor(bodyA, bodyB, opts={}) {
    super(bodyA,bodyB,opts);
    this.pivotA=opts.pivotA?opts.pivotA.clone():new Vec3();
    this.pivotB=opts.pivotB?opts.pivotB.clone():new Vec3();
    this.erp=opts.erp!==undefined?opts.erp:0.2;
  }
  solve(dt){
    if(!this.enabled||this._broken) return;
    const a=this.bodyA,b=this.bodyB;
    const wA=V.add(a.position,V.mulQV(a.rotation,this.pivotA)), wB=V.add(b.position,V.mulQV(b.rotation,this.pivotB));
    const err=V.sub(wB,wA); const dist=V.len(err); if(dist<1e-6) return;
    const n=V.scale(err,1/dist);
    const rA=V.sub(wA,a.position), rB=V.sub(wB,b.position);
    const raN=V.cross(rA,n), rbN=V.cross(rB,n);
    let invEff=a.inverseMass+b.inverseMass;
    invEff+=V.dot(raN,a._worldInvInertia(raN))+V.dot(rbN,b._worldInvInertia(rbN));
    if(invEff<1e-10) return; const effMass=1/invEff;
    const bias=this.erp*dist/Math.max(dt,1e-6);
    const relVel=V.dot(V.sub(V.add(a.linearVelocity,V.cross(a.angularVelocity,rA)),V.add(b.linearVelocity,V.cross(b.angularVelocity,rB))),n);
    let imp=effMass*(-relVel-bias)*dt;
    const warm=V.scale(n,imp*0.9);
    this._accumImpulse.add(warm);
    this._applyImpulse(V.scale(n,imp),rA,rB);
  }
}
export function solveConstraints(constraints, dt, iterations=4){
  for(const c of constraints) c.warmStart();
  for(let i=0;i<iterations;i++) for(const c of constraints) c.solve(dt);
}
