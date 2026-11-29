# Email Service

Microsserviço **interno** do Adapti que monta e envia e-mails transacionais pelo [Resend](https://resend.com). Hoje envia um tipo de e-mail: a **redefinição de senha**. Não tem banco de dados e não é exposto pelo Gateway.

> **Status:** serviço pronto e testado (35 testes). Ainda **não é chamado por nenhum outro serviço**; o que falta para a recuperação de senha funcionar de ponta a ponta está em [`PENDENCIAS.md`](./PENDENCIAS.md). O desenho completo da funcionalidade está em [`docs/PLANO_EMAIL_SERVICE.md`](../../../docs/PLANO_EMAIL_SERVICE.md).

## Sumário

1. [Responsabilidade](#1-responsabilidade)
2. [Decisões de arquitetura](#2-decisões-de-arquitetura)
3. [Visão geral](#3-visão-geral)
4. [Camadas e dependências](#4-camadas-e-dependências)
5. [Estrutura de pastas](#5-estrutura-de-pastas)
6. [Fluxo de uma requisição](#6-fluxo-de-uma-requisição)
7. [Contrato HTTP](#7-contrato-http)
8. [Tradução de erros do Resend](#8-tradução-de-erros-do-resend)
9. [Variáveis de ambiente](#9-variáveis-de-ambiente)
10. [Segurança](#10-segurança)
11. [Testes](#11-testes)
12. [Como rodar](#12-como-rodar)
13. [Como adicionar um novo tipo de e-mail](#13-como-adicionar-um-novo-tipo-de-e-mail)
14. [Limitações conhecidas](#14-limitações-conhecidas)

---

## 1. Responsabilidade

| Faz | Não faz |
|---|---|
| Recebe um pedido de e-mail de outro serviço | Gerar ou validar o token de recuperação (isso é do `auth-service`) |
| Valida o pedido e escolhe o template | Guardar dados (não tem banco) |
| Envia pelo Resend e devolve o id do envio | Repetir envios que falharam (não há fila; ver [limitações](#14-limitações-conhecidas)) |
| Traduz as falhas do Resend em status HTTP claros | Ser chamado pelo navegador (sem CORS, fora do Gateway) |

A regra de autenticação fica no `auth-service`; este serviço cuida só do **transporte** do e-mail.

## 2. Decisões de arquitetura

### ADR-01: serviço interno e sem banco
- **Decisão:** microsserviço próprio, na porta **3006**, chamado só por outros serviços.
- **Motivo:** separa *transporte de e-mail* de *regra de autenticação*. Novos e-mails (boas-vindas, avisos) viram só novos templates.
- **Alternativa descartada:** colocar o SDK do Resend dentro do `auth-service`. Seria mais rápido, mas mistura responsabilidades e acopla a autenticação a um fornecedor externo.

### ADR-02: Ports & Adapters (mesmo padrão do `ai-tutor-service`)
- **Decisão:** o serviço depende da interface `EmailSender`; só o `ResendEmailSender` conhece o SDK. A montagem das peças fica num único arquivo, o `server.ts` (composition root).
- **Motivo:** trocar de fornecedor, ou testar sem rede e sem chave, é passar outra implementação da porta.
- **Alternativa descartada:** chamar o SDK direto no service. Os testes dependeriam de rede ou de simular módulos.

### ADR-03: erros definidos por quem chama
- **Decisão:** três erros de domínio (`EmailRateLimitedError`, `EmailRejectedError`, `EmailUnavailableError`), escolhidos pelo que o chamador deve fazer: tentar mais tarde ou corrigir a configuração.
- **Motivo:** o chamador não precisa conhecer os códigos do Resend.

### ADR-04: idempotência delegada ao Resend
- **Decisão:** a `idempotencyKey` enviada pelo chamador vira o header `Idempotency-Key`.
- **Motivo:** repetir o pedido com a mesma chave **não gera um segundo e-mail** (janela de 24 h). Permite ao chamador tentar de novo com segurança.

## 3. Visão geral

```mermaid
flowchart LR
    AUTH["auth-service<br/>(pendente)"] -- "POST /emails/password-reset<br/>x-internal-api-key" --> EMAIL["email-service :3006"]
    EMAIL -- "HTTPS + RESEND_API_KEY" --> RESEND[Resend API]
    RESEND --> INBOX[Caixa do usuário]
    GW[Gateway :3000] -. "não expõe este serviço" .-x EMAIL
```

A comunicação é **HTTP síncrono, ponto a ponto**. Não há fila nem broker de mensagens.

## 4. Camadas e dependências

As dependências apontam para dentro: o domínio e a porta não conhecem HTTP nem o SDK.

```mermaid
flowchart TB
    subgraph Borda["Borda (HTTP)"]
        R[routes] --> C[controllers]
        MW[middlewares/internalAuth] --> R
        S[schemas Zod] --> C
    end
    subgraph Nucleo["Núcleo"]
        SV[services/EmailService]
        T[templates]
        P(["ports/EmailSender"])
        D[domain/emailErrors]
    end
    subgraph Infra["Infraestrutura"]
        A[adapters/ResendEmailSender]
        SDK[(SDK resend)]
    end
    C --> SV
    SV --> T
    SV --> P
    A -. implementa .-> P
    A --> D
    A --> SDK
    SRV{{server.ts<br/>composition root}} --> A
    SRV --> SV
    SRV --> C
```

| Camada | Arquivo | Responsabilidade única |
|---|---|---|
| Configuração | `config/env.ts` | Validar o `.env` na subida (falha rápida, sem vazar valores) |
| Porta | `ports/emailSender.ts` | Contrato `EmailSender.send(message, options)` |
| Domínio | `domain/emailErrors.ts` | Os três erros que o chamador sabe tratar |
| Adapter | `adapters/resendEmailSender.ts` | Chamar o Resend e traduzir `{ data, error, headers }` para os erros do domínio |
| Template | `templates/passwordReset.ts` | Assunto, HTML (escapado) e texto puro |
| Schema | `schemas/passwordResetRequest.ts` | Contrato do corpo da requisição (Zod) |
| Serviço | `services/emailService.ts` | Escolher o template e entregar a mensagem à porta |
| Controller | `controllers/emailController.ts` | Validar o corpo e mapear erros para status HTTP |
| Rotas | `routes/emailRoutes.ts` | Ligar a rota ao controller, protegida pela chave interna |
| Middleware | `middlewares/internalAuth.ts` | Exigir `x-internal-api-key` (comparação em tempo constante) |
| App | `app.ts` | Montar o Express **sem abrir porta** (os testes usam porta efêmera) |
| Composition root | `server.ts` | Único lugar que conhece as implementações concretas |

## 5. Estrutura de pastas

```
email-service/
├── .env.example  .gitignore  .dockerignore  Dockerfile
├── package.json  package-lock.json  tsconfig.json  tsconfig.build.json
├── PENDENCIAS.md                       # o que falta nos outros módulos
└── src/
    ├── app.ts                          # monta o Express (sem abrir porta)
    ├── server.ts                       # composition root
    ├── config/env.ts
    ├── ports/emailSender.ts
    ├── adapters/resendEmailSender.ts   # único arquivo que conhece o SDK
    ├── domain/emailErrors.ts
    ├── templates/passwordReset.ts
    ├── schemas/passwordResetRequest.ts
    ├── services/emailService.ts
    ├── controllers/emailController.ts
    ├── routes/emailRoutes.ts
    ├── middlewares/internalAuth.ts
    └── testing/fakes.ts                # FakeEmailSender (fora do build)
```

Os arquivos `*.test.ts` ficam ao lado do código que testam e **não entram no `dist/`**.

## 6. Fluxo de uma requisição

```mermaid
sequenceDiagram
    participant CH as Chamador (auth-service)
    participant MW as internalAuth
    participant CT as EmailController
    participant SV as EmailService
    participant AD as ResendEmailSender
    participant RS as Resend

    CH->>MW: POST /emails/password-reset
    alt chave interna ausente ou errada
        MW-->>CH: 401
    end
    MW->>CT: segue
    CT->>CT: valida o corpo (Zod)
    alt corpo fora do contrato
        CT-->>CH: 400 { error, fields }
    end
    CT->>SV: sendPasswordReset(pedido)
    SV->>SV: renderiza assunto, HTML e texto
    SV->>AD: send(mensagem, { idempotencyKey })
    AD->>RS: emails.send (Idempotency-Key)
    alt aceito
        RS-->>AD: { data: { id } }
        AD-->>CT: { id }
        CT-->>CH: 202 { id }
    else falha
        RS-->>AD: { error, headers }
        AD-->>CT: erro de domínio
        CT-->>CH: 429, 502 ou 503
    end
```

## 7. Contrato HTTP

### `GET /health`
Sem autenticação. Responde `200 { "service": "email-service", "status": "online" }`.

### `POST /emails/password-reset`
Header obrigatório: `x-internal-api-key`. Corpo (limite de 10 kb):

```json
{
  "to": "aluno@exemplo.com",
  "name": "Maria",
  "resetUrl": "http://localhost:5173/redefinir-senha?token=...",
  "expiresInMinutes": 30,
  "idempotencyKey": "password-reset/3f1c2a9e-..."
}
```

| Campo | Regra |
|---|---|
| `to` | e-mail válido |
| `name` | 1 a 120 caracteres, sem espaços nas pontas |
| `resetUrl` | URL **http ou https** (recusa `javascript:`, `data:`, `ftp:`) |
| `expiresInMinutes` | inteiro de 1 a 1440 |
| `idempotencyKey` | 1 a 256 caracteres (limite do Resend) |

| Status | Quando | Quem resolve |
|---|---|---|
| `202` | E-mail aceito pelo Resend; corpo `{ "id": "<id no Resend>" }` | — |
| `400` | JSON malformado ou fora do contrato; `{ "error", "fields": [...] }` lista só os **nomes** dos campos inválidos | Quem chamou |
| `401` | Chave interna ausente ou errada | Configuração |
| `413` | Corpo acima de 10 kb | Quem chamou |
| `429` | Limite ou cota do Resend (com `Retry-After` quando houver) | Tentar mais tarde |
| `502` | O Resend recusou o e-mail (ex.: destinatário não permitido no modo de teste) | Configuração |
| `503` | Resend fora do ar, rede, chave do Resend inválida ou mesma `idempotencyKey` em andamento | Tentar mais tarde ou configuração |

## 8. Tradução de erros do Resend

O SDK **não lança** erro da API: devolve `{ data, error, headers }`. O `try/catch` do adapter cobre só falha de rede. O mapeamento fica em `adapters/resendEmailSender.ts`:

| Resposta do Resend | Erro de domínio | Status |
|---|---|---|
| `rate_limit_exceeded`, `daily_quota_exceeded`, `monthly_quota_exceeded` | `EmailRateLimitedError` (repassa `retry-after`) | `429` |
| `concurrent_idempotent_requests` (409, mesma chave em andamento) | `EmailUnavailableError` | `503` |
| status `401`, `5xx` ou `null` (erro local do SDK) | `EmailUnavailableError` | `503` |
| exceção de rede | `EmailUnavailableError` | `503` |
| demais 4xx (ex.: `403 validation_error` no modo de teste) | `EmailRejectedError` | `502` |

Duas observações:
- Com uma chave de API inválida, o Resend respondeu `validation_error` com status **401** (e não `invalid_api_key`). Por isso a decisão usa o **status**, não o nome do erro.
- A mensagem de cada erro guarda só o código e o status (ex.: `Resend: validation_error (status 403)`). O texto do Resend pode citar endereços de e-mail, e essa mensagem vai para o log. O motivo completo fica no painel do Resend, em *Logs*.

## 9. Variáveis de ambiente

O `.env` **não é versionado**. Crie-o a partir do `.env.example`.

| Variável | Obrigatória | Descrição |
|---|---|---|
| `PORT` | não (padrão `3006`) | Porta do serviço |
| `RESEND_API_KEY` | sim | Chave do Resend, começando com `re_`. Use a permissão **Sending access** (nunca Full access) |
| `EMAIL_FROM` | sim | Remetente. Desenvolvimento: `Adapti <onboarding@resend.dev>`. Produção: endereço de um domínio verificado |
| `INTERNAL_API_KEY` | sim | Mínimo de 16 caracteres. Igual à chave que o chamador envia em `x-internal-api-key` |

Gerar a chave interna:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

A configuração é validada na subida: se faltar algo, o processo cai com uma mensagem que cita **só os nomes** das variáveis inválidas, nunca os valores.

## 10. Segurança

- **Serviço interno:** exige `x-internal-api-key`, comparada em tempo constante (`timingSafeEqual` sobre digests SHA-256, para o tamanho da chave também não vazar). Sem CORS e sem porta publicada no deploy.
- **Injeção de HTML:** o nome do usuário vem do cadastro e é escapado no template; o link também, para não quebrar o atributo `href`.
- **Link do e-mail:** só `http` ou `https`.
- **Logs:** nunca registram destinatário, link, token nem chaves; só o tipo da falha.
- **Corpo limitado** a 10 kb.
- **Chave do Resend:** só este serviço a conhece. Rotacione a cada 90 dias e apague na hora se vazar.

## 11. Testes

`npm test` roda 35 testes com o `node:test` via `tsx`, **sem rede e sem chave**.

| Arquivo | O que prova |
|---|---|
| `config/env.test.ts` | Falha sem as chaves, recusa chave sem `re_` ou interna curta, não vaza valores na mensagem |
| `templates/passwordReset.test.ts` | Gera HTML e texto com o link e o prazo; escapa `<script>` no nome e aspas no link |
| `schemas/passwordResetRequest.test.ts` | Recusa e-mail inválido, URL `javascript:`/`ftp:`, chave vazia ou longa demais, prazo fora de 1 a 1440 |
| `adapters/resendEmailSender.test.ts` | Todo o mapeamento da [tabela da seção 8](#8-tradução-de-erros-do-resend), o `Retry-After` e o repasse de `from` e `idempotencyKey` |
| `app.test.ts` | `/health`, 401, 400, 202, 429 com `Retry-After`, 502 e 503, com o `FakeEmailSender` |

Verificado também com uma mutação proposital: sem o tratamento do 409, o teste correspondente falha.

## 12. Como rodar

```bash
cd backend/services/email-service
npm install
cp .env.example .env     # preencher RESEND_API_KEY, EMAIL_FROM e INTERNAL_API_KEY
npm run dev              # desenvolvimento, porta 3006
```

| Script | O que faz |
|---|---|
| `npm run dev` | Sobe com recarga automática (`tsx watch`) |
| `npm run typecheck` | Checa os tipos sem gerar arquivos |
| `npm test` | Roda os 35 testes |
| `npm run build` | Compila para `dist/` (sem testes nem fakes) |
| `npm start` | Roda o `dist/server.js` |

Teste manual (modo de teste do Resend, o destinatário precisa ser o e-mail da sua conta no Resend):

```bash
curl -X POST localhost:3006/emails/password-reset \
  -H "Content-Type: application/json" \
  -H "x-internal-api-key: <sua INTERNAL_API_KEY>" \
  -d '{"to":"<e-mail da sua conta Resend>","name":"Teste","resetUrl":"http://localhost:5173/redefinir-senha?token=abc","expiresInMinutes":30,"idempotencyKey":"teste/1"}'
```

Também há os destinatários de teste do Resend, que não precisam de caixa real: `delivered@resend.dev`, `bounced@resend.dev` e `complained@resend.dev`. Esses envios contam na cota.

> O `Dockerfile` **ainda não foi testado** (sem Docker ou Podman na máquina de desenvolvimento).

## 13. Como adicionar um novo tipo de e-mail

1. Criar o template em `src/templates/<nome>.ts`, devolvendo `{ subject, html, text }` e escapando todo dado vindo do usuário.
2. Criar o schema do corpo em `src/schemas/<nome>Request.ts`.
3. Acrescentar o método em `EmailService`, que renderiza e chama `sender.send`.
4. Acrescentar o método no `EmailController` e a rota em `emailRoutes.ts`. O mapeamento de erros (`sendError`) é reaproveitado.
5. Escrever os testes do template, do schema e da rota.

A porta, o adapter e o mapeamento de erros **não mudam**.

## 14. Limitações conhecidas

1. **Sem fila nem nova tentativa:** se o serviço ou o Resend estiverem fora do ar, o e-mail se perde (o chamador só recebe o 429 ou 503). A `idempotencyKey` permite repetir com segurança, mas hoje ninguém repete. Se isso incomodar, a evolução mais barata é um *outbox* no banco do chamador, não um broker.
2. **Modo de teste do Resend:** com `onboarding@resend.dev`, só o e-mail dono da conta recebe. Usuários reais exigem um domínio próprio verificado.
3. **Cota do plano gratuito:** 100 e-mails por dia e 3.000 por mês; o limite padrão é de 10 requisições por segundo.
4. **Dockerfile sem teste** e **serviço ainda não incluído no `compose.yml`** (ver [`PENDENCIAS.md`](./PENDENCIAS.md)).
5. **Um único tipo de e-mail** (redefinição de senha).
