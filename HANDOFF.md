# Handoff — ARMAZEM

Nota de contexto para continuar este projeto em outra sessao/chat.

## Contexto geral

Existem 3 pastas irmas em `CHEFE DO CHEFE/`: `ARMAZEM` (este projeto),
`Estoque PRO` e `LOJA A`. As outras duas ainda estao **vazias** — o pedido
original foi construir primeiro o sistema do ARMAZEM, que vai **enviar dados
via webhook** (estoque, valores, movimentacoes) para o Estoque PRO quando ele
for construido. `LOJA A` provavelmente sera outro satelite no mesmo padrao
mais adiante (nao foi construido ainda).

## Status: MVP funcional e testado

Tudo abaixo foi implementado, rodado localmente e testado via curl (fluxo
completo, incluindo casos de erro). Banco de dados foi resetado ao final de
cada rodada de teste — o repo sobe limpo, sem dados de exemplo.

### O que tem

- **Produtos**: CRUD (SKU, unidade, estoque minimo, preco de venda).
- **Movimentacoes**: ENTRADA, SAIDA, AJUSTE (+/-), TRANSFERENCIA. Custo medio
  ponderado recalculado automaticamente; bloqueia saldo negativo.
- **Dashboard**: totais, valor em estoque, alertas de estoque baixo, status
  dos webhooks.
- **Webhook -> Estoque PRO**: a cada movimentacao, `POST` JSON assinado
  (HMAC-SHA256, header `X-Armazem-Signature`) para a URL configurada.
  Retry automatico (5 tentativas, backoff progressivo) + reenvio manual.
  Log completo de entregas na tela de Configuracoes.
- **API REST de leitura** (`/api/stock/snapshot`, `/api/movements?since=`):
  fallback caso o webhook falhe, autenticada por header `X-Api-Key`.
- **Login**: usuario unico (admin), sessao via cookie, senha em hash
  (bcrypt). Protege todas as telas exceto `/login` (API usa sua propria
  auth por API key, nao passa pelo login de sessao).
- **Sidebar**: layout com navegacao lateral, item ativo destacado, usuario
  logado + logout no rodape.

O contrato completo do payload do webhook (headers, exemplo de JSON, tipos
de movimentacao) esta documentado no [README.md](README.md) — **use esse
contrato como referencia ao construir o lado receptor no Estoque PRO**.

### Stack

Node.js + Express + SQLite (`better-sqlite3`) + EJS (sem build step,
sem framework de frontend). Escolhida por ser leve e rodar local sem infra
extra. Sessao via `express-session` (cookie), senha via `bcryptjs`.

### Estrutura

```
src/
  server.js              # monta middlewares, sessao, rotas, auth guard
  db.js                   # schema SQLite + seed de settings/admin inicial
  middleware/requireAuth.js
  services/
    auth.js               # verifica/troca credenciais do admin
    settings.js            # get/set na tabela settings (key/value)
    stock.js               # regra de negocio das movimentacoes (custo medio etc)
    webhook.js              # assina, envia, loga e reenvia webhooks
  routes/
    authRoutes.js, dashboard.js, products.js, movements.js,
    settingsRoutes.js, api.js
  views/                  # EJS (partials/header.ejs = sidebar, footer.ejs)
  public/css/style.css, public/js/movements.js
```

## Decisoes tomadas (perguntadas ao usuario)

- **Login**: usuario unico admin, sem cadastro de multiplas pessoas (opcao
  escolhida explicitamente em vez de multi-usuario com rastreamento de quem
  fez cada movimentacao). Se isso mudar, `services/auth.js` e a tabela
  `settings` (`admin_username`, `admin_password_hash`) precisam virar uma
  tabela `users` de verdade.

## Pendente / proximos passos possiveis

- Construir o lado receptor no projeto `Estoque PRO` (webhook endpoint que
  valida a assinatura HMAC e persiste os dados — contrato no README).
- Replicar o padrao (ou consumir a API do ARMAZEM) para o projeto `LOJA A`.
- Definir `SESSION_SECRET` fixo em producao (hoje gera aleatorio a cada boot
  se nao setado, o que desloga todo mundo a cada restart).
- Fila persistente para retry de webhook (hoje em memoria — some se o
  processo reiniciar com um retry pendente).
- Multiplos usuarios com rastreio de quem fez cada movimentacao, se passar
  a ser necessario.
- Suporte a multiplas localizacoes/lotes dentro do proprio armazem.

## Como rodar

```bash
npm install
copy .env.example .env
npm start
```

Login inicial: `admin` / `admin123` (definidos em `ADMIN_USER`/`ADMIN_PASSWORD`
no `.env`) — troque em Configuracoes assim que entrar.
