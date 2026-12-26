'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../apps/conferencia-cega/conferencia.js');

const HOJE = '2026-12-26';
function memory() { const m = {}; return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; }
function nfBase(extra) {
  return Object.assign({
    nf: '000123', fornecedor: '  Fornecedor   Teste  ', data: '21/12/2026',
    linhas: [
      { sku: 'sku-a', descricao: 'Item A', esperado: '100', custo: '2,50' },
      { sku: 'SKU-B', descricao: 'Item B', esperado: '10', custo: '10' },
      { sku: 'SKU-C', descricao: 'Item C', esperado: '24', custo: '1' }
    ]
  }, extra || {});
}
function novo(extra) { const v = C.validateReceipt(nfBase(extra), []); assert.ok(v.ok, JSON.stringify(v.errors)); return v.value; }
const fields = (errors) => errors.map((e) => e.field);

/* ------------------------------------------------------ recebimento ---- */

test('recebimento: NF sem zeros à esquerda, SKU maiúsculo, data AAAA-MM-DD e fornecedor normalizado', () => {
  const r = novo();
  assert.equal(r.nf, '123');
  assert.equal(r.fornecedor, 'Fornecedor Teste');
  assert.equal(r.data, '2026-12-21');
  assert.equal(r.status, 'aguardando');
  assert.equal(r.tolerancia, null);
  assert.deepEqual(r.linhas.map((l) => l.sku), ['SKU-A', 'SKU-B', 'SKU-C']);
  assert.equal(r.linhas[0].custo, 2.5);
  assert.equal(r.id, C.receiptKey('123', 'fornecedor teste'));
  assert.equal(C.validateReceipt(nfBase({ data: '2026-12-21' }), []).value.data, '2026-12-21');
});

test('NF: só dígitos, até 9, não pode ser zero', () => {
  assert.deepEqual(C.parseNf('000000042'), { ok: true, value: '42' });
  assert.equal(C.parseNf('123456789').value, '123456789');
  assert.equal(C.parseNf('1234567890').ok, false);
  assert.equal(C.parseNf('12.345').ok, false);
  assert.equal(C.parseNf('12a').ok, false);
  assert.equal(C.parseNf('0000').ok, false);
  assert.equal(C.parseNf('').ok, false);
});

test('datas: DD/MM/AAAA e AAAA-MM-DD válidas; dia inexistente é recusado', () => {
  assert.equal(C.parseDate('1/2/2026'), '2026-02-01');
  assert.equal(C.parseDate('29/02/2028'), '2028-02-29');
  assert.equal(C.parseDate('29/02/2026'), null);
  assert.equal(C.parseDate('2026-13-01'), null);
  assert.equal(C.parseDate('26-12-2026'), null);
  assert.equal(C.formatDate('2026-12-05'), '05/12/2026');
  assert.equal(C.addDays('2026-12-26', -30), '2026-11-26');
});

test('recebimento: erros campo a campo com índice da linha', () => {
  const v = C.validateReceipt({
    nf: 'abc', fornecedor: '', data: '31/02/2026',
    linhas: [
      { sku: 'SKU 1', descricao: '', esperado: '0', custo: '-1' },
      { sku: '', descricao: '', esperado: '', custo: '' }, // linha em branco: ignorada
      { sku: 'X1', descricao: 'ok', esperado: '2,5', custo: 'abc' },
      { sku: 'x1', descricao: 'repetido', esperado: '', custo: '' }
    ]
  }, []);
  assert.equal(v.ok, false);
  assert.deepEqual(fields(v.errors), ['nf', 'fornecedor', 'data', 'l0-sku', 'l0-descricao', 'l0-esperado', 'l0-custo', 'l2-esperado', 'l2-custo', 'l3-sku', 'l3-esperado']);
  assert.match(v.errors.find((e) => e.field === 'l3-sku').message, /repetido nesta NF \(linha 3\)/);
  assert.match(v.errors.find((e) => e.field === 'l2-esperado').message, /inteiro/);
  const vazio = C.validateReceipt(nfBase({ linhas: [{ sku: '', descricao: '', esperado: '', custo: '' }] }), []);
  assert.deepEqual(fields(vazio.errors), ['linhas']);
});

