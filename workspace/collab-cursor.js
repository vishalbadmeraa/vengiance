export function generateCollabCursorJS() {
  return `
(function(){
  'use strict';
  const COLORS=['#66ccff','#ff6b6b','#51cf66','#fcc419','#845ef7','#ff922b','#20c997','#f06595'];
  const state={ users:new Map(), container:null, raf:0 };
  function colorFor(id){ let h=0; for(let i=0;i<id.length;i++) h=(h*31+id.charCodeAt(i))>>>0; return COLORS[h%COLORS.length]; }
  function ensureContainer(){
    if(state.container) return state.container;
    const el=document.getElementById('workspace')||document.body;
    const c=document.createElement('div'); c.id='vg-collab-cursors';
    c.style.cssText='position:absolute;inset:0;pointer-events:none;z-index:50;overflow:hidden';
    el.style.position='relative'; el.appendChild(c); state.container=c; return c;
  }
  function upsertCursor(id,name,x,y){
    ensureContainer();
    let u=state.users.get(id);
    if(!u){ const dot=document.createElement('div'); const label=document.createElement('span');
      dot.style.cssText='position:absolute;width:12px;height:12px;border-radius:50%;border:2px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.4);transform:translate(-50%,-50%);transition:left .12s linear,top .12s linear';
      dot.style.background=colorFor(id);
      label.style.cssText='position:absolute;left:10px;top:-18px;font-size:10px;font-weight:700;color:#fff;background:rgba(0,0,0,.65);padding:1px 5px;border-radius:3px;white-space:nowrap;pointer-events:none';
      label.textContent=name||id.slice(0,6); dot.appendChild(label); state.container.appendChild(dot);
      u={ id,name,dot,x,y,last:performance.now() }; state.users.set(id,u);
    }
    u.x=x; u.y=y; u.last=performance.now(); u.dot.style.left=x+'px'; u.dot.style.top=y+'px'; u.dot.style.display='block';
  }
  function removeCursor(id){ const u=state.users.get(id); if(u){ u.dot.remove(); state.users.delete(id); } }
  function prune(){ const now=performance.now(); for(const [id,u] of state.users) if(now-u.last>8000) removeCursor(id); }
  function bindViewport(canvas){
    if(!canvas) return;
    canvas.addEventListener('mousemove',e=>{
      const r=canvas.getBoundingClientRect();
      window.VENGIANCE&&window.VENGIANCE.EventBus&&window.VENGIANCE.EventBus.emit('collab:cursor',{x:e.clientX-r.left,y:e.clientY-r.top,id:'self'});
    });
  }
  function init(opts){
    opts=opts||{}; ensureContainer();
    if(opts.canvas) bindViewport(opts.canvas);
    const bus=window.VENGIANCE&&window.VENGIANCE.EventBus;
    if(bus){ bus.on('collab:cursor',d=>{ if(d.id!=='self') upsertCursor(d.id,d.name||d.id,d.x,d.y); }); bus.on('collab:leave',d=>removeCursor(d.id)); }
    (function loop(){ prune(); state.raf=requestAnimationFrame(loop); })();
  }
  function destroy(){ cancelAnimationFrame(state.raf); if(state.container) state.container.remove(); state.users.clear(); state.container=null; }
  window.VENGIANCE_CollabCursor={ init,destroy,upsertCursor,removeCursor,bindViewport, getUsers:()=>[...state.users.values()] };
})();
`;
}

export class CollabCursorState {
  constructor() { this.cursors = new Map() }
  update(id, x, y, name) { this.cursors.set(id, { id, x, y, name: name || id, updated: Date.now() }) }
  remove(id) { this.cursors.delete(id) }
  getAll() { return [...this.cursors.values()] }
  prune(maxAgeMs = 8000) { const now = Date.now(); for (const [k, v] of this.cursors) if (now - v.updated > maxAgeMs) this.cursors.delete(k) }
}

export function generateJS() { return generateCollabCursorJS() }
