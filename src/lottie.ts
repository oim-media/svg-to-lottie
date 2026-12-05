/**
 * @license
 * Copyright (c) 2026 Xue Studios LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import type { PathOp } from "./path-data.js";
import type { ParsedSvg, ShapeItem } from "./svg-shapes.js";

/** A Lottie value: static (`a: 0`) or keyframed (`a: 1`). */
export type Prop<T> = { a: 0; k: T } | { a: 1; k: Keyframe[] };
export interface Keyframe {
  t: number;
  s: number[];
  i?: { x: number[]; y: number[] };
  o?: { x: number[]; y: number[] };
  h?: 1;
}
export interface Bezier { c: boolean; v: number[][]; i: number[][]; o: number[][] }

// Lottie shape items are loosely typed on purpose: the schema has dozens of
// optional keys and the consumer is lottie-web, not this code.
export type ShapeElement = Record<string, unknown> & { ty: string };

export interface ShapeLayer {
  ddd: 0; ind: number; ty: 4; nm: string; sr: 1; ao: 0; ip: number; op: number; st: 0; bm: 0;
  ks: { o: Prop<number>; r: Prop<number>; p: Prop<number[]>; a: Prop<number[]>; s: Prop<number[]> };
  shapes: (ShapeElement & { it: ShapeElement[] })[];
}

export interface LottieDoc {
  v: string; fr: number; ip: number; op: number; w: number; h: number; nm: string; ddd: 0;
  assets: never[];
  layers: ShapeLayer[];
}

const NAMED: Record<string, [number, number, number]> = {
  black: [0, 0, 0], white: [255, 255, 255], red: [255, 0, 0], green: [0, 128, 0], blue: [0, 0, 255],
  yellow: [255, 255, 0], orange: [255, 165, 0], purple: [128, 0, 128], gray: [128, 128, 128], grey: [128, 128, 128],
};

