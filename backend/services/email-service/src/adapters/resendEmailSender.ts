import type { ErrorResponse, Resend } from "resend";
import { EmailRateLimitedError, EmailRejectedError, EmailUnavailableError } from "../domain/emailErrors.js";
import type { EmailMessage, EmailSender, SendOptions, SentEmail } from "../ports/emailSender.js";

/** Só a parte do SDK que usamos: o teste passa um objeto falso no lugar do cliente real. */
export type ResendEmailsClient = Pick<Resend["emails"], "send">;

type ResendErrorName = ErrorResponse["name"];

const RATE_LIMIT_ERRORS: ReadonlySet<ResendErrorName> = new Set([
  "rate_limit_exceeded",
  "daily_quota_exceeded",
  "monthly_quota_exceeded",
]);

// 409 de uma requisição com a mesma chave de idempotência ainda em andamento: passageiro, vale tentar de novo.
const RETRY_LATER_ERRORS: ReadonlySet<ResendErrorName> = new Set(["concurrent_idempotent_requests"]);

/** Único arquivo que conhece o SDK do Resend; traduz as respostas dele para os erros do domínio. */
export class ResendEmailSender implements EmailSender {
  constructor(
    private readonly client: ResendEmailsClient,
    private readonly from: string
  ) {}

  async send(message: EmailMessage, { idempotencyKey }: SendOptions): Promise<SentEmail> {
    const result = await this.callResend(message, idempotencyKey);

    if (result.error !== null) {
      throw toEmailError(result.error, result.headers);
    }

    return { id: result.data.id };
  }

  // O SDK não lança erro da API (devolve { data, error }); o try/catch só cobre falha de rede.
  private async callResend(message: EmailMessage, idempotencyKey: string) {
    try {
      return await this.client.send({ from: this.from, ...message }, { idempotencyKey });
    } catch (error) {
      throw new EmailUnavailableError(`Falha de rede ao chamar o Resend: ${String(error)}`);
    }
  }
}

// A mensagem do erro guarda só o código e o status: o texto do Resend pode citar endereços de e-mail,
// e esta mensagem vai para o log. O motivo completo fica no painel do Resend (Logs).
function toEmailError(error: ErrorResponse, headers: Record<string, string> | null): Error {
  const description = `Resend: ${error.name} (status ${error.statusCode ?? "local"})`;

  if (RATE_LIMIT_ERRORS.has(error.name)) {
    return new EmailRateLimitedError(parseRetryAfter(headers));
  }

  // statusCode null = erro gerado localmente pelo SDK; 401 = chave inválida (erro de configuração).
  if (RETRY_LATER_ERRORS.has(error.name) || error.statusCode === null || error.statusCode === 401 || error.statusCode >= 500) {
    return new EmailUnavailableError(description);
  }

  // Ex.: 403 validation_error no modo de teste (destinatário diferente do dono da conta).
  return new EmailRejectedError(description);
}

function parseRetryAfter(headers: Record<string, string> | null): number | undefined {
  const seconds = Number(headers?.["retry-after"]);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}
