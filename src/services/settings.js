const db = require('../db');

function getAll() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const settings = {};
  for (const row of rows) settings[row.key] = row.value;
  return settings;
}

function get(key, fallback = '') {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

const upsert = db.prepare(
  'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
);

function setMany(entries) {
  const tx = db.transaction((entries) => {
    for (const [key, value] of Object.entries(entries)) {
      upsert.run(key, String(value ?? ''));
    }
  });
  tx(entries);
}

module.exports = { getAll, get, setMany };
