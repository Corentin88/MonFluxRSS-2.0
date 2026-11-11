import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
const palette = css.match(/:root\[data-theme="dark"\]\s*\{([^}]+)\}/)[1];
const colors = Object.fromEntries([...palette.matchAll(/--([\w-]+):\s*(#[\da-f]{6})/gi)].map(([, name, value]) => [name, value]));
colors["form-danger-hover"] = css.match(/--form-danger-hover:\s*(#[\da-f]{6})/i)[1];

function luminance(hex) {
  const rgb = hex.slice(1).match(/../g).map(channel => {
    const value = parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}

function check(first, second, minimum) {
  const values = [first, second].map(name => luminance(colors[name]));
  const ratio = (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
  assert.ok(ratio >= minimum, `${first} on ${second}: ${ratio.toFixed(2)}:1`);
}

test("dark forms retain readable text, placeholder and feedback colors", () => {
  for (const background of ["surface", "feed-media", "feed-hover", "feed-error-background"]) {
    for (const text of ["foreground", "brand", "muted", "accent"]) check(text, background, 4.5);
  }
  check("background", "accent", 4.5);
  check("background", "brand", 4.5);
  check("feed-error-text", "feed-error-background", 4.5);
  check("feed-error-text", "form-danger-hover", 4.5);
  check("accent", "shell-selected", 4.5);
});

test("dark form controls, focus and feedback borders remain distinguishable", () => {
  for (const background of ["surface", "feed-media", "feed-hover"]) {
    check("shell-control-border", background, 3);
    check("accent", background, 3);
  }
  check("feed-error-text", "feed-error-background", 3);
  check("feed-error-text", "form-danger-hover", 3);
  check("accent", "shell-selected", 3);
});