test('NF + fornecedor únicos (sem diferenciar maiúscula e acento); mesma NF de outro fornecedor é aceita', () => {
  const keys = [C.receiptKey('123', 'Fornecedor Teste')];
  const dup = C.validateReceipt(nfBase({ fornecedor: 'FORNECEDOR  TÉSTE', nf: '0123' }), keys);
  assert.equal(dup.ok, false);
  assert.match(dup.errors[0].message, /já está cadastrada/);
  assert.equal(C.validateReceipt(nfBase({ fornecedor: 'Outro Fornecedor' }), keys).ok, true);
});

/* -------------------------------------------------- classificação ---- */

test('tolerância em unidades usa piso(esperado × tolerância%)', () => {
  assert.equal(C.toleranceUnits(100, 0), 0);
  assert.equal(C.toleranceUnits(100, 2), 2);
  assert.equal(C.toleranceUnits(49, 2), 0);   // 0,98 → 0
  assert.equal(C.toleranceUnits(50, 2), 1);   // 1,00 → 1
  assert.equal(C.toleranceUnits(100, 7), 7);  // 7,000000000000001 não vira 7 por acaso
  assert.equal(C.toleranceUnits(30, 20), 6);
  // falta dentro e fora da tolerância
  assert.equal(C.classify(100, 98, 0, 2).resultado, 'conforme');
  assert.equal(C.classify(100, 97, 0, 2).resultado, 'falta');
  assert.equal(C.classify(49, 48, 0, 2).resultado, 'falta'); // piso: 0 un de tolerância
  assert.equal(C.classify(100, 102, 0, 2).resultado, 'conforme');
  assert.equal(C.classify(100, 103, 0, 2).resultado, 'sobra');
});

test('classificação na ordem: não previsto → avaria → falta → sobra → conforme', () => {
  assert.equal(C.classify(0, 5, 1, 0, true).resultado, 'nao_previsto');
  assert.equal(C.classify(10, 5, 1, 0).resultado, 'avaria'); // avaria vence a falta
  assert.equal(C.classify(10, 12, 1, 0).resultado, 'avaria'); // avaria vence a sobra
  assert.equal(C.classify(10, 9, 0, 0).resultado, 'falta');
  assert.equal(C.classify(10, 11, 0, 0).resultado, 'sobra');
  assert.equal(C.classify(10, 10, 0, 0).resultado, 'conforme');
  const c = C.classify(10, 7, 2, 0);
  assert.deepEqual([c.total, c.falta, c.sobra, c.avaria], [9, 1, 0, 2]);
});

test('quantidade: branco não vira zero; inteiro ≥ 0', () => {
  assert.deepEqual(C.parseQty(''), { blank: true });
  assert.deepEqual(C.parseQty('   '), { blank: true });
  assert.deepEqual(C.parseQty(undefined), { blank: true });
  assert.deepEqual(C.parseQty('0'), { ok: true, value: 0 });
  assert.deepEqual(C.parseQty(' 12 '), { ok: true, value: 12 });
  assert.equal(C.parseQty('-1').ok, false);
  assert.equal(C.parseQty('1,5').ok, false);
  assert.equal(C.parseQty('1e3').ok, false);
  assert.equal(C.parseQty('1000000').ok, false);
  assert.equal(C.parseQty(2.5).ok, false);
});

/* ------------------------------------------------------- contagem ---- */

test('1ª contagem: campo em branco pede para digitar 0 e não grava nada', () => {
  const r = novo();
  const res = C.applyFirstCount(r, { counts: [{ boa: '100', avaria: '' }, { boa: '', avaria: '0' }, { boa: '24', avaria: '0' }] }, 0);
  assert.equal(res.ok, false);
  assert.deepEqual(fields(res.errors), ['l0-avaria', 'l1-boa']);
  assert.match(res.errors[0].message, /digite 0/);
  assert.equal(r.linhas[0].c1, null, 'o recebimento original não muda');
});

test('1ª contagem sem divergência conclui direto e grava a tolerância usada', () => {
  const res = C.applyFirstCount(novo(), { counts: [{ boa: 100, avaria: 0 }, { boa: '10', avaria: '0' }, { boa: '24', avaria: '0' }] }, 5);
  assert.equal(res.ok, true);
  assert.equal(res.value.status, 'concluido');
  assert.equal(res.value.tolerancia, 5);
  assert.deepEqual(res.recount, []);
  const e = C.evaluateReceipt(res.value);
  assert.equal(e.perfeita, true);
  assert.equal(e.primeiraOk, 3);
  assert.equal(e.recontadas, 0);
});

