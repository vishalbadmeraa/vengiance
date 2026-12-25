import { Vec3, Mat4 } from './math.js';

export class EyeRenderer {
  constructor(options = {}) {
    this.irisRadius = options.irisRadius ?? 0.12;
    this.pupilRadius = options.pupilRadius ?? 0.04;
    this.eyeRadius = options.eyeRadius ?? 0.13;
    this.corneaRadius = options.corneaRadius ?? 0.09;
    this.corneaHeight = options.corneaHeight ?? 0.04;
    this.ior = options.ior ?? 1.376;
    this.irisColor = options.irisColor || [0.3, 0.5, 0.8];
    this.scleraColor = options.scleraColor || [0.95, 0.95, 0.95];
    this.pupilColor = options.pupilColor || [0.02, 0.02, 0.02];
    this.limbusColor = options.limbusColor || [0.2, 0.2, 0.2];
    this.limbusWidth = options.limbusWidth ?? 0.015;
    this.irisNoiseScale = options.irisNoiseScale ?? 8;
    this.irisNoiseStrength = options.irisNoiseStrength ?? 0.15;
    this.capillaryStrength = options.capillaryStrength ?? 0.08;
    this.position = options.position ? new Vec3(options.position.x, options.position.y, options.position.z) : new Vec3();
    this.rotation = options.rotation || 0;
    this.gazeTarget = options.gazeTarget || null;
    this.pupilDilation = options.pupilDilation ?? 1;
  }

  setPosition(x, y, z) {
    this.position.set(x, y, z);
  }

  setGazeTarget(x, y, z) {
    this.gazeTarget = new Vec3(x, y, z);
  }

  setPupilDilation(dilation) {
    this.pupilDilation = Math.max(0.3, Math.min(2, dilation));
  }

  setIrisColor(r, g, b) {
    this.irisColor = [r, g, b];
  }

  computeGazeDirection() {
    if (!this.gazeTarget) return new Vec3(0, 0, -1);
    const dir = this.gazeTarget.clone().sub(this.position);
    const len = dir.length();
    return len > 1e-10 ? dir.scale(1 / len) : new Vec3(0, 0, -1);
  }

  computeIrisUV(hitPoint, localDir) {
    const x = hitPoint.x, y = hitPoint.y;
    const dist = Math.sqrt(x * x + y * y);
    const angle = Math.atan2(y, x);
    const uvX = (angle / Math.PI + 1) * 0.5;
    const innerR = this.pupilRadius * this.pupilDilation;
    const outerR = this.irisRadius;
    const uvY = dist < innerR ? 0 : Math.min((dist - innerR) / (outerR - innerR), 1);
    return { u: uvX, v: uvY, radialDist: dist, angle };
  }

  snellsLaw(incident, normal, n1, n2) {
    const cosI = -incident.dot(normal);
    const sinI2 = Math.max(0, 1 - cosI * cosI);
    const ratio = n1 / n2;
    const sinR2 = ratio * ratio * sinI2;
    if (sinR2 > 1) return null;
    const cosR = Math.sqrt(1 - sinR2);
    return incident.clone().scale(ratio).add(normal.clone().scale(ratio * cosI - cosR));
  }

  fresnel(incident, normal, n1, n2) {
    const cosI = Math.max(-1, Math.min(1, -incident.dot(normal)));
    const sinI = Math.sqrt(1 - cosI * cosI);
    const sinT = (n1 / n2) * sinI;
    if (sinT > 1) return 1;
    const cosT = Math.sqrt(1 - sinT * sinT);
    const rP = ((n2 * cosI) - (n1 * cosT)) / ((n2 * cosI) + (n1 * cosT));
    const rS = ((n1 * cosI) - (n2 * cosT)) / ((n1 * cosI) + (n2 * cosT));
    return (rP * rP + rS * rS) * 0.5;
  }

