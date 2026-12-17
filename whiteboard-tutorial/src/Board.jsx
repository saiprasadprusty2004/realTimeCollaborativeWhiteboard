import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  MousePointer2, Hand, Pencil, Eraser, Square, Circle, MoveUpRight, Minus, Type,
  StickyNote, Undo2, Redo2, Plus, Scan, ChevronDown, Trash2, Check, PaintBucket
} from "lucide-react";
import { colors, extent, hit, ink, move, paint, papers, uid } from "./drawing";

const tools = [
  ["SELECT","Select",MousePointer2,"v"], ["PAN","Pan",Hand,"h"],
  ["BRUSH","Pen",Pencil,"p"], ["ERASER","Eraser",Eraser,"e"],
  ["RECTANGLE","Rectangle",Square,"r"], ["CIRCLE","Ellipse",Circle,"o"],
  ["LINE","Line",Minus,"l"], ["ARROW","Arrow",MoveUpRight,"a"],
  ["TEXT","Text",Type,"t"], ["NOTE","Sticky note",StickyNote,"n"]
];
const clampZoom = n => Math.max(.05, Math.min(5,n));
function fit(items) {
  const [l,t,r,b] = extent(items);
  const width = innerWidth, height = innerHeight;
  const mobile = width <= 720;
  if (!items.length) return {x:width/2,y:height/2,z:1};
  const z = clampZoom(Math.min(1,(width-(mobile?42:200))/(r-l || 1),
    (height-(mobile?245:212))/(b-t || 1)));
  return {x:width/2+(mobile?0:14)-z*(l+r)/2, y:height/2-(mobile?29:0)-z*(t+b)/2, z};
}

export function Button({label,children,...props}) {
  return <button type="button" aria-label={label} title={label} {...props}>{children}</button>;
}

