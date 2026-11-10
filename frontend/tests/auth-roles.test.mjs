import assert from "node:assert/strict";
import { test } from "node:test";
import { hasAdminRole } from "../src/lib/auth-roles.mjs";

test("visitors and ROLE_USER do not have administrative UI access", () => {
  for (const payload of [null, undefined, {}, { roles: [] }, { roles: ["ROLE_USER"] }, { roles: "ROLE_ADMIN" }, { roles: ["ROLE_ADMIN_EXTRA"] }]) {
    assert.equal(hasAdminRole(payload), false);
  }
});

test("requires the explicit ROLE_ADMIN role, including multiple roles", () => {
  assert.equal(hasAdminRole({ roles: ["ROLE_ADMIN"] }), true);
  assert.equal(hasAdminRole({ roles: ["ROLE_USER", "ROLE_ADMIN"] }), true);
});
