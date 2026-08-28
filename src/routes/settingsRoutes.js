const express = require('express');
const crypto = require('crypto');
const settingsService = require('../services/settings');
const webhook = require('../services/webhook');
const auth = require('../services/auth');

const router = express.Router();

router.get('/', (req, res) => {
  res.render('settings', {
    settings: settingsService.getAll(),
    deliveries: webhook.listDeliveries(30),
    saved: req.query.saved === '1',
    error: null
  });
});

router.post('/', (req, res) => {
  const { armazem_id, armazem_nome, webhook_url, webhook_secret, webhook_enabled, api_key } = req.body;
  settingsService.setMany({
    armazem_id,
    armazem_nome,
    webhook_url,
    webhook_secret,
    webhook_enabled: webhook_enabled ? '1' : '0',
    api_key
  });
  res.redirect('/configuracoes?saved=1');
});

router.post('/gerar-api-key', (req, res) => {
  settingsService.setMany({ api_key: crypto.randomBytes(24).toString('hex') });
  res.redirect('/configuracoes?saved=1');
});

router.post('/gerar-secret', (req, res) => {
  settingsService.setMany({ webhook_secret: crypto.randomBytes(32).toString('hex') });
  res.redirect('/configuracoes?saved=1');
});

router.post('/testar-webhook', (req, res) => {
  webhook.dispatchEvent('ping', { message: 'Teste de conexao vindo do ARMAZEM', sent_at: new Date().toISOString() });
  res.redirect('/configuracoes?saved=1');
});

router.post('/senha', (req, res) => {
  const { username, current_password, new_password } = req.body;
  try {
    auth.changeCredentials({ username, currentPassword: current_password, newPassword: new_password });
    req.session.user = { username: username || req.session.user.username };
    res.redirect('/configuracoes?saved=1');
  } catch (err) {
    res.status(400).render('settings', {
      settings: settingsService.getAll(),
      deliveries: webhook.listDeliveries(30),
      saved: false,
      error: err.message
    });
  }
});

router.post('/reenviar/:id', (req, res) => {
  try {
    webhook.resend(req.params.id);
  } catch (err) {
    // ignore, delivery list will just show current state
  }
  res.redirect('/configuracoes');
});

module.exports = router;
