/**
 * @license
 * Copyright (c) 2026 Xue Studios LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { normalizePathData, type PathOp } from "./path-data.js";

export type LineCap = "butt" | "round" | "square";
export type LineJoin = "miter" | "round" | "bevel";

/** One drawable element, its outline in absolute M/L/C/Z with every transform applied. */
export interface ShapeItem {
  ops: PathOp[];
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  lineCap?: LineCap;
  lineJoin?: LineJoin;
  /** Element and group opacity multiplied, 0..1. */
  opacity: number;
  fillOpacity?: number;
  strokeOpacity?: number;
}

export interface ParsedSvg {
  viewBox: [number, number, number, number];
  items: ShapeItem[];
  warnings: string[];
}

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** a × b: apply b first, then a (SVG's outer-to-inner order). */
const multiply = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];

const nums = (s: string): number[] => (s.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number);

function parseTransform(t: string | undefined): Matrix {
  let m = IDENTITY;
  if (!t) return m;
  for (const [, fn, body] of t.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const a = nums(body);
    let n: Matrix = IDENTITY;
    if (fn === "matrix" && a.length === 6) n = a as Matrix;
    else if (fn === "translate") n = [1, 0, 0, 1, a[0] ?? 0, a[1] ?? 0];
    else if (fn === "scale") n = [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0];
    else if (fn === "rotate") {
      const r = ((a[0] ?? 0) * Math.PI) / 180;
      const [c, s] = [Math.cos(r), Math.sin(r)];
      const [cx, cy] = [a[1] ?? 0, a[2] ?? 0];
      n = multiply(multiply([1, 0, 0, 1, cx, cy], [c, s, -s, c, 0, 0]), [1, 0, 0, 1, -cx, -cy]);
    } else if (fn === "skewX") n = [1, 0, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 1, 0, 0];
    else if (fn === "skewY") n = [1, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0];
    m = multiply(m, n);
  }
  return m;
}

/** Presentation attributes a child inherits. */
interface Paint {
  matrix: Matrix;
  fill: string;
  stroke: string;
  strokeWidth: number;
  lineCap: LineCap;
  lineJoin: LineJoin;
  opacity: number;
  fillOpacity: number;
  strokeOpacity: number;
}

const ROOT_PAINT: Paint = {
  matrix: IDENTITY, fill: "#000000", stroke: "none", strokeWidth: 1,
  lineCap: "butt", lineJoin: "miter", opacity: 1, fillOpacity: 1, strokeOpacity: 1,
};

/** Elements whose content is never drawn directly; the first is reported once. */
const SKIPPED = new Set(["defs", "linearGradient", "radialGradient", "mask", "clipPath", "pattern", "filter", "symbol", "marker", "style", "title", "desc", "metadata"]);
/** Elements this package does not draw: reported and dropped. */
const UNSUPPORTED = new Set(["text", "use", "image", "foreignObject", "switch", "textPath", "tspan"]);
/** What a reader is told about; defs, title and the like hold nothing to draw. */
const REPORTED = new Set(["linearGradient", "radialGradient", "mask", "clipPath", "pattern", "filter", "marker", ...UNSUPPORTED]);
const SHAPES = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"]);

function readAttrs(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [, k, , dq, sq] of raw.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) out[k] = dq ?? sq ?? "";
  if (out.style) {
    for (const decl of out.style.split(";")) {
      const i = decl.indexOf(":");
      if (i > 0) out[decl.slice(0, i).trim()] = decl.slice(i + 1).trim();
    }
  }
  return out;
}

function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
}

function elementPath(tag: string, a: Record<string, string>): string | null {
  const n = (k: string, d = 0) => (a[k] !== undefined ? Number.parseFloat(a[k]) : d);
  if (tag === "path") return a.d ?? null;
  if (tag === "rect") {
    const [x, y, w, h] = [n("x"), n("y"), n("width"), n("height")];
    if (!(w > 0 && h > 0)) return null;
    let rx = a.rx !== undefined ? n("rx") : a.ry !== undefined ? n("ry") : 0;
    let ry = a.ry !== undefined ? n("ry") : rx;
    rx = Math.min(rx, w / 2);
    ry = Math.min(ry, h / 2);
    if (!(rx > 0 && ry > 0)) return `M${x} ${y}L${x + w} ${y}L${x + w} ${y + h}L${x} ${y + h}Z`;
    return `M${x + rx} ${y}L${x + w - rx} ${y}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}L${x + w} ${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}L${x + rx} ${y + h}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}L${x} ${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`;
  }
  if (tag === "circle") return n("r") > 0 ? ellipsePath(n("cx"), n("cy"), n("r"), n("r")) : null;
  if (tag === "ellipse") return n("rx") > 0 && n("ry") > 0 ? ellipsePath(n("cx"), n("cy"), n("rx"), n("ry")) : null;
  if (tag === "line") return `M${n("x1")} ${n("y1")}L${n("x2")} ${n("y2")}`;
  const pts = nums(a.points ?? "");
  if (pts.length < 4) return null;
  let d = `M${pts[0]} ${pts[1]}`;
  for (let i = 2; i + 1 < pts.length; i += 2) d += `L${pts[i]} ${pts[i + 1]}`;
  return tag === "polygon" ? d + "Z" : d;
}

