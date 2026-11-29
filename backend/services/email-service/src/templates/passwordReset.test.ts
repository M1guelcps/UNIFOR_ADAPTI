import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderPasswordResetEmail } from "./passwordReset.js";

const RESET_URL = "http://localhost:5173/redefinir-senha?token=abc123";

describe("renderPasswordResetEmail", () => {
  it("gera HTML e texto puro com o link e o prazo", () => {
    const email = renderPasswordResetEmail({ name: "Maria", resetUrl: RESET_URL, expiresInMinutes: 30 });

    assert.equal(email.subject, "Adapti - Redefinição de senha");
    assert.match(email.html, /href="http:\/\/localhost:5173\/redefinir-senha\?token=abc123"/);
    assert.match(email.html, /30 minutos/);
    assert.match(email.text, /Acesse o link para criar uma nova senha: http:\/\/localhost:5173\/redefinir-senha\?token=abc123/);
    assert.match(email.text, /30 minutos/);
  });

  it("escapa HTML no nome do usuário", () => {
    const email = renderPasswordResetEmail({ name: "<script>alert(1)</script>", resetUrl: RESET_URL, expiresInMinutes: 30 });

    assert.equal(email.html.includes("<script>"), false);
    assert.match(email.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  });

  it("escapa aspas no link para não quebrar o atributo href", () => {
    const email = renderPasswordResetEmail({ name: "Maria", resetUrl: 'http://x.com/?a="onclick=', expiresInMinutes: 30 });

    assert.match(email.html, /href="http:\/\/x\.com\/\?a=&quot;onclick="/);
  });
});
