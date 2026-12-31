// Cartas para os testes: as de verdade (cartas/todas.json), se já existirem e bastarem; senão as falsas (cartas/exemplo.json).
const fs = require('fs');
const path = require('path');
const D = path.join(__dirname, '..', 'cartas');
exports.carregaCartas = () => {
  const le = f => { try { return JSON.parse(fs.readFileSync(path.join(D, f), 'utf8')); } catch { return []; } };
  const boas = le('todas.json');
  if (boas.length >= 40 && !process.env.CARTAS_FALSAS) return boas;
  return le('exemplo.json');
};
