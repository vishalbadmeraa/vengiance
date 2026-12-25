// ============================================================================
// VENGIANCE Reality Generation Engine — Inverse Kinematics Solver
// ============================================================================
// Pure JavaScript, zero dependencies (uses Vec3/Quat from math.js).
// Solvers: FABRIK, CCD, Jacobian Transpose, Jacobian DLS, Two-Bone Analytical
// ============================================================================

import { Vec3, Quat } from './math.js';

// ────────────────────────────────────────────────────────────────────────────
// IK Joint
// ────────────────────────────────────────────────────────────────────────────

class IKJoint {
  constructor(options = {}) {
    this.position = options.position ? options.position.clone() : new Vec3(0, 0, 0);
    this.rotation = options.rotation ? options.rotation.clone() : new Quat(0, 0, 0, 1);
    this.length = options.length || 1;
    this.minAngle = options.minAngle !== undefined ? options.minAngle : -Math.PI;
    this.maxAngle = options.maxAngle !== undefined ? options.maxAngle : Math.PI;
    this.coneAngle = options.coneAngle !== undefined ? options.coneAngle : Math.PI;
    this.stiffness = options.stiffness || 0;
    this.worldPosition = this.position.clone();
    this.worldRotation = this.rotation.clone();
    this.children = [];
  }