test('1ª contagem com divergência vai para recontagem só das linhas divergentes', () => {
  const res = C.applyFirstCount(novo(), { counts: [{ boa: 90, avaria: 0 }, { boa: 10, avaria: 0 }, { boa: 23, avaria: 1 }] }, 0);
  assert.equal(res.ok, true);
  assert.equal(res.value.status, 'recontagem');
  assert.deepEqual(res.recount, [0, 2]);
  assert.deepEqual(res.value.linhas.map((l) => l.recontar), [true, false, true]);
  // recontagem não aceita linha não marcada nem branco
  const bad = C.applyRecount(res.value, { counts: [{ boa: '90', avaria: '' }] });
  assert.deepEqual(fields(bad.errors), ['l0-avaria', 'l2-boa', 'l2-avaria']);
  // não dá para fazer a 1ª contagem de novo
  assert.equal(C.applyFirstCount(res.value, {}, 0).ok, false);
});

test('recontagem que confirma a divergência e recontagem que corrige a 1ª contagem', () => {
  const first = C.applyFirstCount(novo(), { counts: [{ boa: 90, avaria: 0 }, { boa: 10, avaria: 0 }, { boa: 23, avaria: 1 }] }, 0).value;
  // linha 0: 1ª estava errada (2ª bate com a NF); linha 2: avaria confirmada
  const res = C.applyRecount(first, { counts: [{ boa: '100', avaria: '0' }, undefined, { boa: '23', avaria: '1' }] });
  assert.equal(res.ok, true);
  assert.equal(res.value.status, 'concluido');
  const e = C.evaluateReceipt(res.value);
  assert.deepEqual(e.linhas.map((l) => l.resultado), ['conforme', 'conforme', 'avaria']);
  assert.deepEqual(e.linhas.map((l) => l.recontagem), ['corrigida', null, 'confirmada']);
  assert.deepEqual(e.linhas.map((l) => l.primeiraOk), [false, true, true]);
  assert.equal(e.perfeita, false);
  assert.equal(e.divergentes, 1);
  assert.equal(e.valor, 1); // avaria 1 × R$ 1
  assert.equal(e.recontadas, 2);
  assert.equal(C.applyRecount(res.value, {}).ok, false, 'concluído não aceita nova recontagem');
});

test('item não previsto: SKU fora da NF, esperado 0, quantidade > 0; zerado na recontagem sai da NF', () => {
  const r = novo();
  const ok = [{ boa: 100, avaria: 0 }, { boa: 10, avaria: 0 }, { boa: 24, avaria: 0 }];
  const erros = C.applyFirstCount(r, { counts: ok, extras: [
    { sku: 'sku-b', descricao: 'já na NF', boa: '1', avaria: '0' },
    { sku: 'SKU-Z', boa: '0', avaria: '0' },
    { sku: 'SKU-Y', boa: '', avaria: '0' },
    { sku: 'SKU-Y', boa: '1', avaria: '0' }
  ] }, 0);
  assert.deepEqual(fields(erros.errors), ['x0-sku', 'x1-boa', 'x2-boa', 'x3-sku']);
  assert.match(erros.errors[0].message, /já está na NF/);
  assert.match(erros.errors[1].message, /maior que zero/);
  const res = C.applyFirstCount(r, { counts: ok, extras: [{ sku: 'sku-z', descricao: '', boa: '6', avaria: '0' }] }, 0);
  assert.equal(res.value.status, 'recontagem');
  const np = res.value.linhas[3];
  assert.deepEqual([np.sku, np.esperado, np.naoPrevisto, np.descricao, np.recontar], ['SKU-Z', 0, true, 'Item não previsto', true]);
  const e = C.evaluateReceipt(Object.assign({}, res.value, { status: 'concluido' }));
  assert.equal(e.linhas[3].resultado, 'nao_previsto');
  assert.equal(e.linhas[3].sobra, 6);
  const zerou = C.applyRecount(res.value, { counts: { 3: { boa: '0', avaria: '0' } } });
  assert.equal(zerou.ok, true);
  assert.deepEqual(zerou.removed, ['SKU-Z']);
  assert.equal(zerou.value.linhas.length, 3);
  assert.equal(C.evaluateReceipt(zerou.value).perfeita, true);
});

