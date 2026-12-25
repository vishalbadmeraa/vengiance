import { Vec3, Quat } from '../core/math.js';
const V = {
  add:(a,b)=>new Vec3(a.x+b.x,a.y+b.y,a.z+b.z), sub:(a,b)=>new Vec3(a.x-b.x,a.y-b.y,a.z-b.z),
  scale:(v,s)=>new Vec3(v.x*s,v.y*s,v.z*s), dot:(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,
  len:(v)=>Math.sqrt(v.x*v.x+v.y*v.y+v.z*v.z), lenSq:(v)=>v.x*v.x+v.y*v.y+v.z*v.z,
  norm:(v)=>{ const l=Math.sqrt(v.x*v.x+v.y*v.y+v.z*v.z); return l>1e-8?new Vec3(v.x/l,v.y/l,v.z/l):new Vec3(); },
  mulQV:(q,v)=>{ const x=v.x,y=v.y,z=v.z,qx=q.x,qy=q.y,qz=q.z,qw=q.w; const ix=qw*x+qy*z-qz*y,iy=qw*y+qz*x-qx*z,iz=qw*z+qx*y-qy*x,iw=-qx*x-qy*y-qz*z; return new Vec3(ix*qw+iw*-qx+iy*-qz-iz*-qy,iy*qw+iw*-qy+iz*-qx-ix*-qz,iz*qw+iw*-qz+ix*-qy-iy*-qx); },
};
function _clamp(v,a,b){ return Math.max(a,Math.min(b,v)); }
export function sweptSphereVsBody(spherePos, sphereRadius, displacement, body){
  const col=body.collider;
  if(col.type==='sphere'){
    const rel=V.sub(spherePos,body.position); const rSum=sphereRadius+col.radius;
    const vel=displacement;
    const a=V.dot(vel,vel), b=2*V.dot(rel,vel), c=V.dot(rel,rel)-rSum*rSum;
    const disc=b*b-4*a*c; if(disc<0||a<1e-12) return null;
    const t=(-b-Math.sqrt(disc))/(2*a); if(t<0||t>1) return null;
    const hitPoint=V.add(spherePos,V.scale(vel,t)); const normal=V.norm(V.sub(hitPoint,body.position));
    return { toi:t, hitPoint, hitNormal:normal, body };
  }
  if(col.type==='box'){
    const half=col.halfExtents; const invRot=body.rotation.clone().invert();
    const localPos=V.mulQV(invRot,V.sub(spherePos,body.position));
    const localVel=V.mulQV(invRot,displacement);
    const expandedMin=new Vec3(-half.x-sphereRadius,-half.y-sphereRadius,-half.z-sphereRadius);
    const expandedMax=new Vec3(half.x+sphereRadius,half.y+sphereRadius,half.z+sphereRadius);
    let tMin=-Infinity,tMax=Infinity, hitAxis=-1, hitSign=0;
    for(let i=0;i<3;i++){
      const v=i===0?localVel.x:i===1?localVel.y:localVel.z;
      const p=i===0?localPos.x:i===1?localPos.y:localPos.z;
      const mn=i===0?expandedMin.x:i===1?expandedMin.y:expandedMin.z;
      const mx=i===0?expandedMax.x:i===1?expandedMax.y:expandedMax.z;
      if(Math.abs(v)<1e-9){ if(p<mn||p>mx) return null; }
      else { let t1=(mn-p)/v, t2=(mx-p)/v; if(t1>t2){ const tmp=t1;t1=t2;t2=tmp; const s=hitSign; hitSign=s; }
        if(t1>tMin){ tMin=t1; hitAxis=i; hitSign=v>0?-1:1; } tMax=Math.min(tMax,t2); if(tMin>tMax) return null; }
    }
    if(tMin<0||tMin>1) return null;
    const localHit=V.add(localPos,V.scale(localVel,tMin));
    const worldHit=V.add(body.position,V.mulQV(body.rotation,localHit));
    const localNormal=new Vec3(hitAxis===0?hitSign:0,hitAxis===1?hitSign:0,hitAxis===2?hitSign:0);
    const worldNormal=V.mulQV(body.rotation,localNormal); worldNormal.normalize();
    return { toi:tMin, hitPoint:worldHit, hitNormal:worldNormal, body };
  }
  if(col.type==='plane'){
    const n=V.mulQV(body.rotation,new Vec3(0,1,0)); n.normalize();
    const d=V.dot(body.position,n);
    const startDist=V.dot(spherePos,n)-d; const endDist=V.dot(V.add(spherePos,displacement),n)-d;
    if(startDist>sphereRadius && endDist>sphereRadius) return null;
    if(startDist<=-sphereRadius && endDist<=-sphereRadius) return null;
    const denom=V.dot(displacement,n); if(Math.abs(denom)<1e-9) return null;
    const t=(V.dot(body.position,n)+Math.sign(startDist)*sphereRadius - V.dot(spherePos,n))/denom;
    if(t<0||t>1) return null;
    const hitPoint=V.add(spherePos,V.scale(displacement,t));
    return { toi:t, hitPoint, hitNormal:startDist>0?n.clone():V.scale(n,-1), body };
  }
  return null;
}
export function sweptBoxVsBody(boxPos, boxHalf, boxRot, displacement, body){
  const invRot=boxRot.clone().invert();
  const localDisp=V.mulQV(invRot,displacement);
  const fakeCol={ type:'box', halfExtents:boxHalf };
  const sphereRadius=Math.sqrt(boxHalf.x*boxHalf.x+boxHalf.y*boxHalf.y+boxHalf.z*boxHalf.z)*0.5;
  return sweptSphereVsBody(boxPos,sphereRadius,displacement,body);
}
export function computeTOIBisection(movingBody, displacement, staticBodies, maxIters=12){
  let tMin=0, tMax=1, best=null;
  for(let i=0;i<maxIters;i++){
    const tMid=(tMin+tMax)*0.5;
    const testPos=new Vec3(movingBody.position.x+displacement.x*tMid,movingBody.position.y+displacement.y*tMid,movingBody.position.z+displacement.z*tMid);
    let colliding=false, hit=null;
    for(const stat of staticBodies){
      const res=movingBody.collider.testCollision(stat.collider,testPos,movingBody.rotation,stat.position,stat.rotation);
      if(res){ colliding=true; hit={ toi:tMid, hitNormal:res.normal, hitPoint:res.point, body:stat }; break; }
    }
    if(colliding){ tMax=tMid; best=hit; } else tMin=tMid;
    if(tMax-tMin<1e-5) break;
  }
  return best;
}
export function ccdSubStepLoop(world, dt, opts={}){
  const maxSubSteps=opts.maxSubSteps||4; const ccdThreshold=opts.ccdThreshold||1.0;
  const fastBodies=world.bodies.filter(b=>!b.isStatic&&!b.sleeping&&V.len(V.scale(b.linearVelocity,dt))>ccdThreshold);
  if(fastBodies.length===0) return;
  const staticBodies=world.bodies.filter(b=>b.isStatic&&b._enabled);
  for(const body of fastBodies){
    const disp=V.scale(body.linearVelocity,dt);
    const radius=body.collider.type==='sphere'?body.collider.radius: body.collider.type==='capsule'?body.collider.radius:0.5;
    let earliest=null;
    for(const stat of staticBodies){
      const hit=sweptSphereVsBody(body.position,radius,disp,stat);
      if(hit && (!earliest||hit.toi<earliest.toi)) earliest=hit;
    }
    if(earliest){
      const toi=_clamp(earliest.toi,0,1);
      const moveFrac=Math.max(0,toi-0.02);
      body.position.add(V.scale(disp,moveFrac));
      const velAlongNormal=V.dot(body.linearVelocity,earliest.hitNormal);
      if(velAlongNormal<0){
        const remove=V.scale(earliest.hitNormal,velAlongNormal);
        body.linearVelocity.sub(remove);
        body.linearVelocity.scale(0.85);
      }
      const remainingDt=dt*(1-toi);
      if(remainingDt>1e-6){
        body.position.add(V.scale(body.linearVelocity,remainingDt));
      }
    }
  }
}
export function enableCCD(world, opts={}){
  const origStep=world.step.bind(world);
  world.step=function(dt, substeps){
    const ccdEnabled=opts.enabled!==false;
    const subDt=dt/(substeps||1);
    for(let s=0;s<(substeps||1);s++){
      if(ccdEnabled) ccdSubStepLoop(world, subDt, opts);
      origStep(subDt,1);
    }
  };
  world.disableCCD=function(){ world.step=origStep; };
  return world;
}
