const express = require('express');
const db = require('../db');
const settingsService = require('../services/settings');

const router = express.Router();

// Autenticacao simples por API key para o Estoque PRO (ou outros sistemas) puxarem dados.
router.use((req, res, next) => {
  const configuredKey = settingsService.get('api_key');
  const providedKey = req.header('X-Api-Key');
  if (!configuredKey || providedKey !== configuredKey) {
    return res.status(401).json({ error: 'API key ausente ou invalida' });
  }
  next();
});

// Snapshot completo do estoque atual (saldo e valor por produto) - usado para sincronizacao/pull.
router.get('/stock/snapshot', (req, res) => {
  const s = settingsService.getAll();
  const products = db.prepare(`
    SELECT id, sku, name, unit, current_stock, avg_cost, sale_price,
           ROUND(current_stock * avg_cost, 2) AS stock_value, min_stock, active
    FROM products
    ORDER BY name
  `).all();

  const totals = products.reduce((acc, p) => {
    acc.total_units += p.current_stock;
    acc.total_value += p.stock_value;
    return acc;
  }, { total_units: 0, total_value: 0 });

  res.json({
    armazem: { id: s.armazem_id, nome: s.armazem_nome },
    generated_at: new Date().toISOString(),
    totals: { total_units: round2(totals.total_units), total_value: round2(totals.total_value) },
    products
  });
});

// Lista de movimentacoes, com filtro opcional "since" (ISO date) para sync incremental.
router.get('/movements', (req, res) => {
  const since = req.query.since;
  const rows = since
    ? db.prepare(`
        SELECT m.*, p.sku, p.name AS product_name, p.unit
        FROM movements m JOIN products p ON p.id = m.product_id
        WHERE m.created_at > ? ORDER BY m.id ASC LIMIT 500
      `).all(since)
    : db.prepare(`
        SELECT m.*, p.sku, p.name AS product_name, p.unit
        FROM movements m JOIN products p ON p.id = m.product_id
        ORDER BY m.id DESC LIMIT 500
      `).all();
  res.json({ movements: rows });
});

function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }

module.exports = router;