  clone() {
    const j = new IKJoint({
      position: this.position.clone(),
      rotation: this.rotation.clone(),
      length: this.length,
      minAngle: this.minAngle,
      maxAngle: this.maxAngle,
      coneAngle: this.coneAngle,
      stiffness: this.stiffness
    });
    for (const c of this.children) j.children.push(c.clone());
    return j;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// IK Chain
// ────────────────────────────────────────────────────────────────────────────

class IKChain {
  constructor(options = {}) {
    this.joints = options.joints || [];
    this.rootIndex = options.rootIndex || 0;
    this.endIndex = options.endIndex !== undefined ? options.endIndex : this.joints.length - 1;
    this.priority = options.priority || 0;
    this.stretch = options.stretch || 0;
    this.name = options.name || 'chain';
  }

  get root() { return this.joints[this.rootIndex]; }
  get end() { return this.joints[this.endIndex]; }

  get length() {
    let total = 0;
    for (let i = this.rootIndex; i < this.endIndex; i++) {
      total += this.joints[i].length;
    }
    return total;
  }

  get jointCount() {
    return this.endIndex - this.rootIndex + 1;
  }

  getEndEffectorPosition() {
    let pos = this.joints[this.rootIndex].worldPosition.clone();
    for (let i = this.rootIndex; i <= this.endIndex; i++) {
      const j = this.joints[i];
      pos = j.worldPosition.clone();
    }
    return pos;
  }

  computeWorldTransforms() {
    const root = this.joints[this.rootIndex];
    root.worldPosition.copy(root.position);
    root.worldRotation.copy(root.rotation);
    for (let i = this.rootIndex + 1; i <= this.endIndex; i++) {
      const j = this.joints[i];
      const parent = this.joints[i - 1];
      const localPos = j.position.clone().applyQuat(parent.worldRotation);
      j.worldPosition.copy(parent.worldPosition).add(localPos);
      j.worldRotation.copy(parent.worldRotation).multiply(j.rotation);
    }
  }
}

// ────────────────────────────────────────────────────────────────────────────
// VENGIANCE_IK — Master IK Solver
// ────────────────────────────────────────────────────────────────────────────

class VENGIANCE_IK {
  constructor(options = {}) {
    this.chains = [];
    this.target = options.target ? options.target.clone() : new Vec3(0, 0, 0);
    this.poleVector = options.poleVector ? options.poleVector.clone() : new Vec3(0, 1, 0);
    this.maxIterations = options.maxIterations || 100;
    this.convergenceThreshold = options.convergenceThreshold || 0.001;
    this.angleStepClamp = options.angleStepClamp || Math.PI / 4;
    this.damping = options.damping || 0.01;
    this.lerpSpeed = options.lerpSpeed || 0.1;
    this.globalStretch = options.globalStretch || 0;
    this.targetHistory = [];
    this.maxTargetHistory = 10;
    this.debug = options.debug || false;
    this.debugLog = [];
    this.iterations = 0;
    this.error = Infinity;
    this.converged = false;
  }

  // ─── Chain Management ──────────────────────────────────────────────────

  addChain(chain) {
    this.chains.push(chain);
    this.chains.sort((a, b) => a.priority - b.priority);
    return this;
  }

  removeChain(name) {
    this.chains = this.chains.filter(c => c.name !== name);
    return this;
  }

  getChain(name) {
    return this.chains.find(c => c.name === name);
  }

  clearChains() {
    this.chains = [];
    return this;
  }

  // ─── Target Management ─────────────────────────────────────────────────

  setTarget(pos) {
    this.target.copy(pos);
    return this;
  }

  setPoleVector(v) {
    this.poleVector.copy(v).normalize();
    return this;
  }

  updateTargetSmooth(pos, dt) {
    this.target.lerp(pos, 1 - Math.exp(-this.lerpSpeed * dt));
    return this;
  }

  recordTargetHistory() {
    this.targetHistory.push(this.target.clone());
    if (this.targetHistory.length > this.maxTargetHistory) {
      this.targetHistory.shift();
    }
  }

  predictTarget(dt) {
    if (this.targetHistory.length < 2) return this.target;
    const last = this.targetHistory[this.targetHistory.length - 1];
    const prev = this.targetHistory[this.targetHistory.length - 2];
    const vel = new Vec3(
      last.x - prev.x,
      last.y - prev.y,
      last.z - prev.z
    );
    return new Vec3(
      last.x + vel.x * dt,
      last.y + vel.y * dt,
      last.z + vel.z * dt
    );
  }

  // ─── Utility ───────────────────────────────────────────────────────────

  _clampAngle(angle, min, max) {
    if (angle < min) return min;
    if (angle > max) return max;
    return angle;
  }

  _clampToCone(dir, coneDir, coneAngle) {
    const angle = Math.acos(Math.max(-1, Math.min(1, dir.dot(coneDir))));
    if (angle <= coneAngle) return dir;
    const axis = new Vec3().copy(coneDir).cross(dir).normalize();
    if (axis.length() < 1e-8) return coneDir.clone();
    const q = new Quat().setFromAxisAngle(axis, angle - coneAngle);
    const result = dir.clone().applyQuat(q);
    return result;
  }

  _applyStretch(joints, rootIdx, endIdx, targetDist, chainLen) {
    const maxStretch = chainLen * (1 + this.globalStretch);
    if (targetDist <= maxStretch) return false;
    const overExtension = targetDist - chainLen;
    const count = endIdx - rootIdx;
    if (count <= 0) return false;
    const perJoint = overExtension / count;
    for (let i = rootIdx; i < endIdx; i++) {
      joints[i].length += perJoint;
    }
    return true;
  }

  // ─── FABRIK Solver ─────────────────────────────────────────────────────

  solveFABRIK(chain, target) {
    const joints = chain.joints;
    const rootIdx = chain.rootIndex;
    const endIdx = chain.endIndex;
    const count = endIdx - rootIdx + 1;
    const threshold = this.convergenceThreshold;
    const maxIter = this.maxIterations;
    const stretch = chain.stretch || this.globalStretch;

    const positions = [];
    for (let i = rootIdx; i <= endIdx; i++) {
      positions.push(joints[i].worldPosition.clone());
    }

    const rootPos = positions[0].clone();
    const tolerance = threshold;

    let iter = 0;
    for (; iter < maxIter; iter++) {
      const endEff = positions[positions.length - 1];
      const diff = target.distanceTo(endEff);
      if (diff < tolerance) break;

      // Forward reaching: move end-effector to target
      positions[positions.length - 1].copy(target);
      for (let i = positions.length - 2; i >= 0; i--) {
        const cur = positions[i];
        const next = positions[i + 1];
        const dir = new Vec3().copy(cur).sub(next).normalize();
        const boneLen = joints[rootIdx + i].length;
        cur.copy(next).add(dir.scale(boneLen));
        dir.scale(1 / dir.length());
      }

      // Backward reaching: move root back to original
      positions[0].copy(rootPos);
      for (let i = 1; i < positions.length; i++) {
        const prev = positions[i - 1];
        const cur = positions[i];
        const dir = new Vec3().copy(cur).sub(prev).normalize();
        const boneLen = joints[rootIdx + i - 1].length;
        cur.copy(prev).add(dir.scale(boneLen));
      }

      // Apply stretch if enabled and needed
      if (stretch > 0) {
        const chainLen = chain.length;
        const targetDist = target.distanceTo(rootPos);
        if (targetDist > chainLen) {
          const maxLen = chainLen * (1 + stretch);
          if (targetDist <= maxLen) {
            const scale = targetDist / chainLen;
            for (let i = 1; i < positions.length; i++) {
              const prev = positions[i - 1];
              const cur = positions[i];
              const dir = new Vec3().copy(cur).sub(prev);
              const len = dir.length();
              if (len > 1e-8) {
                dir.normalize();
                const newLen = joints[rootIdx + i - 1].length * scale;
                cur.copy(prev).add(dir.scale(newLen));
              }
            }
          }
        }
      }
    }

    // Enforce joint constraints (cone, min/max angles)
    this._enforceConstraints(positions, joints, rootIdx);

    // Write back positions and compute rotations
    for (let i = 0; i < positions.length; i++) {
      joints[rootIdx + i].worldPosition.copy(positions[i]);
    }
    this._updateJointRotations(joints, rootIdx, endIdx);

    const finalError = target.distanceTo(joints[endIdx].worldPosition);
    this.iterations = iter;
    this.error = finalError;
    this.converged = finalError < threshold;
    return this.converged;
  }

  _enforceConstraints(positions, joints, rootIdx) {
    for (let i = 1; i < positions.length; i++) {
      const j = joints[rootIdx + i];
      const parentPos = positions[i - 1];
      const curPos = positions[i];
      const dir = new Vec3().copy(curPos).sub(parentPos);
      if (dir.length() < 1e-8) continue;

      // Cone constraint relative to parent's world rotation
      const parentRot = joints[rootIdx + i - 1].worldRotation;
      const localDir = dir.clone().normalize();
      const defaultDir = new Vec3(0, 0, 1).applyQuat(parentRot);
      const constrained = this._clampToCone(localDir, defaultDir, j.coneAngle);
      const boneLen = j.length;
      positions[i].copy(parentPos).add(constrained.scale(boneLen));
    }
  }

  _updateJointRotations(joints, rootIdx, endIdx) {
    for (let i = rootIdx; i < endIdx; i++) {
      const j = joints[i];
      const child = joints[i + 1];
      const dir = new Vec3().copy(child.worldPosition).sub(j.worldPosition);
      if (dir.length() < 1e-8) continue;
      const defaultDir = new Vec3(0, 0, 1);
      const q = new Quat();
      const from = defaultDir.clone();
      const to = dir.clone().normalize();
      const dot = from.dot(to);
      if (Math.abs(dot - (-1)) < 1e-6) {
        q.setFromAxisAngle(new Vec3(1, 0, 0), Math.PI);
      } else if (Math.abs(dot - 1) < 1e-6) {
        q.identity();
      } else {
        const axis = new Vec3().copy(from).cross(to).normalize();
        const angle = Math.acos(Math.max(-1, Math.min(1, dot)));
        q.setFromAxisAngle(axis, angle);
      }
      j.rotation.copy(q);
      j.worldRotation.copy(q);
      if (i > rootIdx) {
        j.worldRotation.copy(joints[i - 1].worldRotation).multiply(q);
      }
    }
  }

  // ─── CCD Solver ────────────────────────────────────────────────────────

  solveCCD(chain, target) {
    const joints = chain.joints;
    const rootIdx = chain.rootIndex;
    const endIdx = chain.endIndex;
    const threshold = this.convergenceThreshold;
    const maxIter = this.maxIterations;
    const stepClamp = this.angleStepClamp;

    chain.computeWorldTransforms();
    let endPos = joints[endIdx].worldPosition.clone();
    let error = target.distanceTo(endPos);
    let iter = 0;

    for (; iter < maxIter && error > threshold; iter++) {
      for (let i = endIdx - 1; i >= rootIdx; i--) {
        const j = joints[i];
        const child = joints[i + 1];
        const jointPos = j.worldPosition;
        endPos = joints[endIdx].worldPosition;

        const toEnd = new Vec3().copy(endPos).sub(jointPos);
        const toTarget = new Vec3().copy(target).sub(jointPos);

        const toEndLen = toEnd.length();
        const toTargetLen = toTarget.length();
        if (toEndLen < 1e-8 || toTargetLen < 1e-8) continue;

        const toEndNorm = toEnd.clone().normalize();
        const toTargetNorm = toTarget.clone().normalize();

        const dot = Math.max(-1, Math.min(1, toEndNorm.dot(toTargetNorm)));
        let angle = Math.acos(dot);
        if (angle < 1e-6) continue;

        angle = Math.min(angle, stepClamp);

        // Apply stiffness dampening
        const stiffness = j.stiffness;
        if (stiffness > 0) {
          angle *= (1 - stiffness * 0.5);
        }

        const axis = new Vec3().copy(toEndNorm).cross(toTargetNorm).normalize();
        if (axis.length() < 1e-8) continue;

        // Apply cone constraint
        const parentRot = i > rootIdx ? joints[i - 1].worldRotation : new Quat(0, 0, 0, 1);
        const defaultDir = new Vec3(0, 0, 1).applyQuat(parentRot);
        const worldAxis = new Vec3().copy(axis).applyQuat(parentRot.conjugate());
        if (j.coneAngle < Math.PI) {
          const currentDir = new Vec3(0, 0, 1).applyQuat(j.rotation);
          const coneCheck = Math.acos(Math.max(-1, Math.min(1, currentDir.dot(defaultDir))));
          if (coneCheck + angle > j.coneAngle) {
            angle = Math.max(0, j.coneAngle - coneCheck);
          }
        }

        const q = new Quat().setFromAxisAngle(axis, angle);
        j.rotation.premultiply(q);
        j.rotation.normalize();

        // Recompute world transforms from this joint forward
        for (let k = i; k <= endIdx; k++) {
          const jk = joints[k];
          if (k === rootIdx) {
            jk.worldPosition.copy(jk.position);
            jk.worldRotation.copy(jk.rotation);
          } else {
            const parent = joints[k - 1];
            const localPos = jk.position.clone().applyQuat(parent.worldRotation);
            jk.worldPosition.copy(parent.worldPosition).add(localPos);
            jk.worldRotation.copy(parent.worldRotation).multiply(jk.rotation);
          }
        }

        // Tighten rotation limits
        const euler = j.rotation.toEuler();
        euler.x = this._clampAngle(euler.x, j.minAngle, j.maxAngle);
        euler.y = this._clampAngle(euler.y, j.minAngle, j.maxAngle);
        euler.z = this._clampAngle(euler.z, j.minAngle, j.maxAngle);
        j.rotation.fromEuler(euler.x, euler.y, euler.z);
        j.rotation.normalize();

        // Recompute world transforms again after clamping
        for (let k = i; k <= endIdx; k++) {
          const jk = joints[k];
          if (k === rootIdx) {
            jk.worldPosition.copy(jk.position);
            jk.worldRotation.copy(jk.rotation);
          } else {
            const parent = joints[k - 1];
            const localPos = jk.position.clone().applyQuat(parent.worldRotation);
            jk.worldPosition.copy(parent.worldPosition).add(localPos);
            jk.worldRotation.copy(parent.worldRotation).multiply(jk.rotation);
          }
        }
      }

      endPos = joints[endIdx].worldPosition;
      error = target.distanceTo(endPos);
    }

    this.iterations = iter * (endIdx - rootIdx);
    this.error = error;
    this.converged = error < threshold;
    return this.converged;
  }

  // ─── Jacobian Transpose Solver ─────────────────────────────────────────

  solveJacobianTranspose(chain, target) {
    const joints = chain.joints;
    const rootIdx = chain.rootIndex;
    const endIdx = chain.endIndex;
    const threshold = this.convergenceThreshold;
    const maxIter = this.maxIterations;
    const damping = this.damping;

    chain.computeWorldTransforms();
    const endEffector = joints[endIdx].worldPosition;
    let error = target.distanceTo(endEffector);
    let iter = 0;

    for (; iter < maxIter && error > threshold; iter++) {
      const endEff = joints[endIdx].worldPosition;
      const deltaP = new Vec3().copy(target).sub(endEff);

      for (let i = rootIdx; i < endIdx; i++) {
        const j = joints[i];
        const jointPos = j.worldPosition;
        const toEnd = new Vec3().copy(endEff).sub(jointPos);
        const axisX = new Vec3(1, 0, 0).applyQuat(j.worldRotation);
        const axisY = new Vec3(0, 1, 0).applyQuat(j.worldRotation);
        const axisZ = new Vec3(0, 0, 1).applyQuat(j.worldRotation);

        const jacobColX = new Vec3().copy(axisX).cross(toEnd);
        const jacobColY = new Vec3().copy(axisY).cross(toEnd);
        const jacobColZ = new Vec3().copy(axisZ).cross(toEnd);

        const alpha = 0.5;
        const dotX = deltaP.dot(jacobColX);
        const dotY = deltaP.dot(jacobColY);
        const dotZ = deltaP.dot(jacobColZ);

        const sqX = jacobColX.lengthSq() + damping;
        const sqY = jacobColY.lengthSq() + damping;
        const sqZ = jacobColZ.lengthSq() + damping;

        let stepX = sqX > 1e-10 ? (dotX / sqX) * alpha : 0;
        let stepY = sqY > 1e-10 ? (dotY / sqY) * alpha : 0;
        let stepZ = sqZ > 1e-10 ? (dotZ / sqZ) * alpha : 0;

        stepX = this._clampAngle(stepX, -this.angleStepClamp, this.angleStepClamp);
        stepY = this._clampAngle(stepY, -this.angleStepClamp, this.angleStepClamp);
        stepZ = this._clampAngle(stepZ, -this.angleStepClamp, this.angleStepClamp);

        const stiffness = j.stiffness;
        if (stiffness > 0) {
          stepX *= (1 - stiffness * 0.5);
          stepY *= (1 - stiffness * 0.5);
          stepZ *= (1 - stiffness * 0.5);
        }

        j.rotation.rotateX(stepX);
        j.rotation.rotateY(stepY);
        j.rotation.rotateZ(stepZ);
        j.rotation.normalize();

        const euler = j.rotation.toEuler();
        euler.x = this._clampAngle(euler.x, j.minAngle, j.maxAngle);
        euler.y = this._clampAngle(euler.y, j.minAngle, j.maxAngle);
        euler.z = this._clampAngle(euler.z, j.minAngle, j.maxAngle);
        j.rotation.fromEuler(euler.x, euler.y, euler.z);
        j.rotation.normalize();
      }

      chain.computeWorldTransforms();
      error = target.distanceTo(joints[endIdx].worldPosition);
    }

    this.iterations = iter;
    this.error = error;
    this.converged = error < threshold;
    return this.converged;
  }

  // ─── Jacobian DLS (Pseudo-inverse) Solver ──────────────────────────────

  solveJacobianDLS(chain, target) {
    const joints = chain.joints;
    const rootIdx = chain.rootIndex;
    const endIdx = chain.endIndex;
    const threshold = this.convergenceThreshold;
    const maxIter = this.maxIterations;
    const lambda = this.damping;

    chain.computeWorldTransforms();
    let error = target.distanceTo(joints[endIdx].worldPosition);
    let iter = 0;

    for (; iter < maxIter && error > threshold; iter++) {
      const endEff = joints[endIdx].worldPosition;
      const deltaP = new Vec3().copy(target).sub(endEff);
      const nJoints = endIdx - rootIdx;
      const nDOF = nJoints * 3;
      const jacobian = [];

      for (let i = rootIdx; i < endIdx; i++) {
        const j = joints[i];
        const jointPos = j.worldPosition;
        const toEnd = new Vec3().copy(endEff).sub(jointPos);
        const axisX = new Vec3(1, 0, 0).applyQuat(j.worldRotation);
        const axisY = new Vec3(0, 1, 0).applyQuat(j.worldRotation);
        const axisZ = new Vec3(0, 0, 1).applyQuat(j.worldRotation);

        const colX = new Vec3().copy(axisX).cross(toEnd);
        const colY = new Vec3().copy(axisY).cross(toEnd);
        const colZ = new Vec3().copy(axisZ).cross(toEnd);

        jacobian.push(colX, colY, colZ);
      }

      // J^T * J + lambda^2 * I
      const JtJ = [];
      const n = nDOF;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          let sum = 0;
          for (let k = 0; k < 3; k++) {
            sum += jacobian[r].toArray()[k] * jacobian[c].toArray()[k];
          }
          if (r === c) sum += lambda * lambda;
          JtJ.push(sum);
        }
      }

      // J^T * deltaP
      const JtDelta = [];
      for (let r = 0; r < n; r++) {
        let sum = 0;
        const jr = jacobian[r];
        sum += jr.x * deltaP.x + jr.y * deltaP.y + jr.z * deltaP.z;
        JtDelta.push(sum);
      }

      // Solve (J^T J + lambda^2 I) * dTheta = J^T * deltaP via Gaussian elimination
      const dTheta = this._solveLinearSystem(JtJ, JtDelta, n);
      if (!dTheta) break;

      for (let i = 0; i < nJoints; i++) {
        const j = joints[rootIdx + i];
        const idx = i * 3;
        let stepX = this._clampAngle(dTheta[idx], -this.angleStepClamp, this.angleStepClamp);
        let stepY = this._clampAngle(dTheta[idx + 1], -this.angleStepClamp, this.angleStepClamp);
        let stepZ = this._clampAngle(dTheta[idx + 2], -this.angleStepClamp, this.angleStepClamp);

        const stiffness = j.stiffness;
        if (stiffness > 0) {
          stepX *= (1 - stiffness * 0.7);
          stepY *= (1 - stiffness * 0.7);
          stepZ *= (1 - stiffness * 0.7);
        }

        j.rotation.rotateX(stepX);
        j.rotation.rotateY(stepY);
        j.rotation.rotateZ(stepZ);
        j.rotation.normalize();

        const euler = j.rotation.toEuler();
        euler.x = this._clampAngle(euler.x, j.minAngle, j.maxAngle);
        euler.y = this._clampAngle(euler.y, j.minAngle, j.maxAngle);
        euler.z = this._clampAngle(euler.z, j.minAngle, j.maxAngle);
        j.rotation.fromEuler(euler.x, euler.y, euler.z);
        j.rotation.normalize();
      }

      chain.computeWorldTransforms();
      error = target.distanceTo(joints[endIdx].worldPosition);
    }

    this.iterations = iter;
    this.error = error;
    this.converged = error < threshold;
    return this.converged;
  }

