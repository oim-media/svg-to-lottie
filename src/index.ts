/**
 * @license
 * Copyright (c) 2026 Xue Studios LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { parseSvg } from "./svg-shapes";
import { toLottieDoc, type LottieDoc } from "./lottie";
import { applyPreset, PRESETS, type Preset } from "./presets";

export { parseSvg, type ParsedSvg, type ShapeItem } from "./svg-shapes";
export { toLottieDoc, parseColor, opsToBeziers, type LottieDoc } from "./lottie";
export { applyPreset, PRESETS, type Preset } from "./presets";
export { normalizePathData, type PathOp } from "./path-data";

export interface SvgToLottieResult {
  lottie: LottieDoc;
  /** What the SVG had that this package left out or drew differently. */
  warnings: string[];
  /** Whether the preset is meant to repeat seamlessly (false: play once and hold). */
  loops: boolean;
}

/** Converts an SVG icon to an animated Lottie document. Throws on input that is not an SVG or an unknown preset. */
export function svgToLottie(svg: string, opts: { preset: Preset; color?: string }): SvgToLottieResult {
  if (!PRESETS[opts.preset]) throw new Error(`svgToLottie: unknown preset "${String(opts.preset)}"`);
  const parsed = parseSvg(svg, { color: opts.color });
  const warnings = [...parsed.warnings];
  const lottie = toLottieDoc(parsed, PRESETS[opts.preset].frames, warnings);
  applyPreset(lottie, opts.preset);
  return { lottie, warnings, loops: PRESETS[opts.preset].loops };
}
