const express = require('express');
const db = require('../db');

const router = express.Router();

const listStmt = db.prepare('SELECT * FROM products ORDER BY name');
const getStmt = db.prepare('SELECT * FROM products WHERE id = ?');
const insertStmt = db.prepare(`
  INSERT INTO products (sku, name, unit, min_stock, current_stock, avg_cost, sale_price)
  VALUES (@sku, @name, @unit, @min_stock, @current_stock, @avg_cost, @sale_price)
`);
const updateStmt = db.prepare(`
  UPDATE products SET sku=@sku, name=@name, unit=@unit, min_stock=@min_stock,
    sale_price=@sale_price, active=@active, updated_at=datetime('now')
  WHERE id=@id
`);

router.get('/', (req, res) => {
  const products = listStmt.all();
  res.render('products', { products, error: null, formData: null });
});

router.get('/novo', (req, res) => {
  res.render('product_form', { product: null, error: null });
});

router.post('/novo', (req, res) => {
  const { sku, name, unit, min_stock, current_stock, avg_cost, sale_price } = req.body;
  try {
    if (!sku || !name) throw new Error('SKU e nome sao obrigatorios');
    insertStmt.run({
      sku: sku.trim(),
      name: name.trim(),
      unit: (unit || 'UN').trim(),
      min_stock: Number(min_stock) || 0,
      current_stock: Number(current_stock) || 0,
      avg_cost: Number(avg_cost) || 0,
      sale_price: Number(sale_price) || 0
    });
    res.redirect('/produtos');
  } catch (err) {
    res.status(400).render('product_form', { product: req.body, error: err.message });
  }
});

router.get('/:id/editar', (req, res) => {
  const product = getStmt.get(req.params.id);
  if (!product) return res.status(404).send('Produto nao encontrado');
  res.render('product_form', { product, error: null });
});

router.post('/:id/editar', (req, res) => {
  const { sku, name, unit, min_stock, sale_price, active } = req.body;
  try {
    if (!sku || !name) throw new Error('SKU e nome sao obrigatorios');
    updateStmt.run({
      id: req.params.id,
      sku: sku.trim(),
      name: name.trim(),
      unit: (unit || 'UN').trim(),
      min_stock: Number(min_stock) || 0,
      sale_price: Number(sale_price) || 0,
      active: active ? 1 : 0
    });
    res.redirect('/produtos');
  } catch (err) {
    res.status(400).render('product_form', { product: { ...req.body, id: req.params.id }, error: err.message });
  }
});

module.exports = router;
