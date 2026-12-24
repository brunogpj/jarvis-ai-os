// 23/12: o dono pediu voz feminina; a troca vale nos três lugares de uma vez.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const s = fs.readFileSync(path.join(__dirname, '../Code.js'), 'utf8').replace(/\r/g, '');
const pega = re => s.match(re)[0];
const props = new Function(pega(/var _VOZES_GEMINI = [\s\S]*?\];/) + pega(/function _resolverVozGemini[\s\S]*?\n\}/) + pega(/function _propsDaVoz[\s\S]*?\n\}/) + ';return _propsDaVoz')();
test('a mesma voz vai para respostas, briefings e Ao vivo, com a grafia do catálogo', () => {
  assert.deepStrictEqual(props('sulafat'), { TTS_VOICE: 'pt-BR-Chirp3-HD-Sulafat', TTS_VOICE_GEMINI: 'Sulafat', LIVE_VOZ: 'Sulafat' });
});
test('voz que não existe é recusada', () => { assert.strictEqual(props('fulana'), null); });

const direta = (props, voz) => new Function('PropertiesService', 'Voz', pega(/function _vozDireta[\s\S]*?\n\}/) + ';return _vozDireta')(
  { getScriptProperties: () => ({ getProperty: k => props[k] === undefined ? null : props[k] }) }, voz);
test('a voz direta devolve o áudio na resposta', () => {
  const r = direta({}, { sintetizar: (t, o) => ({ status: 'success', base64: 'QUJD', mime: 'audio/ogg', t, o }) })('Agora são dez horas.');
  assert.deepStrictEqual(r, { ok: true, audio: 'QUJD', mime: 'audio/ogg' });
});
test('desligada, vazia ou com erro: o app fala pela voz do celular', () => {
  const nunca = { sintetizar: () => { throw new Error('não devia sintetizar'); } };
  assert.strictEqual(direta({ ANDROID_VOZ_DIRETA: 'nao' }, nunca)('oi').ok, false);
  assert.strictEqual(direta({}, nunca)('  ').ok, false);
  assert.strictEqual(direta({}, { sintetizar: () => ({ status: 'error', erro: 'x' }) })('oi').ok, false);
});
