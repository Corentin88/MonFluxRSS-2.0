import assert from "node:assert/strict";
import { test } from "node:test";
import { formError } from "../src/lib/form-errors.mjs";

const response = (status, data) => ({ status, json: async () => data });

test("presents API Platform validation errors with field labels", async () => {
  const message = await formError(response(422, { violations: [{ propertyPath: "url", message: "Adresse non valide." }, { propertyPath: "name", message: "Nom requis." }] }), "Erreur");
  assert.equal(message, "Adresse du flux : Adresse non valide. Nom : Nom requis.");
});

test("distinguishes expired sessions and permission failures", async () => {
  assert.match(await formError(response(401, {}), "Erreur"), /session.*expiré/);
  assert.match(await formError(response(403, {}), "Erreur"), /droits nécessaires/);
});

test("does not expose server debugging information on internal errors", async () => {
  const message = await formError(response(500, { detail: "SQLSTATE private debugging data" }), "Suppression impossible.");
  assert.equal(message, "Suppression impossible. Réessayez dans un instant.");
});

test("supports Hydra, malformed bodies and non-JSON errors", async () => {
  assert.equal(await formError(response(400, { "hydra:description": "Flux déjà présent." }), "Erreur"), "Flux déjà présent.");
  assert.equal(await formError(response(400, { detail: { unexpected: true } }), "Erreur"), "Erreur");
  assert.equal(await formError(response(400, null), "Erreur"), "Erreur");
  assert.equal(await formError({ status: 400, json: async () => { throw new Error("Not JSON"); } }, "Erreur"), "Erreur");
});
