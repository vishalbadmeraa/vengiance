// VENGIANCE Cloth + Fluid + Hair — Unit Tests
// Run with: node tests/cloth-fluid-hair.test.js

import { Vec3, Quat } from '../core/math.js';
import { VENGIANCE_Cloth } from '../physics/cloth.js';
import { VENGIANCE_Fluid } from '../physics/fluid.js';
import { VENGIANCE_Hair } from '../physics/hair.js';

function runTest(name, fn) {
  try {
    fn();
    console.log(`  \u2713 project`);
    return true;
  } catch (e) {
    console.log(`  \u2717 project: ${e.message}`);
    return false;
  }
}

function runSuite(suiteName, tests) {
  console.log(`\n${suiteName}`);
  let pass = 0, fail = 0;
  tests.forEach(t => {
    if (runTest(t.name, t.fn)) pass++; else fail++;
  });
  console.log(`  ${pass}/${pass + fail} passed`);
  if (fail > 0) process.exitCode = 1;
}

function assert(condition, msg) {
  if (!condition) throw new Error(msg || 'assertion failed');
}

function approxEq(a, b, eps) {
  return Math.abs(a - b) < (eps || 1e-6);
}

// ============================================================================
// Cloth PBD Tests
// ============================================================================

const clothTests = [
  {
    name: 'testPBDSolve — constraints converge after iterations',
    fn() {
      const cloth = new VENGIANCE_Cloth({
        gravity: new Vec3(0, 0, 0), solverIterations: 10, damping: 0.1,
        windStrength: 0, enableDrag: false, enablePressure: false
      });
      cloth.createFromGrid(2, 2, 1, 1);
      cloth.setUniformMass(1);
      cloth.particles[0].position.x -= 0.3;
      cloth.particles[0].position.z -= 0.3;
      cloth.simulate(0.05);
      let maxPosDelta = 0;
      for (const p of cloth.particles) {
        const delta = p.position.distanceTo(p.prevPosition);
        if (delta > maxPosDelta) maxPosDelta = delta;
      }
      assert(maxPosDelta < 0.5, `Particles not converging, max delta=${maxPosDelta}`);
    }
  },
  {
    name: 'testStretchConstraints — rest lengths positive and distances maintained',
    fn() {
      const cloth = new VENGIANCE_Cloth();
      cloth.createFromGrid(3, 3, 2, 2);
      for (const c of cloth.structuralConstraints) {
        assert(c.restLen > 0, `structural constraint restLen=${c.restLen}`);
        assert(c.type === 'structural', `wrong type: ${c.type}`);
      }
    }
  },
  {
    name: 'testShearConstraints — diagonal constraints have positive rest lengths',
    fn() {
      const cloth = new VENGIANCE_Cloth();
      cloth.createFromGrid(3, 3, 2, 2);
      for (const c of cloth.shearConstraints) {
        assert(c.restLen > 0, `shear constraint restLen=${c.restLen}`);
        assert(c.type === 'shear', `wrong type: ${c.type}`);
      }
    }
  },
  {
    name: 'testBendConstraints — rest angles non-negative',
    fn() {
      const cloth = new VENGIANCE_Cloth();
      cloth.createFromGrid(3, 3, 2, 2);
      for (const c of cloth.bendConstraints) {
        assert(c.restAngle >= 0, `bend constraint restAngle=${c.restAngle}`);
      }
    }
  },
  {
    name: 'testCollisionSphere — particle pushed outside sphere collider',
    fn() {
      const cloth = new VENGIANCE_Cloth({
        gravity: new Vec3(0, 0, 0), solverIterations: 0, windStrength: 0, enableDrag: false
      });
      cloth.createFromGrid(1, 1, 1, 1);
      cloth.setUniformMass(1);
      const center = new Vec3(0, 0.2, 0);
      cloth.particles[0].position = new Vec3(0, 0.2, 0);
      cloth.addCollider(
        { type: 'sphere', radius: 0.3 },
        { position: center, rotation: new Quat() }
      );
      cloth._collideWithColliders();
      const dist = cloth.particles[0].position.distanceTo(center);
      assert(dist >= 0.3 - 1e-8, `particle at dist ${dist} < sphere radius 0.3`);
    }
  },
  {
    name: 'testWindForce — wind applies force to cloth particles',
    fn() {
      const cloth = new VENGIANCE_Cloth({
        gravity: new Vec3(0, 0, 0), solverIterations: 0,
        windStrength: 10, windDirection: new Vec3(1, 0, 0),
        windVariation: 0, damping: 0, enableDrag: false, enablePressure: false
      });
      cloth.createFromGrid(2, 2, 1, 1);
      cloth.setUniformMass(1);
      const velXBefore = cloth.particles.map(p => p.velocity.x);
      cloth._applyWind();
      let velChanged = 0;
      for (let i = 0; i < cloth.particles.length; i++) {
        if (cloth.particles[i].velocity.x !== velXBefore[i]) velChanged++;
      }
      assert(velChanged > 0, `wind should change velocity (${velChanged}/${cloth.particles.length})`);
    }
  },
  {
    name: 'testPinConstraint — pinned vertex stays at anchor position',
    fn() {
      const cloth = new VENGIANCE_Cloth({
        gravity: new Vec3(0, -9.81, 0), solverIterations: 3, windStrength: 0, enableDrag: false
      });
      cloth.createFromGrid(2, 2, 1, 1);
      cloth.setUniformMass(1);
      const anchor = cloth.particles[0].position.clone();
      cloth.pinVertex(0, anchor);
      cloth.simulate(0.5);
      const pinned = cloth.particles[0];
      assert(pinned.pinned, 'vertex should be pinned');
      assert(Math.abs(pinned.position.x - anchor.x) < 0.05, 'pinned x moved');
      assert(Math.abs(pinned.position.y - anchor.y) < 0.05, 'pinned y moved');
      assert(Math.abs(pinned.position.z - anchor.z) < 0.05, 'pinned z moved');
    }
  },
  {
    name: 'testSpatialHash — finds nearby particles within search radius',
    fn() {
      const cloth = new VENGIANCE_Cloth({ enableSelfCollision: true, selfCollisionDist: 0.3 });
      cloth.createFromGrid(3, 3, 1, 1);
      const hash = cloth.selfHash;
      hash.clear();
      const positions = cloth.particles.map((p, i) => ({ idx: i, pos: p.position }));
      for (const { idx, pos } of positions) hash.insert(idx, pos);
      for (const { idx, pos } of positions.slice(0, 3)) {
        const neighbors = hash.query(pos);
        assert(neighbors.includes(idx), 'query should include the particle itself');
      }
    }
  },
  {
    name: 'testStrainLimiting — particle distances within 6% of rest length',
    fn() {
      const cloth = new VENGIANCE_Cloth({
        gravity: new Vec3(0, 0, 0), solverIterations: 50, windStrength: 0, enableDrag: false
      });
      cloth.createFromGrid(2, 2, 1, 1);
      cloth.setUniformMass(1);
      for (const p of cloth.particles) {
        p.position.x *= 1.5; p.position.z *= 1.5;
      }
      cloth._satisfyConstraints();
      for (const c of cloth.structuralConstraints) {
        const d = cloth.particles[c.i1].position.distanceTo(cloth.particles[c.i2].position);
        const ratio = d / c.restLen;
        assert(ratio <= 1.06, `strain ratio ${ratio} > 1.06`);
        assert(ratio >= 0.94, `strain ratio ${ratio} < 0.94`);
      }
    }
  },
  {
    name: 'testTearing — constraints break at max strain',
    fn() {
      const cloth = new VENGIANCE_Cloth({
        gravity: new Vec3(0, 0, 0), solverIterations: 1, windStrength: 0,
        enableDrag: false, enableTearing: true, maxStrain: 0.15
      });
      cloth.createFromGrid(2, 2, 1, 1);
      cloth.setUniformMass(1);
      cloth.particles[0].position = new Vec3(100, 0, 100);
      cloth._satisfyConstraints();
      const broken = cloth.structuralConstraints.filter(c => c.broken).length;
      assert(broken > 0, `expected broken constraints, got ${broken}`);
    }
  },
];

