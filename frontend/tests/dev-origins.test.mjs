import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import config from "../next.config.mjs";

const require = createRequire(import.meta.url);
const { isCsrfOriginAllowed } = require("next/dist/server/app-render/csrf-protection.js");

test("development origin matching accepts Docker Desktop loopback without allowing other hosts", () => {
  for (const origin of ["http://127.0.0.1:18300", "http://127.0.0.1:3000"]) {
    assert.equal(isCsrfOriginAllowed(new URL(origin).hostname, config.allowedDevOrigins), true);
  }
  for (const hostname of ["192.168.1.2", "127.0.0.2", "127.0.0.1.example.com", "example.com"]) {
    assert.equal(isCsrfOriginAllowed(hostname, config.allowedDevOrigins), false);
  }
});
