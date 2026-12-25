// vengiance/workspace/realistic-tree.js
// Self-contained realistic tree generator for the Three.js viewport
// Generates Weber-Penn branching + alpha-masked leaf cards + PBR bark
// No external imports — everything inlined for browser use

export function generateRealisticTreeJS() {
  return `
// ===== REALISTIC TREE GENERATOR =====
// Weber-Penn branching + cross-billboard leaves + PBR bark

var TreeGen = (function() {
  "use strict";

  // --- Seeded RNG ---
  function mulberry32(a) {
    return function() {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
  }

  // --- Simple 3D noise ---
  function hash3(x, y, z) {
    var n = Math.sin(x*127.1+y*311.7+z*74.7) * 43758.5453;
    return n - Math.floor(n);
  }
  function noise3D(x, y, z) {
    var ix=Math.floor(x), iy=Math.floor(y), iz=Math.floor(z);
    var fx=x-ix, fy=y-iy, fz=z-iz;
    fx=fx*fx*(3-2*fx); fy=fy*fy*(3-2*fy); fz=fz*fz*(3-2*fz);
    var a=hash3(ix,iy,iz), b=hash3(ix+1,iy,iz), c=hash3(ix,iy+1,iz), d=hash3(ix+1,iy+1,iz);
    var e=hash3(ix,iy,iz+1), f=hash3(ix+1,iy,iz+1), g=hash3(ix,iy+1,iz+1), h=hash3(ix+1,iy+1,iz+1);
    var x1=a+(b-a)*fx, x2=c+(d-c)*fx, y1=x1+(x2-x1)*fy;
    var x3=e+(f-e)*fx, x4=g+(h-g)*fx, y2=x3+(x4-x3)*fy;
    return y1+(y2-y1)*fz;
  }
  function fbm(x,y,z,oct) {
    var v=0, a=0.5, f=1;
    for(var i=0;i<(oct||3);i++){v+=a*noise3D(x*f,y*f,z*f);a*=0.5;f*=2;}
    return v;
  }

  // --- Species presets ---
  var PRESETS = {
    oak: {
      trunkLen:[3.5,5], trunkR:[0.12,0.18],
      primaryCount:[5,8], primaryAngle:[30,55], primaryLenRatio:[0.45,0.65], primaryRadiusRatio:[0.3,0.45],
      secondaryCount:[2,4], secondaryAngle:[25,55], secondaryLenRatio:[0.3,0.5],
      leafSize:[0.35,0.55], leafClusters:120, canopySpread:1.1,
      barkColor:[0.28,0.18,0.08], leafColor:[0.12,0.42,0.14],
      leafVariation:true, droop:0.08
    },
    pine: {
      trunkLen:[5,7.5], trunkR:[0.1,0.15],
      primaryCount:[8,14], primaryAngle:[20,40], primaryLenRatio:[0.35,0.55], primaryRadiusRatio:[0.22,0.38],
      secondaryCount:[1,3], secondaryAngle:[15,35], secondaryLenRatio:[0.25,0.4],
      leafSize:[0.15,0.25], leafClusters:200, canopySpread:0.5,
      barkColor:[0.32,0.22,0.12], leafColor:[0.1,0.35,0.1],
      conical:true, droop:0.03, needleCluster:true
    },
    birch: {
      trunkLen:[4,6], trunkR:[0.07,0.12],
      primaryCount:[7,12], primaryAngle:[35,65], primaryLenRatio:[0.4,0.6], primaryRadiusRatio:[0.25,0.4],
      secondaryCount:[2,5], secondaryAngle:[30,60], secondaryLenRatio:[0.3,0.5],
      leafSize:[0.2,0.35], leafClusters:150, canopySpread:0.85,
      barkColor:[0.75,0.72,0.68], leafColor:[0.18,0.52,0.2],
      droop:0.12, whiteBark:true
    }
  };

  // --- Generate tree branch structure ---
  function generateBranches(species, rng) {
    var p = PRESETS[species] || PRESETS.oak;
    var branches = [];
    var id = 0;

    function rand(min,max) { return min + rng()*(max-min); }

    // Trunk
    var tLen = rand(p.trunkLen[0], p.trunkLen[1]);
    var tR = rand(p.trunkR[0], p.trunkR[1]);
    var trunkDir = [rng()*0.06-0.03, 1, rng()*0.06-0.03];
    var tl = Math.sqrt(trunkDir[0]*trunkDir[0]+trunkDir[1]*trunkDir[1]+trunkDir[2]*trunkDir[2]);
    trunkDir = [trunkDir[0]/tl, trunkDir[1]/tl, trunkDir[2]/tl];

    var trunk = {
      id: id++, parentId: null, depth: 0,
      start: [0, 0, 0],
      dir: trunkDir,
      length: tLen,
      radius: tR,
      endRadius: tR * 0.65,
      children: []
    };
    trunk.end = [
      trunk.start[0] + trunkDir[0]*tLen,
      trunk.start[1] + trunkDir[1]*tLen,
      trunk.start[2] + trunkDir[2]*tLen
    ];
    branches.push(trunk);

    // Primary branches
    var primaryCount = Math.floor(rand(p.primaryCount[0], p.primaryCount[1]));
    for(var i = 0; i < primaryCount; i++) {
      var t = 0.25 + (i / primaryCount) * 0.6 + rng()*0.1;
      var attachY = trunk.start[1] + t * tLen;
      var attachX = trunk.start[0] + trunkDir[0] * t * tLen;
      var attachZ = trunk.start[2] + trunkDir[2] * t * tLen;

      var angle = (rand(p.primaryAngle[0], p.primaryAngle[1]) * Math.PI) / 180;
      var rotAngle = (i / primaryCount) * Math.PI * 2 + rng() * 0.5;

      var pLen = tLen * rand(p.primaryLenRatio[0], p.primaryLenRatio[1]);
      var pR = tR * rand(p.primaryRadiusRatio[0], p.primaryRadiusRatio[1]);

      // Direction: outward + upward + slight droop
      var dx = Math.cos(rotAngle) * Math.sin(angle);
      var dy = Math.cos(angle) - p.droop;
      var dz = Math.sin(rotAngle) * Math.sin(angle);
      var dl = Math.sqrt(dx*dx+dy*dy+dz*dz);
      dx/=dl; dy/=dl; dz/=dl;

      var branch = {
        id: id++, parentId: trunk.id, depth: 1,
        start: [attachX, attachY, attachZ],
        dir: [dx, dy, dz],
        length: pLen,
        radius: pR,
        endRadius: pR * 0.5,
        children: []
      };
      branch.end = [
        branch.start[0]+dx*pLen, branch.start[1]+dy*pLen, branch.start[2]+dz*pLen
      ];
      trunk.children.push(branch.id);
      branches.push(branch);

      // Secondary branches
      var secCount = Math.floor(rand(p.secondaryCount[0], p.secondaryCount[1]));
      for(var j = 0; j < secCount; j++) {
        var st = 0.4 + (j/secCount)*0.55;
        var sLen = pLen * rand(p.secondaryLenRatio[0], p.secondaryLenRatio[1]);
        var sR = pR * 0.4;

        var sAttach = [
          branch.start[0]+dx*pLen*st,
          branch.start[1]+dy*pLen*st,
          branch.start[2]+dz*pLen*st
        ];

        var sAngle = (rand(p.secondaryAngle[0], p.secondaryAngle[1])*Math.PI)/180;
        var sRot = rotAngle + rng()*1.5 - 0.75;
        var sdx = Math.cos(sRot)*Math.sin(sAngle);
        var sdy = Math.cos(sAngle) - p.droop*1.5;
        var sdz = Math.sin(sRot)*Math.sin(sAngle);
        var sdl = Math.sqrt(sdx*sdx+sdy*sdy+sdz*sdz);
        sdx/=sdl; sdy/=sdl; sdz/=sdl;

        var sec = {
          id: id++, parentId: branch.id, depth: 2,
          start: sAttach, dir: [sdx,sdy,sdz],
          length: sLen, radius: sR, endRadius: sR*0.35, children: []
        };
        sec.end = [sAttach[0]+sdx*sLen, sAttach[1]+sdy*sLen, sAttach[2]+sdz*sLen];
        branch.children.push(sec.id);
        branches.push(sec);
      }
    }

    return { branches: branches, trunk: trunk, species: species, preset: p };
  }

  // --- Generate leaf points ---
  function generateLeaves(tree, rng) {
    var leaves = [];
    var p = tree.preset;
    var count = p.leafClusters;

    for(var i = 0; i < count; i++) {
      // Pick a random branch at depth >= 1
      var candidates = tree.branches.filter(function(b){ return b.depth >= 1; });
      if(candidates.length === 0) continue;
      var branch = candidates[Math.floor(rng()*candidates.length)];

      var t = 0.5 + rng()*0.5;
      var pos = [
        branch.start[0]+branch.dir[0]*branch.length*t,
        branch.start[1]+branch.dir[1]*branch.length*t,
        branch.start[2]+branch.dir[2]*branch.length*t
      ];

      // Spread around branch tip
      var spread = p.canopySpread * 0.3;
      pos[0] += (rng()-0.5)*spread;
      pos[1] += rng()*spread*0.5;
      pos[2] += (rng()-0.5)*spread;

      var size = p.leafSize[0]+rng()*(p.leafSize[1]-p.leafSize[0]);
      var colorVar = [(rng()-0.5)*0.06, (rng()-0.5)*0.08, (rng()-0.5)*0.04];

      leaves.push({
        position: pos,
        size: size,
        rotation: rng()*Math.PI*2,
        color: [
          p.leafColor[0]+colorVar[0],
          p.leafColor[1]+colorVar[1],
          p.leafColor[2]+colorVar[2]
        ]
      });
    }
    return leaves;
  }

  // --- Create Three.js meshes ---
  function createBranchMeshes(tree, barkDiff, barkNorm, barkRough) {
    var meshes = [];
    var p = tree.preset;

    for(var i = 0; i < tree.branches.length; i++) {
      var b = tree.branches[i];
      var segs = b.depth === 0 ? 8 : (b.depth === 1 ? 6 : 4);
      var radialSegs = b.depth === 0 ? 8 : (b.depth === 1 ? 6 : 4);

      // Create tapered cylinder
      var geo = new THREE.CylinderGeometry(b.endRadius, b.radius, b.length, radialSegs, 1, true);

      // Apply noise displacement for organic feel
      var pos = geo.attributes.position;
      for(var v = 0; v < pos.count; v++) {
        var nx = pos.getX(v), ny = pos.getY(v), nz = pos.getZ(v);
        var nVal = fbm(nx*3+i*0.7, ny*3, nz*3, 2) - 0.5;
        var disp = nVal * b.radius * 0.3;
        pos.setX(v, nx + (nx > 0 ? disp : -disp));
        pos.setZ(v, nz + (nz > 0 ? disp : -disp));
      }
      geo.computeVertexNormals();

      var mat;
      if(b.depth === 0) {
        // Trunk: use bark textures
        mat = new THREE.MeshStandardMaterial({
          map: barkDiff, normalMap: barkNorm,
          normalScale: new THREE.Vector2(1.2,1.2),
          roughnessMap: barkRough, roughness: 0.9, metalness: 0.0
        });
      } else {
        // Branches: darker bark color
        var bc = p.barkColor;
        var depthDarken = 1.0 - b.depth * 0.15;
        mat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(bc[0]*depthDarken, bc[1]*depthDarken, bc[2]*depthDarken),
          roughness: 0.85, metalness: 0.0, flatShading: b.depth > 1
        });
      }

      var mesh = new THREE.Mesh(geo, mat);

      // Position at midpoint, orient along direction
      var mid = [
        (b.start[0]+b.end[0])/2,
        (b.start[1]+b.end[1])/2,
        (b.start[2]+b.end[2])/2
      ];
      mesh.position.set(mid[0], mid[1], mid[2]);

      // Orient: CylinderGeometry is Y-up, we need to rotate to match branch direction
      var up = [0,1,0];
      var dir = b.dir;
      var dot = up[0]*dir[0]+up[1]*dir[1]+up[2]*dir[2];
      if(dot < -0.999) {
        mesh.rotation.x = Math.PI;
      } else if(dot < 0.999) {
        var axis = [up[1]*dir[2]-up[2]*dir[1], up[2]*dir[0]-up[0]*dir[2], up[0]*dir[1]-up[1]*dir[0]];
        var al = Math.sqrt(axis[0]*axis[0]+axis[1]*axis[1]+axis[2]*axis[2]);
        if(al > 0.001) {
          axis = [axis[0]/al, axis[1]/al, axis[2]/al];
          var angle = Math.acos(Math.max(-1, Math.min(1, dot)));
          mesh.setRotationFromAxisAngle(new THREE.Vector3(axis[0],axis[1],axis[2]), angle);
        }
      }

      mesh.castShadow = true;
      mesh.receiveShadow = true;
      meshes.push(mesh);
    }
    return meshes;
  }

  // --- Create leaf card textures (Canvas2D) ---
  function createLeafTextureCanvas(species) {
    var size = 256;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');

    // Magenta background (will be alpha key)
    ctx.fillStyle = 'rgb(255,0,255)';
    ctx.fillRect(0, 0, size, size);

    if(species === 'pine' || species === 'spruce' || species === 'fir') {
      // Pine needles: cluster of thin lines
      var clusters = 8;
      for(var c = 0; c < clusters; c++) {
        var cx = size*0.2 + Math.random()*size*0.6;
        var cy = size*0.2 + Math.random()*size*0.6;
        var needles = 6 + Math.floor(Math.random()*4);
        for(var n = 0; n < needles; n++) {
          var angle = (n/needles)*Math.PI*2 + Math.random()*0.3;
          var len = 20 + Math.random()*30;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx+Math.cos(angle)*len, cy+Math.sin(angle)*len);
          ctx.strokeStyle = 'rgb('+(30+Math.floor(Math.random()*20))+','+(80+Math.floor(Math.random()*30))+','+(25+Math.floor(Math.random()*15))+')';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    } else {
      // Deciduous: draw leaf clusters
      var leafCount = 40 + Math.floor(Math.random()*30);
      for(var l = 0; l < leafCount; l++) {
        var lx = size*0.1 + Math.random()*size*0.8;
        var ly = size*0.1 + Math.random()*size*0.8;
        var ls = 8 + Math.random()*16;
        var lr = Math.random()*Math.PI*2;

        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(lr);

        // Leaf shape: 5-lobed for oak, oval for birch
        ctx.beginPath();
        if(species === 'oak') {
          // 5-lobed leaf
          ctx.moveTo(0, -ls);
          ctx.bezierCurveTo(ls*0.5, -ls*0.7, ls*0.8, -ls*0.2, ls*0.6, ls*0.1);
          ctx.bezierCurveTo(ls*0.4, ls*0.3, ls*0.2, ls*0.5, 0, ls*0.4);
          ctx.bezierCurveTo(-ls*0.2, ls*0.5, -ls*0.4, ls*0.3, -ls*0.6, ls*0.1);
          ctx.bezierCurveTo(-ls*0.8, -ls*0.2, -ls*0.5, -ls*0.7, 0, -ls);
        } else {
          // Oval leaf
          ctx.ellipse(0, 0, ls*0.5, ls, 0, 0, Math.PI*2);
        }
        ctx.closePath();

        var g = Math.floor(100+Math.random()*60);
        ctx.fillStyle = 'rgb('+(20+Math.floor(Math.random()*20))+','+g+','+(20+Math.floor(Math.random()*15))+')';
        ctx.fill();
        ctx.restore();
      }
    }

    return canvas;
  }

  // --- Create cross-billboard leaf cards ---
  function createLeafCards(leaves, species) {
    var canvas = createLeafTextureCanvas(species);
    var texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;

    var group = new THREE.Group();
    var p = PRESETS[species] || PRESETS.oak;

    // Use instanced mesh for performance
    var cardGeo = new THREE.PlaneGeometry(1, 1);
    var cardMat = new THREE.MeshStandardMaterial({
      map: texture,
      transparent: true,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      depthWrite: true,
      roughness: 0.7,
      metalness: 0.0
    });

    // Cross-billboard: 2 perpendicular planes per leaf
    for(var i = 0; i < leaves.length; i++) {
      var leaf = leaves[i];
      var s = leaf.size;

      // Plane 1: XZ aligned
      var card1 = new THREE.Mesh(cardGeo, cardMat);
      card1.position.set(leaf.position[0], leaf.position[1], leaf.position[2]);
      card1.scale.set(s, s, 1);
      card1.rotation.y = leaf.rotation;
      card1.castShadow = true;
      card1.receiveShadow = true;
      group.add(card1);

      // Plane 2: perpendicular
      var card2 = new THREE.Mesh(cardGeo, cardMat);
      card2.position.set(leaf.position[0], leaf.position[1], leaf.position[2]);
      card2.scale.set(s, s, 1);
      card2.rotation.y = leaf.rotation + Math.PI/2;
      card2.castShadow = true;
      card2.receiveShadow = true;
      group.add(card2);
    }

    return group;
  }

  // --- Create billboard impostor for LOD2 ---
  function createBillboard(species) {
    var p = PRESETS[species] || PRESETS.oak;
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    var ctx = canvas.getContext('2d');

    // Transparent background
    ctx.clearRect(0, 0, 256, 512);

    // Draw tree silhouette
    var isConifer = species === 'pine' || species === 'spruce' || species === 'fir';

    // Trunk
    ctx.fillStyle = 'rgb('+(Math.floor(p.barkColor[0]*255))+','+(Math.floor(p.barkColor[1]*255))+','+(Math.floor(p.barkColor[2]*255))+')';
    ctx.fillRect(115, 250, 26, 260);

    // Canopy
    if(isConifer) {
      // Triangle
      ctx.fillStyle = 'rgb('+(Math.floor(p.leafColor[0]*255))+','+(Math.floor(p.leafColor[1]*255))+','+(Math.floor(p.leafColor[2]*255))+')';
      ctx.beginPath();
      ctx.moveTo(128, 30);
      ctx.lineTo(40, 280);
      ctx.lineTo(216, 280);
      ctx.closePath();
      ctx.fill();
    } else {
      // Round canopy
      ctx.fillStyle = 'rgb('+(Math.floor(p.leafColor[0]*255))+','+(Math.floor(p.leafColor[1]*255))+','+(Math.floor(p.leafColor[2]*255))+')';
      ctx.beginPath();
      ctx.arc(128, 180, 90, 0, Math.PI*2);
      ctx.fill();
      // Add some variation
      ctx.beginPath();
      ctx.arc(90, 160, 50, 0, Math.PI*2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(170, 170, 55, 0, Math.PI*2);
      ctx.fill();
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.LinearFilter;

    var h = p.trunkLen[1] + 1;
    var w = h * p.canopySpread;

    // Cross-billboard impostor
    var group = new THREE.Group();
    var geo1 = new THREE.PlaneGeometry(w, h);
    var mat1 = new THREE.MeshStandardMaterial({
      map: tex, transparent: true, alphaTest: 0.3,
      side: THREE.DoubleSide, depthWrite: false
    });
    var card1 = new THREE.Mesh(geo1, mat1);
    card1.position.y = h/2;
    group.add(card1);

    var card2 = new THREE.Mesh(geo1.clone(), mat1);
    card2.position.y = h/2;
    card2.rotation.y = Math.PI/2;
    group.add(card2);

    return group;
  }

  // --- Main function: create a full realistic tree ---
  function createTree(species, x, z, terrainHeight, options) {
    options = options || {};
    var seed = options.seed || Math.floor(Math.random()*100000);
    var rng = mulberry32(seed);
    var heightScale = options.heightScale || 1.0;

    var tree = generateBranches(species, rng);
    var leaves = generateLeaves(tree, rng);

    var group = new THREE.Group();

    // Create branch meshes
    var branchMeshes = createBranchMeshes(tree,
      options.barkDiff, options.barkNorm, options.barkRough);
    for(var i = 0; i < branchMeshes.length; i++) {
      group.add(branchMeshes[i]);
    }

    // Create leaf cards
    var leafGroup = createLeafCards(leaves, species);
    group.add(leafGroup);

    // Create billboard impostor (hidden by default, for LOD)
    var billboard = createBillboard(species);
    billboard.visible = false;
    group.add(billboard);

    // Position on terrain
    group.position.set(x, terrainHeight, z);

    // Scale by heightScale
    group.scale.set(heightScale, heightScale, heightScale);

    return {
      group: group,
      branches: tree.branches,
      leaves: leaves,
      billboard: billboard,
      species: species,
      seed: seed
    };
  }

  // --- Wind animation ---
  var windTime = 0;
  function updateWind(trees, time, windDir) {
    windTime = time;
    // Simple approach: rotate leaf cards slightly
    for(var i = 0; i < trees.length; i++) {
      var tree = trees[i];
      if(!tree.group.visible) continue;
      // Subtle sway on the whole group
      var sway = Math.sin(time*0.8 + tree.seed*0.1) * 0.003;
      tree.group.rotation.z = sway;
      tree.group.rotation.x = Math.sin(time*0.6 + tree.seed*0.2) * 0.002;
    }
  }

  return {
    createTree: createTree,
    updateWind: updateWind,
    PRESETS: PRESETS,
    generateBranches: generateBranches,
    generateLeaves: generateLeaves
  };
})();
`;
}
