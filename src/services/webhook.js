const crypto = require('crypto');
const db = require('../db');
const settings = require('./settings');

const MAX_ATTEMPTS = 5;
const BACKOFF_MS = [5000, 15000, 45000, 120000, 300000]; // 5s, 15s, 45s, 2min, 5min

const insertDelivery = db.prepare(`
  INSERT INTO webhook_deliveries (event, movement_id, payload, status)
  VALUES (@event, @movement_id, @payload, 'pending')
`);

const updateDelivery = db.prepare(`
  UPDATE webhook_deliveries
  SET status = @status, http_status = @http_status, response_body = @response_body,
      attempt_count = @attempt_count, last_attempt_at = datetime('now')
  WHERE id = @id
`);

function sign(secret, rawBody) {
  return 'sha256=' + crypto.createHmac('sha256', secret || '').update(rawBody).digest('hex');
}

function buildPayload(event, data) {
  const s = settings.getAll();
  return {
    event,
    armazem: { id: s.armazem_id, nome: s.armazem_nome },
    timestamp: new Date().toISOString(),
    data
  };
}

async function attemptDelivery(deliveryRow) {
  const s = settings.getAll();
  const url = s.webhook_url;
  const enabled = s.webhook_enabled === '1';
  const attempt = deliveryRow.attempt_count + 1;

  if (!enabled || !url) {
    updateDelivery.run({
      id: deliveryRow.id,
      status: 'failed',
      http_status: null,
      response_body: 'Webhook desativado ou URL nao configurada',
      attempt_count: attempt
    });
    return;
  }

  const rawBody = deliveryRow.payload;
  const signature = sign(s.webhook_secret, rawBody);
  const payloadObj = JSON.parse(rawBody);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Armazem-Event': payloadObj.event,
        'X-Armazem-Delivery': String(deliveryRow.id),
        'X-Armazem-Signature': signature
      },
      body: rawBody,
      signal: AbortSignal.timeout(10000)
    });

    const text = await res.text().catch(() => '');
    const ok = res.status >= 200 && res.status < 300;

    updateDelivery.run({
      id: deliveryRow.id,
      status: ok ? 'success' : (attempt >= MAX_ATTEMPTS ? 'failed' : 'pending'),
      http_status: res.status,
      response_body: text.slice(0, 2000),
      attempt_count: attempt
    });

    if (!ok && attempt < MAX_ATTEMPTS) {
      scheduleRetry(deliveryRow.id, attempt);
    }
  } catch (err) {
    updateDelivery.run({
      id: deliveryRow.id,
      status: attempt >= MAX_ATTEMPTS ? 'failed' : 'pending',
      http_status: null,
      response_body: String(err.message || err).slice(0, 2000),
      attempt_count: attempt
    });
    if (attempt < MAX_ATTEMPTS) {
      scheduleRetry(deliveryRow.id, attempt);
    }
  }
}

function scheduleRetry(deliveryId, attempt) {
  const delay = BACKOFF_MS[Math.min(attempt - 1, BACKOFF_MS.length - 1)];
  setTimeout(() => {
    const row = db.prepare('SELECT * FROM webhook_deliveries WHERE id = ?').get(deliveryId);
    if (row && row.status === 'pending') attemptDelivery(row);
  }, delay);
}

function dispatchEvent(event, data, movementId = null) {
  const payload = buildPayload(event, data);
  const rawBody = JSON.stringify(payload);
  const info = insertDelivery.run({ event, movement_id: movementId, payload: rawBody });
  const row = db.prepare('SELECT * FROM webhook_deliveries WHERE id = ?').get(info.lastInsertRowid);
  attemptDelivery(row); // fire and forget, does not block the request
  return row.id;
}

function resend(deliveryId) {
  const row = db.prepare('SELECT * FROM webhook_deliveries WHERE id = ?').get(deliveryId);
  if (!row) throw new Error('Entrega nao encontrada');
  updateDelivery.run({
    id: row.id,
    status: 'pending',
    http_status: row.http_status,
    response_body: row.response_body,
    attempt_count: 0
  });
  const fresh = db.prepare('SELECT * FROM webhook_deliveries WHERE id = ?').get(deliveryId);
  attemptDelivery(fresh);
}

function listDeliveries(limit = 50) {
  return db.prepare('SELECT * FROM webhook_deliveries ORDER BY id DESC LIMIT ?').all(limit);
}

module.exports = { dispatchEvent, resend, listDeliveries, sign };