/* ---------------------------------------------------- indicadores ---- */

test('níveis nos limites: ok ≥ meta, atenção ≥ meta − faixa, crítico abaixo, vazio sem dados', () => {
  assert.equal(C.level(95, 95, 5), 'ok');
  assert.equal(C.level(94.99, 95, 5), 'atencao');
  assert.equal(C.level(90, 95, 5), 'atencao');
  assert.equal(C.level(89.99, 95, 5), 'critico');
  assert.equal(C.level(null, 95, 5), 'vazio');
  assert.equal(C.level(100, 100, 0), 'ok');
  assert.equal(C.level(99.9, 100, 0), 'critico');
  assert.equal(C.level(0, 0, 0), 'ok');
});

function concluded(nf, fornecedor, data, counts, extras) {
  const r = C.validateReceipt({ nf, fornecedor, data, linhas: [
    { sku: 'P1', descricao: 'Produto 1', esperado: 10, custo: 5 },
    { sku: 'P2', descricao: 'Produto 2', esperado: 20, custo: 2 }
  ] }, []).value;
  let res = C.applyFirstCount(r, { counts, extras }, 0);
  assert.ok(res.ok, JSON.stringify(res.errors));
  if (res.value.status === 'recontagem') {
    const again = [];
    res.value.linhas.forEach((l, i) => { if (l.recontar) again[i] = l.c1; });
    res = C.applyRecount(res.value, { counts: again });
  }
  return res.value;
}
const OK = [{ boa: 10, avaria: 0 }, { boa: 20, avaria: 0 }];

test('resumo: % NF perfeita, acurácias, unidades e valor (só concluídos)', () => {
  const list = [
    concluded('1', 'Alfa', '2026-12-01', OK),
    concluded('2', 'Alfa', '2026-12-02', [{ boa: 8, avaria: 0 }, { boa: 20, avaria: 0 }]),          // falta 2 → R$ 10
    concluded('3', 'Beta', '2026-12-03', [{ boa: 9, avaria: 1 }, { boa: 21, avaria: 0 }]),          // avaria 1 (R$ 5) + sobra 1
    concluded('4', 'Beta', '2026-12-04', OK, [{ sku: 'NP-1', boa: 3, avaria: 0 }]),                 // não previsto 3
    novo()                                                                                         // aguardando: fora da conta
  ];
  const s = C.summary(list, { meta: 95, faixa: 5 });
  assert.equal(s.concluidas, 4);
  assert.equal(s.perfeitas, 1);
  assert.equal(s.pctPerfeita, 25);
  assert.equal(s.nivel, 'critico');
  assert.equal(s.aguardando, 1);
  assert.equal(s.linhas, 9);
  assert.equal(s.conformes, 5);
  assert.deepEqual(s.porTipo, { falta: 1, avaria: 1, sobra: 1, nao_previsto: 1, conforme: 5 });
  assert.equal(s.esperado, 120);
  assert.equal(s.unidadesDiv, 2 + 1 + 1 + 3);
  assert.equal(s.valor, 15);
  assert.equal(s.recontadas, 4);
  assert.equal(s.acuraciaPrimeira, 100);
  assert.match(s.alerta, /^Crítico: 25,0%/);
  const vazio = C.summary([novo()]);
  assert.equal(vazio.pctPerfeita, null);
  assert.equal(vazio.nivel, 'vazio');
});

