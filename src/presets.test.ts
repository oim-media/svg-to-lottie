/**
 * @license
 * Copyright (c) 2026 Xue Studios LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import { describe, it, expect } from "vitest";
import { svgToLottie, PRESETS, type Preset } from "./index.js";

const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12h16"/><circle cx="12" cy="12" r="8"/></svg>';
const filled = '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" fill="#ff0000"/></svg>';
const MOTION: Preset[] = ["hop", "wiggle", "pulse", "spin", "float"];

const animated = (ks: any) => Object.entries(ks).filter(([, v]: any) => v.a === 1) as [string, any][];

describe("svgToLottie presets", () => {
  it.each(Object.keys(PRESETS) as Preset[])("%s: the document is as long as the preset", (preset) => {
    expect(svgToLottie(icon, { preset }).lottie.op).toBe(PRESETS[preset].frames);
  });

  it.each(MOTION)("%s: loops seamlessly (last transform key equals the first)", (preset) => {
    const { lottie, loops } = svgToLottie(icon, { preset });
    expect(loops).toBe(true);
    const props = animated(lottie.layers[0].ks);
    expect(props.length).toBeGreaterThan(0);
    for (const [name, p] of props) {
      const first = p.k[0].s;
      const last = p.k.at(-1).s;
      if (name === "r") expect((last[0] - first[0]) % 360).toBe(0);
      else expect(last).toEqual(first);
      expect(p.k.at(-1).t).toBe(PRESETS[preset].frames);
    }
  });

  it("draw: one trim path per group, its end going 0 → 100, staggered in SVG order", () => {
    const { lottie, loops } = svgToLottie(icon, { preset: "draw" });
    expect(loops).toBe(false);
    // Lottie lists groups top first, so SVG order is the reverse.
    const trims = [...lottie.layers[0].shapes].reverse().map((g) => g.it.find((x) => x.ty === "tm") as any);
    expect(trims).toHaveLength(2);
    for (const tm of trims) {
      expect(tm.e.k[0].s).toEqual([0]);
      expect(tm.e.k.at(-1).s).toEqual([100]);
    }
    expect(trims[1].e.k[0].t).toBeGreaterThan(trims[0].e.k[0].t);
    // The trim sits after the paths and before the styles, so it trims them.
    const order = lottie.layers[0].shapes[0].it.map((x) => x.ty);
    expect(order.indexOf("tm")).toBeGreaterThan(order.lastIndexOf("sh"));
    expect(order.indexOf("tm")).toBeLessThan(order.indexOf("st"));
  });

  it("draw: a filled shape fades its fill in as it draws", () => {
    const fl = svgToLottie(filled, { preset: "draw" }).lottie.layers[0].shapes[0].it.find((x) => x.ty === "fl") as any;
    expect(fl.o.a).toBe(1);
    expect(fl.o.k[0].s).toEqual([0]);
    expect(fl.o.k.at(-1).s).toEqual([100]);
  });

  it("drop: enters from above and fades in, then rests in place", () => {
    const { lottie, loops } = svgToLottie(icon, { preset: "drop" });
    expect(loops).toBe(false);
    const p = lottie.layers[0].ks.p as any;
    expect(p.k[0].s[1]).toBeLessThan(lottie.h / 2);
    expect(p.k.at(-1).s).toEqual([lottie.w / 2, lottie.h / 2, 0]);
    expect((lottie.layers[0].ks.o as any).k[0].s).toEqual([0]);
  });

  it("draw-then-pulse: draws first, then pulses", () => {
    const { lottie } = svgToLottie(icon, { preset: "draw-then-pulse" });
    const s = lottie.layers[0].ks.s as any;
    expect(s.a).toBe(1);
    expect(s.k[0].t).toBeGreaterThanOrEqual(PRESETS.draw.frames - 15);
  });

  it("takes the caller's colour for currentColor and passes warnings through", () => {
    const { lottie, warnings } = svgToLottie(icon.replace("</svg>", '<text>x</text></svg>'), { preset: "pulse", color: "#00ff00" });
    const st = lottie.layers[0].shapes[0].it.find((x) => x.ty === "st") as any;
    expect(st.c.k).toEqual([0, 1, 0, 1]);
    expect(warnings).toEqual(["text is not supported: dropped"]);
  });

  it("rejects an unknown preset", () => {
    expect(() => svgToLottie(icon, { preset: "explode" as Preset })).toThrow(/preset/);
  });

  it.each(Object.keys(PRESETS) as Preset[])("%s: leaves room around the icon so its motion stays in the frame", (preset) => {
    // float lifted the icon 6% and hop 18% out of a frame the size of the viewBox, cutting its top off.
    const { lottie } = svgToLottie(icon, { preset });
    expect([lottie.w, lottie.h]).toEqual([33.6, 33.6]);
    const p = lottie.layers[0].ks.p;
    const ys = p.a ? p.k.map((k) => k.s[1]) : [p.k[1]];
    // The icon is 24 tall around its centre; drop starts above the frame while it is still invisible.
    const visible = preset === "drop" ? ys.slice(1) : ys;
    for (const y of visible) expect(y - 12).toBeGreaterThanOrEqual(0);
  });
});
