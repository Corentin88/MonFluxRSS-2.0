import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");

function luminance(hex) {
  const rgb = hex.slice(1).match(/../g).map(channel => {
    const value = parseInt(channel, 16) / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
}

for (const theme of ["light", "dark"]) {
  const selector = theme === "light" ? ':root[data-high-contrast="true"]' : ':root[data-high-contrast="true"][data-theme="dark"]';
  const block = css.slice(css.indexOf(selector)).match(/\{([^}]+)\}/)[1];
  const colors = Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[\da-f]{6})/gi)].map(([, name, value]) => [name, value]));
  function check(first, second, minimum) {
    const values = [first, second].map(name => luminance(colors[name]));
    const ratio = (Math.max(...values) + .05) / (Math.min(...values) + .05);
    assert.ok(ratio >= minimum, `${theme}: ${first} on ${second}: ${ratio.toFixed(2)}:1`);
  }
  test(`${theme} enhanced contrast text reaches 7:1 on the selected surface pairs`, () => {
    for (const background of ["background", "surface", "feed-hover", "feed-media", "shell-hover", "shell-selected"]) {
      for (const text of ["foreground", "muted", "brand", "accent"]) check(text, background, 7);
    }
    check("contrast-on-primary", "accent", 7);
    check("contrast-on-primary", "brand", 7);
    check("contrast-on-active", "shell-active", 7);
    check("feed-error-text", "feed-error-background", 7);
  });
  test(`${theme} enhanced contrast borders and focus reach 3:1`, () => {
    for (const background of ["background", "surface", "feed-hover", "shell-hover", "shell-selected"]) {
      check("line", background, 3);
      check("accent", background, 3);
    }
  });
}