test('ranking de fornecedores: pior primeiro, tipo principal e alerta só com NFs mínimas', () => {
  const falta = [{ boa: 8, avaria: 0 }, { boa: 20, avaria: 0 }];
  const list = [
    concluded('1', 'Alfa', '2026-12-01', OK), concluded('2', 'Alfa', '2026-12-02', OK), concluded('3', 'Alfa', '2026-12-03', falta),
    concluded('4', 'Beta', '2026-12-01', falta), concluded('5', 'Beta', '2026-12-02', [{ boa: 9, avaria: 1 }, { boa: 18, avaria: 0 }]),
    concluded('6', 'Gama', '2026-12-01', OK), concluded('7', 'Gama', '2026-12-02', OK), concluded('8', 'Gama', '2026-12-03', OK)
  ];
  const rk = C.supplierRanking(list, { nfsMinimas: 3 });
  assert.deepEqual(rk.map((g) => g.fornecedor), ['Beta', 'Alfa', 'Gama']);
  const beta = rk[0];
  assert.equal(beta.pctPerfeita, 0);
  assert.equal(beta.nfs, 2);
  assert.equal(beta.alerta, false, '2 NFs < mínimo 3');
  assert.deepEqual(beta.porTipo, { falta: 2, avaria: 1, sobra: 0, nao_previsto: 0 });
  assert.equal(beta.tipoPrincipal, 'falta');
  assert.equal(rk[1].alerta, true, 'Alfa: 3 NFs, 66,7%');
  assert.equal(rk[2].alerta, false, 'Gama: 100% está ok');
  assert.equal(rk[2].tipoPrincipal, null);
  assert.equal(C.supplierRanking(list, { nfsMinimas: 2 })[0].alerta, true);
  assert.equal(C.supplierRanking([novo()]).length, 0, 'aguardando não entra');
});

test('filtros: período, fornecedor, status, resultado e busca', () => {
  const list = [
    concluded('101', 'Alfa', '2026-12-01', OK),
    concluded('102', 'Alfa', '2026-12-05', [{ boa: 8, avaria: 0 }, { boa: 20, avaria: 0 }]),
    concluded('103', 'Beta Ação', '2026-12-10', OK),
    novo()
  ];
  const nfs = (f) => C.filterReceipts(list, f).map((r) => r.nf);
  assert.deepEqual(nfs({ de: '2026-12-05', ate: '2026-12-10' }), ['102', '103']);
  assert.deepEqual(nfs({ ate: '2026-12-01' }), ['101']);
  assert.deepEqual(nfs({ fornecedor: 'alfa' }), ['101', '102']);
  assert.deepEqual(nfs({ status: 'aguardando' }), ['123']);
  assert.deepEqual(nfs({ resultado: 'perfeita' }), ['101', '103']);
  assert.deepEqual(nfs({ resultado: 'divergente' }), ['102']);
  assert.deepEqual(nfs({ q: 'acao' }), ['103']);
  assert.deepEqual(nfs({ q: '00102' }), ['102']);
  assert.deepEqual(nfs({ q: 'item b' }), ['123']);
  assert.deepEqual(nfs({ q: 'p2' }), ['101', '102', '103']);
  assert.deepEqual(nfs({}), ['101', '102', '103', '123']);
});

test('divergências: só linhas divergentes de concluídos, mais recentes primeiro', () => {
  const list = [
    concluded('1', 'Alfa', '2026-12-01', [{ boa: 8, avaria: 0 }, { boa: 20, avaria: 0 }]),
    concluded('2', 'Alfa', '2026-12-09', [{ boa: 9, avaria: 1 }, { boa: 21, avaria: 0 }])
  ];
  const d = C.divergences(list);
  assert.deepEqual(d.map((x) => [x.nf, x.sku, x.resultado]), [['2', 'P1', 'avaria'], ['2', 'P2', 'sobra'], ['1', 'P1', 'falta']]);
  const csv = C.exportDivergences(list);
  const lines = csv.replace(/^\uFEFF/, '').trim().split('\r\n');
  assert.equal(lines[0], 'nf;fornecedor;data;sku;descricao;qtd_nf;contado_bom;contado_avariado;falta;sobra;resultado;recontado;valor');
  assert.equal(lines[3], '1;Alfa;01/12/2026;P1;Produto 1;10;8;0;2;0;Falta;sim;10');
  assert.equal(lines.length, 4);
});

/* ------------------------------------------------------ parâmetros ---- */

test('parâmetros: meta e faixa 0–100, tolerância 0–20, NFs mínimas inteiro 1–100', () => {
  assert.equal(C.validateParams({ meta: '95', faixa: '5', tolerancia: '2,5', nfsMinimas: '3' }).ok, true);
  assert.equal(C.validateParams({ meta: '0', faixa: '100', tolerancia: '20', nfsMinimas: '100' }).ok, true);
  const bad = C.validateParams({ meta: '101', faixa: '-1', tolerancia: '20,1', nfsMinimas: '2,5' });
  assert.deepEqual(fields(bad.errors), ['meta', 'faixa', 'tolerancia', 'nfsMinimas']);
  assert.deepEqual(fields(C.validateParams({ meta: 'x', faixa: '5', tolerancia: '0', nfsMinimas: '0' }).errors), ['meta', 'nfsMinimas']);
});

