const express = require('express');
const db = require('../db');

const router = express.Router();

router.get('/', (req, res) => {
  const totals = db.prepare(`
    SELECT COUNT(*) AS total_products,
           COALESCE(SUM(current_stock * avg_cost), 0) AS total_value,
           COALESCE(SUM(current_stock), 0) AS total_units
    FROM products WHERE active = 1
  `).get();

  const lowStock = db.prepare(`
    SELECT * FROM products WHERE active = 1 AND current_stock <= min_stock ORDER BY name LIMIT 20
  `).all();

  const recentMovements = db.prepare(`
    SELECT m.*, p.sku, p.name AS product_name, p.unit
    FROM movements m JOIN products p ON p.id = m.product_id
    ORDER BY m.id DESC LIMIT 10
  `).all();

  const webhookStats = db.prepare(`
    SELECT status, COUNT(*) AS n FROM webhook_deliveries GROUP BY status
  `).all();

  res.render('dashboard', { totals, lowStock, recentMovements, webhookStats });
});

module.exports = router;
