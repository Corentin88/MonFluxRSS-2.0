import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
const darkPalette = css.match(/:root\[data-theme="dark"\]\s*\{([^}]+)\}/)[1];
const colors = Object.fromEntries([...darkPalette.matchAll(/--([\w-]+):\s*(#[\da-f]{6})/gi)].map(([, name, hex]) => [name, hex]));

function luminance(hex) {
  const channels = hex.slice(1).match(/../g).map((channel) => {
    const value = parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(first, second) {
  const values = [luminance(colors[first]), luminance(colors[second])];
  return (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
}

test("dark shell text and icons retain at least 4.5:1 contrast in normal and hover states", () => {
  const pairs = [
    ["foreground", "background"], ["muted", "background"],
    ["foreground", "surface"], ["muted", "surface"],
    ["brand", "surface"], ["accent", "surface"],
    ["brand", "shell-hover"], ["foreground", "shell-hover"], ["foreground", "shell-active"],
    ["accent", "shell-selected"], ["brand", "shell-note"],
    ["muted", "shell-note"], ["background", "accent"], ["background", "brand"],
  ];
  for (const [text, background] of pairs) {
    const ratio = contrast(text, background);
    assert.ok(ratio >= 4.5, `${text} on ${background}: ${ratio.toFixed(2)}:1`);
  }
});

test("dark shell focus rings and control borders retain at least 3:1 contrast", () => {
  for (const background of ["background", "surface", "shell-hover", "shell-active", "shell-selected"]) {
    const ratio = contrast("accent", background);
    assert.ok(ratio >= 3, `focus on ${background}: ${ratio.toFixed(2)}:1`);
  }
  for (const background of ["surface", "shell-hover"]) {
    assert.ok(contrast("shell-control-border", background) >= 3, `control border on ${background}`);
  }
});
