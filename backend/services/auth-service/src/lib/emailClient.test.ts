
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { sendPasswordResetEmail } from "./emailClient.js";

describe("emailClient", () => {
  it("deve enviar a requisição autenticada ao Email Service", async (t) => {
    const originalFetch = globalThis.fetch;
    const originalUrl = process.env.EMAIL_SERVICE_URL;
    const originalKey = process.env.EMAIL_SERVICE_API_KEY;

    t.after(() => {
      globalThis.fetch = originalFetch;

      if (originalUrl === undefined) {
        delete process.env.EMAIL_SERVICE_URL;
      } else {
        process.env.EMAIL_SERVICE_URL = originalUrl;
      }

      if (originalKey === undefined) {
        delete process.env.EMAIL_SERVICE_API_KEY;
      } else {
        process.env.EMAIL_SERVICE_API_KEY = originalKey;
      }
    });

    process.env.EMAIL_SERVICE_URL = "http://email-service:3006/";
    process.env.EMAIL_SERVICE_API_KEY = "chave-interna-de-teste";

    let requestUrl = "";
    let requestInit: RequestInit | undefined;

    globalThis.fetch = async (input, init) => {
      requestUrl = String(input);
      requestInit = init;

      return new Response(null, { status: 202 });
    };

    await sendPasswordResetEmail({
      to: "aluno@exemplo.com",
      name: "Aluno",
      resetUrl: "https://adapti.com.br/redefinir-senha?token=abc",
      expiresInMinutes: 30,
      idempotencyKey: "password-reset/teste",
    });

    assert.equal(
      requestUrl,
      "http://email-service:3006/emails/password-reset",
    );

    assert.equal(requestInit?.method, "POST");

    const headers = new Headers(requestInit?.headers);

    assert.equal(headers.get("Content-Type"), "application/json");
    assert.equal(
      headers.get("x-internal-api-key"),
      "chave-interna-de-teste",
    );

    const body = JSON.parse(String(requestInit?.body));

    assert.equal(body.to, "aluno@exemplo.com");
    assert.equal(body.name, "Aluno");
    assert.equal(body.expiresInMinutes, 30);
    assert.equal(body.idempotencyKey, "password-reset/teste");
  });

  it("deve rejeitar respostas de erro do Email Service", async (t) => {
    const originalFetch = globalThis.fetch;
    const originalUrl = process.env.EMAIL_SERVICE_URL;
    const originalKey = process.env.EMAIL_SERVICE_API_KEY;

    t.after(() => {
      globalThis.fetch = originalFetch;

      if (originalUrl === undefined) {
        delete process.env.EMAIL_SERVICE_URL;
      } else {
        process.env.EMAIL_SERVICE_URL = originalUrl;
      }

      if (originalKey === undefined) {
        delete process.env.EMAIL_SERVICE_API_KEY;
      } else {
        process.env.EMAIL_SERVICE_API_KEY = originalKey;
      }
    });

    process.env.EMAIL_SERVICE_URL = "http://email-service:3006";
    process.env.EMAIL_SERVICE_API_KEY = "chave-interna-de-teste";

    globalThis.fetch = async () =>
      new Response(null, { status: 503 });

    await assert.rejects(
      sendPasswordResetEmail({
        to: "aluno@exemplo.com",
        name: "Aluno",
        resetUrl: "https://adapti.com.br/redefinir-senha?token=abc",
        expiresInMinutes: 30,
        idempotencyKey: "password-reset/teste",
      }),
      /email-service respondeu 503/,
    );
  });

  it("deve rejeitar a chamada quando a chave interna não estiver configurada", async (t) => {
  const originalUrl = process.env.EMAIL_SERVICE_URL;
  const originalKey = process.env.EMAIL_SERVICE_API_KEY;

  t.after(() => {
    if (originalUrl === undefined) {
      delete process.env.EMAIL_SERVICE_URL;
    } else {
      process.env.EMAIL_SERVICE_URL = originalUrl;
    }

    if (originalKey === undefined) {
      delete process.env.EMAIL_SERVICE_API_KEY;
    } else {
      process.env.EMAIL_SERVICE_API_KEY = originalKey;
    }
  });

  process.env.EMAIL_SERVICE_URL = "http://email-service:3006";
  delete process.env.EMAIL_SERVICE_API_KEY;

  await assert.rejects(
    sendPasswordResetEmail({
      to: "aluno@exemplo.com",
      name: "Aluno",
      resetUrl: "https://adapti.com.br/redefinir-senha?token=abc",
      expiresInMinutes: 30,
      idempotencyKey: "password-reset/teste",
    }),
    /EMAIL_SERVICE_API_KEY não definida/,
  );
});
});
