import { Vec3, Mat4, Quat } from './math.js';

const _v = new Vec3();
const _v2 = new Vec3();
const _v3 = new Vec3();

const PI = Math.PI;
const PI_2 = PI / 2;
const EPS = 1e-8;

const EASING = {
  linear: t => t,
  easeIn: t => t * t,
  easeOut: t => 1 - (1 - t) * (1 - t),
  easeInOut: t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
};

class CameraController {
  constructor(camera) {
    this.camera = camera;
    this.enabled = true;
    this.speed = 1;
    this.sensitivity = 1;
  }

  update(dt) {}

  _lookAt(target) {
    if (this.camera.lookAt) {
      this.camera.lookAt(target);
    }
  }
}

class OrbitController extends CameraController {
  constructor(camera) {
    super(camera);
    this.target = new Vec3(0, 0, 0);
    this.distance = 15;
    this.minDistance = 1;
    this.maxDistance = 100;
    this.theta = PI / 4;
    this.phi = PI / 6;
    this.damping = 0.85;
    this.rotateSpeed = 0.005;
    this.zoomSpeed = 0.1;
    this.panSpeed = 0.01;
    this._thetaVel = 0;
    this._phiVel = 0;
    this._zoomVel = 0;
    this._panOffset = new Vec3(0, 0, 0);
  }

  rotate(dx, dy) {
    this._thetaVel += dx * this.rotateSpeed;
    this._phiVel += dy * this.rotateSpeed;
  }

  zoom(delta) {
    this._zoomVel += delta * this.zoomSpeed;
  }

  pan(dx, dy) {
    const dist = this.distance;
    const fwd = _v.copy(this.target).sub(this.camera.position).normalize();
    const right = _v2.copy(fwd).cross(Vec3.UP);
    if (right.length() > EPS) right.normalize();
    else right.set(1, 0, 0);
    const up = _v3.copy(right).cross(fwd).normalize();
    this._panOffset.x += (-right.x * dx + up.x * dy) * this.panSpeed * dist;
    this._panOffset.y += (-right.y * dx + up.y * dy) * this.panSpeed * dist;
    this._panOffset.z += (-right.z * dx + up.z * dy) * this.panSpeed * dist;
  }

  setTarget(t) {
    this.target.copy(t);
  }

  setDistance(d) {
    this.distance = Math.max(this.minDistance, Math.min(this.maxDistance, d));
  }

  setAngles(theta, phi) {
    this.theta = theta;
    this.phi = Math.max(-PI_2 + 0.01, Math.min(PI_2 - 0.01, phi));
  }

  focusOn(box) {
    this.target.copy(box.center);
    this.distance = Math.max(this.minDistance, Math.min(this.maxDistance, box.radius * 2.5));
  }

  update(dt) {
    if (!this.enabled) return;
    const damp = Math.pow(this.damping, dt * 60);
    this.theta += this._thetaVel * dt * 60;
    this.phi += this._phiVel * dt * 60;
    this.phi = Math.max(-PI_2 + 0.01, Math.min(PI_2 - 0.01, this.phi));
    this.distance += this._zoomVel * dt * 60 * this.distance * 0.5;
    this.distance = Math.max(this.minDistance, Math.min(this.maxDistance, this.distance));
    this._thetaVel *= damp;
    this._phiVel *= damp;
    this._zoomVel *= damp;
    this.target.x += this._panOffset.x * dt * 60;
    this.target.y += this._panOffset.y * dt * 60;
    this.target.z += this._panOffset.z * dt * 60;
    this._panOffset.scale(damp);
    const cp = this.camera.position;
    const ct = Math.cos(this.theta);
    const st = Math.sin(this.theta);
    const cp2 = Math.cos(this.phi);
    const sp = Math.sin(this.phi);
    cp.x = this.target.x + this.distance * ct * cp2;
    cp.y = this.target.y + this.distance * sp;
    cp.z = this.target.z + this.distance * st * cp2;
    this._lookAt(this.target);
  }
}

class FlyController extends CameraController {
  constructor(camera) {
    super(camera);
    this.yaw = 0;
    this.pitch = 0;
    this.keyboard = new Set();
  }

  moveForward(speed) {
    const cp = this.camera.position;
    const cosP = Math.cos(this.pitch);
    cp.x -= Math.sin(this.yaw) * cosP * speed;
    cp.y += Math.sin(this.pitch) * speed;
    cp.z -= Math.cos(this.yaw) * cosP * speed;
  }

  moveBackward(speed) {
    this.moveForward(-speed);
  }

