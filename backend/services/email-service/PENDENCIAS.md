# Email Service — trabalho pendente

O `email-service` (esta pasta) está pronto e testado, mas **ainda não é chamado por ninguém**. Para a recuperação de senha por e-mail funcionar de ponta a ponta, faltam as etapas abaixo, cada uma no módulo do seu responsável.

A especificação completa (desenho, código de referência e motivos) está em [`docs/PLANO_EMAIL_SERVICE.md`](../../../docs/PLANO_EMAIL_SERVICE.md). Este arquivo diz **o que falta** e **o que mudou** em relação ao plano depois de conferido o código atual.

| # | Etapa | Módulo | Depende de |
|---|---|---|---|
| 1 | Token de recuperação e rotas públicas | `backend/services/auth-service` | — |
| 2 | Telas de esqueci/redefinir senha | `frontend-react` | 1 |
| 3 | Serviço no deploy | `compose.yml` | 1 |
| 4 | Documentação do fluxo | `README.md` da raiz | 1–3 |

---

## O que já existe (contrato para quem vai chamar)

`POST http://<email-service>:3006/emails/password-reset` com o header `x-internal-api-key`:

```json
{
  "to": "aluno@exemplo.com",
  "name": "Maria",
  "resetUrl": "http://localhost:5173/redefinir-senha?token=...",
  "expiresInMinutes": 30,
  "idempotencyKey": "password-reset/<id do token>"
}
```

| Status | Significado |
|---|---|
| `202` | `{ "id": "<id no Resend>" }`: e-mail aceito |
| `400` | Corpo fora do contrato; `fields` lista os campos inválidos |
| `401` | Chave interna ausente ou errada |
| `429` | Limite ou cota do Resend (`Retry-After` quando houver) |
| `502` | O Resend recusou o e-mail (ex.: destinatário não permitido no modo de teste) |
| `503` | Resend fora do ar, rede, chave do Resend inválida ou envio com a mesma `idempotencyKey` em andamento |

A mesma `idempotencyKey` numa nova tentativa **não** gera um segundo e-mail (janela de 24 h).

---

## 1. `auth-service`: token e rotas (plano, seções 6 e 8)

- [ ] **Schema e migration:** acrescentar o model `PasswordResetToken` e a relação em `User` (plano, seção 6) e rodar
      `npx prisma migrate dev --name add_password_reset_tokens`.
- [ ] **`src/lib/resetToken.ts`:** `generateResetToken()` (32 bytes, base64url) e `hashResetToken()` (SHA-256 hex). O banco guarda **só o hash**.
- [ ] **`src/lib/emailClient.ts`:** `POST /emails/password-reset` com `x-internal-api-key` e timeout de 10 s (plano, seção 8.3).
- [ ] **`src/services/passwordResetService.ts`:** `requestReset` (cooldown de 60 s, um token por usuário, `idempotencyKey = password-reset/<id do token>`) e `resetPassword` (uso único garantido por `updateMany ... where usedAt: null` dentro da transação). Plano, seção 8.4.
- [ ] **Controller e rotas públicas:**
  - `POST /auth/password/forgot` responde **sempre `202`** com a mesma mensagem e dispara o envio **sem `await`**, para não revelar se o e-mail existe;
  - `POST /auth/password/reset` responde `204` quando troca a senha e `400` para link inválido ou expirado. A senha precisa ter de 8 a 72 caracteres.
  - Plano, seção 8.5.
- [ ] **`.env.example`:** acrescentar as variáveis abaixo.
  ```
  EMAIL_SERVICE_URL=http://localhost:3006
  # Igual a INTERNAL_API_KEY do email-service.
  EMAIL_SERVICE_API_KEY=
  APP_URL=http://localhost:5173
  PASSWORD_RESET_TTL_MINUTES=30
  ```
- [ ] **Testes de `resetToken.ts`** (o token muda a cada chamada; o hash é determinístico e tem 64 caracteres) e o script `"test": "tsx --test \"src/**/*.test.ts\""`.

**Diferenças entre o código atual e o plano** (conferidas em 2026-11-23):
- O serviço usa **Prisma 7 com `@prisma/adapter-mariadb`** (`src/lib/prisma.ts`) e `prisma.config.ts`. O `prisma.$transaction` do plano funciona igual, mas a migration usa a `DATABASE_URL` lida pelo `prisma.config.ts`.
- O projeto é **CommonJS** (`"type": "commonjs"`) com TypeScript 6. Siga o estilo de import que o serviço já usa (`../services/authService.js`).
- Ainda não existe script `test` no `package.json`. O `tsx` já está nas devDependencies.

