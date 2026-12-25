export function measureDistance(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
  return Math.hypot(dx, dy, dz)
}

export function measureAngle(a, b, c) {
  const ab = [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const cb = [c[0] - b[0], c[1] - b[1], c[2] - b[2]]
  const dot = ab[0] * cb[0] + ab[1] * cb[1] + ab[2] * cb[2]
  const la = Math.hypot(ab[0], ab[1], ab[2]) || 1, lc = Math.hypot(cb[0], cb[1], cb[2]) || 1
  return Math.acos(Math.max(-1, Math.min(1, dot / (la * lc)))) * (180 / Math.PI)
}

export class MeasureTool {
  constructor(viewport) {
    this.viewport = viewport
    this.measurements = []
    this.snapMode = 'none'
    this.gridSize = 1
  }

  setSnapMode(mode) { this.snapMode = mode }

  snapPoint(point, scene) {
    if (this.snapMode === 'grid') return [Math.round(point[0] / this.gridSize) * this.gridSize, Math.round(point[1] / this.gridSize) * this.gridSize, Math.round(point[2] / this.gridSize) * this.gridSize]
    if (this.snapMode === 'vertex' && scene?.positions) {
      let best = point, bestDist = Infinity
      for (let i = 0; i < scene.positions.length; i += 3) {
        const d = Math.hypot(scene.positions[i] - point[0], scene.positions[i + 1] - point[1], scene.positions[i + 2] - point[2])
        if (d < bestDist && d < 0.5) { bestDist = d; best = [scene.positions[i], scene.positions[i + 1], scene.positions[i + 2]] }
      }
      return best
    }
    return point
  }

  addMeasurement(a, b, scene) {
    const pa = this.snapPoint(a, scene), pb = this.snapPoint(b, scene)
    const dist = measureDistance(pa, pb)
    const entry = { id: `m-${Date.now()}`, a: pa, b: pb, distance: dist, label: `${dist.toFixed(3)} units` }
    this.measurements.push(entry)
    return entry
  }

  addAngleMeasurement(a, b, c) { return { angle: measureAngle(a, b, c), label: `${measureAngle(a, b, c).toFixed(1)}°` } }

  removeMeasurement(id) { this.measurements = this.measurements.filter((m) => m.id !== id) }
  clear() { this.measurements = [] }

  generateMeasureToolJS() {
    return `(function(){
  const MeasureTool={measurements:[],snapMode:'none',gridSize:1,
    measureDistance(a,b){return Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])},
    snapPoint(p){if(this.snapMode==='grid')return[p[0]/this.gridSize|0,p[1]/this.gridSize|0,p[2]/this.gridSize|0].map(v=>v*this.gridSize);return p},
    addMeasurement(a,b){const pa=this.snapPoint(a),pb=this.snapPoint(b);const d=this.measureDistance(pa,pb);const e={id:'m-'+Date.now(),a:pa,b:pb,distance:d,label:d.toFixed(3)+' units'};this.measurements.push(e);return e},
    renderOverlay(ctx,camera){
      ctx.save();ctx.strokeStyle='#ff0';ctx.fillStyle='#ff0';ctx.font='11px monospace';
      for(const m of this.measurements){const sa=camera.project(m.a),sb=camera.project(m.b);ctx.beginPath();ctx.moveTo(sa[0],sa[1]);ctx.lineTo(sb[0],sb[1]);ctx.stroke();const mx=(sa[0]+sb[0])/2,my=(sa[1]+sb[1])/2;ctx.fillText(m.label,mx+4,my-4);}
      ctx.restore();
    }
  };
  window.MeasureTool=MeasureTool;
})()`
  }
}
export default MeasureTool