  moveLeft(speed) {
    const cp = this.camera.position;
    const cosY = Math.cos(this.yaw);
    const sinY = Math.sin(this.yaw);
    cp.x -= cosY * speed;
    cp.z += sinY * speed;
  }

  moveRight(speed) {
    this.moveLeft(-speed);
  }

  moveUp(speed) {
    this.camera.position.y += speed;
  }

  moveDown(speed) {
    this.camera.position.y -= speed;
  }

  rotate(dx, dy) {
    this.yaw -= dx * this.sensitivity * 0.002;
    this.pitch -= dy * this.sensitivity * 0.002;
    this.pitch = Math.max(-PI_2 + 0.01, Math.min(PI_2 - 0.01, this.pitch));
  }

  handleKey(key, pressed) {
    if (pressed) {
      this.keyboard.add(key);
    } else {
      this.keyboard.delete(key);
    }
  }

  handleMouse(dx, dy) {
    this.rotate(dx, dy);
  }

  update(dt) {
    if (!this.enabled) return;
    const yaw = this.yaw;
    const pitch = this.pitch;
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const fwdX = -sinY * cosP;
    const fwdY = sinP;
    const fwdZ = -cosY * cosP;
    const rX = cosY;
    const rZ = -sinY;
    const uX = rZ * fwdY;
    const uY = rZ * fwdX - rX * fwdZ;
    const uZ = -rX * fwdY;
    const s = this.speed * dt;
    const k = this.keyboard;
    if (k.has('w') || k.has('forward')) {
      this.camera.position.x += fwdX * s;
      this.camera.position.y += fwdY * s;
      this.camera.position.z += fwdZ * s;
    }
    if (k.has('s') || k.has('backward')) {
      this.camera.position.x -= fwdX * s;
      this.camera.position.y -= fwdY * s;
      this.camera.position.z -= fwdZ * s;
    }
    if (k.has('a') || k.has('left')) {
      this.camera.position.x -= rX * s;
      this.camera.position.z -= rZ * s;
    }
    if (k.has('d') || k.has('right')) {
      this.camera.position.x += rX * s;
      this.camera.position.z += rZ * s;
    }
    if (k.has('q') || k.has('up') || k.has('shift')) {
      this.camera.position.x += uX * s;
      this.camera.position.y += uY * s;
      this.camera.position.z += uZ * s;
    }
    if (k.has('e') || k.has('down') || k.has('control')) {
      this.camera.position.x -= uX * s;
      this.camera.position.y -= uY * s;
      this.camera.position.z -= uZ * s;
    }
    this._lookAt(new Vec3(
      this.camera.position.x + fwdX,
      this.camera.position.y + fwdY,
      this.camera.position.z + fwdZ
    ));
  }
}

class FollowController extends CameraController {
  constructor(camera) {
    super(camera);
    this.target = null;
    this.offset = new Vec3(0, 2, 5);
    this.lookAhead = 0;
    this.lerpSpeed = 5;
  }

  update(dt) {
    if (!this.enabled || !this.target) return;
    const targetPos = this.target.position || this.target;
    const desired = new Vec3(
      targetPos.x + this.offset.x,
      targetPos.y + this.offset.y,
      targetPos.z + this.offset.z
    );
    const t = Math.min(1, this.lerpSpeed * dt);
    this.camera.position.lerp(desired, t);
    let lookTarget = targetPos;
    if (this.lookAhead > 0 && this.target.velocity) {
      const vel = this.target.velocity;
      lookTarget = new Vec3(
        targetPos.x + vel.x * this.lookAhead,
        targetPos.y + vel.y * this.lookAhead,
        targetPos.z + vel.z * this.lookAhead
      );
    }
    this._lookAt(lookTarget);
  }
}

class CinematicShot {
  constructor(keyframes, options = {}) {
    this.keyframes = keyframes;
    this.duration = options.duration != null
      ? options.duration
      : keyframes.length > 0 ? keyframes[keyframes.length - 1].time : 1;
    this.loop = options.loop || false;
    this.easing = options.easing || 'linear';
  }

