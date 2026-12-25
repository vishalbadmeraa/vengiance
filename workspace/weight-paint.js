export function generateWeightPaintJS(){
  return `
(function(){
  'use strict';
  let container=null, state=null, dom={};
  const PALETTE=[[0,0,0.5],[0,0,1],[0,1,1],[0,1,0],[1,1,0],[1,0.5,0],[1,0,0]];
  function lerpColor(c0,c1,t){ return [c0[0]+(c1[0]-c0[0])*t, c0[1]+(c1[1]-c0[1])*t, c0[2]+(c1[2]-c0[2])*t]; }
  function weightToColor(w){
    w=Math.max(0,Math.min(1,w));
    const scaled=w*(PALETTE.length-1), idx=Math.floor(scaled), t=scaled-idx;
    if(idx>=PALETTE.length-1) return PALETTE[PALETTE.length-1];
    return lerpColor(PALETTE[idx], PALETTE[idx+1], t);
  }
  function createDefaultState(){
    const vc=512;
    const weights=new Float32Array(vc);
    for(let i=0;i<vc;i++) weights[i]=Math.random();
    const positions=new Float32Array(vc*3);
    const cols=Math.ceil(Math.sqrt(vc)), rows=Math.ceil(vc/cols);
    for(let i=0;i<vc;i++){ const x=(i%cols)/cols*2-1, z=Math.floor(i/cols)/rows*2-1; positions[i*3]=x; positions[i*3+1]=0; positions[i*3+2]=z; }
    return {
      vertexCount:vc, positions:positions, weights:weights, vertexColors:new Float32Array(vc*3),
      selectedBone:0, boneNames:['hips','spine','head','arm_L','arm_R','leg_L','leg_R'],
      brush:{ radius:0.2, strength:0.5, mode:'add', falloff:'smooth', size:32 },
      history:[], historyIndex:-1, autoNormalize:true, showWireframe:false
    };
  }
  function updateVertexColors(){
    for(let i=0;i<state.vertexCount;i++){
      const c=weightToColor(state.weights[i]);
      state.vertexColors[i*3]=c[0]; state.vertexColors[i*3+1]=c[1]; state.vertexColors[i*3+2]=c[2];
    }
  }
  function pushHistory(){
    state.history=state.history.slice(0, state.historyIndex+1);
    state.history.push(new Float32Array(state.weights));
    state.historyIndex++;
    if(state.history.length>32){ state.history.shift(); state.historyIndex--; }
  }
  function undo(){
    if(state.historyIndex>0){ state.historyIndex--; state.weights.set(state.history[state.historyIndex]); updateVertexColors(); renderCanvas(); }
  }
  function redo(){
    if(state.historyIndex<state.history.length-1){ state.historyIndex++; state.weights.set(state.history[state.historyIndex]); updateVertexColors(); renderCanvas(); }
  }
  function smoothWeights(iterations){
    iterations=iterations||1;
    for(let iter=0;iter<iterations;iter++){
      const next=new Float32Array(state.vertexCount);
      const cols=Math.ceil(Math.sqrt(state.vertexCount));
      for(let i=0;i<state.vertexCount;i++){
        let sum=state.weights[i], cnt=1;
        const neighbors=[i-1,i+1,i-cols,i+cols,i-cols-1,i-cols+1,i+cols-1,i+cols+1];
        for(const n of neighbors){ if(n>=0&&n<state.vertexCount){ sum+=state.weights[n]; cnt++; } }
        next[i]=sum/cnt;
      }
      state.weights.set(next);
    }
    updateVertexColors(); renderCanvas();
  }
  function autoWeightsFromBones(bonePositions){
    const falloff=2.2;
    for(let v=0;v<state.vertexCount;v++){
      const vx=state.positions[v*3], vy=state.positions[v*3+1], vz=state.positions[v*3+2];
      let bestDist=Infinity, secondDist=Infinity;
      for(let b=0;b<bonePositions.length;b++){
        const dx=vx-bonePositions[b][0], dy=vy-bonePositions[b][1], dz=vz-bonePositions[b][2];
        const d=Math.sqrt(dx*dx+dy*dy+dz*dz);
        if(d<bestDist){ secondDist=bestDist; bestDist=d; }
        else if(d<secondDist) secondDist=d;
      }
      const selDist=Math.sqrt((vx-bonePositions[state.selectedBone][0])**2+(vy-bonePositions[state.selectedBone][1])**2+(vz-bonePositions[state.selectedBone][2])**2);
      const w=1/Math.pow(selDist+0.3, falloff);
      const total=w+1/Math.pow(bestDist+0.3,falloff);
      state.weights[v]=w/total;
    }
    updateVertexColors(); renderCanvas();
  }
  function injectStyles(){
    if(document.getElementById('vg-weight-styles')) return;
    const s=document.createElement('style'); s.id='vg-weight-styles';
    s.textContent='.vg-weight{font-family:Segoe UI,system-ui,sans-serif;background:#14141e;color:#ccc;border:1px solid #2a2a3a;border-radius:6px;overflow:hidden;display:flex;flex-direction:column;height:100%;min-height:300px;user-select:none}'
      +'.vg-weight-toolbar{display:flex;align-items:center;gap:4px;padding:5px 8px;background:#0f0f1c;border-bottom:1px solid #2a2a3a;flex-shrink:0;flex-wrap:wrap}'
      +'.vg-weight-toolbar button{background:transparent;border:1px solid #2a2a3a;color:#aaa;padding:3px 8px;border-radius:4px;cursor:pointer;font-size:11px}'
      +'.vg-weight-toolbar button:hover{background:#1e1e3a;color:#ddd;border-color:#555} .vg-weight-toolbar button.active{background:#4FC3F7;color:#000;border-color:#4FC3F7}'
      +'.vg-weight-toolbar select{background:#1a1a2e;color:#ccc;border:1px solid #2a2a3a;padding:2px 6px;border-radius:4px;font-size:11px}'
      +'.vg-weight-toolbar label{font-size:11px;color:#888}'
      +'.vg-weight-toolbar input[type=range]{width:90px}'
      +'.vg-weight-toolbar .sep{width:1px;height:18px;background:#2a2a3a;margin:0 4px}'
      +'.vg-weight-main{display:flex;flex:1;overflow:hidden}'
      +'.vg-weight-sidebar{width:160px;min-width:160px;background:#0f0f1c;border-right:1px solid #2a2a3a;overflow-y:auto;padding:8px;display:flex;flex-direction:column;gap:6px}'
      +'.vg-weight-sidebar::-webkit-scrollbar{width:5px} .vg-weight-sidebar::-webkit-scrollbar-thumb{background:#3a3a55;border-radius:3px}'
      +'.vg-weight-sidebar .bone-item{padding:5px 8px;border-radius:4px;cursor:pointer;font-size:11px;display:flex;align-items:center;gap:6px;border:1px solid transparent}'
      +'.vg-weight-sidebar .bone-item:hover{background:#1e1e3a} .vg-weight-sidebar .bone-item.active{background:#1e2a3a;border-color:#4FC3F7;color:#4FC3F7}'
      +'.vg-weight-sidebar .bone-item .dot{width:8px;height:8px;border-radius:50%;flex-shrink:0}'
      +'.vg-weight-sidebar .section-title{font-size:10px;color:#666;text-transform:uppercase;letter-spacing:0.5px;margin-top:4px}'
      +'.vg-weight-canvas-wrap{flex:1;position:relative;overflow:hidden;background:#0a0a12;display:flex;align-items:center;justify-content:center}'
      +'.vg-weight-canvas-wrap canvas{background:#0a0a12;border-radius:4px;cursor:crosshair;max-width:100%;max-height:100%}'
      +'.vg-weight-legend{position:absolute;right:8px;top:8px;width:16px;height:160px;border-radius:8px;border:1px solid #2a2a3a;overflow:hidden;display:flex;flex-direction:column}'
      +'.vg-weight-legend-label{position:absolute;right:28px;font-size:9px;color:#888;font-family:monospace}'
      +'.vg-weight-brush{position:absolute;width:32px;height:32px;border:1.5px solid #4FC3F7;border-radius:50%;pointer-events:none;transform:translate(-50%,-50%);box-shadow:0 0 8px rgba(79,195,247,0.4);display:none;z-index:10}'
      +'.vg-weight-stats{position:absolute;left:8px;bottom:8px;background:rgba(15,15,28,0.9);border:1px solid #2a2a3a;border-radius:4px;padding:4px 8px;font-size:10px;color:#888;font-family:monospace}';
    document.head.appendChild(s);
  }
  function buildLayout(){
    container.innerHTML='';
    container.classList.add('vg-weight');
    const tb=document.createElement('div'); tb.className='vg-weight-toolbar';
    tb.innerHTML='<button id="wp-brush-add" class="active">Add</button><button id="wp-brush-sub">Sub</button><button id="wp-brush-smooth">Smooth</button><button id="wp-brush-blur">Blur</button><span class="sep"></span><label>Size</label><input type="range" id="wp-size" min="8" max="96" value="32"><span id="wp-size-val" style="font-size:10px;color:#888;min-width:28px">32</span><span class="sep"></span><label>Strength</label><input type="range" id="wp-strength" min="0" max="100" value="50"><span id="wp-strength-val" style="font-size:10px;color:#888;min-width:28px">0.50</span><span class="sep"></span><button id="wp-auto">Auto</button><button id="wp-smooth-btn">Smooth All</button><button id="wp-normalize">Normalize</button><span class="sep"></span><button id="wp-undo">Undo</button><button id="wp-redo">Redo</button><span class="sep"></span><label><input type="checkbox" id="wp-wire"> Wire</label>';
    container.appendChild(tb);
    const main=document.createElement('div'); main.className='vg-weight-main';
    const sidebar=document.createElement('div'); sidebar.className='vg-weight-sidebar'; sidebar.id='wp-sidebar';
    main.appendChild(sidebar);
    const wrap=document.createElement('div'); wrap.className='vg-weight-canvas-wrap'; wrap.id='wp-wrap';
    const canvas=document.createElement('canvas'); canvas.id='wp-canvas'; canvas.width=512; canvas.height=512;
    wrap.appendChild(canvas);
    const legend=document.createElement('div'); legend.className='vg-weight-legend'; legend.id='wp-legend';
    wrap.appendChild(legend);
    ['1.0','0.75','0.50','0.25','0.0'].forEach((lbl,i)=>{
      const el=document.createElement('div'); el.className='vg-weight-legend-label'; el.style.top=(8+i*38)+'px'; el.textContent=lbl; wrap.appendChild(el);
    });
    const brush=document.createElement('div'); brush.className='vg-weight-brush'; brush.id='wp-brush'; wrap.appendChild(brush);
    const stats=document.createElement('div'); stats.className='vg-weight-stats'; stats.id='wp-stats'; wrap.appendChild(stats);
    main.appendChild(wrap); container.appendChild(main);
    dom.sidebar=sidebar; dom.wrap=wrap; dom.canvas=canvas; dom.brushEl=brush; dom.stats=stats; dom.legend=legend;
  }
  function renderSidebar(){
    dom.sidebar.innerHTML='<div class="section-title">Bones</div>';
    state.boneNames.forEach((name,idx)=>{
      const el=document.createElement('div'); el.className='bone-item'+(state.selectedBone===idx?' active':'');
      const hue=(idx*47)%360;
      el.innerHTML='<span class="dot" style="background:hsl('+hue+',70%,55%)"></span><span style="flex:1;overflow:hidden;text-overflow:ellipsis">'+name+'</span><span style="font-size:9px;color:#666">'+(state.weights[idx]!==undefined?state.weights[idx].toFixed(2):'')+'</span>';
      el.addEventListener('click',function(){ state.selectedBone=idx; renderSidebar(); renderCanvas(); });
      dom.sidebar.appendChild(el);
    });
    const sec=document.createElement('div'); sec.className='section-title'; sec.textContent='Stats'; dom.sidebar.appendChild(sec);
    let min=1,max=0,avg=0;
    for(let i=0;i<state.vertexCount;i++){ const w=state.weights[i]; if(w<min) min=w; if(w>max) max=w; avg+=w; }
    avg/=state.vertexCount;
    const info=document.createElement('div'); info.style.cssText='font-size:10px;color:#666;font-family:monospace;line-height:1.6';
    info.innerHTML='Verts: '+state.vertexCount+'<br>Min: '+min.toFixed(3)+'<br>Max: '+max.toFixed(3)+'<br>Avg: '+avg.toFixed(3)+'<br>Active: '+state.boneNames[state.selectedBone];
    dom.sidebar.appendChild(info);
  }
  function renderCanvas(){
    const c=dom.canvas, ctx=c.getContext('2d');
    const w=c.width, h=c.height;
    const cols=Math.ceil(Math.sqrt(state.vertexCount)), rows=Math.ceil(state.vertexCount/cols);
    const cellW=w/cols, cellH=h/rows;
    ctx.clearRect(0,0,w,h);
    for(let i=0;i<state.vertexCount;i++){
      const col=i%cols, row=Math.floor(i/cols);
      const x=col*cellW, y=row*cellH;
      const colr=weightToColor(state.weights[i]);
      ctx.fillStyle='rgb('+Math.round(colr[0]*255)+','+Math.round(colr[1]*255)+','+Math.round(colr[2]*255)+')';
      ctx.fillRect(x+1,y+1,cellW-2,cellH-2);
      if(state.showWireframe){ ctx.strokeStyle='rgba(255,255,255,0.08)'; ctx.lineWidth=0.5; ctx.strokeRect(x,y,cellW,cellH); }
    }
    updateStats();
    renderLegend();
  }
  function renderLegend(){
    const c=document.createElement('canvas'); c.width=16; c.height=160;
    const ctx=c.getContext('2d');
    for(let y=0;y<160;y++){
      const t=1 - y/160;
      const colr=weightToColor(t);
      ctx.fillStyle='rgb('+Math.round(colr[0]*255)+','+Math.round(colr[1]*255)+','+Math.round(colr[2]*255)+')';
      ctx.fillRect(0,y,16,1);
    }
    dom.legend.innerHTML=''; dom.legend.appendChild(c);
  }
  function updateStats(){
    let min=1,max=0,avg=0;
    for(let i=0;i<state.vertexCount;i++){ const w=state.weights[i]; if(w<min) min=w; if(w>max) max=w; avg+=w; }
    avg/=state.vertexCount;
    dom.stats.textContent='min:'+min.toFixed(2)+' max:'+max.toFixed(2)+' avg:'+avg.toFixed(2)+' | '+state.boneNames[state.selectedBone]+' | brush:'+state.brush.mode+' r:'+state.brush.size;
  }
  function paintAt(cx, cy){
    const c=dom.canvas, rect=c.getBoundingClientRect();
    const scaleX=c.width/rect.width, scaleY=c.height/rect.height;
    const px=(cx-rect.left)*scaleX, py=(cy-rect.top)*scaleY;
    const cols=Math.ceil(Math.sqrt(state.vertexCount)), rows=Math.ceil(state.vertexCount/cols);
    const cellW=c.width/cols, cellH=c.height/rows;
    const radius=state.brush.size, strength=state.brush.strength, mode=state.brush.mode;
    const falloff=state.brush.falloff;
    let changed=false;
    for(let i=0;i<state.vertexCount;i++){
      const col=i%cols, row=Math.floor(i/cols);
      const vx=col*cellW+cellW/2, vy=row*cellH+cellH/2;
      const dx=vx-px, dy=vy-py, dist=Math.sqrt(dx*dx+dy*dy);
      if(dist>radius) continue;
      let fall=1 - dist/radius;
      if(falloff==='smooth') fall=fall*fall*(3-2*fall);
      else if(falloff==='sharp') fall=Math.pow(fall,2);
      const delta=strength*fall*0.08;
      const prev=state.weights[i];
      if(mode==='add') state.weights[i]=Math.min(1, state.weights[i]+delta);
      else if(mode==='sub') state.weights[i]=Math.max(0, state.weights[i]-delta);
      else if(mode==='smooth'){
        let sum=prev, cnt=1;
        const neighbors=[i-1,i+1,i-cols,i+cols];
        for(const n of neighbors){ if(n>=0&&n<state.vertexCount){ sum+=state.weights[n]; cnt++; } }
        const avg=sum/cnt;
        state.weights[i]=prev+(avg-prev)*delta*2;
      } else if(mode==='blur'){
        let sum=0,cnt=0;
        for(let j=0;j<state.vertexCount;j++){
          const c2=j%cols, r2=Math.floor(j/cols);
          const vx2=c2*cellW+cellW/2, vy2=r2*cellH+cellH/2;
          const d2=Math.sqrt((vx2-px)**2+(vy2-py)**2);
          if(d2<radius){ sum+=state.weights[j]; cnt++; }
        }
        if(cnt>0) state.weights[i]=state.weights[i]+(sum/cnt - state.weights[i])*delta*2;
      }
      if(state.weights[i]!==prev) changed=true;
    }
    if(changed){ renderCanvas(); }
  }
  function blurBrush(radius){
    smoothWeights(1);
  }
  function bindEvents(){
    document.getElementById('wp-brush-add').addEventListener('click',function(){ state.brush.mode='add'; updateToolbar(); });
    document.getElementById('wp-brush-sub').addEventListener('click',function(){ state.brush.mode='sub'; updateToolbar(); });
    document.getElementById('wp-brush-smooth').addEventListener('click',function(){ state.brush.mode='smooth'; updateToolbar(); });
    document.getElementById('wp-brush-blur').addEventListener('click',function(){ state.brush.mode='blur'; updateToolbar(); });
    document.getElementById('wp-size').addEventListener('input',function(e){ state.brush.size=parseInt(e.target.value); document.getElementById('wp-size-val').textContent=e.target.value; dom.brushEl.style.width=state.brush.size*2+'px'; dom.brushEl.style.height=state.brush.size*2+'px'; });
    document.getElementById('wp-strength').addEventListener('input',function(e){ state.brush.strength=parseInt(e.target.value)/100; document.getElementById('wp-strength-val').textContent=state.brush.strength.toFixed(2); });
    document.getElementById('wp-auto').addEventListener('click',function(){
      const bonePositions=state.boneNames.map((_,i)=>[ (Math.random()-0.5)*1.5, Math.random()*1.2, (Math.random()-0.5)*1.5 ]);
      pushHistory(); autoWeightsFromBones(bonePositions);
    });
    document.getElementById('wp-smooth-btn').addEventListener('click',function(){ pushHistory(); smoothWeights(2); });
    document.getElementById('wp-normalize').addEventListener('click',function(){
      pushHistory();
      let max=0; for(let i=0;i<state.vertexCount;i++) if(state.weights[i]>max) max=state.weights[i];
      if(max>0) for(let i=0;i<state.vertexCount;i++) state.weights[i]/=max;
      updateVertexColors(); renderCanvas();
    });
    document.getElementById('wp-undo').addEventListener('click',function(){ undo(); });
    document.getElementById('wp-redo').addEventListener('click',function(){ redo(); });
    document.getElementById('wp-wire').addEventListener('change',function(e){ state.showWireframe=e.target.checked; renderCanvas(); });
    const c=dom.canvas;
    let painting=false;
    c.addEventListener('mousedown',function(e){ painting=true; pushHistory(); paintAt(e.clientX,e.clientY); });
    c.addEventListener('mousemove',function(e){
      const rect=c.getBoundingClientRect();
      dom.brushEl.style.display='block';
      dom.brushEl.style.left=(e.clientX-rect.left+dom.wrap.getBoundingClientRect().left - dom.wrap.getBoundingClientRect().left)+'px';
      dom.brushEl.style.top=(e.clientY-rect.top)+'px';
      dom.brushEl.style.width=state.brush.size*2+'px';
      dom.brushEl.style.height=state.brush.size*2+'px';
      dom.brushEl.style.left=e.clientX - dom.wrap.getBoundingClientRect().left+'px';
      dom.brushEl.style.top=e.clientY - dom.wrap.getBoundingClientRect().top+'px';
      if(painting) paintAt(e.clientX,e.clientY);
    });
    c.addEventListener('mouseup',function(){ painting=false; });
    c.addEventListener('mouseleave',function(){ painting=false; dom.brushEl.style.display='none'; });
    c.addEventListener('mouseenter',function(){ dom.brushEl.style.display='block'; });
    document.addEventListener('keydown',function(e){
      if(e.key==='z'&&(e.ctrlKey||e.metaKey)){ e.preventDefault(); if(e.shiftKey) redo(); else undo(); }
      if(e.key==='y'&&(e.ctrlKey||e.metaKey)){ e.preventDefault(); redo(); }
    });
  }
  function updateToolbar(){
    ['add','sub','smooth','blur'].forEach(function(m){
      const btn=document.getElementById('wp-brush-'+m);
      if(btn) btn.classList.toggle('active', state.brush.mode===m);
    });
  }
  function init(el){
    container=el; state=createDefaultState();
    updateVertexColors();
    injectStyles(); buildLayout(); renderSidebar(); renderCanvas(); bindEvents();
    pushHistory();
  }
  function destroy(){ const s=document.getElementById('vg-weight-styles'); if(s) s.remove(); if(container) container.innerHTML=''; }
  window.VENGIANCE_WeightPaint={ init:init, destroy:destroy, getState:function(){return state;}, setState:function(s){state=s; updateVertexColors(); renderSidebar(); renderCanvas();}, smooth:smoothWeights, autoWeights:autoWeightsFromBones, weightToColor:weightToColor, getWeights:function(){return state.weights;}, setWeights:function(w){state.weights.set(w); updateVertexColors(); renderCanvas();} };
})();
`;
}
export function generateJS(){ return generateWeightPaintJS(); }