  _solveLinearSystem(A, b, n) {
    const aug = [];
    for (let r = 0; r < n; r++) {
      aug[r] = [];
      for (let c = 0; c < n; c++) {
        aug[r][c] = A[r * n + c];
      }
      aug[r][n] = b[r];
    }

    for (let col = 0; col < n; col++) {
      let maxRow = col;
      let maxVal = Math.abs(aug[col][col]);
      for (let row = col + 1; row < n; row++) {
        const v = Math.abs(aug[row][col]);
        if (v > maxVal) { maxVal = v; maxRow = row; }
      }
      if (maxVal < 1e-15) return null;
      if (maxRow !== col) {
        const tmp = aug[col]; aug[col] = aug[maxRow]; aug[maxRow] = tmp;
      }
      const piv = aug[col][col];
      for (let c = col; c <= n; c++) aug[col][c] /= piv;
      for (let row = 0; row < n; row++) {
        if (row === col) continue;
        const factor = aug[row][col];
        for (let c = col; c <= n; c++) aug[row][c] -= factor * aug[col][c];
      }
    }

    const x = [];
    for (let r = 0; r < n; r++) x.push(aug[r][n]);
    return x;
  }

  // ─── Two-Bone Analytical Solver ────────────────────────────────────────

  solveTwoBone(chain, target, poleVec) {
    const joints = chain.joints;
    const rootIdx = chain.rootIndex;
    const endIdx = chain.endIndex;

    if (endIdx - rootIdx < 2) return false;

    const pv = poleVec ? poleVec.clone().normalize() : this.poleVector.clone().normalize();
    const root = joints[rootIdx];
    const mid = joints[rootIdx + 1];
    const end = joints[endIdx];

    const a = root.worldPosition;
    const b = mid.worldPosition;
    const c = end.worldPosition;

    const lenAB = root.length;
    const lenBC = mid.length;

    const at = a.clone();
    const ct = target.clone();
    const abLen = lenAB;
    const bcLen = lenBC;
    const acLen = at.distanceTo(ct);

    if (acLen > abLen + bcLen) {
      if (chain.stretch > 0 || this.globalStretch > 0) {
        const maxLen = (abLen + bcLen) * (1 + (chain.stretch || this.globalStretch));
        if (acLen <= maxLen) {
          const scale = acLen / (abLen + bcLen);
          const sAB = abLen * scale;
          const sBC = bcLen * scale;
          const acDir = new Vec3().copy(ct).sub(at).normalize();
          const bPos = at.clone().add(acDir.clone().scale(sAB));
          const cPos = at.clone().add(acDir.clone().scale(sAB + sBC));

          const axis = new Vec3(0, 1, 0);
          const poleAxis = new Vec3().copy(pv).cross(acDir).normalize();
          if (poleAxis.length() > 1e-6) {
            const poleAngle = Math.acos(Math.max(-1, Math.min(1, axis.dot(poleAxis))));
            const q = new Quat().setFromAxisAngle(acDir, poleAngle);
            const offset = new Vec3().copy(bPos).sub(at);
            offset.applyQuat(q);
            bPos.copy(at).add(offset);
          }

          mid.worldPosition.copy(bPos);
          end.worldPosition.copy(cPos);
          this._updateJointRotations(joints, rootIdx, endIdx);
          this.error = target.distanceTo(end.worldPosition);
          this.converged = true;
          return true;
        }
      }
      // Full stretch — point all joints toward target
      const acDir = new Vec3().copy(ct).sub(at).normalize();
      const bPos = at.clone().add(acDir.clone().scale(abLen));
      const cPos = at.clone().add(acDir.clone().scale(abLen + bcLen));
      mid.worldPosition.copy(bPos);
      end.worldPosition.copy(cPos);
      this._updateJointRotations(joints, rootIdx, endIdx);
      this.error = acLen - (abLen + bcLen);
      this.converged = false;
      return false;
    }

    // Law of cosines to find elbow angle
    const cosAngleB = (abLen * abLen + acLen * acLen - bcLen * bcLen) / (2 * abLen * acLen);
    const angleB = Math.acos(Math.max(-1, Math.min(1, cosAngleB)));

    const acDir = new Vec3().copy(ct).sub(at).normalize();
    const acPerp = new Vec3().copy(pv).cross(acDir).normalize();
    if (acPerp.length() < 1e-6) {
      // Fallback if pole is parallel to AC
      const fallbackUp = Math.abs(acDir.y) < 0.9 ? new Vec3(0, 1, 0) : new Vec3(1, 0, 0);
      acPerp.copy(fallbackUp).cross(acDir).normalize();
    }
    const poleDir = new Vec3().copy(acPerp).cross(acDir).normalize();

    const bPos = at.clone()
      .add(acDir.clone().scale(abLen * Math.cos(angleB)))
      .add(poleDir.scale(abLen * Math.sin(angleB)));

    const bcDir = new Vec3().copy(ct).sub(bPos).normalize();
    const cPos = bPos.clone().add(bcDir.scale(bcLen));

    // Enforce cone constraints on mid joint
    const localDir = new Vec3().copy(bPos).sub(at).normalize();
    const parentRot = root.worldRotation;
    const defaultDir = new Vec3(0, 0, 1).applyQuat(parentRot);
    const constrained = this._clampToCone(localDir, defaultDir, mid.coneAngle);
    const finalBPos = at.clone().add(constrained.scale(abLen));
    const finalBCDir = new Vec3().copy(ct).sub(finalBPos).normalize();
    const finalCPos = finalBPos.clone().add(finalBCDir.scale(bcLen));

    mid.worldPosition.copy(finalBPos);
    end.worldPosition.copy(finalCPos);
    this._updateJointRotations(joints, rootIdx, endIdx);

    this.error = target.distanceTo(end.worldPosition);
    this.converged = this.error < this.convergenceThreshold;
    return this.converged;
  }

