const db = require('../db');
const webhook = require('./webhook');

const getProduct = db.prepare('SELECT * FROM products WHERE id = ?');
const updateProductStock = db.prepare(`
  UPDATE products SET current_stock = ?, avg_cost = ?, updated_at = datetime('now') WHERE id = ?
`);
const insertMovement = db.prepare(`
  INSERT INTO movements
    (product_id, type, quantity, unit_cost, unit_price, total_value, balance_after, avg_cost_after, reason, reference_doc, destination)
  VALUES
    (@product_id, @type, @quantity, @unit_cost, @unit_price, @total_value, @balance_after, @avg_cost_after, @reason, @reference_doc, @destination)
`);

class StockError extends Error {}

function createMovement(input) {
  const product = getProduct.get(input.product_id);
  if (!product) throw new StockError('Produto nao encontrado');
  if (!product.active) throw new StockError('Produto inativo');

  const type = input.type;
  let quantity = Number(input.quantity);
  if (!Number.isFinite(quantity) || quantity === 0) throw new StockError('Quantidade invalida');

  let unitCost = Number(input.unit_cost) || 0;
  let unitPrice = Number(input.unit_price) || product.sale_price || 0;
  let newStock = product.current_stock;
  let newAvgCost = product.avg_cost;
  let totalValue = 0;
  let signedQuantity = quantity;

  if (type === 'ENTRADA') {
    quantity = Math.abs(quantity);
    signedQuantity = quantity;
    if (unitCost <= 0) throw new StockError('Custo unitario obrigatorio na entrada');
    const totalOldValue = product.current_stock * product.avg_cost;
    const totalNewValue = quantity * unitCost;
    newStock = product.current_stock + quantity;
    newAvgCost = newStock > 0 ? (totalOldValue + totalNewValue) / newStock : 0;
    totalValue = totalNewValue;
  } else if (type === 'SAIDA' || type === 'TRANSFERENCIA') {
    quantity = Math.abs(quantity);
    signedQuantity = -quantity;
    if (quantity > product.current_stock) throw new StockError('Estoque insuficiente para essa saida');
    unitCost = product.avg_cost;
    newStock = product.current_stock - quantity;
    newAvgCost = product.avg_cost; // avg cost unaffected by outbound movements
    totalValue = quantity * unitPrice;
  } else if (type === 'AJUSTE') {
    // quantity can be positive (found stock) or negative (loss/breakage), signed as provided
    signedQuantity = quantity;
    newStock = product.current_stock + quantity;
    if (newStock < 0) throw new StockError('Ajuste deixaria o estoque negativo');
    if (quantity > 0) {
      unitCost = unitCost > 0 ? unitCost : product.avg_cost;
      const totalOldValue = product.current_stock * product.avg_cost;
      const totalNewValue = quantity * unitCost;
      newAvgCost = newStock > 0 ? (totalOldValue + totalNewValue) / newStock : 0;
      totalValue = totalNewValue;
    } else {
      unitCost = product.avg_cost;
      newAvgCost = product.avg_cost;
      totalValue = Math.abs(quantity) * product.avg_cost;
    }
  } else {
    throw new StockError('Tipo de movimentacao invalido');
  }

  const tx = db.transaction(() => {
    updateProductStock.run(round2(newStock), round4(newAvgCost), product.id);
    const info = insertMovement.run({
      product_id: product.id,
      type,
      quantity: signedQuantity,
      unit_cost: round4(unitCost),
      unit_price: round4(unitPrice),
      total_value: round2(totalValue),
      balance_after: round2(newStock),
      avg_cost_after: round4(newAvgCost),
      reason: input.reason || null,
      reference_doc: input.reference_doc || null,
      destination: input.destination || null
    });
    return info.lastInsertRowid;
  });

  const movementId = tx();
  const movement = db.prepare('SELECT * FROM movements WHERE id = ?').get(movementId);

  webhook.dispatchEvent('stock.movement.created', {
    movement_id: movement.id,
    product: { id: product.id, sku: product.sku, name: product.name, unit: product.unit },
    type: movement.type,
    quantity: movement.quantity,
    unit_cost: movement.unit_cost,
    unit_price: movement.unit_price,
    total_value: movement.total_value,
    balance_after: movement.balance_after,
    avg_cost_after: movement.avg_cost_after,
    reason: movement.reason,
    reference_doc: movement.reference_doc,
    destination: movement.destination,
    created_at: movement.created_at
  }, movement.id);

  return movement;
}

function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
function round4(n) { return Math.round((n + Number.EPSILON) * 10000) / 10000; }

module.exports = { createMovement, StockError };
