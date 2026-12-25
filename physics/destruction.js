(function(){'use strict';const D=window.VENGIANCE_Destruction={_pieces:[],_constraints:[],_log:[]};
D.log=function(m){this._log.push(m);if(this._log.length>200)this._log.shift()};
D.vec3={sub:function(a,b){return[a[0]-b[0],a[1]-b[1],a[2]-b[2]]},
add:function(a,b){return[a[0]+b[0],a[1]+b[1],a[2]+b[2]]},
scale:function(a,s){return[a[0]*s,a[1]*s,a[2]*s]},
dot:function(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]},
cross:function(a,b){return[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]},
len:function(a){return Math.sqrt(a[0]*a[0]+a[1]*a[1]+a[2]*a[2])},
norm:function(a){const l=this.len(a);return l>0?[a[0]/l,a[1]/l,a[2]/l]:[0,0,0]},
dist:function(a,b){return this.len(this.sub(a,b))},
mid:function(a,b){return[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2]},
lerp:function(a,b,t){return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]}};
const V=D.vec3;

D._voronoiSites=function(center,count,radius,seed){
  let s=seed||42;const r=()=>{s=(s*16807)%2147483647;return(s-1)/2147483646};
  const sites=[];const minDist=radius*0.4;
  for(let i=0;i<count*3;i++){
    const p=[center[0]+(r()*2-1)*radius,center[1]+(r()*2-1)*radius,center[2]+(r()*2-1)*radius];
    let ok=true;for(const s of sites){if(V.dist(p,s)<minDist){ok=false;break}}
    if(ok){sites.push(p);if(sites.length>=count)break}
  }
  while(sites.length<count)sites.push([center[0]+(r()*2-1)*radius,center[1]+(r()*2-1)*radius,center[2]+(r()*2-1)*radius]);
  return sites;
};

D._clipMeshByPlane=function(mesh,planePoint,planeNormal){
  const verts=mesh.vertices||[];
  if(verts.length===0)return null;
  const inds=mesh.indices||[];
  const eps=1e-8;
  const dist=p=>{const d=V.sub(p,planePoint);return V.dot(d,planeNormal)};
  const side=verts.map(v=>dist(v));
  const front=[];const back=[];const frontInds=[];const backInds=[];
  const newVerts=[];const newIndsF=[];const newIndsB=[];
  const vertMap={};
  function getOrAdd(v){const k=v[0].toFixed(4)+','+v[1].toFixed(4)+','+v[2].toFixed(4);if(vertMap[k]!==undefined)return vertMap[k];const idx=newVerts.length;newVerts.push(v);vertMap[k]=idx;return idx}
  for(let i=0;i<inds.length;i+=3){
    const ia=inds[i],ib=inds[i+1],ic=inds[i+2];
    const da=side[ia],db=side[ib],dc=side[ic];
    const tri=[ia,ib,ic];const sides=[da,db,dc];
    const allFront=sides.every(s=>s>=-eps);const allBack=sides.every(s=>s<=eps);
    if(allFront){for(let j=0;j<3;j++)newIndsF.push(inds[tri[j]]);continue}
    if(allBack){for(let j=0;j<3;j++)newIndsB.push(inds[tri[j]]);continue}
    const segments=[];for(let j=0;j<3;j++){
      const a=tri[j],b=tri[(j+1)%3];
      if(sides[a]>=-eps)segments.push(a);
      if((sides[a]>eps&&sides[b]<-eps)||(sides[a]<-eps&&sides[b]>eps)){
        const t=-da/(db-da);const p=V.lerp(verts[a],verts[b],t);
        segments.push(getOrAdd(p));
      }
    }
    if(segments.length>=3){
      for(let j=0;j<segments.length-2;j++){
        newIndsF.push(segments[0]);newIndsF.push(segments[j+1]);newIndsF.push(segments[j+2]);
      }
    }else if(segments.length>0){
      for(const s of segments){if(side[verts.indexOf?verts.indexOf:()=>-1])newIndsB.push(s)}
    }
  }
  if(newIndsF.length<3)return null;
  const allVerts=[...verts,...newVerts];
  const resultF={vertices:allVerts,indices:newIndsF};
  const resultB={vertices:allVerts,indices:newIndsB.length>=3?newIndsB:null};
  return {front:resultF,back:newIndsB.length>=3?{vertices:allVerts,indices:newIndsB}:null};
};