function inherit(parent: Paint, a: Record<string, string>): Paint {
  const p = { ...parent };
  if (a.transform) p.matrix = multiply(parent.matrix, parseTransform(a.transform));
  if (a.fill !== undefined) p.fill = a.fill;
  if (a.stroke !== undefined) p.stroke = a.stroke;
  if (a["stroke-width"] !== undefined) p.strokeWidth = Number.parseFloat(a["stroke-width"]);
  if (a["stroke-linecap"]) p.lineCap = a["stroke-linecap"] as LineCap;
  if (a["stroke-linejoin"]) p.lineJoin = a["stroke-linejoin"] as LineJoin;
  if (a.opacity !== undefined) p.opacity = parent.opacity * Number.parseFloat(a.opacity);
  if (a["fill-opacity"] !== undefined) p.fillOpacity = Number.parseFloat(a["fill-opacity"]);
  if (a["stroke-opacity"] !== undefined) p.strokeOpacity = Number.parseFloat(a["stroke-opacity"]);
  return p;
}

/**
 * Parses an SVG string into drawable shapes, without a DOM, so it runs in
 * Node and in the browser. Anything it cannot draw faithfully is listed in
 * `warnings` and left out, never drawn half way.
 */
export function parseSvg(svg: string, opts: { color?: string } = {}): ParsedSvg {
  const warnings: string[] = [];
  const warn = (w: string) => { if (!warnings.includes(w)) warnings.push(w); };
  const color = opts.color ?? "#000000";
  const resolvePaint = (v: string): string | undefined => {
    if (!v || v === "none" || v === "transparent") return undefined;
    if (v === "currentColor") return color;
    if (v.startsWith("url(")) { warn(`paint ${v} is not supported: dropped`); return undefined; }
    return v;
  };

  const source = svg.replace(/<!--[\s\S]*?-->/g, "").replace(/<\?[\s\S]*?\?>/g, "").replace(/<!DOCTYPE[^>]*>/gi, "");
  const items: ShapeItem[] = [];
  let viewBox: ParsedSvg["viewBox"] | null = null;
  const stack: Paint[] = [];
  let skipDepth = 0;
  let sawSvg = false;

  for (const [, close, tag, rawAttrs, selfClose] of source.matchAll(/<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>/g)) {
    const name = tag.includes(":") ? tag.split(":")[1] : tag;
    if (close) {
      if (skipDepth > 0) { skipDepth--; continue; }
      if (name === "g" || name === "svg" || name === "a") stack.pop();
      continue;
    }
    if (skipDepth > 0) {
      // Inside <defs> and the like: nothing draws, but say what was left out.
      if (REPORTED.has(name)) warn(`${name} is not supported: dropped`);
      if (!selfClose) skipDepth++;
      continue;
    }
    const attrs = readAttrs(rawAttrs);

    if (name === "svg") {
      sawSvg = true;
      if (!viewBox) {
        const vb = nums(attrs.viewBox ?? "");
        const w = Number.parseFloat(attrs.width ?? "") || 24;
        const h = Number.parseFloat(attrs.height ?? "") || 24;
        viewBox = vb.length === 4 ? [vb[0], vb[1], vb[2], vb[3]] : [0, 0, w, h];
      }
      const { transform: _ignored, ...rest } = attrs;
      if (!selfClose) stack.push(inherit(stack.at(-1) ?? ROOT_PAINT, rest));
      continue;
    }
    if (!sawSvg) break;
    const parent = stack.at(-1) ?? ROOT_PAINT;

    if (name === "g" || name === "a") {
      if (!selfClose) stack.push(inherit(parent, attrs));
      continue;
    }
    if (SKIPPED.has(name) || UNSUPPORTED.has(name)) {
      if (REPORTED.has(name)) warn(`${name} is not supported: dropped`);
      if (!selfClose) skipDepth = 1;
      continue;
    }
    if (!SHAPES.has(name)) continue;

    const p = inherit(parent, attrs);
    const d = elementPath(name, attrs);
    const ops = d ? normalizePathData(d) : null;
    if (!ops || ops.length === 0) continue;
    const fill = resolvePaint(p.fill);
    const stroke = resolvePaint(p.stroke);
    if (!fill && !stroke) continue;
    const m = p.matrix;
    const mapped = ops.map(({ cmd, args }) => {
      const out: number[] = [];
      for (let k = 0; k < args.length; k += 2) {
        out.push(m[0] * args[k] + m[2] * args[k + 1] + m[4], m[1] * args[k] + m[3] * args[k + 1] + m[5]);
      }
      return { cmd, args: out };
    });
    const scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
    items.push({
      ops: mapped,
      fill,
      stroke,
      strokeWidth: stroke ? p.strokeWidth * scale : undefined,
      lineCap: stroke ? p.lineCap : undefined,
      lineJoin: stroke ? p.lineJoin : undefined,
      opacity: p.opacity,
      ...(fill && p.fillOpacity !== 1 ? { fillOpacity: p.fillOpacity } : {}),
      ...(stroke && p.strokeOpacity !== 1 ? { strokeOpacity: p.strokeOpacity } : {}),
    });
  }

  if (!sawSvg || !viewBox) throw new Error("parseSvg: input has no <svg> element");
  return { viewBox, items, warnings };
}
