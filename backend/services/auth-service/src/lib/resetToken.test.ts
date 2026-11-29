
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  generateResetToken,
  hashResetToken,
} from "./resetToken.js";

describe("resetToken", () => {
  it("deve gerar um token Base64URL com 32 bytes de aleatoriedade", () => {
    const token = generateResetToken();

    assert.match(token, /^[A-Za-z0-9_-]+$/);
    assert.equal(Buffer.from(token, "base64url").length, 32);
  });

  it("deve gerar tokens diferentes", () => {
    const first = generateResetToken();
    const second = generateResetToken();

    assert.notEqual(first, second);
  });

  it("deve gerar um hash SHA-256 hexadecimal de 64 caracteres", () => {
    const hash = hashResetToken("token-de-teste");

    assert.match(hash, /^[a-f0-9]{64}$/);
  });

  it("deve gerar o mesmo hash para o mesmo token", () => {
    const token = "token-de-teste";

    assert.equal(hashResetToken(token), hashResetToken(token));
  });

  it("não deve armazenar o token puro como hash", () => {
    const token = generateResetToken();

    assert.notEqual(hashResetToken(token), token);
  });
});
