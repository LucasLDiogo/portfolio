'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../apps/piso-minimo-antt/index.html'), 'utf8');
const coef = JSON.parse(html.match(/const COEF=(\{.*\});?/)[1]);
const AXLES = ['2', '3', '4', '5', '6', '7', '9'];

test('a página informa a portaria e a vigência dos coeficientes', () => {
  assert.match(html, /Portaria SUROC nº 22\/2026 · vigência 30\/09\/2026/);
});

test('tabelas A e C têm 12 tipos de carga e coeficientes positivos', () => {
  for (const table of ['A', 'C']) {
    const cargos = Object.entries(coef.tabelas[table]);
    assert.equal(cargos.length, 12);
    for (const [name, axles] of cargos) for (const [n, [ccd, cc]] of Object.entries(axles)) {
      assert.ok(AXLES.includes(n), `${table}/${name}: ${n} eixos`);
      assert.ok(ccd > 0 && cc > 0, `${table}/${name}/${n}`);
    }
  }
});

test('piso = distância × CCD + CC (conferido na calculadora oficial: 547,8 km, 5 eixos, granel sólido)', () => {
  const [ccd, cc] = coef.tabelas.A['Granel sólido']['5'];
  assert.equal((547.8 * ccd + cc).toFixed(2), '4419.89');
});