export default function Board({state, modal, open}) {
  const {board, commit, undo, history, peers, cursor} = state;
  const items = board.elements;
  const canvas = useRef();
  const drag = useRef();
  const space = useRef(false);
  const lastSent = useRef(0);
  const [view, setView] = useState(() => fit(items));
  const [tool,setTool] = useState("SELECT");
  const [draft,setDraft] = useState(null);
  const [hidden,setHidden] = useState([]);
  const [selected,select] = useState(null);
  const [color,setColor] = useState(ink);
  const [paper,setPaper] = useState(papers[0]);
  const [size,setSize] = useState(3);
  const [fill,setFill] = useState(false);
  const [weights,setWeights] = useState(false);
  const item = items.find(e => e.id === selected);
  const note = tool === "NOTE" || item?.type === "NOTE";
  const canFill = ["RECTANGLE","CIRCLE"].includes(item?.type || tool);
  const current = note ? item?.fill || paper : item?.stroke || color;
  const visible = items.filter(e => !hidden.includes(e.id));
  if (draft) {
    const index = visible.findIndex(e => e.id === draft.id);
    if (index === -1) visible.push(draft);
    else visible[index] = draft;
  }

  useLayoutEffect(() => {
    const c = canvas.current;
    const w = Math.round(innerWidth*devicePixelRatio), h = Math.round(innerHeight*devicePixelRatio);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    paint(c, visible, view, selected);
  });

  useEffect(() => {
    const resize = () => setView(fit(items));
    window.addEventListener("resize",resize);
    return () => window.removeEventListener("resize",resize);
  }, [items]);

  useEffect(() => {
    let mounted = true;
    Promise.all([document.fonts.load("400 24px Kalam"),document.fonts.load("700 72px Kalam")])
      .then(() => { if (mounted) setView(v => ({...v})); });
    return () => { mounted = false; };
  }, []);

  function choose(name) {
    setTool(name); select(null); setWeights(false);
  }
  function cancel() {
    drag.current = null; setDraft(null); setHidden([]); choose("SELECT");
  }
  function zoom(factor, x=innerWidth/2, y=innerHeight/2) {
    setView(v => {
      const z = clampZoom(v.z*factor);
      return {x:x-(x-v.x)*z/v.z,y:y-(y-v.y)*z/v.z,z};
    });
  }
  useEffect(() => {
    function wheel(e) {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY*.0015), e.clientX, e.clientY);
    }
    const c = canvas.current;
    c.addEventListener("wheel",wheel,{ passive:false });
    return () => c.removeEventListener("wheel",wheel);
  }, []);
  useEffect(() => {
    function keydown(e) {
      if (modal || e.target.matches("input,textarea")) return;
      const key = e.key.toLowerCase();
      if (key === "escape") return cancel();
      if (drag.current) return;
      if (e.ctrlKey || e.metaKey) {
        if (["z","y"].includes(key)) {
          e.preventDefault();
          undo(key === "y" || e.shiftKey ? "redo":"undo");
          select(null);
        }
      } else if (e.code === "Space" && e.target.tagName !== "BUTTON") {
        e.preventDefault(); space.current = true;
      } else if (item && ["backspace","delete"].includes(key)) {
        commit([], [selected]); select(null);
      } else {
        const shortcut = tools.find(t => t[3] === key);
        if (shortcut) choose(shortcut[0]);
      }
    }
    const up = e => { if (e.code === "Space" || e.type === "blur") space.current = false; };
    window.addEventListener("keydown",keydown);
    window.addEventListener("keyup",up);
    window.addEventListener("blur",up);
    return () => {
      window.removeEventListener("keydown",keydown);
      window.removeEventListener("keyup",up);
      window.removeEventListener("blur",up);
    };
  });

  const point = e => ({x:(e.clientX-view.x)/view.z, y:(e.clientY-view.y)/view.z});
  function erase(p, d) {
    const target = hit(items.filter(e => !d.gone.includes(e.id)), p, view.z);
    if (target) { d.gone.push(target.id); setHidden([...d.gone]); }
  }
  function start(e) {
    if (e.button > 1 || drag.current || !e.isPrimary) return;
    setWeights(false);
    e.currentTarget.focus();
    const p = point(e);
    const mode = e.button === 1 || space.current ? "PAN" : tool;
    const target = hit(items,p,view.z);
    const d = { mode, start:p, view, x:e.clientX, y:e.clientY, target, gone:[], pointer:e.pointerId };
    if (mode === "SELECT") {
      select(target?.id);
      if (!target) return;
    } else if (mode === "TEXT" || mode === "NOTE") {
      const sticky = mode === "NOTE";
      open("write", { id:uid(),type:mode,stroke:color,fill:sticky?paper:null,
        x1:p.x-(sticky?96:0), y1:p.y-(sticky?86:0), x2:p.x+(sticky?96:0),
        y2:p.y+(sticky?86:0), size:22+size*2, text:"" });
      choose("SELECT");
      return;
    } else if (mode === "ERASER") erase(p,d);
    else if (mode !== "PAN") {
      d.item = {id:uid(),type:mode,x1:p.x,y1:p.y,x2:p.x,y2:p.y,stroke:color,
        fill:canFill && fill ? color:null, size};
      if (mode === "BRUSH") d.item.points = [p];
      setDraft(d.item);
    }
    drag.current = d;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function update(e) {
    const p = point(e), d = drag.current;
    if (Date.now()-lastSent.current > 45) { cursor(p); lastSent.current = Date.now(); }
    if (!d || d.pointer !== e.pointerId) return;
    if (d.mode === "PAN") {
      setView({...d.view,x:d.view.x+e.clientX-d.x,y:d.view.y+e.clientY-d.y});
    } else if (d.mode === "ERASER") erase(p,d);
    else {
      if (d.mode === "SELECT") {
        if (Math.hypot(e.clientX-d.x,e.clientY-d.y) < 3 && !d.item) return;
        d.item = move(d.target,p.x-d.start.x,p.y-d.start.y);
      } else if (d.mode === "BRUSH") {
        if (d.item.points.length >= 12000) return;
        d.item = {...d.item, points:[...d.item.points,p]};
      } else d.item = {...d.item,x2:p.x,y2:p.y};
      setDraft(d.item);
    }
  }
  function finish(e) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    if (d.mode !== "ERASER") update(e);
    if (d.item) commit([d.item]);
    if (d.gone.length) commit([], d.gone);
    setDraft(null); setHidden([]); drag.current = null;
  }
  function changeColor(value) {
    if (note) setPaper(value);
    else setColor(value);
    if (item) commit([{ ...item, roughEle:undefined,
      ...(note ? {fill:value} : {stroke:value,fill:item.fill?value:null}) }]);
  }

  return <>
    <canvas ref={canvas} tabIndex={-1} aria-label="Drawing board" style={{
      cursor:tool === "PAN" ? "grab" : tool === "SELECT" ? "default" : "crosshair",
      backgroundPosition:view.x+"px "+view.y+"px",
      backgroundSize:Math.max(10,24*view.z)+"px "+Math.max(10,24*view.z)+"px"
    }} onPointerDown={start} onPointerMove={update} onPointerUp={finish} onPointerCancel={cancel}
      onDoubleClick={e => {
        const target = hit(items,point(e),view.z);
        if (tool === "SELECT" && ["NOTE","TEXT"].includes(target?.type)) open("write",target);
      }}/>
    {Object.values(peers).map(p => <MousePointer2 className="peer" key={p.id}
      style={{left:view.x+p.x*view.z,top:view.y+p.y*view.z}}/>)}
    <nav className="panel tools" aria-label="Drawing tools">
      {tools.map(([name,label,Icon,key],i) => <React.Fragment key={name}>
        {[2,4,8].includes(i) && <i/>}
        <Button label={label+" ("+key.toUpperCase()+")"} aria-pressed={tool===name}
          onClick={() => choose(name)}><Icon fill={name==="SELECT"?"currentColor":"none"}/></Button>
      </React.Fragment>)}
    </nav>
    <div className="bottom">
      <div className="panel undo">
        {["undo","redo"].map((side,i) => <Button key={side} label={i?"Redo":"Undo"}
          disabled={!history[side].length} onClick={() => { undo(side); select(null); }}>
          {i ? <Redo2/> : <Undo2/>}</Button>)}
      </div>
      <div className="panel palette">
        {(note?papers:colors).map(c => <Button key={c} label={"Use "+c}
          className="color" aria-pressed={current===c} style={{"--color":c}} onClick={() => changeColor(c)}/>)}
        <label className="spectrum" title="Custom color">
          <input type="color" aria-label="Custom color" value={current} onChange={e => changeColor(e.target.value)}/>
        </label>
        {!note && <>
          <i/>
          <Button className="weight" label="Stroke width" onClick={() => setWeights(!weights)}>
            <span style={{height:Math.min(10,item?.size || size)}}/><ChevronDown size={14}/>
          </Button>
        </>}
        {weights && <div className="panel weights">{[1,3,6,10].map(w =>
          <Button label={w+" px"} key={w} onClick={() => {
            setSize(w); setWeights(false);
            if (item) commit([{...item, size:item.type==="TEXT"?22+w*2:w,roughEle:undefined}]);
          }}><span style={{height:w}}/>{w===size && <Check size={14}/>}</Button>)}</div>}
        {canFill && <Button label="Fill shape" aria-pressed={!!(item?item.fill:fill)} onClick={() => {
          if (item) commit([{...item,fill:item.fill ? null : item.stroke,roughEle:undefined}]);
          else setFill(!fill);
        }}><PaintBucket/></Button>}
        {item && <Button label="Delete selection" onClick={() => { commit([],[selected]); select(null); }}><Trash2/></Button>}
      </div>
      <div className="panel zoom">
        <Button label="Zoom out" onClick={() => zoom(1/1.2)}><Minus/></Button>
        <Button label="Reset zoom" onClick={() => zoom(1/view.z)}>{Math.round(view.z*100)}%</Button>
        <Button label="Zoom in" onClick={() => zoom(1.2)}><Plus/></Button><i/>
        <Button label="Fit to drawing" onClick={() => setView(fit(items))}><Scan/></Button>
      </div>
    </div>
  </>;
}
