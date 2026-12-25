import { Vec3, Quat } from '../core/math.js';
const V = {
  add:(a,b)=>new Vec3(a.x+b.x,a.y+b.y,a.z+b.z), sub:(a,b)=>new Vec3(a.x-b.x,a.y-b.y,a.z-b.z),
  scale:(v,s)=>new Vec3(v.x*s,v.y*s,v.z*s), dot:(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,
  cross:(a,b)=>new Vec3(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x),
  len:(v)=>Math.sqrt(v.x*v.x+v.y*v.y+v.z*v.z), lenSq:(v)=>v.x*v.x+v.y*v.y+v.z*v.z,
  norm:(v)=>{ const l=Math.sqrt(v.x*v.x+v.y*v.y+v.z*v.z); return l>1e-8?new Vec3(v.x/l,v.y/l,v.z/l):new Vec3(0,1,0); },
  mulQV:(q,v)=>{ const x=v.x,y=v.y,z=v.z,qx=q.x,qy=q.y,qz=q.z,qw=q.w; const ix=qw*x+qy*z-qz*y,iy=qw*y+qz*x-qx*z,iz=qw*z+qx*y-qy*x,iw=-qx*x-qy*y-qz*z; return new Vec3(ix*qw+iw*-qx+iy*-qz-iz*-qy,iy*qw+iw*-qy+iz*-qx-ix*-qz,iz*qw+iw*-qz+ix*-qy-iy*-qx); },
};
function _clamp(v,a,b){ return Math.max(a,Math.min(b,v)); }
export class CharacterController {
  constructor(world, opts={}) {
    this.world=world;
    this.position=opts.position?opts.position.clone():new Vec3(0,1,0);
    this.velocity=new Vec3();
    this.radius=opts.radius!==undefined?opts.radius:0.35;
    this.height=opts.height!==undefined?opts.height:1.75;
    this.stepHeight=opts.stepHeight!==undefined?opts.stepHeight:0.35;
    this.slopeLimit=opts.slopeLimit!==undefined?opts.slopeLimit:45*Math.PI/180;
    this.gravity=opts.gravity?opts.gravity.clone():new Vec3(0,-9.81,0);
    this.jumpSpeed=opts.jumpSpeed!==undefined?opts.jumpSpeed:5;
    this.moveSpeed=opts.moveSpeed!==undefined?opts.moveSpeed:4;
    this.grounded=false; this.groundNormal=new Vec3(0,1,0); this.groundBody=null;
    this.collisionFlags=0; this._skinWidth=0.02;
  }
  isGrounded(){ return this.grounded; }
  canJump(){ return this.grounded; }
  jump(){
    if(!this.grounded) return false;
    this.velocity.y=this.jumpSpeed; this.grounded=false; return true;
  }
  setWalkDirection(dir){ this._walkDir=dir.clone(); }
  warp(pos){ this.position.copy(pos); this.velocity.set(0,0,0); }
  _capsuleSweep(from, to, radius, height){
    const dir=V.sub(to,from); const dist=V.len(dir);
    if(dist<1e-8) return { fraction:1, hitPoint:to.clone(), hitNormal:new Vec3(0,1,0), hitBody:null };
    const ndir=V.scale(dir,1/dist);
    let closest={ fraction:1, hitPoint:to.clone(), hitNormal:new Vec3(0,1,0), hitBody:null };
    const steps=3;
    const samplePoints=[from.clone(), V.add(from,V.scale(ndir,dist*0.5)), to.clone()];
    for(const sample of samplePoints){
      for(const body of this.world.bodies){
        if(!body._enabled) continue;
        const col=body.collider;
        let hit=null;
        if(col.type==='sphere'){
          const m=V.sub(sample, body.position); const rSum=radius+col.radius;
          const d2=V.lenSq(m); if(d2<rSum*rSum){ const d=Math.sqrt(d2)||1e-6; hit={ fraction:Math.max(0,(d-rSum)/dist), normal:V.scale(m,1/d), body }; }
        } else if(col.type==='box'){
          const half=col.halfExtents; const invRot=body.rotation.clone().invert();
          const localPos=V.mulQV(invRot, V.sub(sample, body.position));
          const closestPt=new Vec3(_clamp(localPos.x,-half.x,half.x),_clamp(localPos.y,-half.y,half.y),_clamp(localPos.z,-half.z,half.z));
          const diff=V.sub(localPos,closestPt); const d=V.len(diff);
          if(d<radius){ const frac=Math.max(0,(dist-d)/dist); const localN=d>1e-6?V.scale(diff,1/d):new Vec3(0,1,0); const worldN=V.mulQV(body.rotation,localN); hit={ fraction:0, normal:worldN, body }; }
        } else if(col.type==='plane'){
          const n=V.mulQV(body.rotation,new Vec3(0,1,0)); n.normalize();
          const denom=V.dot(ndir,n); if(Math.abs(denom)>1e-8){ const t=(V.dot(body.position,n)-V.dot(from,n))/V.dot(dir,n); if(t>=0&&t<closest.fraction) hit={ fraction:t, normal:n, body }; }
        }
        if(hit && hit.fraction < closest.fraction){ closest.fraction=hit.fraction; closest.hitNormal.copy(hit.normal); closest.hitBody=hit.body; closest.hitPoint.copy(V.add(from,V.scale(dir,hit.fraction))); }
      }
    }
    return closest;
  }
  _checkGround(){
    const foot=V.add(this.position,new Vec3(0,-this.height*0.5,0));
    const rayDir=new Vec3(0,-1,0); const rayLen=this.stepHeight+0.3;
    let best=null, bestDist=rayLen;
    for(const body of this.world.bodies){
      if(!body._enabled) continue;
      const hit=this.world.raycast(foot, rayDir, rayLen);
      if(hit && hit.distance<bestDist){
        const slopeAngle=Math.acos(_clamp(V.dot(hit.normal,new Vec3(0,1,0)),-1,1));
        if(slopeAngle<=this.slopeLimit){ best=hit; bestDist=hit.distance; }
      }
      if(best) break;
    }
    if(best){ this.grounded=true; this.groundNormal.copy(best.normal); this.groundBody=best.body; return best.distance; }
    this.grounded=false; return rayLen;
  }
  _slideVelocity(vel, normal){
    const d=V.dot(vel,normal); if(d<0) return V.sub(vel,V.scale(normal,d)); return vel.clone();
  }
  move(dt, inputDir){
    const moveDir=inputDir||this._walkDir||new Vec3();
    const desiredVel=new Vec3(moveDir.x*this.moveSpeed, this.velocity.y, moveDir.z*this.moveSpeed);
    if(moveDir.x!==0||moveDir.z!==0) desiredVel.y=this.velocity.y;
    this.velocity.x=desiredVel.x; this.velocity.z=desiredVel.z;
    this.velocity.add(V.scale(this.gravity,dt));
    const displacement=V.scale(this.velocity,dt);
    let remaining=displacement.clone(); let iterations=3;
    let currentPos=this.position.clone();
    while(iterations-- >0 && V.lenSq(remaining)>1e-10){
      const target=V.add(currentPos,remaining);
      const sweep=this._capsuleSweep(currentPos,target,this.radius,this.height);
      if(sweep.fraction>=0.999){ currentPos.copy(target); break; }
      const moveFrac=Math.max(0,sweep.fraction-this._skinWidth/V.len(remaining));
      currentPos.add(V.scale(remaining,moveFrac));
      const moveDir2=V.sub(target,currentPos);
      const slide=this._slideVelocity(moveDir2,sweep.hitNormal);
      if(V.len(slide)<1e-6) break;
      const stepUpHeight=this.stepHeight;
      const stepUpPos=V.add(currentPos,new Vec3(0,stepUpHeight,0));
      const stepSweep=this._capsuleSweep(currentPos,stepUpPos,this.radius,this.height);
      if(stepSweep.fraction>0.5){
        currentPos.y+=stepUpHeight*stepSweep.fraction;
        const fwd=V.add(currentPos,slide);
        const fwdSweep=this._capsuleSweep(currentPos,fwd,this.radius,this.height);
        if(fwdSweep.fraction>0.01) currentPos.add(V.scale(slide,fwdSweep.fraction));
      } else {
        remaining.copy(slide);
        continue;
      }
      break;
    }
    this.position.copy(currentPos);
    this._checkGround();
    if(this.grounded && this.velocity.y<0) this.velocity.y=Math.max(0,this.velocity.y);
    if(this.grounded){
      const slopeAngle=Math.acos(_clamp(this.groundNormal.y,-1,1));
      if(slopeAngle>this.slopeLimit){ const slideDown=V.scale(this.groundNormal,-0.5); slideDown.y=0; this.position.add(V.scale(slideDown,dt)); }
    }
    this._walkDir=new Vec3();
  }
  update(dt, inputDir){ this.move(dt, inputDir); }
}