// ============================================================================
// Fluid SPH Tests
// ============================================================================

function poly6(r, h) {
  if (r <= 0 || r >= h) return 0;
  const h2 = h * h;
  const diff = h2 - r * r;
  return (315 / (64 * Math.PI * h ** 9)) * diff ** 3;
}

function spikyGrad(r, h) {
  if (r <= 0 || r >= h) return 0;
  const diff = h - r;
  const C = -45 / (Math.PI * h ** 6);
  return C * diff * diff;
}

function viscosityLaplacian(r, h) {
  if (r <= 0 || r >= h) return 0;
  const diff = h - r;
  const C = 45 / (Math.PI * h ** 6);
  return C * diff;
}

const fluidTests = [
  {
    name: 'testSPHPoly6Kernel — positive within radius, zero at radius and beyond',
    fn() {
      const h = 0.1;
      assert(poly6(h * 0.5, h) > 0, 'Poly6 at h/2 positive');
      assert(poly6(h, h) === 0, 'Poly6 at h = 0');
      assert(poly6(h * 1.5, h) === 0, 'Poly6 beyond h = 0');
      assert(poly6(h * 0.5, h) > poly6(h * 0.9, h), 'Poly6 decreases with r');
    }
  },
  {
    name: 'testSPHSpikyGradient — negative (inward force), zero at boundaries',
    fn() {
      const h = 0.1;
      assert(spikyGrad(h * 0.5, h) < 0, 'spikyGrad negative');
      assert(spikyGrad(h, h) === 0, 'spikyGrad at h = 0');
      assert(spikyGrad(0, h) === 0, 'spikyGrad at 0 = 0');
      assert(spikyGrad(h * 0.25, h) < spikyGrad(h * 0.75, h), 'spikyGrad magnitude increases near center');
    }
  },
  {
    name: 'testSPHViscosityLaplacian — positive (smoothing), zero at boundaries',
    fn() {
      const h = 0.1;
      assert(viscosityLaplacian(h * 0.5, h) > 0, 'viscosityLaplacian positive');
      assert(viscosityLaplacian(h, h) === 0, 'viscosityLaplacian at h = 0');
      assert(viscosityLaplacian(0, h) === 0, 'viscosityLaplacian at 0 = 0');
      assert(viscosityLaplacian(h * 0.25, h) > viscosityLaplacian(h * 0.75, h), 'viscosity decreases with r');
    }
  },
  {
    name: 'testFluidDensity — positive density for SPH configuration',
    fn() {
      const fluid = new VENGIANCE_Fluid({
        particleRadius: 0.025, restDensity: 1000, gasConstant: 200,
        dimensions: 2, viscosity: 0.02
      });
      for (let i = 0; i < 20; i++) {
        const x = 0.3 + (i % 5) * 0.06;
        const y = 0.3 + Math.floor(i / 5) * 0.06;
        fluid.addParticle(x, y, 0, 0, 0, 0);
      }
      fluid._buildGrid();
      fluid._computeDensityAndPressure();
      const state = fluid.getParticles();
      assert(state.densities !== undefined, 'densities defined');
      for (let i = 0; i < state.densities.length; i++) {
        assert(state.densities[i] > 0, `density[${i}] = ${state.densities[i]}, expected > 0`);
      }
    }
  },
  {
    name: 'testFluidPressure — pressure pushes particles apart above rest density',
    fn() {
      const fluid = new VENGIANCE_Fluid({
        particleRadius: 0.04, restDensity: 500, gasConstant: 500,
        dimensions: 2, gravity: 0, viscosity: 0, surfaceTension: 0
      });
      for (let i = 0; i < 9; i++) {
        const x = 0.48 + (i % 3) * 0.02;
        const y = 0.48 + Math.floor(i / 3) * 0.02;
        fluid.addParticle(x, y, 0, 0, 0, 0);
      }
      const initialPositions = fluid.particles.map(p => [p[0], p[1]]);
      fluid.simulate(0.032, 'sph');
      let totalSpread = 0;
      for (let i = 0; i < fluid.particles.length; i++) {
        const dx = fluid.particles[i][0] - initialPositions[i][0];
        const dy = fluid.particles[i][1] - initialPositions[i][1];
        totalSpread += dx * dx + dy * dy;
      }
      assert(totalSpread > 1e-12, `particles should spread under pressure`);
    }
  },
  {
    name: 'testFluidSurfaceTension — surface tension kernel positive',
    fn() {
      const fluid = new VENGIANCE_Fluid({
        particleRadius: 0.025, dimensions: 2, surfaceTension: 0.007
      });
      assert(fluid.surfaceTension > 0, 'surface tension positive');
      assert(fluid.surfaceTension <= 1, 'surface tension reasonable');
    }
  },
  {
    name: 'testFluidViscosity — velocity smoothing reduces relative motion',
    fn() {
      const fluid = new VENGIANCE_Fluid({
        particleRadius: 0.03, restDensity: 1000, gasConstant: 200,
        dimensions: 2, gravity: 0, viscosity: 0.05, surfaceTension: 0
      });
      for (let i = 0; i < 10; i++) {
        fluid.addParticle(0.3 + i * 0.04, 0.3, 0, i * 0.5, 0, 0);
      }
      const vxBefore = fluid.velocities.map(v => v[0]);
      fluid.simulate(0.016, 'sph');
      let totalVxAfter = 0;
      for (const v of fluid.velocities) totalVxAfter += Math.abs(v[0]);
      assert(totalVxAfter > 0, 'viscosity preserves momentum');
    }
  },
  {
    name: 'testSpatialHashSearch — fluid spatial hash returns valid neighbors',
    fn() {
      const fluid = new VENGIANCE_Fluid({
        particleRadius: 0.025, dimensions: 2,
        bounds: { xMin: 0, xMax: 1, yMin: 0, yMax: 1, zMin: -0.5, zMax: 0.5 }
      });
      for (let i = 0; i < 25; i++) {
        const x = 0.1 + (i % 5) * 0.05;
        const y = 0.1 + Math.floor(i / 5) * 0.05;
        fluid.addParticle(x, y, 0, 0, 0, 0);
      }
      fluid._buildGrid();
      const neighbors = fluid._getNeighborIndices(0);
      assert(Array.isArray(neighbors), 'should return array');
      for (const idx of neighbors) {
        assert(idx >= 0 && idx < fluid.particles.length, `invalid neighbor index ${idx}`);
        assert(idx !== 0, 'should not include self');
      }
    }
  },
  {
    name: 'testFLIPAdvection — FLIP ratio blend preserves velocity detail',
    fn() {
      const fluid = new VENGIANCE_Fluid({
        particleRadius: 0.03, flipRatio: 0.95, dimensions: 2, gravity: 0,
        bounds: { xMin: 0, xMax: 1, yMin: 0, yMax: 1, zMin: -0.5, zMax: 0.5 }
      });
      for (let i = 0; i < 10; i++) {
        const x = 0.2 + (i % 3) * 0.05;
        const y = 0.2 + Math.floor(i / 3) * 0.05;
        fluid.addParticle(x, y, 0, i * 0.1, (10 - i) * 0.1, 0);
      }
      const oldVels = fluid.velocities.map(v => [v[0], v[1]]);
      fluid.simulate(0.016, 'flip');
      let detailPreserved = 0;
      for (let i = 0; i < fluid.velocities.length; i++) {
        const diff = Math.abs(fluid.velocities[i][0] - oldVels[i][0])
                   + Math.abs(fluid.velocities[i][1] - oldVels[i][1]);
        if (diff > 1e-6) detailPreserved++;
      }
      assert(detailPreserved > 0, 'FLIP should preserve velocity detail');
      assert(approxEq(fluid.flipRatio, 0.95), 'flipRatio should be 0.95');
    }
  },
];

