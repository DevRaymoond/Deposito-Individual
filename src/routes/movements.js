const express = require('express');
const db = require('../db');
const stock = require('../services/stock');

const router = express.Router();

const listStmt = db.prepare(`
  SELECT m.*, p.sku, p.name AS product_name, p.unit
  FROM movements m JOIN products p ON p.id = m.product_id
  ORDER BY m.id DESC LIMIT 200
`);
const productsStmt = db.prepare('SELECT id, sku, name, unit, current_stock, avg_cost, sale_price FROM products WHERE active = 1 ORDER BY name');

router.get('/', (req, res) => {
  res.render('movements', { movements: listStmt.all(), products: productsStmt.all(), error: null });
});

router.post('/', (req, res) => {
  try {
    stock.createMovement({
      product_id: Number(req.body.product_id),
      type: req.body.type,
      quantity: Number(req.body.quantity),
      unit_cost: Number(req.body.unit_cost) || 0,
      unit_price: Number(req.body.unit_price) || 0,
      reason: req.body.reason,
      reference_doc: req.body.reference_doc,
      destination: req.body.destination
    });
    res.redirect('/movimentacoes');
  } catch (err) {
    res.status(400).render('movements', { movements: listStmt.all(), products: productsStmt.all(), error: err.message });
  }
});

module.exports = router;
