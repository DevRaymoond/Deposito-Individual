const bcrypt = require('bcryptjs');
const settingsService = require('./settings');

function verifyCredentials(username, password) {
  const s = settingsService.getAll();
  if (!username || !password) return false;
  if (username !== s.admin_username) return false;
  return bcrypt.compareSync(password, s.admin_password_hash || '');
}

function changeCredentials({ username, currentPassword, newPassword }) {
  const s = settingsService.getAll();
  if (!bcrypt.compareSync(currentPassword, s.admin_password_hash || '')) {
    throw new Error('Senha atual incorreta');
  }
  const updates = { admin_username: username || s.admin_username };
  if (newPassword) {
    if (newPassword.length < 6) throw new Error('A nova senha precisa ter pelo menos 6 caracteres');
    updates.admin_password_hash = bcrypt.hashSync(newPassword, 10);
  }
  settingsService.setMany(updates);
}

module.exports = { verifyCredentials, changeCredentials };
