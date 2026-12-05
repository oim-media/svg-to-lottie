// Copyright (c) 2026 Xue Studios LLC. SPDX-License-Identifier: Apache-2.0
import { svgToLottie, PRESETS } from "../dist/index.js";

const SAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M4 10l8-6 8 6v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>
  <circle cx="18" cy="6" r="2"/>
</svg>`;

const $ = (id) => document.getElementById(id);
const presets = Object.keys(PRESETS);
$("svg").value = SAMPLE;
$("preset").innerHTML = presets.map((p) => `<option>${p}</option>`).join("");
let players = [];

function render() {
  players.forEach((p) => p.destroy());
  players = [];
  $("grid").innerHTML = "";
  $("warnings").textContent = "";
  for (const preset of presets) {
    let result;
    try {
      result = svgToLottie($("svg").value, { preset, color: $("color").value });
    } catch (e) {
      $("warnings").textContent = String(e.message);
      return;
    }
    if (result.warnings.length) $("warnings").textContent = result.warnings.join(" · ");
    const cell = document.createElement("div");
    cell.className = "cell";
    cell.innerHTML = `<div></div><span>${preset}</span>`;
    $("grid").append(cell);
    players.push(window.lottie.loadAnimation({ container: cell.firstChild, renderer: "svg", loop: true, autoplay: true, animationData: result.lottie }));
  }
}

$("svg").addEventListener("input", render);
$("color").addEventListener("change", render);
$("download").addEventListener("click", () => {
  const { lottie } = svgToLottie($("svg").value, { preset: $("preset").value, color: $("color").value });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(lottie)], { type: "application/json" }));
  a.download = `icon-${$("preset").value}.json`;
  a.click();
});
render();
