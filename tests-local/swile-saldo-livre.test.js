// swile-saldo-livre.test.js — 16/12/2026: a carteira nova "Saldo Livre" do Swile. O posto virou "mobilidade" (a palavra
// "posto" casava antes da carteira) e as outras compras ficaram sem carteira (não foram para a caderneta).
var test = require('node:test');
var assert = require('node:assert');
var { makeSandbox } = require('./gas-shims');
var { loadGasFile } = require('./load');

function parse(t, x) {
  var s = makeSandbox({});
  loadGasFile('Code.js', s);
  return s._finParse(t, x);
}

test('posto pago no Saldo Livre é da carteira livre, não da mobilidade', function () {
  var p = parse('Compra aprovada', 'Compra aprovada de R$ 150,00 na carteira Saldo Livre, no estabelecimento AUTO POSTO EXEMPLO.');
  assert.strictEqual(p.carteira, 'livre');
  assert.strictEqual(p.valor, 150);
  assert.strictEqual(p.estabelecimento, 'AUTO POSTO EXEMPLO');
  assert.strictEqual(p.completo, true);
});

test('compras comuns no Saldo Livre ficam completas', function () {
  assert.strictEqual(parse('Compra aprovada', 'Compra aprovada de R$ 3,50 na carteira Saldo Livre, no estabelecimento CASA DE SUCOS.').carteira, 'livre');
  var p = parse('Compra aprovada', 'Compra aprovada de R$ 33,00 na carteira Saldo Livre, no estabelecimento RESTAURANTE EXEMPLO.');
  assert.strictEqual(p.carteira, 'livre');
  assert.strictEqual(p.valor, 33);
});

test('a carteira nomeada vence a palavra do estabelecimento', function () {
  assert.strictEqual(parse('Compra aprovada', 'Compra aprovada de R$ 20,00 na carteira Refeição e Alimentação, no estabelecimento RESTAURANTE DO POSTO.').carteira, 'voucher');
  assert.strictEqual(parse('Compra aprovada', 'Compra aprovada de R$ 50,00 na carteira Mobilidade, no estabelecimento AUTO POSTO EXEMPLO.').carteira, 'mobilidade');
  assert.strictEqual(parse('Compra aprovada', 'Compra aprovada de R$ 104,64 na carteira Refeição e Alimentação, no estabelecimento MERCEARIA EXEMPLO.').carteira, 'voucher');
});
