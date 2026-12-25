import { Vec3, Quat } from '../core/math.js';
const V = {
  add:(a,b)=>new Vec3(a.x+b.x,a.y+b.y,a.z+b.z), sub:(a,b)=>new Vec3(a.x-b.x,a.y-b.y,a.z-b.z),
  scale:(v,s)=>new Vec3(v.x*s,v.y*s,v.z*s), dot:(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,
  cross:(a,b)=>new Vec3(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x),
  len:(v)=>Math.sqrt(v.x*v.x+v.y*v.y+v.z*v.z), norm:(v)=>{ const l=Math.sqrt(v.x*v.x+v.y*v.y+v.z*v.z); return l>1e-8?new Vec3(v.x/l,v.y/l,v.z/l):new Vec3(); },
  mulQV:(q,v)=>{ const x=v.x,y=v.y,z=v.z,qx=q.x,qy=q.y,qz=q.z,qw=q.w; const ix=qw*x+qy*z-qz*y,iy=qw*y+qz*x-qx*z,iz=qw*z+qx*y-qy*x,iw=-qx*x-qy*y-qz*z; return new Vec3(ix*qw+iw*-qx+iy*-qz-iz*-qy,iy*qw+iw*-qy+iz*-qx-ix*-qz,iz*qw+iw*-qz+ix*-qy-iy*-qx); },
};
function _clamp(v,a,b){ return Math.max(a,Math.min(b,v)); }
export class WheelInfo {
  constructor(opts={}) {
    this.chassisConnectionPointLocal=opts.chassisConnectionPointLocal?opts.chassisConnectionPointLocal.clone():new Vec3();
    this.directionLocal=opts.directionLocal?opts.directionLocal.clone():new Vec3(0,-1,0);
    this.axleLocal=opts.axleLocal?opts.axleLocal.clone():new Vec3(1,0,0);
    this.suspensionRestLength=opts.suspensionRestLength!==undefined?opts.suspensionRestLength:0.5;
    this.suspensionStiffness=opts.suspensionStiffness!==undefined?opts.suspensionStiffness:30;
    this.suspensionDamping=opts.suspensionDamping!==undefined?opts.suspensionDamping:4;
    this.suspensionCompression=opts.suspensionCompression!==undefined?opts.suspensionCompression:4;
    this.frictionSlip=opts.frictionSlip!==undefined?opts.frictionSlip:10;
    this.rollInfluence=opts.rollInfluence!==undefined?opts.rollInfluence:0.1;
    this.radius=opts.radius!==undefined?opts.radius:0.4;
    this.steering=0; this.rotation=0; this.deltaRotation=0;
    this.engineForce=0; this.brake=0;
    this.raycastResult={ hasHit:false, hitPointWorld:new Vec3(), hitNormalWorld:new Vec3(0,1,0), suspensionLength:0, groundBody:null, hitFraction:1 };
    this.worldTransformPos=new Vec3(); this.worldTransformQuat=new Quat();
    this.suspensionForce=0; this.sideImpulse=0; this.forwardImpulse=0;
  }
}
export class Vehicle {
  constructor(chassisBody, world, opts={}) {
    this.chassisBody=chassisBody; this.world=world;
    this.wheels=[]; this.coordSystem={ indexRightAxis:opts.indexRightAxis||0, indexUpAxis:opts.indexUpAxis||1, indexForwardAxis:opts.indexForwardAxis||2 };
    this._steeringValue=0; this._engineForce=0; this._brakeValue=0;
  }
  addWheel(opts){ const w=new WheelInfo(opts); this.wheels.push(w); return w; }
  getNumWheels(){ return this.wheels.length; }
  getWheelInfo(i){ return this.wheels[i]; }
  setSteeringValue(v, wheelIndex){ if(this.wheels[wheelIndex]) this.wheels[wheelIndex].steering=v; }
  applyEngineForce(force, wheelIndex){ if(this.wheels[wheelIndex]) this.wheels[wheelIndex].engineForce=force; }
  setBrake(brake, wheelIndex){ if(this.wheels[wheelIndex]) this.wheels[wheelIndex].brake=brake; }
  updateWheelTransform(wheelIndex, interpolated){
    const w=this.wheels[wheelIndex]; const chassis=this.chassisBody;
    const connWorld=V.add(chassis.position, V.mulQV(chassis.rotation, w.chassisConnectionPointLocal));
    const dirWorld=V.mulQV(chassis.rotation, w.directionLocal);
    dirWorld.normalize();
    const axleWorld=V.mulQV(chassis.rotation, w.axleLocal); axleWorld.normalize();
    if(w.raycastResult.hasHit){
      const hitPoint=w.raycastResult.hitPointWorld;
      const suspensionOffset=V.scale(dirWorld, w.raycastResult.suspensionLength - w.suspensionRestLength);
      w.worldTransformPos.copy(V.add(hitPoint, V.scale(dirWorld, w.radius)));
    } else {
      w.worldTransformPos.copy(V.add(connWorld, V.scale(dirWorld, w.suspensionRestLength)));
    }
    const steerQuat=new Quat().setFromAxisAngle(V.mulQV(chassis.rotation,new Vec3(0,1,0)), w.steering);
    const rotQuat=new Quat().setFromAxisAngle(axleWorld, w.rotation);
    w.worldTransformQuat.copy(chassis.rotation).multiply(steerQuat).multiply(rotQuat);
  }
  rayCast(wheel){
    const chassis=this.chassisBody;
    const connWorld=V.add(chassis.position, V.mulQV(chassis.rotation, wheel.chassisConnectionPointLocal));
    const dirWorld=V.mulQV(chassis.rotation, wheel.directionLocal);
    dirWorld.normalize();
    const rayLen=wheel.suspensionRestLength+wheel.radius;
    const rayEnd=V.add(connWorld, V.scale(dirWorld, rayLen));
    let closestHit=null, closestFrac=1;
    for(const body of this.world.bodies){
      if(body===chassis||!body._enabled) continue;
      const hit=this.world.raycast(connWorld, dirWorld, rayLen);
      if(hit && hit.distance/rayLen < closestFrac){ closestHit=hit; closestFrac=hit.distance/rayLen; }
      if(closestHit) break;
    }
    if(closestHit){
      wheel.raycastResult.hasHit=true;
      wheel.raycastResult.hitPointWorld.copy(closestHit.point);
      wheel.raycastResult.hitNormalWorld.copy(closestHit.normal);
      wheel.raycastResult.hitFraction=closestFrac;
      wheel.raycastResult.suspensionLength=closestHit.distance;
      wheel.raycastResult.groundBody=closestHit.body;
    } else {
      wheel.raycastResult.hasHit=false;
      wheel.raycastResult.suspensionLength=wheel.suspensionRestLength;
      wheel.raycastResult.hitFraction=1;
    }
  }
  updateSuspension(dt){
    for(const wheel of this.wheels){
      this.rayCast(wheel);
      if(wheel.raycastResult.hasHit){
        const suspensionLength=wheel.raycastResult.suspensionLength;
        const displacement=wheel.suspensionRestLength - suspensionLength;
        const chassisVelAtPoint=wheel.raycastResult.groundBody?new Vec3():this.chassisBody.linearVelocity.clone();
        const projVel=V.dot(this.chassisBody.linearVelocity, V.mulQV(this.chassisBody.rotation, wheel.directionLocal));
        const damping=projVel<0?wheel.suspensionDamping:wheel.suspensionCompression;
        let force=wheel.suspensionStiffness*displacement - damping*projVel;
        force=_clamp(force, -5000, 5000);
        wheel.suspensionForce=force;
        const impulse=V.scale(wheel.raycastResult.hitNormalWorld, force*dt);
        if(!this.chassisBody.isStatic){
          this.chassisBody.linearVelocity.add(V.scale(impulse, this.chassisBody.inverseMass));
        }
      } else {
        wheel.suspensionForce=0;
      }
    }
  }
  updateFriction(dt){
    for(const wheel of this.wheels){
      if(!wheel.raycastResult.hasHit) continue;
      const chassis=this.chassisBody;
      const axleWorld=V.mulQV(chassis.rotation, wheel.axleLocal);
      const fwd=V.cross(wheel.raycastResult.hitNormalWorld, axleWorld); fwd.normalize();
      if(V.len(fwd)<0.5) continue;
      const sideDir=V.cross(fwd, wheel.raycastResult.hitNormalWorld); sideDir.normalize();
      const velAtWheel=chassis.linearVelocity.clone();
      const sideVel=V.dot(velAtWheel, sideDir);
      const sideImpulse=-sideVel*0.5*wheel.frictionSlip;
      const sideImpulseVec=V.scale(sideDir, sideImpulse*dt);
      if(!chassis.isStatic) chassis.linearVelocity.add(V.scale(sideImpulseVec, chassis.inverseMass));
      const fwdVel=V.dot(velAtWheel, fwd);
      const engineImpulse=wheel.engineForce*dt*0.01 - wheel.brake*Math.sign(fwdVel)*dt*0.01;
      const fwdImpulseVec=V.scale(fwd, engineImpulse);
      if(!chassis.isStatic) chassis.linearVelocity.add(V.scale(fwdImpulseVec, chassis.inverseMass));
      wheel.rotation += (fwdVel/wheel.radius)*dt;
    }
  }
  update(dt){
    this.updateSuspension(dt);
    this.updateFriction(dt);
    for(let i=0;i<this.wheels.length;i++) this.updateWheelTransform(i,false);
  }
  reset(){
    for(const w of this.wheels){ w.steering=0; w.engineForce=0; w.brake=0; w.rotation=0; }
  }
}