/* ------------------------------------------------------------- CSV ---- */

test('importação: agrupa por NF + fornecedor, aceita , aspas, BOM e nomes alternativos', () => {
  const text = '\uFEFFnota_fiscal,emitente,data_emissao,codigo,descrição,qtd,valor_unitario\r\n' +
    '00045,"Fornecedor, Vírgula",21/12/2026,sku-1,"Copo ""grande""",12,"3,50"\r\n' +
    '45,"Fornecedor, Vírgula",2026-12-21,SKU-2,Prato,6,\r\n' +
    '46,"Fornecedor, Vírgula",22/12/2026,SKU-1,Copo,24,3.5\r\n';
  const r = C.importReceipts(text, []);
  assert.deepEqual(r.errors, []);
  assert.equal(r.receipts.length, 2);
  const a = r.receipts[0];
  assert.deepEqual([a.nf, a.fornecedor, a.data, a.linhas.length], ['45', 'Fornecedor, Vírgula', '2026-12-21', 2]);
  assert.deepEqual(a.linhas.map((l) => [l.sku, l.descricao, l.esperado, l.custo]), [['SKU-1', 'Copo "grande"', 12, 3.5], ['SKU-2', 'Prato', 6, 0]]);
  assert.equal(r.receipts[1].linhas[0].custo, 3.5);
});

test('importação: erros com número da linha e motivo; NF com erro fica de fora inteira', () => {
  assert.deepEqual(C.importReceipts('', []).errors, [{ line: 1, message: 'O arquivo está vazio.' }]);
  assert.match(C.importReceipts('nf;fornecedor;data;sku;descricao;quantidade;custo_unitario\n', []).errors[0].message, /só tem o cabeçalho/);
  const miss = C.importReceipts('nf;fornecedor;sku\n1;A;X\n', []);
  assert.equal(miss.errors[0].line, 1);
  assert.match(miss.errors[0].message, /data, descricao, quantidade, custo_unitario/);
  const text = [
    'nf;fornecedor;data;sku;descricao;quantidade;custo_unitario',
    '10;Alfa;01/12/2026;A1;Item A1;10;1',   // 2 ok
    '10;Alfa;02/12/2026;A2;Item A2;10;1',   // 3 data diferente
    '11;Alfa;01/12/2026;B1;Item B1;5;1',    // 4 ok
    '11;Alfa;01/12/2026;b1;Item B1 de novo;5;1', // 5 SKU repetido
    '12;Alfa;01/12/2026;C1;Item C1;0;1',    // 6 quantidade zero
    '13;Alfa;01/12/2026;D1;Item D1;2,5;1',  // 7 quantidade decimal
    '14;Alfa;01/12/2026;E1;Item E1;3;1',    // 8 já cadastrada
    '',
    '15;Beta;03/12/2026;F1;Item F1;7;2,5'   // 10 ok
  ].join('\n');
  const r = C.importReceipts(text, [C.receiptKey('14', 'alfa')]);
  assert.deepEqual(r.receipts.map((x) => x.nf), ['15']);
  assert.deepEqual(r.errors.map((e) => e.line), [3, 5, 6, 7, 8]);
  assert.match(r.errors[0].message, /diferente da primeira linha desta NF \(01\/12\/2026, linha 2\)/);
  assert.match(r.errors[1].message, /SKU B1 repetido nesta NF \(primeiro na linha 4\)/);
  assert.match(r.errors[2].message, /maior que zero/);
  assert.match(r.errors[3].message, /inteiro/);
  assert.match(r.errors[4].message, /já está cadastrada/);
  assert.deepEqual(r.rejected.map((x) => x.nf), ['10', '11', '12', '13', '14']);
});

