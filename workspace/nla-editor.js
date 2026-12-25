export function generateNLAEditorJS(){
  return `
(function(){
  'use strict';
  const TRACK_H=44, HEADER_W=160, FRAME_W=10, STRIP_H=26;
  const COLORS=['#4FC3F7','#81C784','#FFB74D','#CE93D8','#4DB6AC','#F06292','#AED581','#BA68C8'];
  let container=null, state=null, dom={};
  function createDefaultState(){
    return {
      tracks:[
        { id:'track_0', name:'Base Layer', muted:false, locked:false, strips:[
          { id:'strip_0', action:'Walk', start:0, end:30, blendIn:4, blendOut:4, scale:1, repeat:1, isAdditive:false, color:COLORS[0] },
          { id:'strip_1', action:'Run', start:35, end:55, blendIn:4, blendOut:4, scale:1, repeat:1, isAdditive:false, color:COLORS[1] }
        ]},
        { id:'track_1', name:'Additive', muted:false, locked:false, strips:[
          { id:'strip_2', action:'Wave', start:10, end:25, blendIn:6, blendOut:6, scale:1, repeat:1, isAdditive:true, color:COLORS[3] }
        ]}
      ],
      actions:['Walk','Run','Jump','Idle','Wave','Punch','Dance','Fall'],
      playhead:0, duration:120, fps:30, zoom:1, scrollX:0, selectedStrip:null, clipboard:null
    };
  }
  function frameToX(f){ return f*FRAME_W*state.zoom; }
  function xToFrame(x){ return Math.round(x/(FRAME_W*state.zoom)); }
  function blendFactor(strip, frame){
    if(frame < strip.start) return 0;
    if(frame >= strip.end) return 0;
    const rel=frame - strip.start, len=strip.end - strip.start;
    if(rel < strip.blendIn) return rel/strip.blendIn;
    if(frame > strip.end - strip.blendOut) return (strip.end - frame)/strip.blendOut;
    return 1;
  }
  function evaluateNLA(frame){
    let base=[0,0,0], baseW=0;
    const additive=[0,0,0];
    for(const track of state.tracks){
      if(track.muted) continue;
      for(const s of track.strips){
        const bf=blendFactor(s, frame);
        if(bf<=0) continue;
        const w=bf*(s.isAdditive?1:1);
        if(s.isAdditive){
          const val=Math.sin(frame*0.1 + s.start*0.5)*w*0.3;
          additive[0]+=val; additive[1]+=val*0.5;
        } else {
          base[0]+=Math.sin(frame*0.05)*w; base[1]+=Math.cos(frame*0.06)*w; baseW+=w;
        }
      }
    }
    if(baseW>0){ base[0]/=baseW; base[1]/=baseW; }
    return [base[0]+additive[0], base[1]+additive[1], base[2]+additive[2]];
  }
  function injectStyles(){
    if(document.getElementById('vg-nla-styles')) return;
    const s=document.createElement('style'); s.id='vg-nla-styles';
    s.textContent='.vg-nla{font-family:Segoe UI,system-ui,sans-serif;background:#13131f;color:#ccc;border:1px solid #252540;border-radius:6px;overflow:hidden;display:flex;flex-direction:column;height:100%;min-height:260px;user-select:none}'
      +'.vg-nla-toolbar{display:flex;align-items:center;gap:4px;padding:5px 8px;background:#0f0f1c;border-bottom:1px solid #252540;flex-shrink:0;flex-wrap:wrap}'
      +'.vg-nla-toolbar button{background:transparent;border:1px solid #252540;color:#aaa;padding:3px 8px;border-radius:4px;cursor:pointer;font-size:12px}'
      +'.vg-nla-toolbar button:hover{background:#1e1e3a;color:#ddd;border-color:#555}'
      +'.vg-nla-toolbar .sep{width:1px;height:18px;background:#252540;margin:0 4px}'
      +'.vg-nla-toolbar .time{font-family:monospace;font-size:12px;color:#88ccff;background:#1a1a2e;padding:2px 8px;border-radius:3px;border:1px solid #252540;min-width:70px;text-align:center}'
      +'.vg-nla-main{display:flex;flex:1;overflow:hidden}'
      +'.vg-nla-sidebar{width:160px;min-width:160px;background:#0f0f1c;border-right:1px solid #252540;overflow-y:auto}'
      +'.vg-nla-sidebar::-webkit-scrollbar{width:5px} .vg-nla-sidebar::-webkit-scrollbar-thumb{background:#3a3a55;border-radius:3px}'
      +'.vg-nla-track-label{height:44px;display:flex;align-items:center;padding:0 8px;border-bottom:1px solid #252540;gap:6px;font-size:11px;cursor:pointer}'
      +'.vg-nla-track-label:hover{background:#1c1c34}'
      +'.vg-nla-track-label .add{margin-left:auto;color:#666;cursor:pointer;padding:2px 6px;border-radius:3px}'
      +'.vg-nla-track-label .add:hover{background:rgba(255,255,255,0.08);color:#ddd}'
      +'.vg-nla-body-wrap{flex:1;display:flex;flex-direction:column;overflow:hidden;position:relative}'
      +'.vg-nla-ruler{height:24px;background:#0f0f1c;border-bottom:1px solid #252540;position:relative;overflow:hidden;flex-shrink:0;cursor:pointer}'
      +'.vg-nla-ruler canvas{position:absolute;top:0;left:0}'
      +'.vg-nla-body{flex:1;overflow:auto;position:relative}'
      +'.vg-nla-body::-webkit-scrollbar{width:8px;height:8px} .vg-nla-body::-webkit-scrollbar-thumb{background:#3a3a55;border-radius:4px}'
      +'.vg-nla-body canvas{position:absolute;top:0;left:0;pointer-events:none}'
      +'.vg-nla-playhead{position:absolute;top:0;width:2px;background:#ff3355;pointer-events:none;z-index:20;box-shadow:0 0 6px rgba(255,51,85,0.5)}'
      +'.vg-nla-playhead::before{content:"";position:absolute;top:-24px;left:-5px;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid #ff3355}'
      +'.vg-nla-strip{position:absolute;height:26px;border-radius:4px;display:flex;align-items:center;padding:0 6px;font-size:10px;color:#fff;cursor:grab;overflow:hidden;white-space:nowrap;border:1px solid rgba(255,255,255,0.2);box-shadow:0 1px 4px rgba(0,0,0,0.3)}'
      +'.vg-nla-strip.selected{outline:2px solid #ffcc00;z-index:10}'
      +'.vg-nla-strip.additive{border-style:dashed;opacity:0.85}'
      +'.vg-nla-strip .handle{position:absolute;top:0;width:8px;height:100%;cursor:ew-resize;background:rgba(255,255,255,0.15)}'
      +'.vg-nla-strip .handle.left{left:0;border-radius:4px 0 0 4px} .vg-nla-strip .handle.right{right:0;border-radius:0 4px 4px 0}'
      +'.vg-nla-ctx{position:fixed;background:#1a1a2e;border:1px solid #444488;border-radius:6px;padding:4px 0;z-index:999;min-width:160px;box-shadow:0 4px 16px rgba(0,0,0,0.5)}'
      +'.vg-nla-ctx .it{padding:5px 12px;font-size:12px;cursor:pointer;color:#ccc} .vg-nla-ctx .it:hover{background:rgba(80,160,255,0.12)} .vg-nla-ctx .sep{height:1px;background:#252540;margin:3px 8px}';
    document.head.appendChild(s);
  }
  function buildLayout(){
    container.innerHTML='';
    container.classList.add('vg-nla');
    const tb=document.createElement('div'); tb.className='vg-nla-toolbar';
    tb.innerHTML='<button id="nla-play">\\u25B6</button><button id="nla-pause">\\u23F8</button><button id="nla-stop">\\u23F9</button><span class="sep"></span><span class="time" id="nla-time">0f</span><span class="sep"></span><button id="nla-zoom-in">+</button><button id="nla-zoom-out">-</button><button id="nla-zoom-fit">Fit</button><span class="sep"></span><button id="nla-add-track">+Track</button><button id="nla-add-strip">+Strip</button><button id="nla-dup">Dup</button><button id="nla-del">Del</button><span class="sep"></span><button id="nla-blend-up">Blend+</button><button id="nla-blend-down">Blend-</button>';
    container.appendChild(tb);
    const main=document.createElement('div'); main.className='vg-nla-main';
    const sidebar=document.createElement('div'); sidebar.className='vg-nla-sidebar'; sidebar.id='nla-sidebar';
    main.appendChild(sidebar);
    const wrap=document.createElement('div'); wrap.className='vg-nla-body-wrap'; wrap.id='nla-wrap';
    const ruler=document.createElement('div'); ruler.className='vg-nla-ruler'; ruler.id='nla-ruler';
    const rc=document.createElement('canvas'); rc.id='nla-ruler-canvas'; ruler.appendChild(rc);
    wrap.appendChild(ruler);
    const body=document.createElement('div'); body.className='vg-nla-body'; body.id='nla-body';
    const mc=document.createElement('canvas'); mc.id='nla-main-canvas'; body.appendChild(mc);
    const ph=document.createElement('div'); ph.className='vg-nla-playhead'; ph.id='nla-playhead'; body.appendChild(ph);
    const stripLayer=document.createElement('div'); stripLayer.id='nla-strip-layer'; stripLayer.style.cssText='position:absolute;top:0;left:0;right:0;bottom:0;pointer-events:none;';
    body.appendChild(stripLayer);
    wrap.appendChild(body); main.appendChild(wrap); container.appendChild(main);
    dom.sidebar=sidebar; dom.wrap=wrap; dom.ruler=ruler; dom.rulerCanvas=rc; dom.body=body; dom.mainCanvas=mc; dom.playhead=ph; dom.stripLayer=stripLayer;
  }
  function render(){
    renderSidebar(); renderRuler(); renderBody(); renderStrips(); updatePlayhead(); updateTime();
  }
  function renderSidebar(){
    dom.sidebar.innerHTML='';
    state.tracks.forEach((t,idx)=>{
      const el=document.createElement('div'); el.className='vg-nla-track-label';
      el.innerHTML='<span style="width:8px;height:8px;border-radius:50%;background:'+(t.strips[0]?t.strips[0].color:'#555')+';display:inline-block;flex-shrink:0"></span><span style="flex:1;overflow:hidden;text-overflow:ellipsis">'+t.name+'</span>'+(t.muted?'<span style="color:#f55;font-size:10px">M</span>':'')+'<span class="add" data-add="'+idx+'">+</span>';
      el.addEventListener('click',function(e){
        if(e.target.dataset.add!==undefined){ const sid='strip_'+Date.now(); t.strips.push({ id:sid, action:state.actions[0], start:state.playhead, end:state.playhead+20, blendIn:4, blendOut:4, scale:1, repeat:1, isAdditive:false, color:COLORS[t.strips.length%COLORS.length] }); render(); return; }
        document.querySelectorAll('.vg-nla-track-label').forEach(x=>x.style.background='');
        el.style.background='#1c1c34';
      });
      el.addEventListener('contextmenu',function(e){
        e.preventDefault(); showTrackMenu(e,t,idx);
      });
      dom.sidebar.appendChild(el);
    });
    const addT=document.createElement('div'); addT.className='vg-nla-track-label'; addT.style.justifyContent='center'; addT.style.color='#666'; addT.textContent='+ Add Track';
    addT.addEventListener('click',function(){ state.tracks.push({ id:'track_'+Date.now(), name:'Track '+(state.tracks.length+1), muted:false, locked:false, strips:[] }); render(); });
    dom.sidebar.appendChild(addT);
  }
  function renderRuler(){
    const c=dom.rulerCanvas, pw=dom.wrap.clientWidth||800;
    c.width=pw; c.height=24; c.style.width=pw+'px';
    const ctx=c.getContext('2d'); ctx.clearRect(0,0,pw,24);
    const fw=FRAME_W*state.zoom, step=fw>=16?5:fw>=6?10:20;
    ctx.font='10px monospace'; ctx.fillStyle='#8888aa'; ctx.strokeStyle='#3a3a5a';
    for(let f=0; f<=state.duration; f++){
      const x=frameToX(f);
      if(f%step===0){ ctx.beginPath(); ctx.moveTo(x,10); ctx.lineTo(x,24); ctx.stroke(); ctx.fillText(String(f),x+2,10); }
      else if(fw>=8){ ctx.beginPath(); ctx.moveTo(x,18); ctx.lineTo(x,24); ctx.stroke(); }
    }
  }
  function renderBody(){
    const c=dom.mainCanvas, pw=Math.max(frameToX(state.duration+10), dom.wrap.clientWidth||800), ph=state.tracks.length*TRACK_H;
    c.width=pw; c.height=ph; c.style.width=pw+'px'; c.style.height=ph+'px';
    const ctx=c.getContext('2d'); ctx.clearRect(0,0,pw,ph);
    state.tracks.forEach((t,i)=>{
      const y=i*TRACK_H;
      ctx.fillStyle=i%2===0?'#16162a':'#131325'; ctx.fillRect(0,y,pw,TRACK_H);
      ctx.fillStyle='#252540'; ctx.fillRect(0,y+TRACK_H-1,pw,1);
      ctx.fillStyle='rgba(255,255,255,0.02)';
      for(let f=0; f<=state.duration; f+=10){ const x=frameToX(f); ctx.fillRect(x,y,1,TRACK_H); }
    });
  }
  function renderStrips(){
    dom.stripLayer.innerHTML='';
    dom.stripLayer.style.width=frameToX(state.duration+10)+'px';
    dom.stripLayer.style.height=(state.tracks.length*TRACK_H)+'px';
    state.tracks.forEach((track,ti)=>{
      track.strips.forEach(strip=>{
        const el=document.createElement('div');
        el.className='vg-nla-strip'+(state.selectedStrip===strip.id?' selected':'')+(strip.isAdditive?' additive':'');
        el.style.left=frameToX(strip.start)+'px';
        el.style.top=(ti*TRACK_H + (TRACK_H-STRIP_H)/2)+'px';
        el.style.width=Math.max(20, frameToX(strip.end)-frameToX(strip.start))+'px';
        el.style.background=strip.color;
        el.style.pointerEvents='auto';
        el.innerHTML='<span class="handle left" data-handle="left"></span><span style="flex:1;text-align:center;pointer-events:none">'+strip.action+(strip.isAdditive?' (add)':'')+'</span><span class="handle right" data-handle="right"></span>';
        el.addEventListener('mousedown',function(e){
          e.stopPropagation();
          state.selectedStrip=strip.id;
          renderStrips();
          if(e.target.dataset.handle){ startResize(e,strip); }
          else { startDrag(e,strip); }
        });
        el.addEventListener('dblclick',function(e){
          e.stopPropagation();
          strip.isAdditive=!strip.isAdditive;
          renderStrips();
        });
        el.addEventListener('contextmenu',function(e){
          e.preventDefault(); e.stopPropagation();
          state.selectedStrip=strip.id; renderStrips(); showStripMenu(e,strip,track);
        });
        dom.stripLayer.appendChild(el);
      });
    });
  }
  function startDrag(e, strip){
    const startX=e.clientX, origStart=strip.start, origEnd=strip.end;
    const onMove=function(ev){
      const dFrame=Math.round((ev.clientX-startX)/(FRAME_W*state.zoom));
      const len=origEnd-origStart;
      let ns=Math.max(0, origStart+dFrame);
      strip.start=ns; strip.end=ns+len;
      renderStrips(); renderRuler();
    };
    const onUp=function(){ document.removeEventListener('mousemove',onMove); document.removeEventListener('mouseup',onUp); };
    document.addEventListener('mousemove',onMove); document.addEventListener('mouseup',onUp);
  }
  function startResize(e, strip){
    const handle=e.target.dataset.handle, startX=e.clientX, origStart=strip.start, origEnd=strip.end;
    const onMove=function(ev){
      const dFrame=Math.round((ev.clientX-startX)/(FRAME_W*state.zoom));
      if(handle==='left'){ strip.start=Math.max(0, Math.min(origEnd-2, origStart+dFrame)); }
      else { strip.end=Math.max(strip.start+2, origEnd+dFrame); }
      renderStrips(); renderRuler();
    };
    const onUp=function(){ document.removeEventListener('mousemove',onMove); document.removeEventListener('mouseup',onUp); };
    document.addEventListener('mousemove',onMove); document.addEventListener('mouseup',onUp);
  }
  function updatePlayhead(){
    dom.playhead.style.left=frameToX(state.playhead)+'px';
    dom.playhead.style.height=(state.tracks.length*TRACK_H)+'px';
  }
  function updateTime(){
    const el=document.getElementById('nla-time');
    if(el) el.textContent=state.playhead+'f / '+state.duration+'f';
  }
  function showStripMenu(e, strip, track){
    removeMenu();
    const m=document.createElement('div'); m.className='vg-nla-ctx';
    m.style.left=e.clientX+'px'; m.style.top=e.clientY+'px';
    function add(label, fn){ const d=document.createElement('div'); d.className='it'; d.textContent=label; d.addEventListener('click',function(){ fn(); removeMenu(); render(); }); m.appendChild(d); }
    add('Duplicate',function(){ track.strips.push({ ...strip, id:'strip_'+Date.now(), start:strip.end+2, end:strip.end+2+(strip.end-strip.start) }); });
    add('Delete',function(){ track.strips=track.strips.filter(s=>s.id!==strip.id); state.selectedStrip=null; });
    const sep=document.createElement('div'); sep.className='sep'; m.appendChild(sep);
    add(strip.isAdditive?'Set Replace':'Set Additive',function(){ strip.isAdditive=!strip.isAdditive; });
    add('Blend In +1',function(){ strip.blendIn=Math.min(12,strip.blendIn+1); });
    add('Blend Out +1',function(){ strip.blendOut=Math.min(12,strip.blendOut+1); });
    document.body.appendChild(m);
    setTimeout(function(){ document.addEventListener('click',removeMenu,{once:true}); },0);
  }
  function showTrackMenu(e, track, idx){
    removeMenu();
    const m=document.createElement('div'); m.className='vg-nla-ctx';
    m.style.left=e.clientX+'px'; m.style.top=e.clientY+'px';
    function add(label,fn){ const d=document.createElement('div'); d.className='it'; d.textContent=label; d.addEventListener('click',function(){ fn(); removeMenu(); render(); }); m.appendChild(d); }
    add(track.muted?'Unmute':'Mute',function(){ track.muted=!track.muted; });
    add('Delete Track',function(){ state.tracks.splice(idx,1); });
    add('Add Strip Here',function(){ track.strips.push({ id:'strip_'+Date.now(), action:state.actions[0], start:state.playhead, end:state.playhead+20, blendIn:4, blendOut:4, scale:1, repeat:1, isAdditive:false, color:COLORS[Math.floor(Math.random()*COLORS.length)] }); });
    document.body.appendChild(m);
    setTimeout(function(){ document.addEventListener('click',removeMenu,{once:true}); },0);
  }
  function removeMenu(){ document.querySelectorAll('.vg-nla-ctx').forEach(function(x){ x.remove(); }); }
  function bindEvents(){
    document.getElementById('nla-play').addEventListener('click',function(){ play(); });
    document.getElementById('nla-pause').addEventListener('click',function(){ pause(); });
    document.getElementById('nla-stop').addEventListener('click',function(){ pause(); state.playhead=0; updatePlayhead(); updateTime(); });
    document.getElementById('nla-zoom-in').addEventListener('click',function(){ state.zoom=Math.min(4,state.zoom*1.3); render(); });
    document.getElementById('nla-zoom-out').addEventListener('click',function(){ state.zoom=Math.max(0.25,state.zoom/1.3); render(); });
    document.getElementById('nla-zoom-fit').addEventListener('click',function(){ const w=dom.wrap.clientWidth||800; state.zoom=Math.max(0.25,w/((state.duration+10)*FRAME_W)); render(); });
    document.getElementById('nla-add-track').addEventListener('click',function(){ state.tracks.push({ id:'track_'+Date.now(), name:'Track '+(state.tracks.length+1), muted:false, locked:false, strips:[] }); render(); });
    document.getElementById('nla-add-strip').addEventListener('click',function(){
      const track=state.tracks[0]; if(!track) return;
      track.strips.push({ id:'strip_'+Date.now(), action:state.actions[Math.floor(Math.random()*state.actions.length)], start:state.playhead, end:state.playhead+20, blendIn:4, blendOut:4, scale:1, repeat:1, isAdditive:false, color:COLORS[Math.floor(Math.random()*COLORS.length)] }); render();
    });
    document.getElementById('nla-dup').addEventListener('click',function(){
      if(!state.selectedStrip) return;
      for(const tr of state.tracks){ const s=tr.strips.find(x=>x.id===state.selectedStrip); if(s){ tr.strips.push({ ...s, id:'strip_'+Date.now(), start:s.end+2, end:s.end+2+(s.end-s.start) }); render(); break; } }
    });
    document.getElementById('nla-del').addEventListener('click',function(){
      if(!state.selectedStrip) return;
      for(const tr of state.tracks){ tr.strips=tr.strips.filter(s=>s.id!==state.selectedStrip); } state.selectedStrip=null; render();
    });
    document.getElementById('nla-blend-up').addEventListener('click',function(){
      for(const tr of state.tracks){ const s=tr.strips.find(x=>x.id===state.selectedStrip); if(s){ s.blendIn=Math.min(12,s.blendIn+1); s.blendOut=Math.min(12,s.blendOut+1); render(); break; } }
    });
    document.getElementById('nla-blend-down').addEventListener('click',function(){
      for(const tr of state.tracks){ const s=tr.strips.find(x=>x.id===state.selectedStrip); if(s){ s.blendIn=Math.max(0,s.blendIn-1); s.blendOut=Math.max(0,s.blendOut-1); render(); break; } }
    });
    dom.ruler.addEventListener('mousedown',function(e){
      const rect=dom.ruler.getBoundingClientRect(); const x=e.clientX-rect.left;
      state.playhead=Math.max(0,Math.min(state.duration,xToFrame(x))); updatePlayhead(); updateTime();
      const onMove=function(ev){ const mx=ev.clientX-rect.left; state.playhead=Math.max(0,Math.min(state.duration,xToFrame(mx))); updatePlayhead(); updateTime(); };
      const onUp=function(){ document.removeEventListener('mousemove',onMove); document.removeEventListener('mouseup',onUp); };
      document.addEventListener('mousemove',onMove); document.addEventListener('mouseup',onUp);
    });
    dom.body.addEventListener('mousedown',function(e){
      if(e.target.closest('.vg-nla-strip')) return;
      const rect=dom.body.getBoundingClientRect(); const x=e.clientX-rect.left+dom.body.scrollLeft;
      state.playhead=Math.max(0,Math.min(state.duration,xToFrame(x))); updatePlayhead(); updateTime();
      state.selectedStrip=null; renderStrips();
    });
    dom.body.addEventListener('wheel',function(e){
      if(e.ctrlKey||e.metaKey){ e.preventDefault(); state.zoom=Math.max(0.25,Math.min(4,state.zoom*(e.deltaY<0?1.15:0.87))); render(); }
    },{passive:false});
    document.addEventListener('keydown',function(e){
      if(!container.contains(document.activeElement) && document.activeElement!==document.body) return;
      if(e.key==='Delete'||e.key==='Backspace'){ if(state.selectedStrip){ for(const tr of state.tracks) tr.strips=tr.strips.filter(s=>s.id!==state.selectedStrip); state.selectedStrip=null; render(); } }
      if(e.key==='d' && (e.ctrlKey||e.metaKey)){ e.preventDefault(); document.getElementById('nla-dup').click(); }
      if(e.key===' '){ e.preventDefault(); if(playTimer) pause(); else play(); }
    });
  }
  let playTimer=null;
  function play(){
    if(playTimer) return;
    playTimer=setInterval(function(){
      state.playhead=(state.playhead+1)%(state.duration+1);
      updatePlayhead(); updateTime();
      if(typeof window.__vengianceNLATick==='function') window.__vengianceNLATick(state.playhead, evaluateNLA(state.playhead));
    },1000/state.fps);
  }
  function pause(){ if(playTimer){ clearInterval(playTimer); playTimer=null; } }
  function init(el){
    container=el; state=createDefaultState();
    injectStyles(); buildLayout(); bindEvents(); render();
    container.tabIndex=-1;
  }
  function destroy(){ pause(); removeMenu(); const s=document.getElementById('vg-nla-styles'); if(s) s.remove(); if(container) container.innerHTML=''; }
  window.VENGIANCE_NLA={ init: init, destroy: destroy, getState:function(){ return state; }, setState:function(s){ state=s; render(); }, evaluate:evaluateNLA, setPlayhead:function(f){ state.playhead=Math.max(0,Math.min(state.duration,f)); updatePlayhead(); updateTime(); }, play:play, pause:pause, render:render };
})();
`;
}
export function generateJS(){ return generateNLAEditorJS(); }
