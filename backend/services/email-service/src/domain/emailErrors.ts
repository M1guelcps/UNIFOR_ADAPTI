// Erros definidos pela reação de quem chama (tentar mais tarde x corrigir configuração), não pela origem.

/** Limite de requisições ou cota do provedor atingido. Quem chama deve tentar mais tarde. */
export class EmailRateLimitedError extends Error {
  constructor(readonly retryAfterSeconds?: number) {
    super("Limite de envio de e-mails atingido.");
    this.name = "EmailRateLimitedError";
  }
}

/** O provedor recusou o e-mail (dados ou remetente inválidos). Erro de configuração, não do usuário. */
export class EmailRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmailRejectedError";
  }
}

/** Provedor fora do ar, falha de rede ou chave de API inválida. */
export class EmailUnavailableError extends Error {
  constructor(message = "Serviço de e-mail indisponível.") {
    super(message);
    this.name = "EmailUnavailableError";
  }
}
