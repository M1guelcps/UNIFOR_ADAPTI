import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, it } from "node:test";
import { createApp } from "./app.js";
import { EmailRateLimitedError, EmailRejectedError, EmailUnavailableError } from "./domain/emailErrors.js";
import type { SentEmail } from "./ports/emailSender.js";
import { INTERNAL_KEY_HEADER } from "./middlewares/internalAuth.js";
import { EmailService } from "./services/emailService.js";
import { FakeEmailSender, validPasswordResetRequest } from "./testing/fakes.js";

const INTERNAL_KEY = "chave-interna-de-teste-123";

describe("API HTTP do Email Service", () => {
  let server: Server;
  let baseUrl: string;
  let sender: FakeEmailSender;

  async function start(...script: (SentEmail | Error)[]) {
    sender = new FakeEmailSender(...script);
    const app = createApp({ emailService: new EmailService(sender), internalApiKey: INTERNAL_KEY });
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => resolve());
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }

  const post = (body: unknown, headers: Record<string, string> = { [INTERNAL_KEY_HEADER]: INTERNAL_KEY }) =>
    fetch(`${baseUrl}/emails/password-reset`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });

  afterEach(() => new Promise<void>((resolve) => server.close(() => resolve())));

  it("GET /health responde online sem exigir chave", async () => {
    await start();
    const response = await fetch(`${baseUrl}/health`);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { service: "email-service", status: "online" });
  });

  it("devolve 401 sem a chave interna e não envia nada", async () => {
    await start();
    const response = await post(validPasswordResetRequest(), {});

    assert.equal(response.status, 401);
    assert.equal(sender.calls.length, 0);
  });

  it("devolve 401 com chave interna errada", async () => {
    await start();

    assert.equal((await post(validPasswordResetRequest(), { [INTERNAL_KEY_HEADER]: "outra-chave-qualquer" })).status, 401);
  });

  it("devolve 400 com os nomes (não os valores) dos campos inválidos", async () => {
    await start();
    const response = await post(validPasswordResetRequest({ to: "nao-e-email" }));
    const body = (await response.json()) as { fields: string[] };

    assert.equal(response.status, 400);
    assert.deepEqual(body.fields, ["to"]);
    assert.equal(JSON.stringify(body).includes("nao-e-email"), false);
    assert.equal(sender.calls.length, 0);
  });

  it("devolve 400 JSON para corpo malformado", async () => {
    await start();
    const response = await post("{isso não é json");

    assert.equal(response.status, 400);
    assert.equal(response.headers.get("content-type")?.includes("application/json"), true);
  });

  it("devolve 202 com o id e envia o e-mail renderizado com a chave de idempotência", async () => {
    await start({ id: "email-123" });
    const request = validPasswordResetRequest();
    const response = await post(request);

    assert.equal(response.status, 202);
    assert.deepEqual(await response.json(), { id: "email-123" });
    assert.equal(sender.calls.length, 1);
    assert.equal(sender.calls[0].message.to, request.to);
    assert.equal(sender.calls[0].message.text.includes(request.resetUrl), true);
    assert.deepEqual(sender.calls[0].options, { idempotencyKey: request.idempotencyKey });
  });

  it("devolve 429 com Retry-After quando o provedor limita", async () => {
    await start(new EmailRateLimitedError(17));
    const response = await post(validPasswordResetRequest());

    assert.equal(response.status, 429);
    assert.equal(response.headers.get("retry-after"), "17");
  });

  it("devolve 502 quando o provedor recusa o e-mail", async () => {
    await start(new EmailRejectedError("Resend: validation_error (status 403)"));

    assert.equal((await post(validPasswordResetRequest())).status, 502);
  });

  it("devolve 503 quando o provedor está indisponível", async () => {
    await start(new EmailUnavailableError());

    assert.equal((await post(validPasswordResetRequest())).status, 503);
  });
});