test('csvCell neutraliza fórmulas, mas não números negativos', () => {
  assert.equal(C.csvCell('=SOMA(A1:A2)'), "'=SOMA(A1:A2)");
  assert.equal(C.csvCell('+A1+B1'), "'+A1+B1");
  assert.equal(C.csvCell('@cmd'), "'@cmd");
  assert.equal(C.csvCell('-2+3'), "'-2+3");
  assert.equal(C.csvCell('\tx'), "'\tx");
  assert.equal(C.csvCell('\rx'), "\"'\rx\"");
  assert.equal(C.csvCell('-12'), '-12');
  assert.equal(C.csvCell('-1,5'), '-1,5');
  assert.equal(C.csvCell(-3.25), '-3,25');
  assert.equal(C.csvCell('a;b'), '"a;b"');
  assert.equal(C.csvCell('diz "oi"'), '"diz ""oi"""');
  assert.equal(C.csvCell(null), '');
  assert.ok(C.toCSV([['a']]).startsWith('\uFEFFa\r\n'));
  // o modelo baixado volta limpo pela importação
  const back = C.importReceipts(C.templateCSV(), []);
  assert.deepEqual(back.errors, []);
  assert.equal(back.receipts.length, 2);
});

test('exportações de recebimentos e ranking têm cabeçalho e uma linha por item', () => {
  const list = [concluded('1', 'Alfa', '2026-12-01', OK), novo()];
  const rec = C.exportReceipts(list).replace(/^\uFEFF/, '').trim().split('\r\n');
  assert.equal(rec.length, 3);
  assert.equal(rec[0].split(';')[0], 'nf');
  assert.equal(rec[1], '123;Fornecedor Teste;21/12/2026;Aguardando;3;134;;;;;;;');
  assert.equal(rec[2], '1;Alfa;01/12/2026;Concluído;2;30;0;perfeita;0;0;0;0;0');
  const rk = C.exportRanking(C.supplierRanking(list)).replace(/^\uFEFF/, '').trim().split('\r\n');
  assert.equal(rk[1], 'Alfa;1;1;100;ok;não;0;0;0;0;;0');
});

test('escapeHtml escapa & < > " \'', () => {
  assert.equal(C.escapeHtml('<img src=x onerror="a()">&\''), '&lt;img src=x onerror=&quot;a()&quot;&gt;&amp;&#39;');
  assert.equal(C.escapeHtml(null), '');
  assert.equal(C.escapeHtml(0), '0');
});

/* ---------------------------------------------------- demonstração ---- */

test('demonstração determinística: 36 NFs, 6 fornecedores, fluxo completo', () => {
  const a = C.demoReceipts(HOJE), b = C.demoReceipts(HOJE);
  assert.deepEqual(a, b);
  assert.equal(a.length, 36);
  const forn = [...new Set(a.map((r) => r.fornecedor))].sort();
  assert.deepEqual(forn, ['Aurora', 'Basalto', 'Cedro', 'Duna', 'Estrela', 'Farol'].map((n) => 'Fornecedor Demo ' + n));
  const st = {}; a.forEach((r) => { st[r.status] = (st[r.status] || 0) + 1; });
  assert.deepEqual(st, { aguardando: 4, recontagem: 1, concluido: 31 });
  a.forEach((r) => {
    assert.ok(r.data >= C.addDays(HOJE, -35) && r.data <= HOJE, r.data);
    r.linhas.forEach((l) => assert.match(l.sku, /^SKU-DEMO-1\d\d$/));
  });
  assert.equal(new Set(a.map((r) => r.id)).size, 36);
  const ev = a.filter((r) => r.status === 'concluido').map(C.evaluateReceipt);
  const linhas = ev.flatMap((e) => e.linhas);
  assert.ok(linhas.some((l) => l.recontagem === 'corrigida' && l.resultado === 'conforme'), '1ª contagem errada corrigida na 2ª');
  assert.ok(linhas.some((l) => l.recontagem === 'confirmada'), 'divergência confirmada');
  assert.equal(linhas.filter((l) => l.resultado === 'nao_previsto').length, 1);
  const s = C.summary(a);
  assert.equal(s.concluidas, 31);
  assert.equal(s.perfeitas, 26);
  assert.equal(s.nivel, 'critico');
  const rk = C.supplierRanking(a);
  assert.deepEqual(rk.filter((g) => g.alerta).map((g) => g.fornecedor), ['Fornecedor Demo Cedro', 'Fornecedor Demo Basalto', 'Fornecedor Demo Estrela']);
  assert.equal(rk[0].tipoPrincipal, 'avaria');
  assert.equal(rk[1].tipoPrincipal, 'falta');
  // outra data base desloca as datas, não o conteúdo
  const c = C.demoReceipts('2027-03-10');
  assert.deepEqual(c.map((r) => r.nf), a.map((r) => r.nf));
  assert.equal(c[0].data > a[0].data, true);
  // o PRNG é repetível
  const r1 = C.mulberry32(7), r2 = C.mulberry32(7);
  assert.deepEqual([r1(), r1(), r1()], [r2(), r2(), r2()]);
});

