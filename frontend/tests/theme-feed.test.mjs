import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
const palette = Object.fromEntries([...css.match(/:root\[data-theme="dark"\]\s*\{([^}]+)\}/)[1]
  .matchAll(/--([\w-]+):\s*(#[\da-f]{6})/gi)].map(([, name, hex]) => [name, hex]));

function luminance(hex) {
  const channels = hex.slice(1).match(/../g).map(channel => {
    const value = parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function checkContrast(text, background, minimum) {
  const values = [text, background].map(value => luminance(palette[value] || value));
  const ratio = (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
  assert.ok(ratio >= minimum, `${text} on ${background}: ${ratio.toFixed(2)}:1`);
}

test("feed text stays readable on dark cards, media and controls, including hover", () => {
  for (const background of ["surface", "feed-hover", "feed-media", "shell-selected"]) {
    for (const text of ["foreground", "brand", "accent", "muted"]) {
      checkContrast(text, background, 4.5);
    }
    checkContrast("accent", background, 3);
  }
  checkContrast("background", "accent", 4.5);
  checkContrast("feed-error-text", "feed-error-background", 4.5);
});

test("existing light card text remains readable on white, text-only and hover backgrounds", () => {
  for (const background of ["#ffffff", "#f3f8f7", "#f4f9fc"]) {
    for (const text of ["#193c59", "#357b75", "#617184", "#25615c", "#536578"]) {
      checkContrast(text, background, 4.5);
    }
  }
});
