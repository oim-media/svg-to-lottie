/**
 * @license
 * Copyright (c) 2026 Xue Studios LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Keyframe, LottieDoc, Prop, ShapeElement } from "./lottie.js";

export type Preset = "draw" | "hop" | "wiggle" | "pulse" | "spin" | "float" | "drop" | "draw-then-pulse";

/** Length in frames (60 fps) and whether the motion is meant to repeat seamlessly. */
export const PRESETS: Record<Preset, { frames: number; loops: boolean }> = {
  draw: { frames: 75, loops: false },
  hop: { frames: 60, loops: true },
  wiggle: { frames: 60, loops: true },
  pulse: { frames: 60, loops: true },
  spin: { frames: 90, loops: true },
  float: { frames: 120, loops: true },
  drop: { frames: 60, loops: false },
  "draw-then-pulse": { frames: 105, loops: false },
};

const EASE_IN_OUT = { o: { x: [0.42], y: [0] }, i: { x: [0.58], y: [1] } };
const EASE_OUT = { o: { x: [0.16], y: [1] }, i: { x: [0.3], y: [1] } };
const LINEAR = { o: { x: [0], y: [0] }, i: { x: [1], y: [1] } };

/** Keyframes from [frame, value] pairs; each segment eases into the next. */
function keys(points: [number, number[]][], ease = EASE_IN_OUT): Prop<number[]> {
  const k: Keyframe[] = points.map(([t, s], idx) => (idx < points.length - 1 ? { t, s, ...ease } : { t, s }));
  return { a: 1, k };
}

const add = (a: number[], b: number[]) => a.map((v, i) => v + (b[i] ?? 0));

type Ks = LottieDoc["layers"][0]["ks"];

/** Movement of the whole icon, starting at `from`, on the layer transform. */
function motion(preset: Exclude<Preset, "draw" | "draw-then-pulse">, ks: Ks, h: number): void {
  const c = (ks.p as { k: number[] }).k;
  const f = (t: number) => t;
  if (preset === "hop") {
    ks.p = keys([[f(0), c], [f(14), add(c, [0, -0.18 * h])], [f(28), c], [f(60), c]]);
    ks.s = keys([[f(0), [100, 100, 100]], [f(26), [100, 100, 100]], [f(31), [108, 92, 100]], [f(38), [100, 100, 100]], [f(60), [100, 100, 100]]]);
  } else if (preset === "wiggle") {
    ks.r = keys([[f(0), [0]], [f(8), [-12]], [f(16), [10]], [f(24), [-6]], [f(32), [4]], [f(40), [0]], [f(60), [0]]]) as Prop<number>;
  } else if (preset === "pulse") {
    ks.s = keys([[f(0), [100, 100, 100]], [f(15), [112, 112, 100]], [f(30), [100, 100, 100]], [f(60), [100, 100, 100]]]);
  } else if (preset === "spin") {
    ks.r = keys([[f(0), [0]], [f(90), [360]]], LINEAR) as Prop<number>;
  } else if (preset === "float") {
    ks.p = keys([[f(0), c], [f(60), add(c, [0, -0.06 * h])], [f(120), c]]);
  } else {
    ks.p = keys([[f(0), add(c, [0, -0.6 * h])], [f(20), c], [f(28), add(c, [0, -0.08 * h])], [f(36), c], [f(60), c]], EASE_OUT);
    ks.o = keys([[f(0), [0]], [f(12), [100]], [f(60), [100]]]) as Prop<number>;
  }
}

/**
 * Each group's strokes draw themselves (a trim path), one after another in
 * the SVG's order, while a fill fades in over the end of its stroke.
 */
function draw(doc: LottieDoc, drawFrames = 60): void {
  const groups = doc.layers[0].shapes;
  const n = groups.length;
  const dur = n > 1 ? 40 : drawFrames;
  // Lottie lists the top shape first: SVG order is the reverse.
  groups.forEach((g, top) => {
    const svgIndex = n - 1 - top;
    const start = n > 1 ? Math.round((svgIndex * (drawFrames - dur)) / (n - 1)) : 0;
    const end = start + dur;
    const it = g.it;
    const tm: ShapeElement = {
      ty: "tm", nm: "Draw", m: 1,
      s: { a: 0, k: 0 }, o: { a: 0, k: 0 },
      e: keys([[start, [0]], [end, [100]]]),
    };
    it.splice(it.findLastIndex((x: ShapeElement) => x.ty === "sh") + 1, 0, tm);
    const fl = it.find((x) => x.ty === "fl") as (ShapeElement & { o: { a: 0; k: number } }) | undefined;
    if (fl) fl.o = keys([[Math.round(start + dur * 0.6), [0]], [end, [fl.o.k]]]) as never;
  });
}

/** Applies `preset` to a static document in place. */
export function applyPreset(doc: LottieDoc, preset: Preset): void {
  const spec = PRESETS[preset];
  if (!spec) throw new Error(`svgToLottie: unknown preset "${String(preset)}"`);
  doc.op = spec.frames;
  doc.layers[0].op = spec.frames;
  const ks = doc.layers[0].ks;
  if (preset === "draw") return draw(doc);
  if (preset === "draw-then-pulse") {
    // Strokes draw in 0..60, one pulse in 60..90, then it holds.
    draw(doc);
    ks.s = keys([[60, [100, 100, 100]], [75, [112, 112, 100]], [90, [100, 100, 100]]]);
    return;
  }
  motion(preset, ks, doc.h);
}

/** The share of the icon's size left free on each side: hop lifts it 18%, pulse grows it 12%. */
const ROOM = 0.2;

/**
 * Grows the frame around the icon in place so its motion stays inside it. Every preset gets
 * the same room, so an icon is the same size in its box whatever it does.
 */
export function withRoomToMove(doc: LottieDoc): void {
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  const m = r3(ROOM * Math.max(doc.w, doc.h));
  doc.w = r3(doc.w + 2 * m);
  doc.h = r3(doc.h + 2 * m);
  const shift = (v: number[]) => [r3(v[0] + m), r3(v[1] + m), ...v.slice(2)];
  for (const { ks } of doc.layers) {
    if (ks.p.a) ks.p.k = ks.p.k.map((key) => ({ ...key, s: shift(key.s) }));
    else ks.p.k = shift(ks.p.k);
  }
}
