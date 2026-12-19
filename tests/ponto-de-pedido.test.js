'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../apps/ponto-de-pedido/reposicao.js');

const near = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b} (±${tol})`);
function memory() { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; }
const base = {
  codigo: 'SKU-T-1', descricao: 'Item de teste', demanda: 10, desvioDemanda: 3, leadTime: 9, desvioLeadTime: 2,
  emMao: 50, emTransito: 20, reservado: 5, loteMinimo: 0, multiplo: 1, custo: 2
};

test('Z pela aproximação de Acklam: 50% → 0, 95% → 1,645, 98% → 2,054', () => {
  assert.equal(C.zFor(50), 0);
  near(C.zFor(95), 1.6449, 1e-4);
  near(C.zFor(98), 2.0537, 1e-4);
  near(C.zFor(90), 1.2816, 1e-4);
  near(C.zFor(99.9), 3.0902, 1e-3); // ramo da cauda superior
  near(C.invNorm(0.01), -2.3263, 1e-3); // ramo da cauda inferior
});

test('nível de serviço fora de 50 ≤ NS < 100 é recusado', () => {
  for (const ns of [49.9, 100, 120, -1, 'abc', NaN]) assert.throws(() => C.zFor(ns), { code: 'NS_INVALIDO' });
});

test('estoque de segurança e ponto de pedido com a conta escrita', () => {
  // ES = 1,645 × √(9 × 3² + 10² × 2²) = 1,645 × √(81 + 400) = 1,645 × 21,93
  const z = C.zFor(95);
  const es = C.safetyStock(z, 10, 3, 9, 2);
  near(es, z * Math.sqrt(481));
  near(es, 36.075, 1e-2);
  near(C.reorderPoint(10, 9, es), 90 + es);
  assert.equal(C.safetyStock(z, 10, 0, 9, 0), 0); // sem variação, sem ES
});

test('posição de estoque e cobertura', () => {
  assert.equal(C.position(base), 65);
  assert.equal(C.coverage(50, 10), 5);
  assert.equal(C.coverage(50, 0), null);
});

test('sugestão arredonda para cima ao múltiplo e respeita o lote mínimo', () => {
  // necessidade = 100 + 10 × 15 − 60 = 190 → múltiplo 24 → 192
  const s = C.suggestion({ d: 10, pp: 100, position: 60, coberturaCompra: 15, loteMinimo: 0, multiplo: 24 });
  assert.equal(s.need, 190); assert.equal(s.qty, 192);
  // 190 já é múltiplo de 10: não sobe à toa
  assert.equal(C.suggestion({ d: 10, pp: 100, position: 60, coberturaCompra: 15, loteMinimo: 0, multiplo: 10 }).qty, 190);
  // lote mínimo maior que a necessidade
  assert.equal(C.suggestion({ d: 10, pp: 100, position: 60, coberturaCompra: 15, loteMinimo: 500, multiplo: 24 }).qty, 500);
  // posição exatamente no PP dispara; acima não
  assert.equal(C.suggestion({ d: 10, pp: 100, position: 100, coberturaCompra: 0, loteMinimo: 0, multiplo: 1 }).trigger, true);
  assert.equal(C.suggestion({ d: 10, pp: 100, position: 100.5, coberturaCompra: 15, loteMinimo: 0, multiplo: 1 }).qty, 0);
  // sem giro não gera compra automática
  assert.equal(C.suggestion({ d: 0, pp: 0, position: 0, coberturaCompra: 15, loteMinimo: 10, multiplo: 1 }).qty, 0);
});

test('situação segue a precedência sem giro > ruptura > crítico > comprar > excesso > ok', () => {
  const st = (o) => C.status(Object.assign({ d: 10, emMao: 100, ss: 30, pp: 120, position: 200, cobertura: 10, limiteExcesso: 90 }, o));
  assert.equal(st({ d: 0, emMao: 0 }), 'sem_giro');
  assert.equal(st({ emMao: 0, position: 0 }), 'ruptura');
  assert.equal(st({ emMao: 20, position: 500 }), 'critico');  // abaixo do ES vence posição alta
  assert.equal(st({ emMao: 30, position: 120 }), 'comprar'); // em mão = ES não é crítico
  assert.equal(st({ cobertura: 91 }), 'excesso');
  assert.equal(st({ cobertura: 90 }), 'ok');
  assert.equal(st({ position: 120.5, cobertura: 120 }), 'excesso');
});

test('curva ABC usa o acumulado ANTES do item (80% / 95%) e consumo zero é C', () => {
  const mk = (codigo, valorDia) => ({ codigo, demanda: valorDia, custo: 1 });
  // valores 70, 15, 9, 5, 1 → acumulado antes: 0, 70, 85, 94, 99
  const abc = C.abcClassify([mk('E', 1), mk('A', 70), mk('C', 9), mk('B', 15), mk('D', 5), mk('Z', 0)]);
  assert.deepEqual(abc, { A: 'A', B: 'A', C: 'B', D: 'B', E: 'C', Z: 'C' });
  assert.deepEqual(C.abcClassify([mk('X', 0)]), { X: 'C' });
});

test('analyze usa o NS da classe ABC para o Z de cada SKU', () => {
  const a0 = Object.assign({}, base, { emMao: 60 });
  const rows = C.analyze([a0, Object.assign({}, base, { codigo: 'SKU-T-2', custo: 0.01 })], { nsA: 99, nsC: 80 });
  const [a, c] = rows;
  assert.equal(a.classe, 'A'); assert.equal(a.ns, 99); near(a.z, 2.3263, 1e-3);
  assert.equal(c.classe, 'C'); assert.equal(c.ns, 80); near(c.z, 0.8416, 1e-3);
  near(a.pp, 90 + a.es);
  assert.equal(a.posicao, 75);
  assert.equal(a.status, 'comprar'); // 60 em mão ≥ ES 51, posição 75 ≤ PP 141
  assert.equal(a.sugestao, Math.ceil(a.pp + 150 - 75));
  assert.equal(c.status, 'comprar');
  near(a.valorES, a.es * 2);
});

test('indicador: % em risco sobre SKUs ativos e níveis ok / atenção / crítico', () => {
  assert.equal(C.level(10, 10, 5), 'ok');
  assert.equal(C.level(15, 10, 5), 'atencao');
  assert.equal(C.level(15.01, 10, 5), 'critico');
  assert.equal(C.level(null, 10, 5), 'vazio');
  const rows = C.analyze(C.demoSkus(), C.DEFAULT_PARAMS);
  const s = C.summary(rows, C.DEFAULT_PARAMS);
  assert.equal(s.total, 30);
  assert.equal(s.ativos, 29); // o SKU sem giro não entra na base
  assert.equal(s.emRisco, s.counts.ruptura + s.counts.critico + s.counts.comprar);
  near(s.pctRisco, s.emRisco / 29 * 100);
  assert.equal(s.nivel, 'critico');
  assert.match(s.alerta, /^Crítico: 24,1% em risco/);
  assert.equal(C.summary(rows, { meta: 20, faixa: 5 }).nivel, 'atencao');
  assert.equal(C.summary(rows, { meta: 25 }).nivel, 'ok');
  assert.equal(C.summary([], C.DEFAULT_PARAMS).nivel, 'vazio');
});

test('resumo soma capital em ES, compra sugerida e cobertura mediana', () => {
  const rows = C.analyze(C.demoSkus(), C.DEFAULT_PARAMS);
  const s = C.summary(rows, C.DEFAULT_PARAMS);
  near(s.capitalES, rows.reduce((t, r) => t + r.es * r.custo, 0));
  near(s.valorCompra, rows.filter((r) => r.sugestao > 0).reduce((t, r) => t + r.sugestao * r.custo, 0));
  const cobs = rows.filter((r) => r.cobertura !== null).map((r) => r.cobertura).sort((a, b) => a - b);
  assert.equal(cobs.length, 29); // o SKU sem giro não tem cobertura
  near(s.coberturaMediana, cobs[14]);
  for (const k of ['ruptura', 'critico', 'comprar', 'excesso', 'sem_giro', 'ok']) assert.ok(s.counts[k] >= 1, k);
});

test('dente-de-serra: pedido entra no PP e chega depois do lead time', () => {
  const row = C.analyze([Object.assign({}, base, { emMao: 200, emTransito: 0, reservado: 0 })], C.DEFAULT_PARAMS)[0];
  const p = C.projectSawtooth(row, C.DEFAULT_PARAMS, 60);
  assert.equal(p.points.length, 61);
  assert.equal(p.points[1].stock, 190); // consome d̄ por dia
  const first = p.orders[0];
  assert.ok(first, 'há pelo menos um pedido em 60 dias');
  assert.ok(p.points[first.day].position - first.qty <= row.pp + 1e-9);
  assert.ok(p.points[first.day - 1].position > row.pp);
  assert.equal(first.arrival, first.day + 9);
  const arr = p.arrivals.find((a) => a.kind === 'pedido');
  assert.equal(arr.day, first.arrival);
  assert.equal(arr.qty, first.qty);
  assert.ok(p.points.every((pt) => pt.stock >= 0));
  assert.equal(p.firstStockout, null); // com o pedido no PP, não falta
});

test('dente-de-serra: em trânsito chega na metade do LT e pedido de hoje já entra no dia 0', () => {
  const row = C.analyze([Object.assign({}, base, { emMao: 0, emTransito: 30, reservado: 0 })], C.DEFAULT_PARAMS)[0];
  const p = C.projectSawtooth(row, C.DEFAULT_PARAMS, 30);
  assert.equal(p.orders[0].day, 0);
  assert.equal(p.orders[0].qty, row.sugestao);
  assert.deepEqual(p.arrivals[0], { day: 5, qty: 30, kind: 'transito', stock: 30 });
  assert.equal(p.firstStockout, 0);
});

test('validação do SKU: obrigatórios, limites, código único e vírgula decimal', () => {
  const ok = C.validateSku(Object.assign({}, base, { codigo: ' sku-novo ', demanda: '12,5', custo: '1.234,56' }), ['SKU-T-1'], null);
  assert.equal(ok.ok, true);
  assert.equal(ok.value.codigo, 'SKU-NOVO');
  assert.equal(ok.value.demanda, 12.5);
  assert.equal(ok.value.custo, 1234.56);
  const bad = C.validateSku(Object.assign({}, base, { codigo: 'sku-t-1', descricao: ' ', leadTime: 0, desvioDemanda: -1, multiplo: 0, emMao: 'dez' }), ['SKU-T-1'], null);
  const fields = bad.errors.map((e) => e.field).sort();
  assert.deepEqual(fields, ['codigo', 'descricao', 'desvioDemanda', 'emMao', 'leadTime', 'multiplo']);
  assert.match(bad.errors.find((e) => e.field === 'codigo').message, /Já existe/);
  // ao editar, o próprio código não conta como repetido
  assert.equal(C.validateSku(base, ['SKU-T-1'], 'SKU-T-1').ok, true);
  assert.equal(C.validateSku(Object.assign({}, base, { codigo: '' }), [], null).errors[0].message, 'Informe o código do SKU.');
});

test('parseCSV: ; ou ,, aspas, aspas escapadas, BOM, CRLF e quebra de linha dentro de aspas', () => {
  const a = C.parseCSV('\uFEFFa;b;c\r\n1;"x;y";"diz ""oi"""\r\n\r\n2;"linha\nnova";3\r\n');
  assert.equal(a.sep, ';');
  assert.deepEqual(a.rows.map((r) => [...r]), [['a', 'b', 'c'], ['1', 'x;y', 'diz "oi"'], ['2', 'linha\nnova', '3']]);
  assert.deepEqual(a.rows.map((r) => r.line), [1, 2, 4]);
  const b = C.parseCSV('a,b\n"1,5",2');
  assert.equal(b.sep, ',');
  assert.deepEqual([...b.rows[1]], ['1,5', '2']);
});

test('importação de SKUs devolve linhas com erro e número da linha', () => {
  const csv = '\uFEFFcodigo;descricao;demanda_media_dia;desvio_demanda_dia;lead_time_dias;desvio_lead_time_dias;em_mao;em_transito;reservado;lote_minimo;multiplo_compra;custo_unitario\n'
    + 'SKU-A;Item A;12,5;3;7;1;100;0;0;10;5;2,40\n'
    + 'SKU-B;Item B;10;2;0;1;100;0;0;10;5;2\n'
    + 'SKU-A;Repetido;1;1;1;1;1;0;0;0;1;1\n'
    + '"SKU-C";"Item ""C""; com ponto e vírgula";1;0;3;0;5;0;0;0;1;9\n';
  const r = C.importSkus(csv);
  assert.deepEqual(r.skus.map((s) => s.codigo), ['SKU-A', 'SKU-C']);
  assert.equal(r.skus[0].demanda, 12.5);
  assert.equal(r.skus[1].descricao, 'Item "C"; com ponto e vírgula');
  assert.equal(r.errors.length, 2);
  assert.equal(r.errors[0].line, 3); assert.match(r.errors[0].message, /Lead time .* maior que zero/);
  assert.equal(r.errors[1].line, 4); assert.match(r.errors[1].message, /repetido .* linha 2/);
  assert.match(C.importSkus('codigo;descricao\nX;Y').errors[0].message, /Faltam colunas/);
  // o modelo baixado importa sem erro
  assert.equal(C.importSkus(C.templateSkus()).errors.length, 0);
});

test('histórico: zero nos dias sem venda, soma no mesmo dia, desvio amostral e SKU desconhecido', () => {
  const csv = 'sku;data;quantidade\n'
    + 'SKU-A;01/12/2026;4\nSKU-A;01/12/2026;6\n'   // mesmo dia: soma 10
    + 'SKU-A;03/12/2026;20\n'                      // 02/12 sem venda: zero
    + 'SKU-B;2026-12-04;8\n'                        // ISO aceita; período vai de 01 a 04
    + 'SKU-X;02/12/2026;5\n'                        // não existe no cadastro
    + 'SKU-A;31/02/2026;1\n'                        // data impossível
    + 'SKU-A;04/12/2026;-3\n';                      // negativa
  const r = C.importHistory(csv, ['SKU-A', 'SKU-B']);
  assert.deepEqual(r.period, { from: '01/12/2026', to: '04/12/2026', days: 4 });
  // SKU-A: [10, 0, 20, 0] → média 7,5; desvio amostral √(275/3)
  near(r.stats['SKU-A'].mean, 7.5);
  near(r.stats['SKU-A'].sd, Math.sqrt(275 / 3));
  // SKU-B: [0, 0, 0, 8] → média 2; desvio √(48/3) = 4
  near(r.stats['SKU-B'].mean, 2); near(r.stats['SKU-B'].sd, 4);
  assert.deepEqual(r.unknown, ['SKU-X']);
  assert.deepEqual(r.errors.map((e) => e.line), [7, 8]);
  assert.match(C.importHistory('sku;data;quantidade\nSKU-A;01/12/2026;3', ['SKU-A']).errors[0].message, /pelo menos 2 dias/);
  assert.match(C.importHistory('a;b\n1;2', []).errors[0].message, /sku, data e quantidade/);
});

test('CSV exportado: BOM, ;, vírgula decimal e fórmulas neutralizadas', () => {
  assert.equal(C.csvCell(1234.5), '1234,5');
  assert.equal(C.csvCell(-3), '-3');
  assert.equal(C.csvCell('-3,5'), '-3,5');
  assert.equal(C.csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  for (const c of ['+1+1', '-A1', '@soma', '\tx']) assert.equal(C.csvCell(c)[0] === '"' ? C.csvCell(c)[1] : C.csvCell(c)[0], "'");
  assert.equal(C.csvCell('a;b'), '"a;b"');
  const rows = C.analyze(C.demoSkus(), C.DEFAULT_PARAMS);
  const compra = C.exportPurchase(rows);
  assert.ok(compra.startsWith('\uFEFFcodigo;descricao;'));
  const lines = compra.trim().split('\r\n');
  assert.equal(lines.length - 1, rows.filter((r) => r.sugestao > 0).length);
  assert.match(lines[1], /^SKU-DEMO-\d{3};/);
  assert.equal(C.exportTable(rows).trim().split('\r\n').length, 31);
});

test('escapeHtml neutraliza texto digitado', () => {
  assert.equal(C.escapeHtml('<img src=x onerror="a">&\''), '&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;');
});

test('store: grava, edita, exclui, importa, aplica histórico, apaga tudo e restaura', () => {
  const storage = memory();
  const s = C.createStore(storage);
  assert.equal(s.init().skus.length, 30);
  assert.equal(s.add(Object.assign({}, base)).ok, true);
  assert.equal(s.add(Object.assign({}, base)).ok, false); // código repetido
  assert.equal(s.update('SKU-T-1', Object.assign({}, base, { emMao: '75,5' })).ok, true);
  assert.equal(C.createStore(storage).init().skus.find((x) => x.codigo === 'SKU-T-1').emMao, 75.5); // persiste
  assert.deepEqual(s.import([Object.assign({}, base, { emMao: 1 }), Object.assign({}, base, { codigo: 'SKU-T-9' })]), { added: 1, updated: 1 });
  assert.equal(s.applyHistory({ 'SKU-T-9': { mean: 2.5, sd: 1.25 } }), 1);
  assert.equal(s.get().skus.find((x) => x.codigo === 'SKU-T-9').demanda, 2.5);
  assert.equal(s.remove('SKU-T-1'), true);
  assert.equal(s.remove('SKU-T-1'), false);
  assert.equal(s.setParams({ meta: '12,5' }).ok, true);
  assert.equal(s.get().params.meta, 12.5);
  assert.equal(s.setParams({ nsA: 100 }).ok, false);
  assert.equal(s.clear().skus.length, 0);
  assert.equal(C.createStore(storage).init().skus.length, 0); // vazio continua vazio
  assert.equal(s.reset().skus.length, 30);
  assert.equal(s.get().params.meta, 10);
});

test('store funciona sem storage e com storage quebrado', () => {
  const broken = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('cheio'); } };
  const s = C.createStore(broken);
  assert.equal(s.init().skus.length, 30);
  assert.equal(s.storageOk(), false);
  assert.equal(s.add(Object.assign({}, base)).ok, true);
  assert.equal(s.get().skus.length, 31);
  const bad = memory(); bad.setItem(C.KEY, '{json quebrado');
  assert.equal(C.createStore(bad).init().skus.length, 30);
  assert.equal(C.createStore(null).init().skus.length, 30);
});

test('cenário fictício é determinístico e só usa nomes inventados', () => {
  const a = C.demoSkus(), b = C.demoSkus();
  assert.deepEqual(a, b);
  assert.ok(a.every((s) => /^SKU-DEMO-\d{3}$/.test(s.codigo) && C.validateSku(s, [], null).ok));
  const abc = C.abcClassify(a);
  for (const cls of ['A', 'B', 'C']) assert.ok(Object.values(abc).includes(cls), cls);
});
