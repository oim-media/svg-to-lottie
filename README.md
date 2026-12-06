# svg-to-lottie

Turn any SVG icon into an animated [Lottie](https://airbnb.io/lottie/) file. Strokes that draw themselves, hops,
wiggles, pulses, spins: pick a preset and get Lottie JSON that lottie-web, the native Lottie players and
[OIM](https://oim.media) play as is.

- Zero runtime dependencies. Runs in the browser and in Node 22+.
- Pure functions: SVG string in, Lottie JSON out. No DOM, no canvas.
- Honest about what it cannot draw: unsupported SVG features come back as `warnings`, never half drawn.

```sh
pnpm add @oim-media/svg-to-lottie
```

```js
import { svgToLottie } from "@oim-media/svg-to-lottie";

const { lottie, warnings, loops } = svgToLottie(svgString, { preset: "draw", color: "#1a1a1a" });
lottieWeb.loadAnimation({ container, renderer: "svg", loop: loops, autoplay: true, animationData: lottie });
```

The Lottie frame is the viewBox plus 20% of its size on each side, so a hop or a pulse never runs past the edge.

## Presets

| Preset | What it does | Frames (60 fps) | Loops |
| --- | --- | --- | --- |
| `draw` | Each stroke draws itself, one after another; fills fade in at the end of their stroke | 75 | no |
| `hop` | A jump with a small squash on landing | 60 | yes |
| `wiggle` | A quick shake about the centre | 60 | yes |
| `pulse` | Grows and settles | 60 | yes |
| `spin` | A full turn | 90 | yes |
| `float` | A slow rise and fall | 120 | yes |
| `drop` | Falls in from above with a bounce and fades in | 60 | no |
| `draw-then-pulse` | `draw`, then one pulse | 105 | no |

`loops` tells you whether the preset repeats seamlessly; the others are meant to play once and hold.

## Supported SVG

`path` (every command, arcs included), `rect` (with `rx`/`ry`), `circle`, `ellipse`, `line`, `polyline`,
`polygon`, nested `g` with `transform` (`matrix`, `translate`, `scale`, `rotate`, `skewX`, `skewY`).
Paint: `fill`, `stroke`, `stroke-width`, `stroke-linecap`, `stroke-linejoin`, `opacity`, `fill-opacity`,
`stroke-opacity`, inline `style`, and `currentColor` (the `color` option). Colours: hex, `rgb()`/`rgba()` and
basic names.

Not supported (reported in `warnings` and left out): gradients, patterns, masks, clip paths, filters, markers,
`text`, `use`, `image`.

## Lower level

`parseSvg`, `toLottieDoc`, `applyPreset` and `normalizePathData` are exported too, if you want to build your
own animation on the converted shapes.

## Demo

`pnpm build`, then serve the folder (`python -m http.server`) and open `demo/index.html`: paste an SVG and
every preset plays side by side.

## Contributing

Issues with an SVG that converts wrong are the most useful thing you can send: attach the SVG.

## Licence

Apache-2.0. Copyright (c) 2026 Xue Studios LLC. The path parser comes from
[@oim-media/core](https://github.com/oim-media/oim-open).