const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** A CSS colour as Lottie's 0..1 RGBA, or null when it is not one this package reads. */
export function parseColor(css: string): [number, number, number, number] | null {
  const c = css.trim().toLowerCase();
  if (NAMED[c]) return [...NAMED[c].map((v) => r3(v / 255)), 1] as [number, number, number, number];
  let m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(c);
  if (m) {
    let h = m[1];
    if (h.length <= 4) h = [...h].map((x) => x + x).join("");
    const n = [0, 2, 4, 6].map((i) => (i < h.length ? Number.parseInt(h.slice(i, i + 2), 16) / 255 : 1));
    return [r3(n[0]), r3(n[1]), r3(n[2]), r3(n[3])];
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(c);
  if (m) {
    const alpha = m[4] === undefined ? 1 : m[4].endsWith("%") ? Number.parseFloat(m[4]) / 100 : Number(m[4]);
    return [r3(Number(m[1]) / 255), r3(Number(m[2]) / 255), r3(Number(m[3]) / 255), r3(alpha)];
  }
  return null;
}

const still = <T>(k: T): Prop<T> => ({ a: 0, k });

/** M/L/C/Z ops (absolute) to Lottie beziers, one per subpath, shifted by (-dx, -dy). */
export function opsToBeziers(ops: PathOp[], dx = 0, dy = 0): Bezier[] {
  const out: Bezier[] = [];
  let cur: Bezier | null = null;
  const pt = (x: number, y: number) => [r3(x - dx), r3(y - dy)];
  const finish = () => {
    if (cur && cur.v.length > 0) out.push(cur);
    cur = null;
  };
  for (const { cmd, args } of ops) {
    if (cmd === "M") {
      finish();
      cur = { c: false, v: [pt(args[0], args[1])], i: [[0, 0]], o: [[0, 0]] };
    } else if (!cur) {
      continue;
    } else if (cmd === "L") {
      cur.v.push(pt(args[0], args[1]));
      cur.i.push([0, 0]);
      cur.o.push([0, 0]);
    } else if (cmd === "C") {
      const last = cur.v.length - 1;
      const [px, py] = cur.v[last];
      const [c1x, c1y] = pt(args[0], args[1]);
      const [c2x, c2y] = pt(args[2], args[3]);
      const [x, y] = pt(args[4], args[5]);
      cur.o[last] = [r3(c1x - px), r3(c1y - py)];
      cur.v.push([x, y]);
      cur.i.push([r3(c2x - x), r3(c2y - y)]);
      cur.o.push([0, 0]);
    } else if (cmd === "Z") {
      const b: Bezier = cur;
      b.c = true;
      // A curve drawn back onto its start: the closing segment is already there.
      const n = b.v.length;
      if (n > 1 && b.v[n - 1][0] === b.v[0][0] && b.v[n - 1][1] === b.v[0][1]) {
        b.i[0] = b.i[n - 1];
        b.v.pop(); b.i.pop(); b.o.pop();
      }
      const start = b.v[0];
      finish();
      // SVG: a command after Z starts at the subpath's start point.
      cur = { c: false, v: [start], i: [[0, 0]], o: [[0, 0]] };
    }
  }
  // A lone point left after Z is not a subpath.
  if (cur && (cur as Bezier).v.length > 1) finish();
  return out;
}

const CAP = { butt: 1, round: 2, square: 3 } as const;
const JOIN = { miter: 1, round: 2, bevel: 3 } as const;

function paint(css: string, opacity: number, warnings: string[]): { c: Prop<number[]>; o: Prop<number> } {
  let rgba = parseColor(css);
  if (!rgba) {
    const w = `colour ${css} is not supported: drawn black`;
    if (!warnings.includes(w)) warnings.push(w);
    rgba = [0, 0, 0, 1];
  }
  return { c: still([rgba[0], rgba[1], rgba[2], 1]), o: still(r3(opacity * rgba[3] * 100)) };
}

function itemGroup(item: ShapeItem, index: number, dx: number, dy: number, warnings: string[]): ShapeElement & { it: ShapeElement[] } {
  const it: ShapeElement[] = opsToBeziers(item.ops, dx, dy).map((ks, k) => ({ ty: "sh", nm: `Path ${k + 1}`, ks: still(ks) }));
  // Lottie draws the first style on top: SVG paints the stroke over the fill.
  if (item.stroke) {
    it.push({
      ty: "st", nm: "Stroke",
      ...paint(item.stroke, item.strokeOpacity ?? 1, warnings),
      w: still(r3(item.strokeWidth ?? 1)),
      lc: CAP[item.lineCap ?? "butt"], lj: JOIN[item.lineJoin ?? "miter"], ml: 4,
    });
  }
  if (item.fill) it.push({ ty: "fl", nm: "Fill", ...paint(item.fill, item.fillOpacity ?? 1, warnings), r: 1 });
  it.push({
    ty: "tr", nm: "Transform",
    p: still([0, 0]), a: still([0, 0]), s: still([100, 100]), r: still(0), o: still(r3(item.opacity * 100)),
    sk: still(0), sa: still(0),
  });
  return { ty: "gr", nm: `Shape ${index + 1}`, it };
}

/**
 * A parsed SVG as a one-layer Lottie document, `frames` long at 60 fps. The
 * layer's anchor and position sit at the centre, so presets scale and rotate
 * about it. `warnings` collects colours it could not read.
 */
export function toLottieDoc(parsed: ParsedSvg, frames: number, warnings: string[] = []): LottieDoc {
  const [vx, vy, vw, vh] = parsed.viewBox;
  const centre = [r3(vw / 2), r3(vh / 2), 0];
  // SVG paints later elements on top; Lottie draws the first shape on top.
  const shapes = parsed.items.map((item, i) => itemGroup(item, i, vx, vy, warnings)).reverse();
  return {
    v: "5.7.0", fr: 60, ip: 0, op: frames, w: r3(vw), h: r3(vh), nm: "svg-to-lottie", ddd: 0, assets: [],
    layers: [{
      ddd: 0, ind: 1, ty: 4, nm: "Icon", sr: 1, ao: 0, ip: 0, op: frames, st: 0, bm: 0,
      ks: { o: still(100), r: still(0), p: still(centre), a: still(centre), s: still([100, 100, 100]) },
      shapes,
    }],
  };
}