D.voronoiFracture=function(mesh,siteCount,seed){
  this.log('voronoiFracture: '+siteCount+' sites');
  const bounds=this._meshBounds(mesh);
  const center=[(bounds.min[0]+bounds.max[0])/2,(bounds.min[1]+bounds.max[1])/2,(bounds.min[2]+bounds.max[2])/2];
  const radius=V.dist(bounds.min,bounds.max)/2;
  const sites=this._voronoiSites(center,siteCount,radius*1.5,seed);
  const pieces=[];let workingMesh=mesh;
  for(let i=0;i<sites.length-1;i++){
    const dir=V.norm(V.sub(sites[i],center));
    const planePoint=V.mid(sites[i],sites[i+1]);
    const clipResult=this._clipMeshByPlane(workingMesh,planePoint,dir);
    if(!clipResult)continue;
    if(clipResult.back&&clipResult.back.indices.length>=3){pieces.push(clipResult.back);workingMesh=clipResult.front}
    else{workingMesh=clipResult.front}
  }
  if(workingMesh&&workingMesh.indices&&workingMesh.indices.length>=3)pieces.push(workingMesh);
  this._pieces=pieces;this.log('Created '+pieces.length+' fracture pieces');return pieces;
};

D._meshBounds=function(mesh){
  const v=mesh.vertices||[];if(v.length===0)return{min:[0,0,0],max:[0,0,0]};
  let minX=v[0][0],minY=v[0][1],minZ=v[0][2],maxX=v[0][0],maxY=v[0][1],maxZ=v[0][2];
  for(let i=1;i<v.length;i++){const p=v[i];if(p[0]<minX)minX=p[0];if(p[1]<minY)minY=p[1];if(p[2]<minZ)minZ=p[2];if(p[0]>maxX)maxX=p[0];if(p[1]>maxY)maxY=p[1];if(p[2]>maxZ)maxZ=p[2]}
  return{min:[minX,minY,minZ],max:[maxX,maxY,maxZ],center:[(minX+maxX)/2,(minY+maxY)/2,(minZ+maxZ)/2],size:[maxX-minX,maxY-minY,maxZ-minZ]};
};

D.pointFracture=function(mesh,hitPoint,force,radius){
  this.log('pointFracture at ['+hitPoint.join(',')+'] force='+force);
  const count=Math.max(2,Math.min(20,Math.floor(force/10)));
  return this.voronoiFracture(mesh,count,Date.now());
};

D.radialFracture=function(mesh,center,radius,count){
  this.log('radialFracture center=['+center.join(',')+'] radius='+radius);
  return this.voronoiFracture(mesh,count||12,Date.now());
};

D.planarSlice=function(mesh,planePoint,planeNormal){
  this.log('planarSlice');
  const result=this._clipMeshByPlane(mesh,planePoint,planeNormal);
  if(!result)return[mesh];
  const pieces=[];
  if(result.front&&result.front.indices&&result.front.indices.length>=3)pieces.push(result.front);
  if(result.back&&result.back.indices&&result.back.indices.length>=3)pieces.push(result.back);
  if(pieces.length===0)pieces.push(mesh);
  this._pieces=pieces;return pieces;
};

D.chipFracture=function(mesh,hitPoint){
  this.log('chipFracture');
  const bounds=this._meshBounds(mesh);
  const chipNormal=V.norm(V.sub(hitPoint,bounds.center));
  const chipSize=V.dist(bounds.min,bounds.max)*0.15;
  const chipPoint=V.add(hitPoint,V.scale(chipNormal,chipSize));
  return this.planarSlice(mesh,chipPoint,chipNormal);
};

D.cascadeFracture=function(mesh,energy){
  this.log('cascadeFracture energy='+energy);
  const baseCount=Math.max(2,Math.min(30,Math.floor(energy/5)));
  const pieces=this.voronoiFracture(mesh,baseCount,Date.now());
  const debrisCount=Math.floor(energy*0.1);
  for(let i=0;i<debrisCount&&i<pieces.length;i++){
    const p=pieces[i];if(!p||!p.vertices||p.vertices.length<6)continue;
    const small=this.voronoiFracture(p,3,Date.now()+i);
    if(small)pieces.push(...small.filter(x=>x));
  }
  return pieces;
};

D.getPieces=function(){return this._pieces};
D.getConstraints=function(){return this._constraints};
D.getLog=function(){return this._log};
D.clear=function(){this._pieces=[];this._constraints=[];this._log=[]};

D.createDebrisMesh=function(count,spread,seed){
  const s=seed||42;const r=()=>{let ss=s;ss=(ss*16807)%2147483647;return(ss-1)/2147483646};
  const debris=[];
  for(let i=0;i<count;i++){
    const size=0.05+r()*0.15;
    const verts=[[-size,-size,-size],[size,-size,-size],[size,size,-size],[-size,size,-size],[-size,-size,size],[size,-size,size],[size,size,size],[-size,size,size]];
    const offset=[(r()*2-1)*spread,(r()*2-1)*spread,(r()*2-1)*spread];
    debris.push({vertices:verts.map(v=>V.add(v,offset)),indices:[0,1,2,0,2,3,4,5,6,4,6,7,0,4,7,0,7,3,1,5,6,1,6,2,3,2,6,3,6,7,0,1,5,0,5,4],velocity:[(r()*2-1)*2,(r()*2-1)*2,(r()*2-1)*2]});
  }
  return debris;
};

window.VENGIANCE_Destruction=D;
})();