  shadeEye(incident, hitPoint, hitNormal, uv, time, seed) {
    const isSclera = hitPoint.length() > this.irisRadius;
    const isCornea = hitPoint.y > this.corneaHeight - this.eyeRadius;
    let color = new Vec3(this.scleraColor[0], this.scleraColor[1], this.scleraColor[2]);
    const r1 = (seed & 0xFF) / 255;
    const r2 = ((seed >> 8) & 0xFF) / 255;

    if (!isSclera && !isCornea) {
      const irisNoise = this._irisNoise(uv.u * this.irisNoiseScale, uv.v * this.irisNoiseScale, seed);
      const radialGradient = Math.max(0, 1 - uv.v);
      const radialFalloff = radialGradient * radialGradient * (3 - 2 * radialGradient);
      const ir = this.irisColor[0] + irisNoise * this.irisNoiseStrength;
      const ig = this.irisColor[1] + irisNoise * this.irisNoiseStrength * 0.7;
      const ib = this.irisColor[2] + irisNoise * this.irisNoiseStrength * 0.5;
      color = new Vec3(
        ir * (0.5 + radialFalloff * 0.5),
        ig * (0.4 + radialFalloff * 0.6),
        ib * (0.3 + radialFalloff * 0.7)
      );
      if (uv.radialDist < this.pupilRadius * this.pupilDilation) {
        color = new Vec3(this.pupilColor[0], this.pupilColor[1], this.pupilColor[2]);
      }
      const limbusDist = Math.abs(uv.radialDist - this.irisRadius);
      if (limbusDist < this.limbusWidth) {
        const blend = limbusDist / this.limbusWidth;
        color = new Vec3(
          color.x * blend + this.limbusColor[0] * (1 - blend),
          color.y * blend + this.limbusColor[1] * (1 - blend),
          color.z * blend + this.limbusColor[2] * (1 - blend)
        );
      }
      const highlightAngle = Math.cos((uv.angle + time * 0.5) * 2);
      const highlight = Math.max(0, highlightAngle) * 0.3;
      color.x += highlight;
      color.y += highlight;
      color.z += highlight;
    }

    if (isSclera) {
      const capPattern = this._capillaryPattern(uv.u * 20, uv.v * 10, seed);
      color.x += capPattern * this.capillaryStrength;
      color.y -= capPattern * this.capillaryStrength * 0.3;
      color.z -= capPattern * this.capillaryStrength * 0.3;
    }

    const fresnelVal = this.fresnel(incident, hitNormal, 1, this.ior);
    const reflColor = new Vec3(0.8, 0.85, 0.9).scale(fresnelVal * 0.3);
    color.x = color.x * (1 - fresnelVal * 0.3) + reflColor.x;
    color.y = color.y * (1 - fresnelVal * 0.3) + reflColor.y;
    color.z = color.z * (1 - fresnelVal * 0.3) + reflColor.z;

    color.x = Math.min(1, Math.max(0, color.x));
    color.y = Math.min(1, Math.max(0, color.y));
    color.z = Math.min(1, Math.max(0, color.z));
    return [color.x, color.y, color.z];
  }

  renderEyeToImage(width = 128, height = 128, time = 0) {
    const pixels = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const u = (x / width) * 2 - 1;
        const v = (y / height) * 2 - 1;
        const hitPoint = new Vec3(u * this.eyeRadius, v * this.eyeRadius, 0);
        if (hitPoint.length() > this.eyeRadius) {
          pixels[(y * width + x) * 4] = 0;
          pixels[(y * width + x) * 4 + 1] = 0;
          pixels[(y * width + x) * 4 + 2] = 0;
          pixels[(y * width + x) * 4 + 3] = 255;
          continue;
        }
        const incident = new Vec3(0, 0, -1);
        const normal = new Vec3(hitPoint.x, hitPoint.y, Math.sqrt(Math.max(0, this.eyeRadius * this.eyeRadius - hitPoint.x * hitPoint.x - hitPoint.y * hitPoint.y)));
        const nLen = normal.length();
        if (nLen > 1e-10) normal.scale(1 / nLen);
        const uv = this.computeIrisUV(hitPoint, incident);
        const color = this.shadeEye(incident, hitPoint, normal, uv, time, x * 2654435761 + y * 2246822519);
        const idx = (y * width + x) * 4;
        pixels[idx] = Math.floor(color[0] * 255);
        pixels[idx + 1] = Math.floor(color[1] * 255);
        pixels[idx + 2] = Math.floor(color[2] * 255);
        pixels[idx + 3] = 255;
      }
    }
    return pixels;
  }

  _irisNoise(u, v, seed) {
    const h = Math.floor(u * 157 + v * 113 + seed);
    const h2 = (h ^ (h << 13)) * 157;
    return ((h2 & 0x7fffffff) / 0x80000000) * 2 - 1;
  }

  _capillaryPattern(u, v, seed) {
    const base = Math.sin(u * 3.7 + v * 2.3 + seed * 0.1) * 0.5 + 0.5;
    const detail = Math.sin(u * 11.3 - v * 7.1 + seed * 0.3) * 0.5 + 0.5;
    const pattern = base * 0.7 + detail * 0.3;
    return Math.max(0, pattern - 0.8) * 5;
  }

  getCorneaNormal(hitPoint) {
    const cx = hitPoint.x;
    const cy = hitPoint.y;
    const cz = Math.sqrt(Math.max(0, this.corneaRadius * this.corneaRadius - cx * cx - cy * cy)) - (this.corneaRadius - this.corneaHeight);
    return new Vec3(cx, cy, cz).normalize();
  }

  getScleraUV(hitPoint) {
    const theta = Math.atan2(hitPoint.z, hitPoint.x);
    const phi = Math.acos(Math.max(-1, Math.min(1, hitPoint.y / this.eyeRadius)));
    return { u: theta / (2 * Math.PI) + 0.5, v: phi / Math.PI };
  }

  dispose() {}
}

export default EyeRenderer;
