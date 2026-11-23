import type { EmailMessage, EmailSender, SendOptions, SentEmail } from "../ports/emailSender.js";
import type { PasswordResetRequest } from "../schemas/passwordResetRequest.js";

/** Pedido válido de e-mail de recuperação, com campos sobrescrevíveis por teste. */
export function validPasswordResetRequest(overrides: Partial<PasswordResetRequest> = {}): PasswordResetRequest {
  return {
    to: "aluno@exemplo.com",
    name: "Maria",
    resetUrl: "http://localhost:5173/redefinir-senha?token=abc123",
    expiresInMinutes: 30,
    idempotencyKey: "password-reset/3f1c2a9e-0000-4000-8000-000000000000",
    ...overrides,
  };
}

/** Sender roteirizado: cada envio consome o próximo item do roteiro; um Error é lançado em vez de devolvido. */
export class FakeEmailSender implements EmailSender {
  readonly calls: { message: EmailMessage; options: SendOptions }[] = [];
  private readonly script: (SentEmail | Error)[];

  constructor(...script: (SentEmail | Error)[]) {
    this.script = script.length > 0 ? script : [{ id: "email-fake-1" }];
  }

  async send(message: EmailMessage, options: SendOptions): Promise<SentEmail> {
    this.calls.push({ message, options });
    const next = this.script[Math.min(this.calls.length, this.script.length) - 1];

    if (next instanceof Error) {
      throw next;
    }
    return next;
  }
}
