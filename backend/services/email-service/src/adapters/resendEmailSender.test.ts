import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CreateEmailOptions, CreateEmailRequestOptions, CreateEmailResponse, ErrorResponse } from "resend";
import { EmailRateLimitedError, EmailRejectedError, EmailUnavailableError } from "../domain/emailErrors.js";
import type { EmailMessage } from "../ports/emailSender.js";
import { ResendEmailSender, type ResendEmailsClient } from "./resendEmailSender.js";

const FROM = "Adapti <onboarding@resend.dev>";
const MESSAGE: EmailMessage = { to: "aluno@exemplo.com", subject: "Assunto", html: "<p>Oi</p>", text: "Oi" };
const OPTIONS = { idempotencyKey: "password-reset/123" };

/** Cliente falso do SDK: devolve a resposta roteirizada (ou lança, simulando falha de rede). */
class FakeResendEmails implements ResendEmailsClient {
  readonly calls: { payload: CreateEmailOptions; options?: CreateEmailRequestOptions }[] = [];

  constructor(private readonly response: CreateEmailResponse | Error) {}

  async send(payload: CreateEmailOptions, options?: CreateEmailRequestOptions): Promise<CreateEmailResponse> {
    this.calls.push({ payload, options });
    if (this.response instanceof Error) {
      throw this.response;
    }
    return this.response;
  }
}

const success = (id: string): CreateEmailResponse => ({ data: { id }, error: null, headers: null });

const failure = (error: ErrorResponse, headers: Record<string, string> | null = null): CreateEmailResponse => ({
  data: null,
  error,
  headers,
});

const sendWith = (response: CreateEmailResponse | Error) => {
  const client = new FakeResendEmails(response);
  return { client, result: new ResendEmailSender(client, FROM).send(MESSAGE, OPTIONS) };
};

describe("ResendEmailSender", () => {
  it("envia com o remetente configurado e repassa a chave de idempotência", async () => {
    const { client, result } = sendWith(success("email-123"));

    assert.deepEqual(await result, { id: "email-123" });
    assert.deepEqual(client.calls, [{ payload: { from: FROM, ...MESSAGE }, options: OPTIONS }]);
  });

  for (const name of ["rate_limit_exceeded", "daily_quota_exceeded", "monthly_quota_exceeded"] as const) {
    it(`mapeia ${name} para EmailRateLimitedError com o Retry-After`, async () => {
      const { result } = sendWith(failure({ name, statusCode: 429, message: "limite" }, { "retry-after": "7" }));

      await assert.rejects(result, (error: unknown) => error instanceof EmailRateLimitedError && error.retryAfterSeconds === 7);
    });
  }

  it("ignora Retry-After ausente ou inválido", async () => {
    const { result } = sendWith(failure({ name: "rate_limit_exceeded", statusCode: 429, message: "limite" }, { "retry-after": "abc" }));

    await assert.rejects(result, (error: unknown) => error instanceof EmailRateLimitedError && error.retryAfterSeconds === undefined);
  });

  const unavailableCases: [string, ErrorResponse][] = [
    ["chave inválida (401)", { name: "invalid_api_key", statusCode: 401, message: "API key is invalid" }],
    ["erro do Resend (500)", { name: "internal_server_error", statusCode: 500, message: "erro" }],
    ["erro local do SDK (statusCode null)", { name: "application_error", statusCode: null, message: "fetch failed" }],
    ["pedido concorrente com a mesma chave (409)", { name: "concurrent_idempotent_requests", statusCode: 409, message: "em andamento" }],
  ];

  for (const [description, error] of unavailableCases) {
    it(`mapeia ${description} para EmailUnavailableError`, async () => {
      await assert.rejects(sendWith(failure(error)).result, EmailUnavailableError);
    });
  }

  it("mapeia 403 do modo de teste para EmailRejectedError sem copiar o texto do Resend", async () => {
    const error: ErrorResponse = {
      name: "validation_error",
      statusCode: 403,
      message: "You can only send testing emails to your own email address (dono@exemplo.com).",
    };

    await assert.rejects(
      sendWith(failure(error)).result,
      (thrown: unknown) =>
        thrown instanceof EmailRejectedError &&
        thrown.message === "Resend: validation_error (status 403)" &&
        !thrown.message.includes("dono@exemplo.com")
    );
  });

  it("transforma exceção de rede em EmailUnavailableError", async () => {
    await assert.rejects(sendWith(new TypeError("fetch failed")).result, EmailUnavailableError);
  });
});