/* ---------------------------------------------------- armazenamento ---- */

test('createStore sem storage funciona só em memória e avisa', () => {
  const s = C.createStore(null, HOJE);
  const st = s.load();
  assert.equal(st.receipts.length, 36);
  assert.equal(s.storageOk(), false);
  const add = s.add(nfBase());
  assert.equal(add.ok, true);
  assert.equal(s.get().receipts.length, 37);
  assert.equal(s.add(nfBase()).ok, false, 'NF + fornecedor repetidos');
});

test('createStore com storage que lança erro não quebra', () => {
  const broken = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('cheio'); } };
  const s = C.createStore(broken, HOJE);
  assert.equal(s.load().receipts.length, 36);
  assert.equal(s.storageOk(), false);
  assert.equal(s.remove(s.get().receipts[0].id), true);
  assert.equal(s.get().receipts.length, 35);
});

test('createStore: fluxo completo com tolerância gravada na NF', () => {
  const mem = memory();
  const s = C.createStore(mem, HOJE);
  s.load();
  const id = s.add(nfBase()).value.id;
  assert.equal(s.setParams({ tolerancia: '50' }).ok, false);
  assert.equal(s.setParams({ tolerancia: '10' }).ok, true);
  assert.equal(s.firstCount('nao-existe', {}).ok, false);
  assert.equal(s.firstCount(id, { counts: [{ boa: '' }] }).ok, false);
  // A: falta 5 ≤ piso(100 × 10%) = 10 → conforme; B: falta 2 > piso(10 × 10%) = 1 → falta
  const fc = s.firstCount(id, { counts: [{ boa: 95, avaria: 0 }, { boa: 8, avaria: 0 }, { boa: 24, avaria: 0 }] });
  assert.equal(fc.ok, true);
  assert.equal(fc.value.status, 'recontagem');
  assert.deepEqual(fc.recount, [1]);
  assert.equal(fc.value.tolerancia, 10);
  s.setParams({ tolerancia: '0' }); // muda depois: não afeta a NF já contada
  const rc = s.recount(id, { counts: { 1: { boa: '9', avaria: '0' } } });
  assert.equal(rc.ok, true);
  const again = C.createStore(mem, HOJE); // relê do storage
  const r = again.load().receipts.find((x) => x.id === id);
  assert.equal(r.status, 'concluido');
  const e = C.evaluateReceipt(r);
  assert.deepEqual(e.linhas.map((l) => l.resultado), ['conforme', 'conforme', 'conforme']);
  assert.equal(e.linhas[1].recontagem, 'corrigida');
  assert.equal(e.falta, 5 + 1, 'a tolerância muda a classificação, não apaga a falta');
  assert.equal(again.get().params.tolerancia, 0);
  // importar: ignora chave repetida
  const imp = C.importReceipts('nf;fornecedor;data;sku;descricao;quantidade;custo_unitario\n900;Novo;01/12/2026;Z1;Z;1;1\n', []);
  assert.deepEqual(again.import(imp.receipts.concat(imp.receipts)), { added: 1, skipped: 1 });
  assert.equal(again.get().receipts.length, 38);
  assert.equal(again.remove(id), true);
  assert.equal(again.remove(id), false);
  assert.equal(again.clear().receipts.length, 0);
  assert.equal(again.reset().receipts.length, 36);
  assert.deepEqual(again.get().params, C.DEFAULT_PARAMS);
});

test('createStore descarta dados gravados inválidos e parâmetros fora da faixa', () => {
  const mem = memory();
  const good = C.demoReceipts(HOJE)[0];
  mem.setItem(C.KEY, JSON.stringify({ receipts: [good, { nf: 'x' }, Object.assign({}, good)], params: { meta: 500 } }));
  const s = C.createStore(mem, HOJE);
  const st = s.load();
  assert.equal(st.receipts.length, 1, 'inválido e repetido saem');
  assert.deepEqual(st.params, C.DEFAULT_PARAMS);
  mem.setItem(C.KEY, '{não é json');
  assert.equal(C.createStore(mem, HOJE).load().receipts.length, 36);
});
