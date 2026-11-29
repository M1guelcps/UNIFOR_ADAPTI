export interface PasswordResetData {
  name: string;
  resetUrl: string;
  expiresInMinutes: number;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

/** Monta o e-mail em HTML e em texto puro (o Resend recomenda enviar os dois: ajuda na entrega). */
export function renderPasswordResetEmail({ name, resetUrl, expiresInMinutes }: PasswordResetData): RenderedEmail {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(resetUrl);

  return {
    subject: "Adapti - Redefinição de senha",
    html: `
      <p>Olá, ${safeName}!</p>
      <p>Recebemos um pedido para redefinir a senha da sua conta no Adapti.</p>
      <p><a href="${safeUrl}">Clique aqui para criar uma nova senha</a></p>
      <p>O link vale por ${expiresInMinutes} minutos e só pode ser usado uma vez.</p>
      <p>Se você não fez esse pedido, ignore este e-mail. Sua senha continua a mesma.</p>
    `,
    text: [
      `Olá, ${name}!`,
      "",
      "Recebemos um pedido para redefinir a senha da sua conta no Adapti.",
      `Acesse o link para criar uma nova senha: ${resetUrl}`,
      "",
      `O link vale por ${expiresInMinutes} minutos e só pode ser usado uma vez.`,
      "Se você não fez esse pedido, ignore este e-mail. Sua senha continua a mesma.",
    ].join("\n"),
  };
}

// CUIDADO: o nome vem do cadastro do usuário; sem escapar, alguém poderia injetar HTML no e-mail.
function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
