/**
 * @license
 * Copyright (c) 2026 Xue Studios LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import { describe, it, expect } from "vitest";
import { parseSvg } from "./svg-shapes.js";

const svg = (body: string, attrs = 'viewBox="0 0 24 24"') => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${body}</svg>`;

describe("parseSvg", () => {
  it("turns a rect into a closed path", () => {
    const { items } = parseSvg(svg('<rect x="0" y="0" width="10" height="10"/>'));
    expect(items).toHaveLength(1);
    expect(items[0].ops.map((o) => o.cmd)).toEqual(["M", "L", "L", "L", "Z"]);
  });

  it("applies a group's transform to its children", () => {
    // A circle starts at its leftmost point (cx - r).
    const { items } = parseSvg(svg('<g transform="translate(5 5)"><circle cx="0" cy="0" r="2"/></g>'));
    const first = items[0].ops[0];
    expect(first.cmd).toBe("M");
    expect(first.args[0]).toBeCloseTo(3);
    expect(first.args[1]).toBeCloseTo(5);
  });

  it("composes nested transforms, outer first", () => {
    const { items } = parseSvg(svg('<g transform="scale(2)"><g transform="translate(1 0)"><line x1="0" y1="0" x2="1" y2="0"/></g></g>'));
    expect(items[0].ops[0].args).toEqual([2, 0]);
    expect(items[0].ops[1].args).toEqual([4, 0]);
    expect(items[0].strokeWidth).toBeUndefined();
  });

  it("a stroke-only icon in currentColor takes the caller's colour and has no fill", () => {
    const { items } = parseSvg(
      svg('<path d="M2 2 L22 22"/>', 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"'),
      { color: "#ff0000" },
    );
    expect(items[0]).toMatchObject({ fill: undefined, stroke: "#ff0000", strokeWidth: 2, lineCap: "round" });
  });

  it("an element with no paint attributes is filled black, as SVG does", () => {
    expect(parseSvg(svg('<path d="M0 0 L1 1 Z"/>')).items[0]).toMatchObject({ fill: "#000000", stroke: undefined });
  });

  it("reads paint from a style attribute", () => {
    expect(parseSvg(svg('<path d="M0 0 L1 1" style="fill:none;stroke:#00f;stroke-width:3"/>')).items[0]).toMatchObject({ fill: undefined, stroke: "#00f", strokeWidth: 3 });
  });

  it("drops gradients with one warning, and a shape painted only by one", () => {
    const { items, warnings } = parseSvg(svg('<defs><linearGradient id="g"><stop offset="0"/></linearGradient></defs><rect width="4" height="4" fill="url(#g)"/><rect width="2" height="2"/>'));
    expect(items).toHaveLength(1);
    expect(warnings).toEqual(["linearGradient is not supported: dropped", "paint url(#g) is not supported: dropped"]);
  });

  it("keeps a viewBox that does not start at 0,0", () => {
    expect(parseSvg(svg("", 'viewBox="-2 -2 28 28"')).viewBox).toEqual([-2, -2, 28, 28]);
  });

  it("falls back to width and height when there is no viewBox", () => {
    expect(parseSvg(svg("", 'width="48" height="32"')).viewBox).toEqual([0, 0, 48, 32]);
  });

  it("polygon closes, polyline does not", () => {
    const { items } = parseSvg(svg('<polygon points="0,0 4,0 4,4"/><polyline points="0 0 1 1 2 0" fill="none" stroke="#000"/>'));
    expect(items[0].ops.at(-1)!.cmd).toBe("Z");
    expect(items[1].ops.at(-1)!.cmd).toBe("L");
  });

  it("multiplies group and element opacity", () => {
    expect(parseSvg(svg('<g opacity="0.5"><rect width="1" height="1" opacity="0.5"/></g>')).items[0].opacity).toBeCloseTo(0.25);
  });

  it("rejects input that is not an svg", () => {
    expect(() => parseSvg("<div/>")).toThrow(/svg/);
  });
});