  // ─── Multi-Chain Solver ────────────────────────────────────────────────

  solveAll(target) {
    if (target) this.target.copy(target);
    const results = [];

    for (const chain of this.chains) {
      let converged = false;
      const chainTarget = this.target.clone();
      const solverMethod = chain.solver || 'FABRIK';

      switch (solverMethod) {
        case 'CCD':
          converged = this.solveCCD(chain, chainTarget);
          break;
        case 'JACOBIAN_TRANSPOSE':
          converged = this.solveJacobianTranspose(chain, chainTarget);
          break;
        case 'JACOBIAN_DLS':
          converged = this.solveJacobianDLS(chain, chainTarget);
          break;
        case 'TWO_BONE':
          converged = this.solveTwoBone(chain, chainTarget);
          break;
        case 'FABRIK':
        default:
          converged = this.solveFABRIK(chain, chainTarget);
          break;
      }

      results.push({
        chain: chain.name,
        converged,
        error: this.error,
        iterations: this.iterations
      });
    }

    if (this.debug) {
      this._recordDebug();
    }

    return results;
  }

  // ─── Solve Single Chain ────────────────────────────────────────────────

  solve(chain, target, poleVec, method = 'FABRIK') {
    if (target) this.target.copy(target);
    if (poleVec) this.poleVector.copy(poleVec);

    if (method === 'TWO_BONE' || method === 'twoBone') {
      return this.solveTwoBone(chain, this.target, this.poleVector);
    }

    switch (method) {
      case 'CCD':
        return this.solveCCD(chain, this.target);
      case 'JACOBIAN_TRANSPOSE':
        return this.solveJacobianTranspose(chain, this.target);
      case 'JACOBIAN_DLS':
        return this.solveJacobianDLS(chain, this.target);
      case 'FABRIK':
      default:
        return this.solveFABRIK(chain, this.target);
    }
  }

