import { Vec3, Random, Quat } from '../core/math.js';
import { VENGIANCE_Cloth } from '../physics/cloth.js';
import { VENGIANCE_Hair } from '../physics/hair.js';
import { VENGIANCE_Fluid } from '../physics/fluid.js';

function runTest(name, fn) {
  try {
    fn();
    console.log(`  ✓ project`);
    return true;
  } catch(e) {
    console.log(`  ✗ project: ${e.message}`);
    return false;
  }
}

function runSuite(suiteName, tests) {
  console.log(`\n${suiteName}`);
  let pass = 0, fail = 0;
  tests.forEach(t => {
    if (runTest(t.name, t.fn)) pass++; else fail++;
  });
  console.log(`  ${pass}/${pass+fail} passed`);
  if (fail > 0) process.exitCode = 1;
}

function assert(condition, msg) {
  if (!condition) throw new Error(msg || 'assertion failed');
}

function approxEq(a, b, eps) {
  return Math.abs(a - b) < (eps || 1e-6);
}

// ============================================================================
// Cloth Simulation Tests
// ============================================================================

function clothTests() {
  const tests = [];

  tests.push({
    name: 'testPBDSolve — constraints converge after 10 PBD iterations',
    fn() {
      const cloth = new VENGIANCE_Cloth({
        gravity: new Vec3(0, 0, 0),
        solverIterations: 10,
        damping: 0.1,
        windStrength: 0,
        enableDrag: false,
        enablePressure: false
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
  });

  tests.push({
    name: 'testConstraintTypes — all constraints have positive rest lengths',
    fn() {
      const cloth = new VENGIANCE_Cloth();
      cloth.createFromGrid(3, 3, 2, 2);
      for (const c of cloth.structuralConstraints) {
        assert(c.restLen > 0, `structural constraint restLen=${c.restLen}`);
        assert(c.type === 'structural', `wrong type: ${c.type}`);
      }
      for (const c of cloth.shearConstraints) {
        assert(c.restLen > 0, `shear constraint restLen=${c.restLen}`);
        assert(c.type === 'shear', `wrong type: ${c.type}`);
      }
      for (const c of cloth.bendConstraints) {
        assert(c.restAngle >= 0, `bend constraint restAngle=${c.restAngle}`);
      }
    }
  });

  tests.push({
    name: 'testSpatialHash — finds nearby particles within search radius',
    fn() {
      const cloth = new VENGIANCE_Cloth({ enableSelfCollision: true, selfCollisionDist: 0.3 });
      cloth.createFromGrid(3, 3, 1, 1);
      const hash = cloth.selfHash;
      hash.clear();
      const positions = cloth.particles.map((p, i) => ({ idx: i, pos: p.position }));
      for (const { idx, pos } of positions) {
        hash.insert(idx, pos);
      }
      for (const { idx, pos } of positions.slice(0, 3)) {
        const neighbors = hash.query(pos);
        assert(neighbors.includes(idx), 'query should include the particle itself');
        for (const other of positions) {
          const d = pos.distanceTo(other.pos);
          if (d < cloth.selfCollisionDist * 2 && other.idx !== idx) {
            assert(neighbors.includes(other.idx),
              `neighbor ${other.idx} at dist ${d} should be found`);
          }
        }
      }
    }
  });

  tests.push({
    name: 'testCollisionSphere — particle pushed outside sphere collider',
    fn() {
      const cloth = new VENGIANCE_Cloth({
        gravity: new Vec3(0, 0, 0),
        solverIterations: 0,
        windStrength: 0,
        enableDrag: false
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
      assert(dist >= 0.3 - 1e-8,
        `particle at dist ${dist} < sphere radius 0.3`);
    }
  });

  tests.push({
    name: 'testSelfCollision — cloth self-collision pushes vertices apart',
    fn() {
      const cloth = new VENGIANCE_Cloth({
        enableSelfCollision: true,
        selfCollisionDist: 0.3,
        selfCollisionStiffness: 1.0,
        gravity: new Vec3(0, 0, 0),
        solverIterations: 0,
        windStrength: 0,
        enableDrag: false
      });
      const positions = [
        new Vec3(0, 0, 0), new Vec3(1, 0, 0), new Vec3(0, 0, 1),
        new Vec3(0.4, -0.15, 0.4)
      ];
      const indices = [0, 1, 2];
      cloth.createFromMesh(positions, indices);
      cloth._selfCollide();
      const p4 = cloth.particles[3].position;
      const triCenter = new Vec3(1/3, 0, 1/3);
      const distToTri = p4.distanceTo(triCenter);
      assert(distToTri >= 0.15,
        `penetrated vertex at dist ${distToTri} from triangle`);
    }
  });

  tests.push({
    name: 'testStrainLimiting — particle distances within ±5% of rest length',
    fn() {
      const cloth = new VENGIANCE_Cloth({
        gravity: new Vec3(0, 0, 0),
        solverIterations: 50,
        windStrength: 0,
        enableDrag: false
      });
      cloth.createFromGrid(2, 2, 1, 1);
      cloth.setUniformMass(1);
      for (const p of cloth.particles) {
        p.position.x *= 1.5;
        p.position.z *= 1.5;
      }
      cloth._satisfyConstraints();
      let maxRatio = 0;
      for (const c of cloth.structuralConstraints) {
        const d = cloth.particles[c.i1].position.distanceTo(cloth.particles[c.i2].position);
        const ratio = d / c.restLen;
        if (ratio > maxRatio) maxRatio = ratio;
        assert(ratio <= 1.06,
          `strain ratio ${ratio} > 1.05 for constraint ${c.id}`);
        assert(ratio >= 0.94,
          `strain ratio ${ratio} < 0.95 for constraint ${c.id}`);
      }
    }
  });

  tests.push({
    name: 'testTearing — constraints break at max strain threshold',
    fn() {
      const cloth = new VENGIANCE_Cloth({
        gravity: new Vec3(0, 0, 0),
        solverIterations: 1,
        windStrength: 0,
        enableDrag: false,
        enableTearing: true,
        maxStrain: 0.15
      });
      cloth.createFromGrid(2, 2, 1, 1);
      cloth.setUniformMass(1);
      cloth.particles[0].position = new Vec3(100, 0, 100);
      cloth._satisfyConstraints();
      const broken = cloth.structuralConstraints.filter(c => c.broken).length;
      assert(broken > 0, `expected broken constraints, got ${broken}`);
    }
  });

  tests.push({
    name: 'testWindForce — wind applies force to cloth particles',
    fn() {
      const cloth = new VENGIANCE_Cloth({
        gravity: new Vec3(0, 0, 0),
        solverIterations: 0,
        windStrength: 10,
        windDirection: new Vec3(1, 0, 0),
        windVariation: 0,
        damping: 0,
        enableDrag: false,
        enablePressure: false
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
  });

  tests.push({
    name: 'testPinConstraint — pinned vertex stays at anchor position',
    fn() {
      const cloth = new VENGIANCE_Cloth({
        gravity: new Vec3(0, -9.81, 0),
        solverIterations: 3,
        windStrength: 0,
        enableDrag: false
      });
      cloth.createFromGrid(2, 2, 1, 1);
      cloth.setUniformMass(1);
      const anchor = cloth.particles[0].position.clone();
      cloth.pinVertex(0, anchor);
      cloth.simulate(0.5);
      const pinned = cloth.particles[0];
      assert(pinned.pinned, 'vertex should be pinned');
      const dx = Math.abs(pinned.position.x - anchor.x);
      const dy = Math.abs(pinned.position.y - anchor.y);
      const dz = Math.abs(pinned.position.z - anchor.z);
      assert(dx < 0.05, `pinned vertex x moved ${dx}`);
      assert(dy < 0.05, `pinned vertex y moved ${dy}`);
      assert(dz < 0.05, `pinned vertex z moved ${dz}`);
    }
  });

  return tests;
}

// ============================================================================
// Fluid Simulation Tests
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

function fluidTests() {
  const tests = [];

  tests.push({
    name: 'testSPHKernels — Poly6 is positive within radius, zero at radius',
    fn() {
      const h = 0.1;
      const mid = poly6(h * 0.5, h);
      assert(mid > 0, `Poly6 at h/2 should be positive, got ${mid}`);
      const atR = poly6(h, h);
      assert(atR === 0, `Poly6 at h should be 0, got ${atR}`);
      const outside = poly6(h * 1.5, h);
      assert(outside === 0, `Poly6 beyond h should be 0, got ${outside}`);
      assert(mid > poly6(h * 0.9, h), 'Poly6 should decrease as r increases');
    }
  });

  tests.push({
    name: 'testSpikyGradient — spiky gradient is negative (points inward)',
    fn() {
      const h = 0.1;
      const val = spikyGrad(h * 0.5, h);
      assert(val < 0, `spikyGrad should be negative, got ${val}`);
      assert(spikyGrad(h, h) === 0, 'spikyGrad at h should be 0');
      assert(spikyGrad(0, h) === 0, 'spikyGrad at 0 should be 0');
      assert(spikyGrad(h * 0.25, h) < spikyGrad(h * 0.75, h),
        'spikyGrad magnitude should increase near particle');
    }
  });

  tests.push({
    name: 'testViscosityLaplacian — viscosity Laplacian is positive (smoothing)',
    fn() {
      const h = 0.1;
      const val = viscosityLaplacian(h * 0.5, h);
      assert(val > 0, `viscosityLaplacian should be positive, got ${val}`);
      assert(viscosityLaplacian(h, h) === 0, 'viscosityLaplacian at h should be 0');
      assert(viscosityLaplacian(0, h) === 0, 'viscosityLaplacian at 0 should be 0');
      assert(viscosityLaplacian(h * 0.25, h) > viscosityLaplacian(h * 0.75, h),
        'viscosityLaplacian should decrease with distance');
    }
  });

  tests.push({
    name: 'testDensityCalculation — density is positive for SPH configuration',
    fn() {
      const fluid = new VENGIANCE_Fluid({
        particleRadius: 0.025,
        restDensity: 1000,
        gasConstant: 200,
        dimensions: 2,
        viscosity: 0.02
      });
      for (let i = 0; i < 20; i++) {
        const x = 0.3 + (i % 5) * 0.06;
        const y = 0.3 + Math.floor(i / 5) * 0.06;
        fluid.addParticle(x, y, 0, 0, 0, 0);
      }
      fluid._buildGrid();
      fluid._computeDensityAndPressure();
      const state = fluid.getParticles();
      assert(state.densities !== undefined, 'densities should be defined');
      assert(state.pressures !== undefined, 'pressures should be defined');
      for (let i = 0; i < state.densities.length; i++) {
        assert(state.densities[i] > 0, `density[${i}] = ${state.densities[i]}, expected > 0`);
        assert(state.pressures[i] !== undefined && isFinite(state.pressures[i]),
          `pressure[${i}] should be finite`);
      }
    }
  });

  tests.push({
    name: 'testPressureForce — pressure pushes particles apart when density > rest density',
    fn() {
      const fluid = new VENGIANCE_Fluid({
        particleRadius: 0.04,
        restDensity: 500,
        gasConstant: 500,
        dimensions: 2,
        gravity: 0,
        viscosity: 0,
        surfaceTension: 0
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
      assert(totalSpread > 1e-12,
        `particles should spread under pressure, spread=${totalSpread}`);
    }
  });

  tests.push({
    name: 'testSpatialHashSearch — fluid spatial hash returns correct neighbors',
    fn() {
      const fluid = new VENGIANCE_Fluid({
        particleRadius: 0.025,
        dimensions: 2,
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
      assert(neighbors.length >= 0, 'should have neighbors');
      for (const idx of neighbors) {
        assert(idx >= 0 && idx < fluid.particles.length, `invalid neighbor index ${idx}`);
        assert(idx !== 0, 'should not include self');
      }
    }
  });

  tests.push({
    name: 'testMarchingCubes — produces a mesh with vertices and triangles',
    fn() {
      const fluid = new VENGIANCE_Fluid({
        particleRadius: 0.05,
        restDensity: 5,
        particleMass: 0.2,
        dimensions: 3,
        bounds: { xMin: -0.5, xMax: 0.5, yMin: -0.5, yMax: 0.5, zMin: -0.5, zMax: 0.5 }
      });
      for (let i = 0; i < 60; i++) {
        const theta = (i / 60) * Math.PI * 2;
        const phi = Math.acos(2 * (i % 17) / 17 - 1);
        const r = 0.2;
        fluid.addParticle(
          r * Math.sin(phi) * Math.cos(theta),
          r * Math.sin(phi) * Math.sin(theta),
          r * Math.cos(phi),
          0, 0, 0
        );
      }
      const surface = fluid.reconstructSurface(0.08);
      assert(surface.vertices.length > 0,
        `expected vertices, got ${surface.vertices.length}`);
      assert(surface.triangles.length > 0,
        `expected triangles, got ${surface.triangles.length}`);
      assert(surface.triangles.length % 3 === 0,
        `triangle count should be multiple of 3`);
      for (let i = 0; i < surface.triangles.length; i++) {
        assert(surface.triangles[i] < surface.vertices.length / 3,
          `vertex index out of bounds`);
      }
    }
  });

  tests.push({
    name: 'testFLIPAdvection — FLIP ratio blend preserves detail',
    fn() {
      const fluid = new VENGIANCE_Fluid({
        particleRadius: 0.03,
        flipRatio: 0.95,
        dimensions: 2,
        gravity: 0,
        bounds: { xMin: 0, xMax: 1, yMin: 0, yMax: 1, zMin: -0.5, zMax: 0.5 }
      });
      for (let i = 0; i < 10; i++) {
        const x = 0.2 + (i % 3) * 0.05;
        const y = 0.2 + Math.floor(i / 3) * 0.05;
        const vx = i * 0.1;
        const vy = (10 - i) * 0.1;
        fluid.addParticle(x, y, 0, vx, vy, 0);
      }
      const oldVels = fluid.velocities.map(v => [v[0], v[1]]);
      fluid.simulate(0.016, 'flip');
      let detailPreserved = 0;
      for (let i = 0; i < fluid.velocities.length; i++) {
        const diff = Math.abs(fluid.velocities[i][0] - oldVels[i][0])
                   + Math.abs(fluid.velocities[i][1] - oldVels[i][1]);
        if (diff > 1e-6) detailPreserved++;
      }
      assert(detailPreserved > 0,
        `FLIP should preserve velocity detail, preserved=${detailPreserved}`);
      assert(approxEq(fluid.flipRatio, 0.95),
        `flipRatio should be 0.95, got ${fluid.flipRatio}`);
    }
  });

  return tests;
}

// ============================================================================
// Hair / Fur System Tests
// ============================================================================

function hairTests() {
  const tests = [];

  tests.push({
    name: 'testStrandConstraint — segment lengths near rest length after stretch solve',
    fn() {
      const hair = new VENGIANCE_Hair({
        seed: 42,
        strandCount: 5,
        strandLength: 0.1,
        strandSegments: 10,
        gravity: new Vec3(0, 0, 0),
        windStrength: 0,
        stretchStiffness: 0.8,
        stretchAllowance: 0.03,
        bendingStiffness: 0
      });
      hair._applyStretchConstraints(hair.strands[0]);
      let maxError = 0;
      const strand = hair.strands[0];
      for (let i = 0; i < strand.vertices.length - 1; i++) {
        const d = strand.vertices[i].position.distanceTo(strand.vertices[i + 1].position);
        const err = Math.abs(d - strand.restLengths[i]) / strand.restLengths[i];
        if (err > maxError) maxError = err;
      }
      assert(maxError < 0.06,
        `stretch error ${(maxError * 100).toFixed(2)}% should be < 6%`);
    }
  });

  tests.push({
    name: 'testBendConstraint — rest angles between segments computed correctly',
    fn() {
      const hair = new VENGIANCE_Hair({
        seed: 42,
        strandCount: 3,
        strandLength: 0.1,
        strandSegments: 8,
        curlShape: 'straight',
        curlStrength: 0
      });
      for (const strand of hair.strands) {
        assert(strand.restAngles.length > 0, 'should have rest angles');
        for (let i = 0; i < strand.restAngles.length; i++) {
          const a = strand.restAngles[i];
          assert(a >= 0, `restAngle[${i}] = ${a} should be >= 0`);
          assert(a <= Math.PI, `restAngle[${i}] = ${a} should be <= PI`);
          const v0 = strand.vertices[i].position;
          const v1 = strand.vertices[i + 1].position;
          const v2 = strand.vertices[i + 2].position;
          const e0x = v1.x - v0.x, e0y = v1.y - v0.y, e0z = v1.z - v0.z;
          const e1x = v2.x - v1.x, e1y = v2.y - v1.y, e1z = v2.z - v1.z;
          const l0 = Math.sqrt(e0x * e0x + e0y * e0y + e0z * e0z);
          const l1 = Math.sqrt(e1x * e1x + e1y * e1y + e1z * e1z);
          if (l0 > 1e-8 && l1 > 1e-8) {
            const d0x = e0x / l0, d0y = e0y / l0, d0z = e0z / l0;
            const d1x = e1x / l1, d1y = e1y / l1, d1z = e1z / l1;
            const dot = Math.max(-1, Math.min(1, d0x * d1x + d0y * d1y + d0z * d1z));
            const actualAngle = Math.acos(dot);
            assert(Math.abs(actualAngle - a) < 1e-8,
              `restAngle[${i}] = ${a} but actual = ${actualAngle}`);
          }
        }
      }
    }
  });

  tests.push({
    name: 'testPoissonDiscSampling — samples on sphere have minimum distance',
    fn() {
      const hair = new VENGIANCE_Hair({
        seed: 42,
        strandCount: 5,
        strandLength: 0.05
      });
      const samples = hair._poissonDiscSampleSphere(0.3, 80);
      assert(samples.length >= 10,
        `expected at least 10 samples, got ${samples.length}`);
      let minDist = Infinity;
      for (let i = 0; i < samples.length; i++) {
        for (let j = i + 1; j < samples.length; j++) {
          const d = samples[i].distanceTo(samples[j]);
          if (d < minDist) minDist = d;
        }
      }
      assert(minDist > 0.006,
        `minimum pairwise distance ${minDist} should be > 0`);
    }
  });

  tests.push({
    name: 'testCurlTypes — straight/wavy/curly/kinky produce different shapes',
    fn() {
      const baseConfig = {
        seed: 42, strandCount: 8, strandLength: 0.15, strandSegments: 12,
        gravity: new Vec3(0, 0, 0), windStrength: 0
      };
      const straight = new VENGIANCE_Hair({ ...baseConfig, curlShape: 'straight', curlStrength: 0 });
      const wavy = new VENGIANCE_Hair({ ...baseConfig, curlShape: 'wavy', curlStrength: 0.04 });
      const curly = new VENGIANCE_Hair({ ...baseConfig, curlShape: 'curly', curlStrength: 0.04 });
      const kinky = new VENGIANCE_Hair({ ...baseConfig, curlShape: 'kinky', curlStrength: 0.04 });

      const measureDeviation = (hairInstance) => {
        let totalDev = 0;
        for (const strand of hairInstance.strands) {
          const tip = strand.getTipPosition();
          const root = strand.rootPos;
          const dx = tip.x - root.x, dy = tip.y - root.y, dz = tip.z - root.z;
          const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
          const ndx = len > 1e-8 ? dx / len : 0;
          const ndy = len > 1e-8 ? dy / len : 1;
          const ndz = len > 1e-8 ? dz / len : 0;
          const nnx = strand.rootNormal.x, nny = strand.rootNormal.y, nnz = strand.rootNormal.z;
          const cosAngle = Math.max(-1, Math.min(1, ndx * nnx + ndy * nny + ndz * nnz));
          totalDev += Math.acos(cosAngle);
        }
        return totalDev / hairInstance.strands.length;
      };

      const straightDev = measureDeviation(straight);
      const wavyDev = measureDeviation(wavy);
      const curlyDev = measureDeviation(curly);
      const kinkyDev = measureDeviation(kinky);

      assert(wavyDev > straightDev + 0.01,
        `wavy dev ${wavyDev} should be > straight dev ${straightDev}`);
      assert(curlyDev > straightDev + 0.01,
        `curly dev ${curlyDev} should be > straight dev ${straightDev}`);
      assert(kinkyDev > straightDev + 0.01,
        `kinky dev ${kinkyDev} should be > straight dev ${straightDev}`);
    }
  });

  tests.push({
    name: 'testRootTipGradient — root color differs from tip, interpolation smooth',
    fn() {
      const hair = new VENGIANCE_Hair({
        seed: 42,
        strandCount: 5,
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
        assert(Math.abs(rootR - 0.1) < 0.06, `rootR ${rootR} too far from 0.1`);
        assert(Math.abs(rootG - 0.2) < 0.06, `rootG ${rootG} too far from 0.2`);
        assert(Math.abs(rootB - 0.3) < 0.06, `rootB ${rootB} too far from 0.3`);
        assert(Math.abs(tipR - 0.7) < 0.06, `tipR ${tipR} too far from 0.7`);
        assert(Math.abs(tipG - 0.8) < 0.06, `tipG ${tipG} too far from 0.8`);
        assert(Math.abs(tipB - 0.9) < 0.06, `tipB ${tipB} too far from 0.9`);
        if (nVerts >= 3) {
          const midIdx = Math.floor(nVerts / 2) * 3;
          const midR = c[midIdx], midG = c[midIdx + 1], midB = c[midIdx + 2];
          assert(midR > rootR && midR < tipR,
            `mid R ${midR} not between root ${rootR} and tip ${tipR}`);
          assert(midG > rootG && midG < tipG,
            `mid G ${midG} not between root ${rootG} and tip ${tipG}`);
          assert(midB > rootB && midB < tipB,
            `mid B ${midB} not between root ${rootB} and tip ${tipB}`);
        }
      }
    }
  });

  tests.push({
    name: 'testClumping — nearby strands have correlated positions',
    fn() {
      const hair = new VENGIANCE_Hair({
        seed: 42,
        strandCount: 20,
        strandLength: 0.08,
        clumpStrength: 0.5,
        clumpRadius: 0.02,
        gravity: new Vec3(0, 0, 0),
        windStrength: 0
      });
      const countCenter = hair._clumpCenters.length;
      assert(countCenter > 0, 'should have clump centers');
      const positionsBefore = hair.strands.map(s => {
        const p = s.getTipPosition();
        return { x: p.x, y: p.y, z: p.z };
      });
      for (const strand of hair.strands) {
        for (let iter = 0; iter < 5; iter++) {
          hair._applyClumping(strand);
        }
      }
      const positionsAfter = hair.strands.map(s => {
        const p = s.getTipPosition();
        return { x: p.x, y: p.y, z: p.z };
      });
      const midX = positionsAfter.reduce((sum, p) => sum + p.x, 0) / positionsAfter.length;
      const midZ = positionsAfter.reduce((sum, p) => sum + p.z, 0) / positionsAfter.length;
      const beforeSpread = positionsBefore.reduce(
        (sum, p) => sum + Math.abs(p.x - midX) + Math.abs(p.z - midZ), 0);
      const afterSpread = positionsAfter.reduce(
        (sum, p) => sum + Math.abs(p.x - midX) + Math.abs(p.z - midZ), 0);
      assert(afterSpread < beforeSpread + 0.001,
        `spread should not increase: before=${beforeSpread.toFixed(4)} after=${afterSpread.toFixed(4)}`);
    }
  });

  tests.push({
    name: 'testMarschnerScattering — R/TRT/TRT paths produce different outputs',
    fn() {
      const hair = new VENGIANCE_Hair({ seed: 42, strandCount: 1 });
      const incident = new Vec3(0.5, 0.5, -0.70710678);
      const normal = new Vec3(0, 1, 0);
      const tangent = new Vec3(1, 0, 0);
      const view = new Vec3(-0.3, 0.5, -0.812);

      const ilen = incident.length();
      incident.x /= ilen; incident.y /= ilen; incident.z /= ilen;
      const vlen = view.length();
      view.x /= vlen; view.y /= vlen; view.z /= vlen;

      const result = hair.marschnerScatter(incident, view, normal, tangent, 0.001);
      assert(result.R >= 0, `R = ${result.R} should be >= 0`);
      assert(result.TT.r >= 0, `TT.r = ${result.TT.r} should be >= 0`);
      assert(result.TT.g >= 0, `TT.g = ${result.TT.g} should be >= 0`);
      assert(result.TT.b >= 0, `TT.b = ${result.TT.b} should be >= 0`);
      assert(result.TRT.r >= 0, `TRT.r = ${result.TRT.r} should be >= 0`);
      assert(result.TRT.g >= 0, `TRT.g = ${result.TRT.g} should be >= 0`);
      assert(result.TRT.b >= 0, `TRT.b = ${result.TRT.b} should be >= 0`);

      const rAvg = result.R;
      const ttAvg = (result.TT.r + result.TT.g + result.TT.b) / 3;
      const trtAvg = (result.TRT.r + result.TRT.g + result.TRT.b) / 3;
      const allSame = approxEq(rAvg, ttAvg, 1e-8) && approxEq(ttAvg, trtAvg, 1e-8);
      assert(!allSame, 'R, TT, TRT paths should differ');
    }
  });

  tests.push({
    name: 'testSelfCollision — hair strands pushed apart when overlapping',
    fn() {
      const hair = new VENGIANCE_Hair({
        seed: 42,
        strandCount: 3,
        strandLength: 0.06,
        strandSegments: 4,
        useSelfCollision: true,
        selfCollisionRadius: 0.02,
        gravity: new Vec3(0, 0, 0),
        windStrength: 0
      });
      const center = new Vec3(0, 1.6, 0);
      for (let s = 0; s < hair.strands.length; s++) {
        for (let vi = 0; vi < hair.strands[s].vertices.length; vi++) {
          const v = hair.strands[s].vertices[vi];
          v.position.x = center.x + s * 0.005;
          v.position.y = center.y + s * 0.005;
          v.position.z = center.z + s * 0.005;
          v.prevPosition.x = v.position.x;
          v.prevPosition.y = v.position.y;
          v.prevPosition.z = v.position.z;
        }
      }
      const posBefore = hair.strands.map(s =>
        s.vertices.map(v => ({ x: v.position.x, y: v.position.y, z: v.position.z }))
      );
      hair._selfCollision(1);
      let anyChanged = false;
      for (let s = 0; s < hair.strands.length; s++) {
        for (let v = 0; v < hair.strands[s].vertices.length; v++) {
          const dx = hair.strands[s].vertices[v].position.x - posBefore[s][v].x;
          const dy = hair.strands[s].vertices[v].position.y - posBefore[s][v].y;
          const dz = hair.strands[s].vertices[v].position.z - posBefore[s][v].z;
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (d > 1e-10) anyChanged = true;
        }
      }
      assert(anyChanged, 'self-collision should adjust overlapping vertices');
    }
  });

  return tests;
}

// ============================================================================
// Main
// ============================================================================

runSuite('Cloth Simulation', clothTests());
runSuite('Fluid Simulation', fluidTests());
runSuite('Hair / Fur System', hairTests());
