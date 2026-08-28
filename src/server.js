require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');

require('./db'); // garante que o banco e as tabelas existem antes de subir o servidor
const requireAuth = require('./middleware/requireAuth');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('trust proxy', 1);

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
  secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, maxAge: 1000 * 60 * 60 * 12 } // 12h
}));

app.use((req, res, next) => {
  res.locals.currentPath = req.path;
  res.locals.currentUser = req.session.user || null;
  next();
});

app.use('/api', require('./routes/api')); // autenticacao propria via API key, fora do login de sessao
app.use('/', require('./routes/authRoutes'));

app.use(requireAuth);
app.use('/', require('./routes/dashboard'));
app.use('/produtos', require('./routes/products'));
app.use('/movimentacoes', require('./routes/movements'));
app.use('/configuracoes', require('./routes/settingsRoutes'));

app.use((req, res) => {
  res.status(404).send('Pagina nao encontrada');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`ARMAZEM rodando em http://localhost:${PORT}`);
});