  sample(t) {
    const kfs = this.keyframes;
    if (kfs.length === 0) {
      return { pos: Vec3.ZERO.clone(), target: Vec3.ZERO.clone(), fov: 60 };
    }
    if (kfs.length === 1) {
      return { pos: kfs[0].pos.clone(), target: kfs[0].target.clone(), fov: kfs[0].fov ?? 60 };
    }
    const dur = this.duration;
    if (this.loop) {
      t = ((t % dur) + dur) % dur;
    } else {
      t = Math.max(0, Math.min(dur, t));
    }
    let i = 0;
    for (; i < kfs.length - 1; i++) {
      if (kfs[i + 1].time >= t) break;
    }
    const a = kfs[i];
    const b = kfs[Math.min(i + 1, kfs.length - 1)];
    if (i >= kfs.length - 1 || Math.abs(b.time - a.time) < EPS) {
      return { pos: b.pos.clone(), target: b.target.clone(), fov: b.fov ?? 60 };
    }
    let localT = (t - a.time) / (b.time - a.time);
    if (this.easing !== 'linear' && EASING[this.easing]) {
      localT = EASING[this.easing](localT);
    }
    const fovA = a.fov ?? 60;
    const fovB = b.fov ?? 60;
    return {
      pos: a.pos.clone().lerp(b.pos, localT),
      target: a.target.clone().lerp(b.target, localT),
      fov: fovA + (fovB - fovA) * localT
    };
  }
}

class CinematicCamera extends CameraController {
  constructor(camera) {
    super(camera);
    this.shots = new Map();
    this.currentShot = null;
    this.time = 0;
    this._playing = false;
    this._paused = false;
  }

  addShot(name, shot) {
    this.shots.set(name, shot);
    return this;
  }

  play(shotName) {
    const shot = this.shots.get(shotName);
    if (!shot) return;
    this.currentShot = shotName;
    this.time = 0;
    this._playing = true;
    this._paused = false;
  }

  pause() {
    this._paused = true;
  }

  resume() {
    this._paused = false;
  }

  stop() {
    this._playing = false;
    this._paused = false;
    this.time = 0;
  }

  update(dt) {
    if (!this.enabled || !this._playing || this._paused) return;
    const shot = this.shots.get(this.currentShot);
    if (!shot) return;
    this.time += dt;
    const result = shot.sample(this.time);
    this.camera.position.copy(result.pos);
    this._lookAt(result.target);
    if (result.fov !== undefined && this.camera.fov !== undefined) {
      this.camera.fov = result.fov;
    }
    if (!shot.loop && this.time >= shot.duration) {
      this.stop();
    }
  }
}

CinematicCamera.Orbit = function (center, radius, duration, options = {}) {
  const segments = 30;
  const kfs = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = t * PI * 2;
    kfs.push({
      time: duration * t,
      pos: new Vec3(
        center.x + radius * Math.cos(angle),
        center.y,
        center.z + radius * Math.sin(angle)
      ),
      target: center.clone(),
      fov: options.fov
    });
  }
  return new CinematicShot(kfs, {
    ...options,
    duration,
    loop: options.loop ?? true
  });
};

CinematicCamera.Dolly = function (start, end, duration, options = {}) {
  const dir = _v.copy(end).sub(start);
  const len = dir.length();
  const lookTargets = len > EPS
    ? { a: _v2.copy(start).add(dir.clone().normalize().scale(len * 0.1)), b: end.clone().add(dir.clone().normalize()) }
    : { a: start.clone(), b: end.clone() };
  return new CinematicShot([
    { time: 0, pos: start.clone(), target: lookTargets.a, fov: options.fov },
    { time: duration, pos: end.clone(), target: lookTargets.b, fov: options.fov }
  ], { ...options, duration });
};

CinematicCamera.Arc = function (center, radius, startAngle, endAngle, height, duration, options = {}) {
  const segments = 20;
  const kfs = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = startAngle + (endAngle - startAngle) * t;
    kfs.push({
      time: duration * t,
      pos: new Vec3(
        center.x + radius * Math.cos(angle),
        center.y + height,
        center.z + radius * Math.sin(angle)
      ),
      target: center.clone(),
      fov: options.fov
    });
  }
  return new CinematicShot(kfs, { ...options, duration, easing: 'easeInOut' });
};

CinematicCamera.Flythrough = function (waypoints, durations, options = {}) {
  const kfs = [];
  let elapsed = 0;
  for (let i = 0; i < waypoints.length; i++) {
    let target;
    if (i < waypoints.length - 1) {
      target = waypoints[i + 1].clone();
    } else if (waypoints.length > 1) {
      const dir = _v.copy(waypoints[i]).sub(waypoints[i - 1]).normalize();
      target = waypoints[i].clone().add(dir);
    } else {
      target = waypoints[i].clone().add(new Vec3(0, 0, -1));
    }
    kfs.push({
      time: elapsed,
      pos: waypoints[i].clone(),
      target,
      fov: options.fov
    });
    elapsed += durations[i] || 1;
  }
  return new CinematicShot(kfs, { ...options, duration: elapsed });
};

export { CameraController, OrbitController, FlyController, FollowController, CinematicCamera };
