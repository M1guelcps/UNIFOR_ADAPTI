# ADAPTI — Plataforma de estudos e prática de questões

<p align="center">
  <strong>Uma plataforma web de aprendizagem com questões, simulados, acompanhamento de desempenho e tutoria com IA.</strong>
</p>

<p align="center">
  <a href="https://frontend-react-chi-sand.vercel.app/">Acessar o ADAPTI</a> ·
  <a href="https://github.com/M1guelcps/UNIFOR_ADAPTI">Repositório</a>
</p>

---

## Sumário

- [1. Apresentação](#1-apresentação)
- [2. Funcionalidades](#2-funcionalidades)
- [3. Perfis de acesso](#3-perfis-de-acesso)
- [4. Arquitetura](#4-arquitetura)
- [5. Tecnologias](#5-tecnologias)
- [6. Estrutura do repositório](#6-estrutura-do-repositório)
- [7. Como utilizar o sistema](#7-como-utilizar-o-sistema)
- [8. Acesso em computador, tablet e celular](#8-acesso-em-computador-tablet-e-celular)
- [9. Ambiente de desenvolvimento local](#9-ambiente-de-desenvolvimento-local)
- [10. Implantação com Podman Compose](#10-implantação-com-podman-compose)
- [11. Configuração do frontend e publicação na Vercel](#11-configuração-do-frontend-e-publicação-na-vercel)
- [12. Serviços e portas](#12-serviços-e-portas)
- [13. API — principais rotas](#13-api--principais-rotas)
- [14. Recuperação de senha por e-mail](#14-recuperação-de-senha-por-e-mail)
- [15. Tutor com inteligência artificial](#15-tutor-com-inteligência-artificial)
- [16. Observabilidade AOP: Alloy, Loki e Grafana](#16-observabilidade-aop-alloy-loki-e-grafana)
- [17. Segurança e boas práticas](#17-segurança-e-boas-práticas)
- [18. Verificações e solução de problemas](#18-verificações-e-solução-de-problemas)
- [19. Estado atual e pontos de atenção para novas instalações](#19-estado-atual-e-pontos-de-atenção-para-novas-instalações)
- [20. Documentação complementar](#20-documentação-complementar)

---

## 1. Apresentação

O **ADAPTI** é uma plataforma de estudos desenvolvida para apoiar a preparação acadêmica por meio de questões, práticas personalizadas, simulados e acompanhamento de desempenho. O sistema também oferece ferramentas para professores criarem questões e para administradores gerenciarem usuários e conteúdo.

A aplicação foi organizada em uma arquitetura de **microsserviços**, com um frontend em React e um API Gateway que centraliza a comunicação com os serviços de backend. Os dados são persistidos em bancos MySQL separados por domínio. Recursos adicionais incluem recuperação de senha por e-mail, tutoria de respostas com Google Gemini e observabilidade dos logs AOP do Auth Service.

### Objetivos

- Disponibilizar questões organizadas por área e ano.
- Permitir práticas com correção imediata e simulados com entrega ao final.
- Registrar respostas e apresentar histórico e indicadores de desempenho.
- Permitir que professores criem e acompanhem suas próprias questões.
- Permitir que administradores gerenciem usuários e o acervo de questões.
- Apoiar o estudo com explicações geradas por IA.
- Demonstrar separação de responsabilidades em microsserviços e o uso de Aspect-Oriented Programming (AOP).

### Apresentação rápida

O ADAPTI aproxima três necessidades em uma única aplicação: **estudar**, **acompanhar a evolução** e **gerenciar conteúdo educacional**. O aluno utiliza questões e simulados; o professor amplia o acervo com questões autorais; o administrador supervisiona os usuários e o conteúdo. Quando o aluno precisa compreender uma resposta, pode solicitar uma explicação ao tutor com IA.

> **Aplicação web:** o uso normal do ADAPTI é feito pelo navegador. Não há, neste repositório, um instalador nativo Android (`APK`) ou iOS (`IPA`). Consulte [Acesso em computador, tablet e celular](#8-acesso-em-computador-tablet-e-celular).

---

## 2. Funcionalidades

### Para estudantes

- Cadastro e autenticação.
- Escolha de área, ano e configuração da prática.
- Modo **Questões**, com correção após cada resposta.
- Modo **Simulado**, no qual as respostas são enviadas para correção ao entregar a prova.
- Revisão das questões, resultado, pontuação e tempo ao final da prática.
- Histórico de práticas e indicadores de desempenho por área.
- Atalhos de teclado durante a prática:
  - `1` a `5` ou `A` a `E`: selecionar alternativa;
  - `Enter`: responder ou avançar;
  - `←` e `→`: navegar entre questões.
- Solicitação de explicação do tutor com IA para uma resposta registrada.
- Recuperação de senha por e-mail.

### Para professores

- Visão geral de questões criadas, respostas recebidas, alunos alcançados e taxa de acerto.
- Cadastro de questões com enunciado, área, fonte e de duas a cinco alternativas.
- Definição da alternativa correta.
- Prévia do enunciado antes de salvar.
- Edição e exclusão das próprias questões.
- Acompanhamento de respostas e desempenho dos alunos nas questões autorais.

As questões criadas pelo professor entram no mesmo acervo consumido pela área de prática dos alunos.

### Para administradores

- Visão geral de usuários, questões, respostas e taxa de acerto.
- Listagem, busca, filtro, paginação, edição e exclusão de usuários.
- Alteração do perfil de acesso (`STUDENT`, `TEACHER` ou `ADMIN`).
- Listagem, edição e exclusão de questões.
- Importação de questões do ENEM por ano, usando a integração com a API `enem.dev` (limite aplicado pela aplicação: até 50 questões por ano em uma operação).
- Acesso às funcionalidades de professor.

### Recursos de plataforma

- Senhas armazenadas com hash (bcrypt/bcryptjs).
- Autenticação baseada em JWT.
- Controle de permissões no backend.
- Serviço de e-mail interno integrado ao Resend.
- Tutor com Google Gemini, tratamento de falhas, cache de respostas e catálogo de materiais de estudo.
- Logs AOP no Auth Service, centralizados no Loki e consultáveis pelo Grafana.

---

## 3. Perfis de acesso

| Perfil | Identificador | Permissões principais |
|---|---|---|
| Aluno | `STUDENT` | Configurar práticas, responder questões, realizar simulados e consultar o próprio desempenho. |
| Professor | `TEACHER` | Criar, editar e excluir as próprias questões e consultar estatísticas relacionadas a elas. |
| Administrador | `ADMIN` | Gerenciar usuários e questões da plataforma, importar questões e acessar as funções de professor. |

A interface pública do React envia o papel `STUDENT`. A promoção para professor ou administrador deve ser realizada por um administrador ou por um processo controlado de provisionamento.

> **Atenção de segurança antes de abrir o cadastro ao público:** no código atual, o controller de `POST /auth/register` recebe o campo `role` do corpo da requisição e valida se ele pertence à lista `STUDENT`, `TEACHER` ou `ADMIN`. A interface enviar `STUDENT` não impede que um cliente HTTP modificado tente enviar outro papel diretamente à API. Para produção, o backend deve forçar `STUDENT` na rota pública e reservar a criação/promoção de contas privilegiadas a um fluxo administrativo protegido. Não confie apenas na interface.

O perfil é incluído no JWT durante o login. Quando um administrador altera o perfil de uma conta, o usuário deve sair e entrar novamente para receber um token atualizado.

O backend é responsável por aplicar as permissões. Uma tela oculta no frontend não substitui a proteção da rota no serviço.

---

## 4. Arquitetura

### 4.1. Visão geral

O frontend não acessa diretamente as portas internas dos microsserviços. As chamadas de aplicação passam pelo API Gateway, que encaminha cada grupo de rotas para o serviço responsável.

```mermaid
flowchart TB
    U[Usuário: computador, tablet ou celular]
    FE[Frontend React / Vite]
    TLS[HTTPS / Nginx na implantação]
    GW[API Gateway :3000]

    subgraph BACKEND[Rede privada de backend]
      AUTH[Auth Service :3001]
      USER[User Service :3004]
      QUEST[Quest Service :3002]
      ANSWER[Answer Service :3003]
      TUTOR[AI Tutor Service :3005]
      EMAIL[Email Service :3006]
      DB[(MySQL 8.4)]
    end

    GEMINI[Google Gemini]
    RESEND[Resend]

    U --> FE
    FE -->|HTTPS / API| TLS
    TLS --> GW
    GW --> AUTH
    GW --> USER
    GW --> QUEST
    GW --> ANSWER
    AUTH <--> USER
    AUTH --> EMAIL
    ANSWER --> TUTOR
    TUTOR --> GEMINI
    EMAIL --> RESEND
    AUTH --> DB
    USER --> DB
    QUEST --> DB
    ANSWER --> DB
    TUTOR --> DB
```

### 4.2. Responsabilidade dos componentes

| Componente | Responsabilidade |
|---|---|
| Frontend React | Interface, navegação, sessão, práticas, simulados, telas de professor e administrador. |
| API Gateway | Ponto único de entrada da API, CORS e encaminhamento de rotas. |
| Auth Service | Cadastro, login, emissão de JWT, validação de credenciais e recuperação de senha. |
| User Service | Dados de perfil, papéis, administração de usuários e estatísticas de usuários. |
| Quest Service | Acervo de questões, alternativas, gabaritos, questões autorais e importação ENEM. |
| Answer Service | Registro/correção de respostas, histórico, métricas e chamada ao tutor. |
| AI Tutor Service | Explicação contextualizada de respostas usando Gemini e catálogo de materiais. |
| Email Service | Envio interno de e-mails transacionais, incluindo recuperação de senha. |
| MySQL | Persistência dos dados de autenticação, usuários, questões/respostas e tutoria. |

O Email Service e o AI Tutor Service são serviços internos: não são expostos como rotas públicas pelo Gateway. O Answer Service chama o AI Tutor Service; o Auth Service chama o Email Service.

### 4.3. Fluxo de autenticação

```mermaid
sequenceDiagram
    actor Pessoa
    participant Front as Frontend React
    participant GW as API Gateway
    participant Auth as Auth Service
    participant User as User Service

    Pessoa->>Front: Informa e-mail e senha
    Front->>GW: POST /auth/login
    GW->>Auth: Encaminha login
    Auth->>Auth: Verifica senha com bcrypt
    Auth->>User: Consulta perfil do usuário
    User-->>Auth: Retorna role
    Auth->>Auth: Emite JWT com id, e-mail, nome e role
    Auth-->>GW: Token e dados do usuário
    GW-->>Front: Resposta de autenticação
    Front->>Front: Armazena sessão e abre a área do perfil
```

### 4.4. Persistência por domínio

O Compose utiliza MySQL 8.4 e bancos separados por responsabilidade:

| Banco | Serviço(s) que utilizam |
|---|---|
| `adapti_auth` | Auth Service |
| `adapti_user` | User Service |
| `adapti_quest` | Quest Service e Answer Service |
| `adapti_tutor` | AI Tutor Service |

O Email Service não mantém um banco de dados próprio no desenho atual. O Answer Service compartilha `adapti_quest` para relacionar respostas e questões.

---

## 5. Tecnologias

| Camada | Tecnologias utilizadas |
|---|---|
| Frontend | React 18.3.1, React DOM 18.3.1, React Router DOM 6.26.2, Vite 5.4.8 |
| Backend | Node.js 22, TypeScript, Express 5 |
| Comunicação | HTTP/JSON, API Gateway, `http-proxy-middleware` |
| Autenticação | JWT (`jsonwebtoken`) e bcrypt/bcryptjs |
| Persistência | MySQL 8.4 e Prisma ORM (por serviço) |
| E-mail | Resend, por meio do Email Service interno |
| IA | Google Gemini por meio de `@google/genai` |
| Containers | Podman / podman-compose |
| Proxy e TLS da implantação | Nginx e Certbot na VM |
| Frontend publicado | Vercel |
| Observabilidade | Grafana Alloy 1.22.0, Loki 3.7.11 e Grafana OSS 13.3.2 |

As versões de dependências podem variar conforme cada `package.json`/lockfile. Consulte esses arquivos antes de atualizar bibliotecas ou imagens.

---

## 6. Estrutura do repositório

A estrutura principal está organizada desta forma:

```text
UNIFOR_ADAPTI/
├── backend/
│   └── services/
│       ├── auth-service/
│       │   ├── prisma/
│       │   └── src/
│       │       ├── aspects/          # Aspectos AOP, incluindo LogExecution
│       │       ├── controllers/
│       │       ├── middlewares/
│       │       ├── routes/
│       │       └── services/
│       ├── user-service/
│       ├── quest-service/
│       ├── answer-service/
│       ├── ai-tutor-service/
│       └── email-service/
├── frontend/                         # Frontend HTML legado
├── frontend-react/                   # Frontend React utilizado na publicação atual
│   └── src/
│       ├── api/
│       ├── components/
│       ├── context/
│       ├── lib/
│       └── pages/
├── gateway/
│   └── src/
├── deploy/
│   └── mysql/
│       └── init.sh
├── docs/
├── backups/
├── compose.yml
├── iniciar.ps1
├── FRONTEND_REACT.md
└── ADMIN_E_PROFESSOR.md
```

Cada microsserviço mantém seu próprio `package.json`, lockfile, código e, quando aplicável, schema/migrações Prisma. O frontend React é independente dos serviços de backend.

---

## 7. Como utilizar o sistema

### 7.1. Primeiro acesso

1. Abra o endereço do ADAPTI no navegador.
2. Se ainda não tiver conta, acesse **Cadastro**.
3. Informe nome, e-mail e senha.
4. Entre com as credenciais cadastradas.
5. O cadastro público cria um usuário com perfil de aluno.

### 7.2. Estudante: realizar uma prática

1. Entre na área inicial do aluno.
2. Acesse a configuração da prática.
3. Escolha a área e o ano disponíveis.
4. Selecione o modo **Questões** ou **Simulado**.
5. Inicie a sessão e responda às alternativas.
6. Ao concluir, consulte o placar, o tempo, a revisão das questões e os indicadores de desempenho.

**Diferença entre os modos:**

- **Questões:** a resposta é corrigida logo após a seleção.
- **Simulado:** as respostas são mantidas durante a prova e enviadas para correção quando o aluno entrega o simulado.

Ao finalizar, a página apresenta o resultado e permite revisar as questões. O desempenho registrado alimenta o histórico e os indicadores por área.

### 7.3. Estudante: pedir ajuda ao tutor

1. Responda a uma questão e aguarde o registro da resposta.
2. Na área de revisão/prática, utilize a ação de explicação do tutor quando disponível.
3. O sistema solicita a explicação referente à resposta registrada.
4. O resultado pode incluir explicação, análise da alternativa escolhida, contextualização, recomendações e materiais relacionados.

A rota do tutor verifica a autenticação e a titularidade da resposta; um aluno não deve consultar a tutoria de uma resposta de outro usuário.

### 7.4. Professor

O perfil `TEACHER` disponibiliza a área de professor. Nela, o professor pode:

1. Consultar o resumo de questões e respostas recebidas.
2. Criar uma questão com enunciado, área, fonte e de duas a cinco alternativas.
3. Marcar a alternativa correta e conferir a prévia.
4. Salvar a questão no acervo.
5. Consultar estatísticas, editar ou excluir as próprias questões.

### 7.5. Administrador

O perfil `ADMIN` disponibiliza a área administrativa. O administrador pode:

- Consultar indicadores gerais da plataforma.
- Buscar usuários por nome/e-mail e filtrar por perfil.
- Editar dados e alterar o papel de uma conta.
- Excluir usuários, respeitando as proteções do próprio perfil.
- Listar, editar e excluir questões.
- Importar questões do ENEM por ano.
- Acessar também as funcionalidades de professor.

### 7.6. Esqueci minha senha

1. Na tela de login, abra **Esqueci minha senha**.
2. Informe o e-mail cadastrado.
3. Verifique a caixa de entrada e, se necessário, spam/lixo eletrônico.
4. Abra o link recebido e informe uma nova senha.
5. Volte ao login e autentique-se com a nova senha.

O sistema não deve revelar se determinado e-mail existe na base; a solicitação retorna uma mensagem genérica.

---

## 8. Acesso em computador, tablet e celular

### 8.1. Usar a versão já publicada

A implantação atual do frontend está disponível em:

**[https://frontend-react-chi-sand.vercel.app/](https://frontend-react-chi-sand.vercel.app/)**

Não é necessário instalar Node.js, Git, Podman ou MySQL no dispositivo de quem apenas utiliza o sistema. Basta:

1. Ter conexão com a internet.
2. Abrir o endereço acima em um navegador atualizado.
3. Criar uma conta ou entrar.

A interface React foi desenvolvida para se adaptar a telas menores, incluindo navegação apropriada para celular. Portanto, o mesmo endereço pode ser aberto em computadores, tablets e smartphones.

### 8.2. Adicionar um atalho no celular

É possível adicionar o endereço aos favoritos ou criar um atalho na tela inicial usando as opções do navegador. Isso facilita abrir o site, mas **não transforma automaticamente o projeto em um aplicativo nativo nem garante funcionamento offline**.

O repositório atual não documenta uma distribuição APK/IPA nem confirma configuração completa de PWA/service worker. Para publicar como PWA instalável, essa capacidade precisaria ser implementada e validada separadamente.

### 8.3. Quando o frontend e a API estão em servidores diferentes

O navegador do usuário precisa conseguir acessar a URL pública da API por HTTPS. Não configure `VITE_API_URL` como `http://localhost:3000` para um site remoto: `localhost` no celular aponta para o próprio celular, não para a VM.

Para uma implantação acessível pela internet:

- publique o frontend em um domínio/host HTTPS;
- disponibilize o Gateway atrás de Nginx/TLS ou proxy equivalente;
- configure `VITE_API_URL` com a URL HTTPS pública do Gateway;
- atualize a origem permitida no CORS do Gateway para o domínio real do frontend;
- mantenha as portas dos microsserviços e do MySQL fora da exposição pública.

---

## 9. Ambiente de desenvolvimento local

### 9.1. Pré-requisitos

Para desenvolver e executar os serviços localmente, prepare:

- Git;
- Node.js 22 LTS e npm;
- MySQL 8.4 (local ou em container);
- credenciais/variáveis de ambiente dos serviços utilizados;
- chave do Resend para testar envio real de e-mails;
- chave do Google Gemini para testar o tutor com IA.

Podman ou Docker também podem ser utilizados para executar o banco e os serviços em containers.

### 9.2. Clonar o projeto

```bash
git clone https://github.com/M1guelcps/UNIFOR_ADAPTI.git
cd UNIFOR_ADAPTI
```

### 9.3. Configurar variáveis de ambiente

Cada serviço possui seu próprio `.env.example` quando aplicável. Copie o exemplo para `.env` na pasta do serviço e preencha os valores locais. Os arquivos `.env` reais e `deploy/env/` são ignorados pelo Git e **não devem ser versionados**.

Exemplo no PowerShell:

```powershell
Copy-Item .\backend\services\auth-service\.env.example .\backend\services\auth-service\.env
Copy-Item .\backend\services\ai-tutor-service\.env.example .\backend\services\ai-tutor-service\.env
Copy-Item .\backend\services\email-service\.env.example .\backend\services\email-service\.env
```

No Auth Service, além das variáveis presentes no exemplo, a recuperação de senha utiliza as configurações `APP_URL`, `EMAIL_SERVICE_URL`, `EMAIL_SERVICE_API_KEY` e, opcionalmente, `PASSWORD_RESET_TTL_MINUTES`. Confira o código e a configuração do ambiente para preencher esses valores.

No Email Service, configure `RESEND_API_KEY`, `EMAIL_FROM` e `INTERNAL_API_KEY`. A chave interna deve corresponder à chave que o Auth Service utiliza para chamar o Email Service (`EMAIL_SERVICE_API_KEY`).

No AI Tutor Service, configure `GEMINI_API_KEY`, `GEMINI_MODEL`, `DATABASE_URL` e `INTERNAL_API_KEY`. `GEMINI_FALLBACK_MODEL`, `GEMINI_TIMEOUT_MS`, `GEMINI_THINKING_LEVEL` e `GEMINI_MAX_CONCURRENCY` permitem ajustar o comportamento do tutor.

O frontend usa `frontend-react/.env`:

```dotenv
VITE_API_URL=http://localhost:3000
```

> Variáveis com prefixo `VITE_` são incorporadas ao bundle do frontend e ficam visíveis no navegador. Nunca coloque chaves Gemini, Resend, JWT ou segredos internos em variáveis `VITE_`.

### 9.4. Preparar o MySQL

Crie os bancos necessários e configure o usuário de aplicação com privilégios somente nos bancos do ADAPTI. Os nomes esperados são:

```sql
CREATE DATABASE adapti_auth CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE adapti_user CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE adapti_quest CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE adapti_tutor CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

O `DATABASE_URL` de cada serviço deve apontar para o banco correspondente. Em execução local, normalmente o host será `localhost`; na rede Compose, o host do MySQL é `mysql`.

Aplique as migrações Prisma correspondentes antes de testar o fluxo. Cada serviço tem schema e migrações próprios; o Answer Service compartilha o banco de questões/respostas. Não execute migrações de produção como `migrate dev` sem avaliar o ambiente e o estado do banco.

### 9.5. Iniciar o ambiente pelo script do Windows

Na raiz do repositório, execute:

```powershell
powershell -ExecutionPolicy Bypass -File .\iniciar.ps1
```

O script abre terminais separados para:

- Auth Service (`3001`);
- Quest Service (`3002`);
- Answer Service (`3003`);
- User Service (`3004`);
- AI Tutor Service (`3005`);
- API Gateway (`3000`);
- Frontend React (`5173`).

O script instala dependências com `npm install` quando não encontra `node_modules`.

**Importante:** o script `iniciar.ps1` não inicia o MySQL nem o Email Service. Esses componentes precisam estar disponíveis separadamente. Para iniciar o Email Service em outro PowerShell:

```powershell
Set-Location .\backend\services\email-service
npm install
npm run dev
```

Para interromper o ambiente iniciado pelo script, feche os terminais dos serviços.

### 9.6. Iniciar somente o frontend

Com o backend e o Gateway já ativos:

```powershell
Set-Location .\frontend-react
npm ci
npm run dev
```

Abra `http://localhost:5173`.

Para gerar os arquivos de produção:

```powershell
npm run build
```

O resultado fica em `frontend-react/dist/`.

### 9.7. Acessar o ambiente local por outro dispositivo da mesma rede

Para testar em outro celular/tablet na mesma rede Wi-Fi, o frontend precisa escutar na interface de rede e a URL da API precisa apontar para um endereço acessível pelo outro dispositivo. Isso requer também:

- iniciar o Vite com `--host 0.0.0.0`;
- configurar `VITE_API_URL` com o IP/hostname do computador que executa o Gateway;
- ajustar o CORS do Gateway para permitir a origem de desenvolvimento;
- garantir que o firewall permita somente o tráfego necessário na rede confiável.

A configuração padrão do Compose publica o Gateway em `127.0.0.1:3000`, adequada para reverse proxy local, mas não para acesso direto de outro dispositivo pela LAN. Para uso fora da rede local, prefira um domínio HTTPS e proxy reverso em vez de expor portas Node diretamente.

---

## 10. Implantação com Podman Compose

A implantação de backend utilizada no servidor é baseada em Podman/Podman Compose, MySQL e imagens locais dos serviços. O `compose.yml` referencia tags `localhost/adapti-...:latest`; portanto, as imagens precisam ser construídas antes de subir a stack.

### 10.1. Pré-requisitos no servidor

- Linux (a implantação atual utiliza Oracle Linux 9 em VM ARM64);
- Podman e podman-compose;
- acesso ao repositório;
- credenciais de MySQL, JWT, Resend e Gemini;
- Nginx e certificado TLS para publicar a API com HTTPS.

### 10.2. Criar os arquivos privados de ambiente

O Compose utiliza variáveis de interpolação da raiz e um arquivo privado compartilhado pelos serviços.

Crie `.env` na raiz do repositório com os valores locais:

```dotenv
MYSQL_ROOT_PASSWORD=COLOQUE_UMA_SENHA_FORTE
MYSQL_APP_PASSWORD=COLOQUE_OUTRA_SENHA_FORTE
JWT_SECRET=COLOQUE_UM_SEGREDO_LONGO_E_ALEATORIO
```

Crie `deploy/env/app.env` com as variáveis de aplicação necessárias. Um modelo de referência (preencha conforme cada `.env.example` e os serviços habilitados):

```dotenv
# Auth / recuperação de senha
APP_URL=https://SEU_FRONTEND
PASSWORD_RESET_TTL_MINUTES=30
EMAIL_SERVICE_URL=http://email-service:3006
EMAIL_SERVICE_API_KEY=CHAVE_INTERNA_COMPARTILHADA_COM_EMAIL_SERVICE

# Email Service / Resend
RESEND_API_KEY=CHAVE_RESEND
EMAIL_FROM=Adapti <ENDERECO_VERIFICADO>
INTERNAL_API_KEY=SEGREDO_INTERNO_LONGO_E_ALEATORIO

# AI Tutor / Gemini
GEMINI_API_KEY=CHAVE_GEMINI
GEMINI_MODEL=MODELO_GEMINI_CONFIGURADO
GEMINI_TIMEOUT_MS=25000
GEMINI_FALLBACK_MODEL=MODELO_RESERVA_OPCIONAL
GEMINI_MAX_CONCURRENCY=4
```

Ajuste os nomes e valores conforme o `.env.example` de cada serviço e as variáveis efetivamente lidas pelo código. Não copie esse bloco literalmente para produção sem preencher e revisar. Proteja os arquivos:

```bash
chmod 600 .env deploy/env/app.env
```

Não envie esses arquivos ao GitHub, a chats ou a tickets.

### 10.3. Construir as imagens

Na raiz do repositório, os nomes esperados pelo `compose.yml` são:

```bash
podman build -t localhost/adapti-auth-service:latest ./backend/services/auth-service
podman build -t localhost/adapti-user-service:latest ./backend/services/user-service
podman build -t localhost/adapti-quest-service:latest ./backend/services/quest-service
podman build -t localhost/adapti-answer-service:latest ./backend/services/answer-service
podman build -t localhost/adapti-ai-tutor-service:latest ./backend/services/ai-tutor-service
podman build -t localhost/adapti-email-service:latest ./backend/services/email-service
podman build -t localhost/adapti-gateway:latest ./gateway
```

Se utilizar Docker em vez de Podman, substitua `podman build` por `docker build` e ajuste o comando de orquestração conforme a ferramenta instalada.

### 10.4. Revisar e subir a stack

Valide o Compose antes de iniciar:

```bash
podman-compose config
```

Se o resultado estiver correto:

```bash
podman-compose up -d
podman-compose ps
```

Acompanhe os logs de um serviço específico:

```bash
podman-compose logs -f auth-service
```

A stack define uma rede `backend` para a comunicação interna. O único serviço publicado pelo Compose no host é o Gateway, vinculado a `127.0.0.1:3000`; os serviços internos e o MySQL não devem ter portas publicadas diretamente para a internet.

### 10.5. Inicialização do banco e migrações

O script `deploy/mysql/init.sh` cria os bancos `adapti_auth`, `adapti_user` e `adapti_quest`, além do usuário `adapti_app` e seus privilégios. O `compose.yml` também utiliza `adapti_tutor` no AI Tutor Service. Em uma instalação nova, **crie `adapti_tutor` e conceda os privilégios ao usuário de aplicação** antes de depender do tutor:

```sql
CREATE DATABASE IF NOT EXISTS adapti_tutor
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

GRANT ALL PRIVILEGES ON adapti_tutor.* TO 'adapti_app'@'%';
FLUSH PRIVILEGES;
```

Aplique as migrações Prisma de cada serviço e confirme que os schemas estão atualizados antes de liberar o sistema para usuários. O banco `adapti_quest` é compartilhado pelo Quest Service e Answer Service.

Para semear o catálogo de materiais do tutor, execute o script `materials:seed` do AI Tutor Service depois que o banco e suas migrações estiverem prontos:

```bash
cd backend/services/ai-tutor-service
npm ci
npm run materials:seed
```

Configure o `DATABASE_URL` para apontar para `adapti_tutor`. O seed deve ser executado no ambiente que tenha conectividade com o banco correto.

### 10.6. Publicar a API com HTTPS

Na implantação atual, o Gateway é acessado por um Nginx instalado no host e encaminhado para `http://127.0.0.1:3000`. O Nginx fornece o endpoint HTTPS consumido pelo frontend publicado.

O fluxo recomendado é:

```mermaid
flowchart LR
    Browser[Browser / Vercel]
    Internet[Internet]
    Nginx[Nginx + TLS :443]
    Gateway[Gateway 127.0.0.1:3000]
    Services[Microsserviços na rede backend]
    DB[(MySQL privado)]

    Browser --> Internet --> Nginx --> Gateway --> Services --> DB
```

Não publique `3001`, `3002`, `3003`, `3004`, `3005`, `3006` ou `3306` diretamente na internet. Publique somente o reverse proxy HTTPS e mantenha o acesso administrativo por SSH.

---

## 11. Configuração do frontend e publicação na Vercel

O frontend React usa a variável `VITE_API_URL` para definir a URL base do Gateway. O exemplo do repositório usa `http://localhost:3000`, apropriado apenas para desenvolvimento local.

Para uma implantação pública:

1. Configure o projeto Vercel com **Root Directory** `frontend-react`.
2. Configure o comando de build `npm run build`.
3. Configure o diretório de saída `dist`.
4. Cadastre a variável de ambiente `VITE_API_URL` com a URL HTTPS pública do Gateway.
5. Execute um novo deploy após alterar a variável.
6. Atualize a origem permitida no CORS do Gateway (`gateway/src/server.ts`) para o domínio do frontend publicado.

A configuração atual do Gateway contém a origem do frontend Vercel que está em uso. Se você publicar em outro domínio, altere a allowlist de CORS para o domínio exato da nova aplicação. Evite liberar `*` em produção.

**Não inclua segredos de backend em variáveis `VITE_*`.** Essas variáveis são incorporadas ao JavaScript enviado ao navegador.

---

## 12. Serviços e portas

As portas abaixo representam as portas internas configuradas no projeto. A publicação no host depende do ambiente. Na implantação Compose atual, os microsserviços usam a rede interna e o Gateway é publicado em loopback.

| Componente | Porta | Exposição / observação |
|---|---:|---|
| Frontend Vite (desenvolvimento) | `5173` | Local; usar `--host` somente quando necessário para testes em LAN. |
| API Gateway | `3000` | Publicado no host em `127.0.0.1:3000` e encaminhado pelo Nginx/TLS. |
| Auth Service | `3001` | Interna na rede de backend. |
| Quest Service | `3002` | Interna na rede de backend. |
| Answer Service | `3003` | Interna na rede de backend. |
| User Service | `3004` | Interna na rede de backend. |
| AI Tutor Service | `3005` | Interna; chamado pelo Answer Service. |
| Email Service | `3006` | Interna; chamado pelo Auth Service. |
| MySQL | `3306` | Privada; não publicar para a internet. |
| Grafana | `3001` no host | Observabilidade; bind `127.0.0.1` na VM. Não confundir com a porta interna do Auth Service. |
| Loki | `3100` no host | Bind `127.0.0.1`; recebe logs do Alloy e atende Grafana. |
| Alloy HTTP | `12345` no host | Bind `127.0.0.1`; interface de depuração local. |

---

## 13. API — principais rotas

Todas as rotas de aplicação abaixo são acessadas pelo API Gateway, por exemplo `https://SEU_HOST_DA_API`. Rotas protegidas exigem `Authorization: Bearer <JWT>`.

### Auth Service — prefixo `/auth`

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| `POST` | `/auth/register` | Público | Cria conta. A interface pública envia o papel `STUDENT`. |
| `POST` | `/auth/login` | Público | Valida credenciais e retorna JWT/dados do usuário. |
| `POST` | `/auth/password/forgot` | Público | Solicita envio do link de redefinição. |
| `POST` | `/auth/password/reset` | Público com token | Define uma nova senha usando token válido. |

As rotas internas de autenticação/atualização não devem ser acessadas pelo Gateway.

### User Service — prefixo `/users`

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| `GET` | `/users/me` | Autenticado | Retorna os dados do usuário logado. |
| `GET` | `/users?page&limit&role&search` | `ADMIN` | Lista usuários com paginação e filtros. |
| `GET` | `/users/stats` | `ADMIN` | Indicadores de usuários por perfil. |
| `PATCH` | `/users/:id/role` | `ADMIN` | Altera o papel de um usuário. |
| `PUT` | `/users/:id` | `ADMIN` | Atualiza nome, e-mail e/ou papel. |
| `DELETE` | `/users/:id` | `ADMIN` | Exclui usuário (com proteções administrativas). |

### Quest Service — prefixo `/quests`

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| `GET` | `/quests` | Conforme middleware da rota | Lista questões para práticas. |
| `POST` | `/quests` | `TEACHER` ou `ADMIN` | Cria questão. |
| `GET` | `/quests/mine` | `TEACHER` ou `ADMIN` | Lista questões criadas pelo usuário logado. |
| `GET` | `/quests/:id` | `TEACHER` ou `ADMIN` | Consulta questão completa, incluindo gabarito conforme permissão. |
| `PUT` | `/quests/:id` | Dono ou `ADMIN` | Edita questão. |
| `DELETE` | `/quests/:id` | Dono ou `ADMIN` | Exclui questão. |
| `GET` | `/quests/stats` | `ADMIN` | Estatísticas do acervo. |
| `POST` | `/quests/import/enem?year=` | `ADMIN` | Importa questões do ENEM para o ano informado. |

### Answer Service — prefixo `/answers`

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| `POST` | `/answers` | Autenticado | Envia uma resposta e registra a correção. |
| `GET` | `/answers/me` | Autenticado | Métricas e histórico do usuário. |
| `POST` | `/answers/:answerId/tutor` | Dono da resposta | Solicita explicação do tutor para uma resposta do próprio aluno. |
| `GET` | `/answers/teacher/stats` | `TEACHER` ou `ADMIN` | Desempenho nas questões autorais. |
| `GET` | `/answers/admin/stats` | `ADMIN` | Indicadores gerais das respostas. |

As rotas `/ai-tutor` e `/emails` são internas aos serviços e não são publicadas como endpoints públicos do Gateway.

> Para detalhes completos de contratos, validações e respostas, consulte as rotas, controllers e schemas de cada serviço. Esta tabela é um resumo de navegação, não substitui a especificação de API.

---

## 14. Recuperação de senha por e-mail

A recuperação é composta por Auth Service e Email Service.

```mermaid
sequenceDiagram
    actor Pessoa
    participant FE as Frontend
    participant Auth as Auth Service
    participant DB as MySQL / adapti_auth
    participant Email as Email Service
    participant Resend

    Pessoa->>FE: Solicita recuperação
    FE->>Auth: POST /auth/password/forgot
    Auth->>DB: Localiza usuário e cria token (hash)
    Auth->>Email: POST /emails/password-reset (chave interna)
    Email->>Resend: Envia e-mail
    Resend-->>Pessoa: Link de redefinição
    Pessoa->>FE: Abre link e informa nova senha
    FE->>Auth: POST /auth/password/reset
    Auth->>DB: Valida token, marca uso e atualiza hash da senha
    Auth-->>FE: HTTP 204
```

Características implementadas:

- O token bruto é enviado pelo link; no banco é armazenado seu hash.
- O token é de uso único e possui expiração.
- A validade padrão é de 30 minutos; `PASSWORD_RESET_TTL_MINUTES` permite configuração dentro do limite validado pelo serviço.
- Há intervalo mínimo entre solicitações recentes para o mesmo usuário.
- A resposta de solicitação é genérica para evitar revelar se o e-mail está cadastrado.
- A nova senha é armazenada com bcrypt.
- O Auth Service chama o Email Service por uma rota protegida por chave interna.

Variáveis relevantes:

| Variável | Utilização |
|---|---|
| `APP_URL` | Origem pública do frontend usada para montar `/redefinir-senha?token=...`. |
| `PASSWORD_RESET_TTL_MINUTES` | Validade do token em minutos (padrão 30). |
| `EMAIL_SERVICE_URL` | URL interna do Email Service, por exemplo `http://email-service:3006`. |
| `EMAIL_SERVICE_API_KEY` | Chave enviada pelo Auth Service no header `x-internal-api-key`. |
| `RESEND_API_KEY` | Chave de envio do provedor Resend. |
| `EMAIL_FROM` | Remetente autorizado no Resend. Em produção, use um domínio verificado. |
| `INTERNAL_API_KEY` | Chave usada pelo Email Service para proteger as rotas internas. |

O `EMAIL_SERVICE_API_KEY` do Auth Service deve corresponder à chave interna configurada no Email Service.

---

## 15. Tutor com inteligência artificial

O tutor é chamado a partir do Answer Service. O aluno não chama o AI Tutor Service diretamente.

```mermaid
flowchart LR
    Student[Aluno] --> FE[Frontend]
    FE --> GW[Gateway]
    GW --> Answer[Answer Service]
    Answer -->|Valida token e titularidade| Owner[Resposta do aluno]
    Answer -->|Chamada interna autenticada| Tutor[AI Tutor Service]
    Tutor --> Gemini[Google Gemini]
    Tutor --> Catalog[(adapti_tutor / materiais)]
    Tutor --> Cache[(Feedback/cache)]
    Tutor --> Answer
    Answer --> FE
```

O resultado pode conter:

- indicação de resposta correta/incorreta, calculada pelo backend;
- explicação da questão;
- análise da alternativa selecionada pelo aluno;
- contextualização do conteúdo;
- recomendações de estudo;
- materiais do catálogo relacionados aos assuntos identificados.

O serviço utiliza Google Gemini e possui validação estruturada da resposta, cache por conteúdo e compartilhamento de chamadas idênticas em andamento. Os materiais são recuperados do catálogo do próprio ADAPTI; não são simplesmente links livres produzidos pelo modelo.

Variáveis principais:

| Variável | Finalidade |
|---|---|
| `GEMINI_API_KEY` | Credencial da API Gemini. |
| `GEMINI_MODEL` | Modelo principal configurado. |
| `GEMINI_FALLBACK_MODEL` | Modelo opcional de contingência. |
| `GEMINI_TIMEOUT_MS` | Timeout da chamada. |
| `GEMINI_THINKING_LEVEL` | Nível opcional de raciocínio, quando aceito pelo modelo. |
| `GEMINI_MAX_CONCURRENCY` | Limite de chamadas simultâneas. |
| `INTERNAL_API_KEY` | Protege o acesso interno ao AI Tutor Service. |

O Answer Service deve usar a mesma chave interna esperada pelo AI Tutor Service. A URL interna utilizada pelo Answer Service é `AI_TUTOR_URL=http://ai-tutor-service:3005` no ambiente Compose.

---

## 16. Observabilidade AOP: Alloy, Loki e Grafana

A observabilidade foi montada separadamente do Compose principal. Ela coleta **somente os logs AOP do Auth Service**, para demonstrar o uso de Aspect-Oriented Programming no projeto. Não há coleta geral dos outros microsserviços.

### 16.1. Como funciona o aspecto

O aspecto `LogExecution` está em:

```text
backend/services/auth-service/src/aspects/logExecution.ts
```

Ele envolve métodos do `AuthService` e registra:

- início da execução;
- conclusão e duração em milissegundos;
- falha, duração e tipo do erro.

Exemplos de mensagens:

```text
[AOP] AuthService.login iniciado
[AOP] AuthService.login concluído em 112ms
[AOP] AuthService.login falhou após 130ms (Error)
```

O aspecto mantém a lógica transversal de logging separada do fluxo principal do serviço.

### 16.2. Pipeline de coleta

```mermaid
flowchart TB
    Auth[Auth Service]
    Aspect[Decorator LogExecution]
    Console[stdout / stderr do container]
    Journal[journald / conmon]
    Alloy[Grafana Alloy]
    Loki[Loki]
    Grafana[Grafana Dashboard]

    Auth --> Aspect --> Console --> Journal --> Alloy --> Loki --> Grafana
```

O Alloy executa no host, como usuário `opc`, e lê o journald. O pipeline aplica dois filtros:

1. `CONTAINER_NAME=unifor_adapti_auth-service_1`;
2. mantém apenas as linhas que contêm `[AOP]`.

O filtro de container depende do nome efetivo usado pela implantação. Se o nome do container mudar, atualize `matches` em `config.alloy` e valide novamente.

### 16.3. Componentes e portas

| Componente | Versão utilizada | Função |
|---|---:|---|
| Grafana Alloy | `1.22.0` | Lê journald, filtra e envia logs. |
| Loki | `3.7.11` | Armazena e consulta os logs. |
| Grafana OSS | `13.3.2` | Painéis e exploração dos eventos. |

Na VM, os serviços são rootless e gerenciados por `systemd --user`/Quadlet. O `Linger` do usuário `opc` permite inicialização dos serviços do usuário no boot.

Portas locais na VM:

- Grafana: `127.0.0.1:3001`;
- Loki: `127.0.0.1:3100`;
- Alloy HTTP: `127.0.0.1:12345`.

Essas portas não devem ser abertas publicamente.

### 16.4. Dashboard

O dashboard provisionado chama-se **Adapti — Observabilidade AOP** e possui sete painéis:

1. Execuções iniciadas;
2. Falhas registradas;
3. Operações concluídas;
4. Duração p95;
5. Volume de operações;
6. Evolução da duração p95;
7. Eventos AOP do Auth Service.

A retenção configurada no Loki é de sete dias (`168h`). O dashboard consulta a fonte Loki provisionada no Grafana.

### 16.5. Acessar Grafana via túnel SSH

O acesso administrativo é feito por túnel SSH, sem domínio e sem publicar a porta do Grafana na internet.

No PowerShell do Windows, use a chave privada SSH (não a `.pub`):

```powershell
ssh -i "$env:USERPROFILE\.ssh\private_key" -N -L 13001:127.0.0.1:3001 opc@IP_PUBLICO_DA_VM
```

Mantenha essa janela aberta. Em seguida, no navegador do mesmo computador, acesse:

```text
http://127.0.0.1:13001/d/adapti-auth-aop/adapti-e28094-observabilidade-aop
```

Credenciais do Grafana:

- usuário inicial: `admin`;
- senha: armazenada na VM em `~/observabilidade-adapti/grafana/secrets/admin-password`.

Não publique nem compartilhe esse arquivo. Não coloque a senha no README, em variáveis `VITE_` ou no Git.

### 16.6. Verificação dos serviços

Na VM, os serviços podem ser consultados com:

```bash
systemctl --user status adapti-loki.service --no-pager
systemctl --user status adapti-grafana.service --no-pager
systemctl --user status adapti-alloy.service --no-pager
```

Testes de saúde locais:

```bash
curl -fsS http://127.0.0.1:3100/ready
curl -fsS http://127.0.0.1:3001/api/health
curl -fsS http://127.0.0.1:12345/-/ready
```

O esperado é Loki `ready`, Grafana com `database: ok` e Alloy `Alloy is ready.`.

---

## 17. Segurança e boas práticas

- Não versione `.env`, `deploy/env/`, tokens, chaves privadas, senhas, API keys ou arquivos de secret.
- Utilize senhas fortes e segredos aleatórios distintos para JWT e comunicação interna.
- Mantenha `GEMINI_API_KEY`, `RESEND_API_KEY`, `JWT_SECRET` e chaves internas somente no backend.
- Não exponha MySQL nem portas diretas dos microsserviços na internet.
- Publique a API atrás de HTTPS e configure CORS com a origem exata do frontend.
- Mantenha rotas internas bloqueadas no Gateway.
- Utilize permissões por papel no backend; não confie apenas no roteamento do frontend.
- **Endureça o cadastro público:** faça o Auth Service definir `role=STUDENT` no servidor, sem aceitar `TEACHER`/`ADMIN` enviados pelo cliente; mantenha o bootstrap do primeiro administrador fora da rota pública.
- O token de redefinição deve permanecer confidencial e é de uso único.
- O acesso ao Grafana deve continuar restrito ao loopback/túnel SSH. Não crie uma regra pública para a porta `3001` da VM.
- Proteja a chave privada SSH do operador. O arquivo `.pub` é a chave pública; a conexão SSH utiliza a chave privada correspondente.

---

## 18. Verificações e solução de problemas

### Frontend não consegue acessar a API

- Confira `VITE_API_URL` no ambiente em que o frontend foi compilado.
- Em produção, confirme que a URL começa com `https://` e aponta para o Gateway, não para `localhost`.
- Confira o CORS no `gateway/src/server.ts` e se o domínio exato do frontend está autorizado.
- Verifique Nginx, certificado TLS e saúde do Gateway.

### Login retorna 401

- Confirme e-mail e senha.
- Verifique se o Auth Service e o MySQL estão disponíveis.
- Confira `JWT_SECRET` e a conexão `DATABASE_URL`.
- Se a role foi alterada pelo administrador, encerre a sessão e entre novamente para receber um JWT atualizado.

### E-mail de recuperação não chega

- Confira `RESEND_API_KEY` e a permissão de envio da chave.
- Em produção, use remetente de domínio verificado em `EMAIL_FROM`.
- Confirme `APP_URL`, `EMAIL_SERVICE_URL`, `EMAIL_SERVICE_API_KEY` e a chave correspondente no Email Service.
- Consulte logs de Auth Service e Email Service, sem copiar tokens ou links de redefinição para chamados públicos.

### Tutor retorna erro/503

- Confira `GEMINI_API_KEY`, `GEMINI_MODEL` e a disponibilidade/cota do modelo.
- Verifique `GEMINI_FALLBACK_MODEL`, se configurado.
- Confira a conexão do Answer Service com AI Tutor Service pela rede privada e a chave interna.
- Verifique se o banco `adapti_tutor` existe e se as migrações foram aplicadas.

### Grafana não abre

- Confirme que `adapti-grafana.service` está ativo na VM.
- Verifique se o túnel SSH está aberto e se a porta local `13001` não está ocupada.
- Confira se o túnel usa a chave privada correta e o usuário `opc`.
- Use `http://127.0.0.1:13001` no computador onde o túnel está aberto.

### Loki responde 503 durante a inicialização

O Ingester pode responder temporariamente com `503` enquanto aguarda ficar pronto. Aguarde alguns segundos e teste novamente:

```bash
curl -i http://127.0.0.1:3100/ready
```

### Dashboard sem dados

- Confirme o intervalo de tempo do dashboard.
- Gere novas operações no Auth Service (cadastro/login) para criar eventos AOP recentes.
- Confirme que o Alloy está ativo e que o nome no filtro `CONTAINER_NAME` corresponde ao container real.
- Confira os rótulos `service="auth-service"` e `scope="aop"` no Loki.

---

## 19. Estado atual e pontos de atenção para novas instalações

Este README consolida a implementação registrada até **30 de novembro de 2026**. A implantação atualmente utilizada inclui frontend na Vercel, backend em uma VM Oracle Cloud com Podman, API publicada por Nginx/TLS e stack de observabilidade separada.

Pontos a considerar ao reproduzir a instalação em outro ambiente:

1. **Script de desenvolvimento:** `iniciar.ps1` inicia os sete processos listados no script, mas não inicia MySQL nem Email Service. Esses dois componentes precisam ser iniciados/configurados separadamente.
2. **Banco do tutor:** o `compose.yml` utiliza `adapti_tutor`, mas a versão publicada de `deploy/mysql/init.sh` cria `adapti_auth`, `adapti_user` e `adapti_quest`. Garanta a criação e os privilégios do banco `adapti_tutor` em uma instalação nova.
3. **CORS:** o Gateway contém uma origem configurada para o frontend Vercel atual. Atualize a allowlist ao trocar o domínio do frontend.
4. **Frontend:** o endereço Vercel é a publicação atual. Para outra instalação, publique o diretório `frontend-react` e defina `VITE_API_URL` para a API correspondente.
5. **Observabilidade:** os arquivos do Alloy/Loki/Grafana usados na VM ficam na configuração privada do host e não fazem parte do Compose da aplicação. Reproduza o setup a partir das configurações documentadas nesta seção e mantenha o filtro de logs restrito ao Auth Service.
6. **PWA/aplicativo nativo:** o uso em celulares é pelo navegador responsivo. Distribuição APK/IPA e funcionamento offline não fazem parte do escopo atualmente documentado.
7. **Cadastro público:** revise a validação de `role` no backend antes de disponibilizar o cadastro irrestrito na internet; a interface React envia `STUDENT`, mas a API atual ainda recebe o papel no corpo da requisição.

---

## 20. Documentação complementar

- [Frontend React e interface](./FRONTEND_REACT.md)
- [Telas de administrador e professor](./ADMIN_E_PROFESSOR.md)
- [Compose da implantação](./compose.yml)
- [Script de inicialização para Windows](./iniciar.ps1)
- [Inicialização dos bancos MySQL](./deploy/mysql/init.sh)

Para compreender ou alterar um contrato específico, consulte os `routes`, `controllers`, `services`, `middlewares`, schemas Prisma e testes de cada microsserviço.

---

<p align="center">
  <strong>ADAPTI — aprender, praticar e acompanhar a evolução.</strong>
</p>
