import rough from "roughjs";
import { drawArt } from "./starter";

export const ink = "#25252f";
export const uid = () => crypto.randomUUID();
export const colors = [ink, "#8054ef", "#3983f6", "#17b880", "#ffbf31", "#ff763b", "#ef4e69"];
export const papers = ["#ffeb92", "#ffc9dd", "#cfc4ff", "#bef0ff", "#aff0d6", "#ffd5ae"];

function font(e) {
  return (e.bold ? "700 " : "400 ") + (e.size || 28) + "px Kalam";
}

const measure = document.createElement("canvas").getContext("2d");
export function bounds(e) {
  if (e.type === "BRUSH") {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const {x, y} of e.points) {
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    return [left, top, right, bottom];
  }
  const { x1, x2, y1, y2 } = e;
  if (e.type === "TEXT") {
    measure.font = font(e);
    const lines = e.text.split("\n");
    return [x1, y1, x1 + Math.max(...lines.map(l => measure.measureText(l).width)),
      y1 + lines.length * (e.size || 28) * 1.2];
  }
  return [Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)];
}

export function extent(items) {
  return items.reduce(([l, t, r, b], e) => {
    const [x, y, a, z] = bounds(e);
    return [Math.min(l,x), Math.min(t,y), Math.max(r,a), Math.max(b,z)];
  }, [Infinity, Infinity, -Infinity, -Infinity]);
}

export function move(e, dx, dy) {
  if (e.type === "BRUSH") return { ...e, points: e.points.map(p => ({x: p.x + dx, y: p.y + dy})) };
  return { ...e, x1: e.x1 + dx, x2: e.x2 + dx, y1: e.y1 + dy, y2: e.y2 + dy, roughEle: undefined };
}

function shape(e) {
  const {type, x1, y1, x2, y2} = e;
  const path = new Path2D();
  if (type === "BRUSH") {
    const [p] = e.points;
    path.moveTo(p.x, p.y);
    for (const point of e.points) path.lineTo(point.x, point.y);
  } else if (type === "RECTANGLE") {
    path.rect(x1, y1, x2 - x1, y2 - y1);
  } else if (type === "CIRCLE") {
    path.ellipse((x1+x2)/2, (y1+y2)/2, Math.abs(x1-x2)/2, Math.abs(y1-y2)/2, 0, 0, Math.PI*2);
  } else {
    path.moveTo(x1, y1);
    path.lineTo(x2, y2);
    if (type === "ARROW") {
      const angle = Math.atan2(y2-y1, x2-x1);
      const len = Math.min(15 + e.size, Math.hypot(y2-y1, x2-x1) * .38);
      for (const a of [angle-.5, angle+.5]) {
        path.moveTo(x2, y2);
        path.lineTo(x2 - len*Math.cos(a), y2 - len*Math.sin(a));
      }
    }
  }
  return path;
}

export function hit(items, p, zoom) {
  return items.findLast(e => {
    if (["NOTE","TEXT","ART"].includes(e.type)) {
      const [l,t,r,b] = bounds(e);
      return p.x >= l && p.x <= r && p.y >= t && p.y <= b;
    }
    measure.lineCap = "round";
    measure.lineWidth = (e.size || 3) + 12 / zoom;
    const path = shape(e);
    return measure.isPointInStroke(path, p.x, p.y) || (e.fill && measure.isPointInPath(path, p.x, p.y));
  });
}

function note(ctx, e) {
  const w = e.x2-e.x1, h = e.y2-e.y1;
  ctx.translate(e.x1, e.y1);
  ctx.fillStyle = e.fill;
  ctx.shadowColor = "#30245024";
  ctx.shadowOffsetY = 5;
  ctx.shadowBlur = 9;
  ctx.fillRect(0,0,w,h);
  ctx.shadowColor = "transparent";
  const shade = ctx.createLinearGradient(0,0,0,h);
  shade.addColorStop(0, "#ffffff26");
  shade.addColorStop(1, "#ffffff00");
  ctx.fillStyle = shade;
  ctx.fillRect(0,0,w,h);
  ctx.fillStyle = "#ffffff91";
  ctx.rotate(-.025);
  ctx.fillRect(w/2-37,-9,74,24);
  ctx.rotate(.025);
  const lines = e.text.split("\n");
  const step = Math.min(32, (h - 30) / lines.length);
  const size = Math.min(24, step*.78);
  ctx.fillStyle = e.stroke || ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const y = h/2 - (lines.length-1)*step/2 + 6;
  lines.forEach((line, i) => {
    ctx.font = i ? size+"px Kalam" : "700 "+size*1.19+"px Kalam";
    ctx.fillText(line, w/2, y + i*step - (i || lines.length === 1 ? 0 : 9), w - 22);
  });
}

function draw(ctx, e) {
  ctx.save();
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.strokeStyle = ctx.fillStyle = e.stroke || ink;
  ctx.lineWidth = Number(e.size) || 3;
  if (e.angle) {
    const x = (e.x1+e.x2)/2, y = (e.y1+e.y2)/2;
    ctx.translate(x,y);
    ctx.rotate(e.angle*Math.PI/180);
    ctx.translate(-x,-y);
  }
  if (e.type === "NOTE") note(ctx, e);
  else if (e.type === "ART") drawArt(ctx, e);
  else if (e.type === "TEXT") {
    ctx.font = font(e);
    ctx.textBaseline = "middle";
    const h = (e.size || 28) * 1.2;
    e.text.split("\n").forEach((line,i) => ctx.fillText(line,e.x1,e.y1+h*(i+.55)));
  } else if (e.roughEle?.sets && typeof e.id === "string" && e.id.startsWith("legacy-")) {
    try { rough.canvas(ctx.canvas).draw(e.roughEle); } catch { ctx.stroke(shape(e)); }
  } else {
    const path = shape(e);
    if (e.fill) { ctx.fillStyle = e.fill; ctx.fill(path); }
    ctx.stroke(path);
  }
  ctx.restore();
}

export function paint(canvas, items, view, selected, scale = devicePixelRatio, exporting = false) {
  const ctx = canvas.getContext("2d");
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,canvas.width,canvas.height);
  if (exporting) {
    ctx.fillStyle = "white";
    ctx.fillRect(0,0,canvas.width,canvas.height);
  }
  ctx.scale(scale, scale);
  ctx.translate(view.x,view.y);
  ctx.scale(view.z,view.z);
  for (const e of items) draw(ctx,e);
  const item = items.find(e => e.id === selected);
  if (item) {
    const [l,t,r,b] = bounds(item);
    const pad = 7/view.z;
    ctx.strokeStyle = "#704bf1";
    ctx.lineWidth = 1.5/view.z;
    ctx.setLineDash([5/view.z,3/view.z]);
    ctx.strokeRect(l-pad,t-pad,r-l+pad*2,b-t+pad*2);
    ctx.setLineDash([]);
  }
}

export function exportPNG(items, title) {
  const [l,t,r,b] = extent(items);
  const canvas = document.createElement("canvas");
  const scale = Math.min(2, 5500/Math.max(r-l+120,b-t+120));
  canvas.width = Math.ceil((r-l+120)*scale);
  canvas.height = Math.ceil((b-t+120)*scale);
  paint(canvas, items, {x:60-l, y:60-t, z:1}, null, scale, true);
  canvas.toBlob(blob => {
    const link = document.createElement("a");
    link.download = title + ".png";
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  });
}
