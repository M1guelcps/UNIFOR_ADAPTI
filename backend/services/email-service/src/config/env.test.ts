import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadConfig } from "./env.js";

const RESEND_KEY = "re_chave_super_secreta_123";
const INTERNAL_KEY = "chave-interna-de-teste-123";

const validEnv = (overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv => ({
  RESEND_API_KEY: RESEND_KEY,
  EMAIL_FROM: "Adapti <onboarding@resend.dev>",
  INTERNAL_API_KEY: INTERNAL_KEY,
  ...overrides,
});

describe("loadConfig", () => {
  it("lê um .env válido e usa a porta 3006 por padrão", () => {
    const config = loadConfig(validEnv());

    assert.deepEqual(config, {
      port: 3006,
      resendApiKey: RESEND_KEY,
      emailFrom: "Adapti <onboarding@resend.dev>",
      internalApiKey: INTERNAL_KEY,
    });
  });

  it("falha citando RESEND_API_KEY e INTERNAL_API_KEY quando faltam", () => {
    assert.throws(
      () => loadConfig(validEnv({ RESEND_API_KEY: undefined, INTERNAL_API_KEY: undefined })),
      /RESEND_API_KEY, INTERNAL_API_KEY/
    );
  });

  it("recusa chave do Resend sem o prefixo re_", () => {
    assert.throws(() => loadConfig(validEnv({ RESEND_API_KEY: "sk_outra_coisa" })), /RESEND_API_KEY/);
  });

  it("recusa chave interna com menos de 16 caracteres", () => {
    assert.throws(() => loadConfig(validEnv({ INTERNAL_API_KEY: "curta" })), /INTERNAL_API_KEY/);
  });

  it("não vaza o valor das chaves na mensagem de erro", () => {
    const leakyEnv = validEnv({ RESEND_API_KEY: "sk_valor_que_nao_pode_vazar", INTERNAL_API_KEY: "curta-secreta" });

    assert.throws(
      () => loadConfig(leakyEnv),
      (error: Error) => !error.message.includes("sk_valor_que_nao_pode_vazar") && !error.message.includes("curta-secreta")
    );
  });
});