  // ─── Debug Visualization ───────────────────────────────────────────────

  getDebugOutput() {
    const output = {
      target: this.target.clone(),
      poleVector: this.poleVector.clone(),
      converged: this.converged,
      error: this.error,
      iterations: this.iterations,
      chains: []
    };

    for (const chain of this.chains) {
      const chainData = {
        name: chain.name,
        length: chain.length,
        joints: []
      };

      for (let i = chain.rootIndex; i <= chain.endIndex; i++) {
        const j = chain.joints[i];
        chainData.joints.push({
          index: i,
          position: j.worldPosition.clone(),
          rotation: j.worldRotation.clone(),
          length: j.length,
          stiffness: j.stiffness,
          coneAngle: j.coneAngle
        });
      }

      output.chains.push(chainData);
    }

    return output;
  }

  _recordDebug() {
    this.debugLog.push({
      time: Date.now(),
      target: this.target.clone(),
      error: this.error,
      converged: this.converged,
      iterations: this.iterations,
      chainCount: this.chains.length
    });
    if (this.debugLog.length > 100) this.debugLog.shift();
  }

  getDebugLog() {
    return this.debugLog;
  }

  // ─── Static Helpers ────────────────────────────────────────────────────

  static createChain(jointConfigs, options = {}) {
    const joints = jointConfigs.map(cfg => new IKJoint(cfg));
    return new IKChain({ joints, ...options });
  }