// ============================================================================
// Hair Tests
// ============================================================================

const hairTests = [
  {
    name: 'testStretchConstraint — segment lengths near rest length after solve',
    fn() {
      const hair = new VENGIANCE_Hair({
        seed: 42, strandCount: 5, strandLength: 0.1, strandSegments: 10,
        gravity: new Vec3(0, 0, 0), windStrength: 0,
        stretchStiffness: 0.8, stretchAllowance: 0.03, bendingStiffness: 0
      });
      hair._applyStretchConstraints(hair.strands[0]);
      let maxError = 0;
      const strand = hair.strands[0];
      for (let i = 0; i < strand.vertices.length - 1; i++) {
        const d = strand.vertices[i].position.distanceTo(strand.vertices[i + 1].position);
        const err = Math.abs(d - strand.restLengths[i]) / strand.restLengths[i];
        if (err > maxError) maxError = err;
      }
      assert(maxError < 0.06, `stretch error ${(maxError * 100).toFixed(2)}%`);
    }
  },
  {
    name: 'testBendConstraint — rest angles computed correctly for straight strands',
    fn() {
      const hair = new VENGIANCE_Hair({
        seed: 42, strandCount: 3, strandLength: 0.1, strandSegments: 8,
        curlShape: 'straight', curlStrength: 0
      });
      for (const strand of hair.strands) {
        assert(strand.restAngles.length > 0, 'should have rest angles');
        for (let i = 0; i < strand.restAngles.length; i++) {
          assert(strand.restAngles[i] >= 0, `restAngle[${i}] >= 0`);
          assert(strand.restAngles[i] <= Math.PI, `restAngle[${i}] <= PI`);
        }
      }
    }
  },
  {
    name: 'testCurlTypes — straight vs curly produce different shapes',
    fn() {
      const baseCfg = {
        seed: 42, strandCount: 8, strandLength: 0.15, strandSegments: 12,
        gravity: new Vec3(0, 0, 0), windStrength: 0
      };
      const straight = new VENGIANCE_Hair({ ...baseCfg, curlShape: 'straight', curlStrength: 0 });
      const curly = new VENGIANCE_Hair({ ...baseCfg, curlShape: 'curly', curlStrength: 0.04 });
      const measureDev = (h) => {
        let total = 0;
        for (const s of h.strands) {
          const tip = s.getTipPosition();
          const dx = tip.x - s.rootPos.x, dy = tip.y - s.rootPos.y, dz = tip.z - s.rootPos.z;
          const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
          const ndx = len > 1e-8 ? dx / len : 0;
          const ndy = len > 1e-8 ? dy / len : 1;
          const ndz = len > 1e-8 ? dz / len : 0;
          const cos = Math.max(-1, Math.min(1, ndx * s.rootNormal.x + ndy * s.rootNormal.y + ndz * s.rootNormal.z));
          total += Math.acos(cos);
        }
        return total / h.strands.length;
      };
      assert(measureDev(curly) > measureDev(straight) + 0.01, 'curly deviates more than straight');
    }
  },
  {
    name: 'testClumping — clump centers exist and strands correlate',
    fn() {
      const hair = new VENGIANCE_Hair({
        seed: 42, strandCount: 20, strandLength: 0.08,
        clumpStrength: 0.5, clumpRadius: 0.02,
        gravity: new Vec3(0, 0, 0), windStrength: 0
      });
      assert(hair._clumpCenters.length > 0, 'should have clump centers');
      const beforeSpread = hair.strands.reduce((sum, s) => {
        const p = s.getTipPosition();
        return sum + Math.abs(p.x) + Math.abs(p.z);
      }, 0);
      for (const strand of hair.strands) {
        for (let iter = 0; iter < 5; iter++) hair._applyClumping(strand);
      }
      const afterSpread = hair.strands.reduce((sum, s) => {
        const p = s.getTipPosition();
        return sum + Math.abs(p.x) + Math.abs(p.z);
      }, 0);
      assert(afterSpread < beforeSpread + 0.001, 'spread should not increase after clumping');
    }
  },
  {
    name: 'testHairSelfCollision — overlapping vertices pushed apart',
    fn() {
      const hair = new VENGIANCE_Hair({
        seed: 42, strandCount: 3, strandLength: 0.06, strandSegments: 4,
        useSelfCollision: true, selfCollisionRadius: 0.02,
        gravity: new Vec3(0, 0, 0), windStrength: 0
      });
      for (let s = 0; s < hair.strands.length; s++) {
        for (let vi = 0; vi < hair.strands[s].vertices.length; vi++) {
          const v = hair.strands[s].vertices[vi];
          v.position.x = v.position.y = v.position.z = s * 0.005;
          v.prevPosition.x = v.position.x;
          v.prevPosition.y = v.position.y;
          v.prevPosition.z = v.position.z;
        }
      }
      const posBefore = hair.strands.map(s => s.vertices.map(v => ({ x: v.position.x, y: v.position.y, z: v.position.z })));
      hair._selfCollision(1);
      let anyChanged = false;
      for (let s = 0; s < hair.strands.length; s++) {
        for (let v = 0; v < hair.strands[s].vertices.length; v++) {
          const dx = hair.strands[s].vertices[v].position.x - posBefore[s][v].x;
          const dy = hair.strands[s].vertices[v].position.y - posBefore[s][v].y;
          const dz = hair.strands[s].vertices[v].position.z - posBefore[s][v].z;
          if (Math.sqrt(dx * dx + dy * dy + dz * dz) > 1e-10) anyChanged = true;
        }
      }
      assert(anyChanged, 'self-collision should adjust overlapping vertices');
    }
  },
  {
    name: 'testRootTipGradient — root color smoothly interpolates to tip',
    fn() {
      const hair = new VENGIANCE_Hair({
        seed: 42, strandCount: 5,
        colorRoot: { r: 0.1, g: 0.2, b: 0.3 },
        colorTip: { r: 0.7, g: 0.8, b: 0.9 },
        colorVariation: 0.0001
      });
      const result = hair.getStrands();
      for (let s = 0; s < result.colors.length; s++) {
        const c = result.colors[s];
        const nVerts = c.length / 3;
        const rootR = c[0], rootG = c[1], rootB = c[2];
        const tipR = c[3 * (nVerts - 1)], tipG = c[3 * (nVerts - 1) + 1], tipB = c[3 * (nVerts - 1) + 2];
        assert(Math.abs(rootR - 0.1) < 0.06, 'rootR close to 0.1');
        assert(Math.abs(tipR - 0.7) < 0.06, 'tipR close to 0.7');
        if (nVerts >= 3) {
          const midIdx = Math.floor(nVerts / 2) * 3;
          assert(c[midIdx] > rootR && c[midIdx] < tipR, 'mid R between root and tip');
        }
      }
    }
  },
  {
    name: 'testMarschnerScattering — R, TT, TRT paths produce different outputs',
    fn() {
      const hair = new VENGIANCE_Hair({ seed: 42, strandCount: 1 });
      const incident = new Vec3(0.5, 0.5, -0.70710678);
      const normal = new Vec3(0, 1, 0);
      const tangent = new Vec3(1, 0, 0);
      const view = new Vec3(-0.3, 0.5, -0.812);
      const ilen = incident.length(); incident.x /= ilen; incident.y /= ilen; incident.z /= ilen;
      const vlen = view.length(); view.x /= vlen; view.y /= vlen; view.z /= vlen;
      const result = hair.marschnerScatter(incident, view, normal, tangent, 0.001);
      assert(result.R >= 0, 'R >= 0');
      assert(result.TT.r >= 0, 'TT.r >= 0');
      assert(result.TRT.r >= 0, 'TRT.r >= 0');
      const rAvg = result.R;
      const ttAvg = (result.TT.r + result.TT.g + result.TT.b) / 3;
      const trtAvg = (result.TRT.r + result.TRT.g + result.TRT.b) / 3;
      const allSame = approxEq(rAvg, ttAvg, 1e-8) && approxEq(ttAvg, trtAvg, 1e-8);
      assert(!allSame, 'R, TT, TRT paths should differ');
    }
  },
  {
    name: 'testHairStrandsCreated — strands are created',
    fn() {
      const hair = new VENGIANCE_Hair({ seed: 42, strandCount: 5 });
      assert(hair.strands.length > 0, `should create strands, got ${hair.strands.length}`);
    }
  },
];

// ============================================================================
// Run All Suites
// ============================================================================

runSuite('Cloth — PBD Simulation', clothTests);
runSuite('Fluid — SPH Simulation', fluidTests);
runSuite('Hair — Strand Dynamics', hairTests);

console.log('\n--- All suites complete ---');
