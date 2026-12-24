// 23/12: o dono pediu voz feminina; a troca vale nos três lugares de uma vez.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const s = fs.readFileSync(path.join(__dirname, '../Code.js'), 'utf8').replace(/\r/g, '');
const pega = re => s.match(re)[0];
const props = new Function(pega(/var _VOZES_GEMINI = [\s\S]*?\];/) + pega(/function _resolverVozGemini[\s\S]*?\n\}/) + pega(/function _propsDaVoz[\s\S]*?\n\}/) + ';return _propsDaVoz')();
test('a mesma voz vai para respostas, briefings e Ao vivo, com a grafia do catálogo', () => {
  assert.deepStrictEqual(props('sulafat'), { TTS_VOICE: 'pt-BR-Chirp3-HD-Sulafat', TTS_VOICE_GEMINI: 'Sulafat', LIVE_VOZ: 'Sulafat' });
});
test('voz que não existe é recusada', () => { assert.strictEqual(props('fulana'), null); });
