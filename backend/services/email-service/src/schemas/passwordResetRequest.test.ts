import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { validPasswordResetRequest } from "../testing/fakes.js";
import { PasswordResetRequestSchema } from "./passwordResetRequest.js";

const invalidFields = (overrides: Record<string, unknown>) => {
  const result = PasswordResetRequestSchema.safeParse({ ...validPasswordResetRequest(), ...overrides });
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
};

describe("PasswordResetRequestSchema", () => {
  it("aceita o pedido do contrato", () => {
    assert.equal(PasswordResetRequestSchema.safeParse(validPasswordResetRequest()).success, true);
  });

  it("aceita link https", () => {
    assert.deepEqual(invalidFields({ resetUrl: "https://adapti.exemplo.com/redefinir-senha?token=abc" }), []);
  });

  it("recusa e-mail inválido", () => {
    assert.deepEqual(invalidFields({ to: "nao-e-email" }), ["to"]);
  });

  it("recusa link que não seja http(s)", () => {
    assert.deepEqual(invalidFields({ resetUrl: "javascript:alert(1)" }), ["resetUrl"]);
    assert.deepEqual(invalidFields({ resetUrl: "ftp://exemplo.com/arquivo" }), ["resetUrl"]);
  });

  it("recusa chave de idempotência vazia ou maior que 256 caracteres", () => {
    assert.deepEqual(invalidFields({ idempotencyKey: "" }), ["idempotencyKey"]);
    assert.deepEqual(invalidFields({ idempotencyKey: "x".repeat(257) }), ["idempotencyKey"]);
  });

  it("recusa prazo maior que 24 h, zero ou fracionado", () => {
    assert.deepEqual(invalidFields({ expiresInMinutes: 1441 }), ["expiresInMinutes"]);
    assert.deepEqual(invalidFields({ expiresInMinutes: 0 }), ["expiresInMinutes"]);
    assert.deepEqual(invalidFields({ expiresInMinutes: 1.5 }), ["expiresInMinutes"]);
  });

  it("recusa nome só com espaços", () => {
    assert.deepEqual(invalidFields({ name: "   " }), ["name"]);
  });
});
