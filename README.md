# ARMAZEM

Sistema de controle de estoque do armazem: cadastro de produtos, movimentacoes
(entrada, saida, ajuste, transferencia), saldo e valor em estoque (custo medio
ponderado), com **webhook automatico para o Estoque PRO** a cada movimentacao.

## Como rodar

```bash
npm install
copy .env.example .env
npm start
```

Acesse http://localhost:3000 — login inicial definido em `ADMIN_USER` /
`ADMIN_PASSWORD` no `.env` (padrao `admin` / `admin123`). Troque a senha em
**Configuracoes &rarr; Acesso ao painel** assim que entrar.

## Telas

Layout com sidebar fixa e tela de login (usuario unico, sessao via cookie).

- **Dashboard** — totais, estoque baixo, ultimas movimentacoes, status dos webhooks.
- **Produtos** — cadastro/edicao (SKU, unidade, estoque minimo, preco de venda).
- **Movimentacoes** — registrar ENTRADA / SAIDA / AJUSTE / TRANSFERENCIA; historico completo.
- **Webhook / Estoque PRO** — configurar URL de destino, chave secreta, gerar API key, log de entregas com reenvio manual, troca de usuario/senha.

## Integracao com o Estoque PRO

### 1. Push (webhook) — ARMAZEM envia automaticamente

A cada movimentacao registrada, o ARMAZEM faz um `POST` (JSON) para a URL
configurada em **Configuracoes**, assinado com HMAC-SHA256.

Headers enviados:

| Header | Descricao |
|---|---|
| `X-Armazem-Event` | nome do evento (`stock.movement.created`, `ping`) |
| `X-Armazem-Delivery` | id da entrega (para dedupe/log) |
| `X-Armazem-Signature` | `sha256=<hmac>` calculado sobre o corpo bruto com a chave secreta compartilhada |

O Estoque PRO deve validar a assinatura recalculando o HMAC-SHA256 do corpo
recebido com a mesma chave secreta e comparando (comparacao em tempo
constante) antes de confiar no payload.

Exemplo de payload (`stock.movement.created`):

```json
{
  "event": "stock.movement.created",
  "armazem": { "id": "ARMAZEM-01", "nome": "Armazem Central" },
  "timestamp": "2026-08-27T14:33:34.682Z",
  "data": {
    "movement_id": 1,
    "product": { "id": 1, "sku": "CAF-001", "name": "Cafe em grao 1kg", "unit": "UN" },
    "type": "ENTRADA",
    "quantity": 50,
    "unit_cost": 25,
    "unit_price": 45.9,
    "total_value": 1250,
    "balance_after": 50,
    "avg_cost_after": 25,
    "reason": "Compra inicial",
    "reference_doc": "NF-1001",
    "destination": null,
    "created_at": "2026-08-27 14:33:34"
  }
}
```

Tipos de movimentacao (`data.type`): `ENTRADA`, `SAIDA`, `AJUSTE`, `TRANSFERENCIA`.
Em `TRANSFERENCIA`, `data.destination` traz o nome da unidade de destino (ex.: `LOJA A`).

Entregas com falha (timeout, HTTP != 2xx) sao reenviadas automaticamente ate
5 tentativas com backoff (5s, 15s, 45s, 2min, 5min), e podem ser reenviadas
manualmente na tela de Configuracoes.

### 2. Pull (API REST) — Estoque PRO consulta sob demanda

Fallback caso o webhook fique indisponivel. Autenticacao via header `X-Api-Key`
(gerada na tela de Configuracoes).

- `GET /api/stock/snapshot` — saldo, custo medio e valor atual de todos os produtos.
- `GET /api/movements?since=2026-08-01T00:00:00Z` — movimentacoes incrementais (ISO date).

## Regras de negocio (MVP)

- **Custo medio ponderado**: toda ENTRADA (e AJUSTE positivo) recalcula o
  custo medio do produto: `(saldo_atual * custo_medio + qtd * custo_unit) / novo_saldo`.
- **SAIDA / TRANSFERENCIA**: baixam do saldo pelo custo medio vigente (nao alteram o
  custo medio) e bloqueiam se a quantidade exceder o saldo disponivel.
- **AJUSTE**: aceita quantidade positiva (sobra, recalcula custo medio) ou
  negativa (quebra/perda, usa o custo medio vigente); bloqueia se deixar o saldo negativo.

## Stack

Node.js + Express + SQLite (`better-sqlite3`) + EJS, sem build step. Escolhida
para ser leve e rodar localmente sem infra extra — adequada para o MVP.

## O que falta para producao

- Login e de usuario unico (sem cadastro de pessoas nem rastreio de quem fez
  cada movimentacao) — troque para multiplos usuarios se isso passar a importar.
- Defina `SESSION_SECRET` fixo no `.env` em producao, senao todo mundo e
  deslogado a cada reinicio do servidor.
- Fila persistente para retry de webhook (hoje e em memoria; se o processo
  reiniciar durante um retry pendente, o reenvio precisa ser feito manualmente
  na tela de Configuracoes).
- Suporte a multiplas localizacoes/lotes dentro do proprio armazem.
