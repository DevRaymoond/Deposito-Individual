const express = require('express');
const auth = require('../services/auth');

const router = express.Router();

router.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/');
  res.render('login', { error: null });
});

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (auth.verifyCredentials(username, password)) {
    req.session.user = { username };
    return res.redirect('/');
  }
  res.status(401).render('login', { error: 'Usuario ou senha invalidos' });
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

module.exports = router;
