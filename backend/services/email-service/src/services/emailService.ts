import type { EmailSender, SentEmail } from "../ports/emailSender.js";
import type { PasswordResetRequest } from "../schemas/passwordResetRequest.js";
import { renderPasswordResetEmail } from "../templates/passwordReset.js";

/** Casos de uso de e-mail: escolhe o template e entrega a mensagem pronta à porta de envio. */
export class EmailService {
  constructor(private readonly sender: EmailSender) {}

  sendPasswordReset(request: PasswordResetRequest): Promise<SentEmail> {
    const email = renderPasswordResetEmail(request);

    return this.sender.send({ to: request.to, ...email }, { idempotencyKey: request.idempotencyKey });
  }
}
