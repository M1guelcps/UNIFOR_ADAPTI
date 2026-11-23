import { z } from "zod";

// Teto de 24 h: um link de redefinição que vale mais que isso deixa de ser "temporário".
const MAX_EXPIRES_IN_MINUTES = 1440;

/** Contrato de POST /emails/password-reset (ver docs/PLANO_EMAIL_SERVICE.md, seção 5.2). */
export const PasswordResetRequestSchema = z.object({
  to: z.email(),
  name: z.string().trim().min(1).max(120),
  // Só http(s): impede um link "javascript:" ou "data:" no botão do e-mail.
  resetUrl: z.url({ protocol: /^https?$/ }),
  expiresInMinutes: z.number().int().positive().max(MAX_EXPIRES_IN_MINUTES),
  // 1 a 256 caracteres é o limite do Resend para a chave de idempotência.
  idempotencyKey: z.string().min(1).max(256),
});

export type PasswordResetRequest = z.infer<typeof PasswordResetRequestSchema>;
