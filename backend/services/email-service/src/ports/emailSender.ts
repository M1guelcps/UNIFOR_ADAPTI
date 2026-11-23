export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface SendOptions {
  /** Mesmo valor em uma nova tentativa = o provedor não envia de novo (no Resend, válido por 24 h). */
  idempotencyKey: string;
}

export interface SentEmail {
  /** Identificador do e-mail no provedor (útil para achar o envio no painel do Resend). */
  id: string;
}

/**
 * Porta de envio de e-mail. O serviço depende desta interface, não do SDK do Resend (DIP):
 * trocar de fornecedor ou testar sem rede é só passar outra implementação.
 */
export interface EmailSender {
  /** @throws EmailRateLimitedError | EmailRejectedError | EmailUnavailableError */
  send(message: EmailMessage, options: SendOptions): Promise<SentEmail>;
}