**O Gateway não muda:** `/auth/password/*` já passa pelo proxy de `/auth` (`gateway/src/server.ts`), e só `/auth/internal` é bloqueado.

---

## 2. `frontend-react`: telas de senha (plano, seção 9)

Arquivo: `src/pages/auth/Senha.jsx`. Hoje as duas telas só mostram a mensagem `SEM_SUPORTE`.

- [ ] Remover a constante `SEM_SUPORTE` e o comentário que fala dela.
- [ ] **`EsqueciSenha`:** chamar `api("/auth/password/forgot", { method: "POST", body: { email }, auth: false })` e exibir a mensagem neutra do `202`. Tratar os estados *enviando*, *erro* e *sucesso*.
- [ ] **`RedefinirSenha`:**
  - ler `token` com `useSearchParams()`, guardar no estado e tirar da URL com `navigate("/redefinir-senha", { replace: true })`;
  - sem token, mostrar "Link inválido" com atalho para `/esqueci-senha`;
  - enviar `api("/auth/password/reset", { method: "POST", body: { token, newPassword: senha }, auth: false })`;
  - `204`: aviso de sucesso e redirecionamento para `/login`;
  - `400`: mensagem do backend com atalho para pedir um novo link.
- [ ] Manter a validação local que já existe (mínimo de 8 caracteres e confirmação igual).

**Nada muda no `src/api/client.js`:** ele já trata resposta sem corpo (o `204` devolve `null`) e lança a mensagem de `data.error` quando a resposta não é `ok`.

---

## 3. `compose.yml`: deploy (plano, seção 11)

- [ ] Acrescentar o serviço, no mesmo formato dos outros:
  ```yaml
    email-service:
      image: localhost/adapti-email-service:latest
      restart: unless-stopped

      environment:
        PORT: "3006"
        RESEND_API_KEY: ${RESEND_API_KEY}
        EMAIL_FROM: ${EMAIL_FROM}
        INTERNAL_API_KEY: ${EMAIL_SERVICE_API_KEY}

      networks:
        - backend
  ```
  Sem `ports:`: o serviço só é acessado de dentro da rede `backend`.
- [ ] No `auth-service`, acrescentar em `environment`:
  ```yaml
        EMAIL_SERVICE_URL: "http://email-service:3006"
        EMAIL_SERVICE_API_KEY: ${EMAIL_SERVICE_API_KEY}
        APP_URL: ${APP_URL}
  ```
- [ ] Definir `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_SERVICE_API_KEY` e `APP_URL` no ambiente do deploy, nunca no Git.
- [ ] Gerar a imagem `localhost/adapti-email-service:latest` a partir do `Dockerfile` desta pasta. **Esse Dockerfile ainda não foi testado**: não havia Docker nem Podman na máquina em que o serviço foi feito.

**Diferença em relação ao plano:** a seção 11 previa uma rede extra `egress` porque a rede `backend` era `internal: true`. No `compose.yml` atual ela é **`internal: false`**, ou seja, já tem saída para a internet, e a rede extra **não é necessária**. Ela só volta a ser preciso se a `backend` for fechada de novo; sem saída, o serviço não alcança `api.resend.com`.

---

## 4. `README.md` da raiz (plano, seção 15, commit 5)

- [ ] Incluir o `email-service` (porta 3006, interno) na tabela de serviços, as variáveis novas e o diagrama do fluxo (plano, seção 4).

---

## Como testar de ponta a ponta (modo de teste do Resend)

Com as etapas 1 e 2 prontas (plano, seção 14.2):

1. Cadastrar um usuário com **o mesmo e-mail da conta do Resend**. No modo de teste (`onboarding@resend.dev`), é o único destinatário que recebe de verdade; os outros dão `502`.
2. `POST /auth/password/forgot` e conferir o e-mail recebido e o registro em *Logs* no painel do Resend.
3. Abrir o link, trocar a senha e entrar com a nova senha.
4. Usar o mesmo link de novo: deve dar `400`.
5. Pedir duas vezes em menos de 60 s: só um e-mail chega.

Para rodar o `email-service` localmente:

```bash
cd backend/services/email-service
npm install
cp .env.example .env   # preencher RESEND_API_KEY, EMAIL_FROM e INTERNAL_API_KEY
npm test               # 35 testes, sem rede e sem chave
npm run dev            # porta 3006
```
