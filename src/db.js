const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, 'armazem.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'UN',
  min_stock REAL NOT NULL DEFAULT 0,
  current_stock REAL NOT NULL DEFAULT 0,
  avg_cost REAL NOT NULL DEFAULT 0,
  sale_price REAL NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id),
  type TEXT NOT NULL CHECK (type IN ('ENTRADA','SAIDA','AJUSTE','TRANSFERENCIA')),
  quantity REAL NOT NULL,
  unit_cost REAL NOT NULL DEFAULT 0,
  unit_price REAL NOT NULL DEFAULT 0,
  total_value REAL NOT NULL DEFAULT 0,
  balance_after REAL NOT NULL DEFAULT 0,
  avg_cost_after REAL NOT NULL DEFAULT 0,
  reason TEXT,
  reference_doc TEXT,
  destination TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event TEXT NOT NULL,
  movement_id INTEGER REFERENCES movements(id),
  payload TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','success','failed')),
  http_status INTEGER,
  response_body TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_attempt_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
`);

const defaultSettings = {
  armazem_id: process.env.ARMAZEM_ID || 'ARMAZEM-01',
  armazem_nome: process.env.ARMAZEM_NOME || 'Armazem Central',
  webhook_url: process.env.ESTOQUE_PRO_WEBHOOK_URL || '',
  webhook_secret: process.env.WEBHOOK_SECRET || '',
  webhook_enabled: process.env.ESTOQUE_PRO_WEBHOOK_URL ? '1' : '0',
  api_key: process.env.API_KEY || '',
  admin_username: process.env.ADMIN_USER || 'admin',
  admin_password_hash: bcrypt.hashSync(process.env.ADMIN_PASSWORD || 'admin123', 10)
};

const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
const seedSettings = db.transaction((settings) => {
  for (const [key, value] of Object.entries(settings)) {
    insertSetting.run(key, value);
  }
});
seedSettings(defaultSettings);

module.exports = db;
