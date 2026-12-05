/**
 * @license
 * Copyright (c) 2026 Xue Studios LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import { describe, it, expect } from "vitest";
import { parseSvg } from "./svg-shapes.js";
import { toLottieDoc, parseColor } from "./lottie.js";

const svg = (body: string, attrs = 'viewBox="0 0 24 24"') => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${body}</svg>`;
const doc = (body: string, attrs?: string) => toLottieDoc(parseSvg(svg(body, attrs)), 60);
const groups = (d: ReturnType<typeof toLottieDoc>) => d.layers[0].shapes;
const path = (g: any) => g.it.find((x: any) => x.ty === "sh").ks.k;

describe("toLottieDoc", () => {
  it("sizes the document to the viewBox and plays the given frames at 60 fps", () => {
    const d = doc("", 'viewBox="-2 -2 28 20"');
    expect(d).toMatchObject({ v: "5.7.0", fr: 60, ip: 0, op: 60, w: 28, h: 20 });
    expect(d.layers[0].ks.a.k).toEqual([14, 10, 0]);
    expect(d.layers[0].ks.p.k).toEqual([14, 10, 0]);
  });

  it("a rect becomes four vertices, closed, shifted by the viewBox origin", () => {
    const k = path(groups(doc('<rect x="0" y="0" width="10" height="10"/>', 'viewBox="-2 -2 28 28"'))[0]);
    expect(k.c).toBe(true);
    expect(k.v).toEqual([[2, 2], [12, 2], [12, 12], [2, 12]]);
    expect(k.i).toEqual([[0, 0], [0, 0], [0, 0], [0, 0]]);
  });

  it("a cubic's control points become tangents relative to their vertex", () => {
    const k = path(groups(doc('<path d="M0 0 C 2 0 4 2 4 4" fill="none" stroke="#000"/>'))[0]);
    expect(k.c).toBe(false);
    expect(k.v).toEqual([[0, 0], [4, 4]]);
    expect(k.o[0]).toEqual([2, 0]);
    expect(k.i[1]).toEqual([0, -2]);
  });

  it("a closed curve that ends on its start does not repeat the vertex", () => {
    const k = path(groups(doc('<circle cx="12" cy="12" r="4"/>'))[0]);
    expect(k.c).toBe(true);
    expect(k.v.length).toBe(k.i.length);
    expect(k.v[0]).not.toEqual(k.v.at(-1));
  });

  it("stroke and fill map to st and fl, stroke above fill, later SVG elements on top", () => {
    const g = groups(doc('<rect width="2" height="2" fill="#ff0000"/><path d="M0 0L5 5" fill="none" stroke="#0000ff" stroke-width="2" stroke-linecap="round"/>'));
    expect(g[0].it.map((x: any) => x.ty)).toEqual(["sh", "st", "tr"]);
    expect(g[1].it.map((x: any) => x.ty)).toEqual(["sh", "fl", "tr"]);
    const st = g[0].it[1];
    expect(st).toMatchObject({ w: { a: 0, k: 2 }, lc: 2, c: { a: 0, k: [0, 0, 1, 1] } });
  });

  it("never carries external assets", () => {
    const json = JSON.stringify(doc('<rect width="2" height="2"/>'));
    expect(json).not.toMatch(/"(u|p)":"[^"]/);
    expect(JSON.parse(json).assets).toEqual([]);
  });
});

describe("parseColor", () => {
  it("reads hex, short hex, rgb() and a few names into 0..1 RGBA", () => {
    expect(parseColor("#ff0000")).toEqual([1, 0, 0, 1]);
    expect(parseColor("#0f08")).toEqual([0, 1, 0, 0.533]);
    expect(parseColor("rgb(0, 0, 255)")).toEqual([0, 0, 1, 1]);
    expect(parseColor("rgba(255,255,255,0.5)")).toEqual([1, 1, 1, 0.5]);
    expect(parseColor("white")).toEqual([1, 1, 1, 1]);
    expect(parseColor("oklch(0.5 0.1 20)")).toBeNull();
  });
});