  static createSimpleArm(basePos, upperLen, forearmLen, origin) {
    const o = origin || new Vec3(0, 0, 0);
    const joints = [
      new IKJoint({ position: o, length: 0, stiffness: 0 }),
      new IKJoint({ position: new Vec3(0, upperLen, 0), length: upperLen, stiffness: 0.3, coneAngle: Math.PI * 0.8 }),
      new IKJoint({ position: new Vec3(0, forearmLen, 0), length: forearmLen, stiffness: 0.2, coneAngle: Math.PI * 0.6 })
    ];
    return new IKChain({ joints, name: 'arm' });
  }

  static createSimpleLeg(basePos, thighLen, shinLen, origin) {
    const o = origin || new Vec3(0, 0, 0);
    const joints = [
      new IKJoint({ position: o, length: 0, stiffness: 0 }),
      new IKJoint({ position: new Vec3(0, -thighLen, 0), length: thighLen, stiffness: 0.4, coneAngle: Math.PI * 0.7 }),
      new IKJoint({ position: new Vec3(0, -shinLen, 0), length: shinLen, stiffness: 0.3, coneAngle: Math.PI * 0.5 })
    ];
    return new IKChain({ joints, name: 'leg' });
  }

  static createSpine(jointCount, segmentLen, origin) {
    const o = origin || new Vec3(0, 0, 0);
    const joints = [];
    for (let i = 0; i < jointCount; i++) {
      joints.push(new IKJoint({
        position: new Vec3(0, segmentLen, 0),
        length: segmentLen,
        stiffness: 0.1 * (i / jointCount),
        coneAngle: Math.PI * (0.3 + 0.5 * (i / jointCount))
      }));
    }
    return new IKChain({ joints, name: 'spine' });
  }
}

export { VENGIANCE_IK, IKJoint, IKChain };
