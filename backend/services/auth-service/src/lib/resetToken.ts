
import { createHash, randomBytes } from "node:crypto";

/**
 * Gera um token criptograficamente seguro de 256 bits.
 * O token puro só deve ser enviado ao usuário por e-mail.
 */
export function generateResetToken(): string {
  return randomBytes(32).toString("base64url");
}

/**
 * Retorna o SHA-256 hexadecimal do token.
 * Somente este hash deve ser armazenado no banco.
 */
export function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
