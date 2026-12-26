'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../apps/cubagem-carga/cubagem.js');

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b} (±${tol})`);
function memory() { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; }
const HOJE = '2026-12-26';
const P100 = { meta: 85, faixa: 10, fatorCubagem: 300, aproveitamento: 100 };
// baú de teste: 10 × 2 × 2 m = 40 m³, 10.000 kg, R$ 1.000 por viagem
const BOX = { id: 'box', nome: 'Baú teste', comprimento: 10, largura: 2, altura: 2, capacidade: 10000, custo: 1000 };
const vol = (o) => Object.assign({ descricao: 'Caixa', quantidade: 1, comprimento: 100, largura: 100, altura: 100, peso: 10, empilhavel: true }, o);

test('volume geométrico, peso real, peso cubado e taxável', () => {
  const t = C.loadTotals([vol({ quantidade: 10, comprimento: 100, largura: 50, altura: 40, peso: 20 })], 300);
  near(t.volume, 2); assert.equal(t.pesoReal, 200);
  near(t.pesoCubado, 600); near(t.pesoTaxavel, 600); // cubado vence
  const t2 = C.loadTotals([vol({ quantidade: 10, comprimento: 100, largura: 50, altura: 40, peso: 80 })], 300);
  assert.equal(t2.pesoTaxavel, 800); // real vence
  near(C.loadTotals([vol({ quantidade: 10, comprimento: 100, largura: 50, altura: 40 })], 167).pesoCubado, 334); // fator editável
  assert.equal(C.loadTotals([], 300).volume, 0);
  near(C.itemVolume(vol({ quantidade: 3, comprimento: 120, largura: 100, altura: 150 })), 5.4);
});

test('volume útil do baú aplica o aproveitamento', () => {
  near(C.bodyVolume(BOX), 40);
  near(C.usableVolume(BOX, 90), 36);
  near(C.usableVolume(BOX), 36); // padrão 90%
});

test('não empilhável ocupa a coluna inteira: usa a altura do baú', () => {
  const emp = vol({ quantidade: 2, altura: 50 });
  const nao = vol({ quantidade: 2, altura: 50, empilhavel: false });
  near(C.effectiveVolume([emp], BOX), 1);   // 2 × 1 × 1 × 0,5
  near(C.effectiveVolume([nao], BOX), 4);   // 2 × 1 × 1 × 2,0 (altura do baú)
  near(C.effectiveVolume([emp, nao], BOX), 5);
  // o mesmo volume não empilhável pesa mais num baú mais alto
  near(C.effectiveVolume([nao], Object.assign({}, BOX, { altura: 2.7 })), 5.4);
  // geométrico continua o mesmo nos totais
  near(C.loadTotals([nao]).volume, 1);
});

test('encaixe: altura, piso e giro de 90° no piso', () => {
  assert.equal(C.fitProblem(vol({ altura: 200 }), BOX), null);          // igual à altura cabe
  assert.equal(C.fitProblem(vol({ altura: 200.5 }), BOX), 'altura');
  assert.equal(C.fitProblem(vol({ comprimento: 1001 }), BOX), 'piso');
  // 150 × 900 cm não entra de frente (900 > 200 de largura), mas girado sim
  assert.equal(C.fitProblem(vol({ comprimento: 150, largura: 900 }), BOX), null);
  assert.equal(C.fitProblem(vol({ comprimento: 250, largura: 250 }), BOX), 'piso');
  assert.equal(C.fits(vol({ comprimento: 1000, largura: 200 }), BOX), true);
});

test('viagens = teto da razão, mínimo 1 (1,0 → 1; 1,0001 → 2)', () => {
  assert.equal(C.tripsFor(0), 1);
  assert.equal(C.tripsFor(0.3), 1);
  assert.equal(C.tripsFor(1), 1);
  assert.equal(C.tripsFor(1.0001), 2);
  assert.equal(C.tripsFor(2.5), 3);
  assert.equal(C.tripsFor(0.1 * 3 / 0.3), 1); // 1,0000000000000002 não vira 2
  const cheio = C.evaluate([vol({ quantidade: 10, peso: 1000 })], BOX, P100);
  assert.equal(cheio.viagens, 1); near(cheio.pctPeso, 100); near(cheio.pctEfetiva, 100); near(cheio.custoVazio, 0);
  const passou = C.evaluate([vol({ quantidade: 10, peso: 1000.01 })], BOX, P100);
  assert.equal(passou.viagens, 2); near(passou.pctEfetiva, 50.0005);
});

test('limitante, ocupação por viagem e custos', () => {
  // 8 m³ e 6.000 kg num baú de 40 m³ / 10.000 kg (aproveitamento 100%)
  const e = C.evaluate([vol({ quantidade: 8, peso: 750 })], BOX, P100);
  near(e.razaoPeso, 0.6); near(e.razaoVolume, 0.2);
  assert.equal(e.limitante, 'peso'); assert.equal(e.viagens, 1);
  near(e.pctEfetiva, 60); near(e.custoVazio, 400);
  near(e.custoM3, 125); near(e.custoKg, 1000 / 6000);
  // leve e volumoso: 50 m³ → volume limita, 2 viagens de 62,5%
  const v = C.evaluate([vol({ quantidade: 50, peso: 5 })], BOX, P100);
  assert.equal(v.limitante, 'volume'); assert.equal(v.viagens, 2);
  near(v.pctVolume, 62.5); near(v.pctPeso, 1.25); near(v.custo, 2000); near(v.custoVazio, 750);
  // com aproveitamento de 90% o mesmo volume ocupa mais do útil
  near(C.evaluate([vol({ quantidade: 18 })], BOX, { aproveitamento: 90 }).pctVolume, 50);
});

test('sugestão: menor custo; empate → maior ocupação; empate → menor capacidade', () => {
  const vols = [vol({ quantidade: 4, peso: 500 })]; // 4 m³, 2.000 kg
  const a = { id: 'a', nome: 'A', comprimento: 10, largura: 2, altura: 2, capacidade: 10000, custo: 900 };
  const b = { id: 'b', nome: 'B', comprimento: 5, largura: 2, altura: 2, capacidade: 4000, custo: 600 };
  const c = { id: 'c', nome: 'C', comprimento: 5, largura: 2, altura: 2, capacidade: 3000, custo: 600 };
  const d = { id: 'd', nome: 'D', comprimento: 5, largura: 2, altura: 2, capacidade: 2500, custo: 600 };
  const ev = (list) => list.map((x) => C.evaluate(vols, x, P100));
  assert.equal(C.suggest(ev([a, b])).id, 'b'); // mais barato
  // B e C custam igual; C fica mais cheio (2.000/3.000 > 2.000/4.000)
  assert.equal(C.suggest(ev([a, b, c])).id, 'c');
  // D e E: mesmo custo e mesma ocupação (volume limita em 40%): vence a menor capacidade
  const e2 = { id: 'e', nome: 'E', comprimento: 5, largura: 2, altura: 2, capacidade: 9000, custo: 600 };
  const f2 = { id: 'f', nome: 'F', comprimento: 5, largura: 2, altura: 2, capacidade: 8000, custo: 600 };
  const big = [vol({ quantidade: 4, peso: 100 })];
  assert.equal(C.suggest([e2, f2].map((x) => C.evaluate(big, x, P100))).id, 'f');
  // inviável nunca é sugerido, mesmo mais barato
  const curto = { id: 'g', nome: 'G', comprimento: 0.9, largura: 2, altura: 2, capacidade: 99999, custo: 1 };
  assert.equal(C.suggest(ev([a, curto])).id, 'a');
  assert.equal(C.suggest(ev([curto])), null);
});

test('carga: escolhido inviável, nenhum viável, sem volumes e catálogo vazio', () => {
  const veics = C.demoVehicles();
  const tubo = vol({ descricao: 'Tubo 5 m', comprimento: 500, largura: 30, altura: 30 });
  const r = C.analyzeLoad({ codigo: 'X', destino: 'D', dataSaida: HOJE, veiculo: 'vei-vuc', volumes: [tubo] }, veics, C.DEFAULT_PARAMS);
  assert.equal(r.status, 'nao_cabe');
  assert.equal(r.sugerido.nome, '3/4');
  assert.match(r.motivo, /Tubo 5 m.*VUC.*Sugerido: 3\/4/);
  assert.equal(r.planejada, false); assert.equal(r.custo, null);
  const longo = vol({ descricao: 'Viga 16 m', comprimento: 1600, largura: 30, altura: 30 });
  const r2 = C.analyzeLoad({ codigo: 'Y', destino: 'D', dataSaida: HOJE, veiculo: '', volumes: [tubo, longo] }, veics, C.DEFAULT_PARAMS);
  assert.equal(r2.status, 'nao_cabe'); assert.equal(r2.sugerido, null);
  assert.match(r2.motivo, /Viga 16 m.*nenhum veículo/);
  const alto = vol({ descricao: 'Tanque', altura: 280 });
  assert.equal(C.evaluate([alto], veics[4]).problemas[0].motivo, 'altura');
  assert.equal(C.analyzeLoad({ codigo: 'Z', destino: 'D', dataSaida: HOJE, volumes: [] }, veics).status, 'sem_volumes');
  assert.match(C.analyzeLoad({ codigo: 'W', destino: 'D', dataSaida: HOJE, volumes: [tubo] }, []).motivo, /Catálogo de veículos vazio/);
});

test('níveis do indicador nos limites (meta 85, faixa 10)', () => {
  assert.equal(C.level(85, 85, 10), 'ok');
  assert.equal(C.level(100, 85, 10), 'ok');
  assert.equal(C.level(84.999, 85, 10), 'atencao');
  assert.equal(C.level(75, 85, 10), 'atencao');
  assert.equal(C.level(74.999, 85, 10), 'critico');
  assert.equal(C.level(null, 85, 10), 'vazio');
  assert.equal(C.level(0, 0, 0), 'ok');
  // a carga segue o mesmo corte
  const st = (pesoUnit) => C.analyzeLoad({ codigo: 'A', destino: 'D', dataSaida: HOJE, volumes: [vol({ quantidade: 10, peso: pesoUnit })] }, [BOX], P100).status;
  assert.equal(st(850), 'ok'); assert.equal(st(849.9), 'atencao'); assert.equal(st(750), 'atencao'); assert.equal(st(749.9), 'critico');
});

test('indicador = Σ razão ÷ Σ viagens; espaço vazio e economia só de cargas planejadas', () => {
  const small = { id: 's', nome: 'Pequeno', comprimento: 5, largura: 2, altura: 2, capacidade: 3000, custo: 600 };
  const cargas = [
    { codigo: 'A', destino: 'Demo A', dataSaida: HOJE, veiculo: '', volumes: [vol({ quantidade: 15, peso: 1000 })] },      // 1,5 BOX → 2 viagens
    { codigo: 'B', destino: 'Demo B', dataSaida: HOJE, veiculo: 'box', volumes: [vol({ quantidade: 2, peso: 1000 })] },    // escolhido caro: 20%
    { codigo: 'C', destino: 'Demo C', dataSaida: HOJE, veiculo: '', volumes: [vol({ descricao: 'Longo', comprimento: 1200 })] } // não cabe
  ];
  const rows = C.analyze(cargas, [BOX, small], P100);
  assert.equal(rows[0].usado.id, 'box'); assert.equal(rows[0].viagens, 2); near(rows[0].pctEfetiva, 75);
  assert.equal(rows[1].origem, 'escolhido'); assert.equal(rows[1].sugerido.id, 's');
  near(rows[1].economia, 400); // 1.000 − 600
  assert.equal(rows[2].status, 'nao_cabe');
  const s = C.summary(rows, P100);
  assert.equal(s.planejadas, 2); assert.equal(s.viagens, 3);
  near(s.pctOcupacao, (1.5 + 0.2) / 3 * 100);
  near(s.custoVazio, 2000 * 0.25 + 1000 * 0.8);
  near(s.economia, 400); assert.equal(s.cargasEconomia, 1);
  assert.equal(s.naoCabe, 1); assert.deepEqual(s.limitante, { peso: 2, volume: 0 });
  assert.equal(s.nivel, 'critico'); assert.match(s.alerta, /^Crítico: ocupação média de 56,7%/);
  assert.equal(C.summary([], P100).nivel, 'vazio');
  // escolher o mais barato não gera economia
  const r = C.analyzeLoad(Object.assign({}, cargas[1], { veiculo: 's' }), [BOX, small], P100);
  assert.equal(r.economia, 0);
});

test('cenário fictício: mix de situações, economia possível e consolidação', () => {
  const veics = C.demoVehicles(), cargas = C.demoLoads(HOJE);
  assert.equal(cargas.length, 14);
  const rows = C.analyze(cargas, veics, C.DEFAULT_PARAMS);
  const s = C.summary(rows, C.DEFAULT_PARAMS);
  for (const k of C.STATUS_ORDER) assert.ok(s.counts[k] >= 1, k);
  assert.ok(s.limitante.peso >= 2 && s.limitante.volume >= 2);
  assert.ok(rows.some((r) => r.planejada && r.usado.viagens > 1));
  assert.ok(rows.some((r) => r.totais.naoEmpilhaveis > 0));
  const caro = rows.find((r) => r.economia > 0);
  assert.equal(caro.codigo, 'CG-DEMO-06'); near(caro.economia, 3200 - 1700);
  assert.equal(rows.find((r) => r.codigo === 'CG-DEMO-08').status, 'nao_cabe');
  near(s.pctOcupacao, 74.7958, 1e-3); assert.equal(s.nivel, 'critico');
  const cons = C.consolidation(rows, cargas, veics, C.DEFAULT_PARAMS);
  assert.ok(cons.length >= 1);
  const c0 = cons[0];
  assert.deepEqual(c0.cargas, ['CG-DEMO-01', 'CG-DEMO-03', 'CG-DEMO-04']);
  assert.equal(c0.custoAntes, 2500); assert.equal(c0.custoDepois, 1200); assert.equal(c0.economia, 1300);
  // usar o sugerido na carga 06 tira a economia e melhora o indicador
  const c06 = cargas.map((c) => (c.codigo === 'CG-DEMO-06' ? Object.assign({}, c, { veiculo: '' }) : c));
  const s2 = C.summary(C.analyze(c06, veics, C.DEFAULT_PARAMS), C.DEFAULT_PARAMS);
  assert.equal(s2.economia, 0); assert.ok(s2.pctOcupacao > s.pctOcupacao);
});

test('filtros: busca sem acento, período, situação e veículo', () => {
  const rows = C.analyze(C.demoLoads(HOJE), C.demoVehicles(), C.DEFAULT_PARAMS);
  assert.deepEqual(C.filterRows(rows, { busca: 'demo-07' }).map((r) => r.codigo), ['CG-DEMO-07']);
  assert.equal(C.filterRows(rows, { busca: 'REGIAO NORTE' }).length, 3);
  const d1 = C.addDays(HOJE, 1);
  assert.equal(C.filterRows(rows, { de: d1, ate: d1 }).length, 4);
  assert.equal(C.filterRows(rows, { de: C.addDays(HOJE, 5) }).length, 2);
  assert.ok(C.filterRows(rows, { status: 'critico' }).every((r) => r.status === 'critico'));
  assert.deepEqual(C.filterRows(rows, { veiculo: 'vei-carreta' }).map((r) => r.codigo), ['CG-DEMO-06', 'CG-DEMO-10']);
  assert.deepEqual(C.filterRows(rows, { veiculo: 'vei-vuc' }).map((r) => r.codigo).sort(), ['CG-DEMO-03', 'CG-DEMO-04', 'CG-DEMO-08']);
  assert.equal(C.filterRows(rows, {}).length, 14);
});

test('validação de volume, carga, veículo e parâmetros (limites)', () => {
  const ok = C.validateVolume({ descricao: ' Palete ', quantidade: '3', comprimento: '120', largura: '100', altura: '150,5', peso: '1.234,5', empilhavel: 'Não' });
  assert.equal(ok.ok, true); assert.equal(ok.value.altura, 150.5); assert.equal(ok.value.peso, 1234.5); assert.equal(ok.value.empilhavel, false);
  const bad = C.validateVolume({ descricao: '', quantidade: '2,5', comprimento: 0, largura: -1, altura: 'x', peso: 0, empilhavel: 'talvez' });
  assert.deepEqual(bad.errors.map((e) => e.field).sort(), ['altura', 'comprimento', 'descricao', 'empilhavel', 'largura', 'peso', 'quantidade']);
  assert.match(bad.errors.find((e) => e.field === 'quantidade').message, /inteiro/);
  assert.equal(C.validateVolume({ descricao: 'a', quantidade: 0, comprimento: 1, largura: 1, altura: 1, peso: 1, empilhavel: 'S' }).ok, false);
  for (const [txt, n] of [['3.000', 3000], ['12.000', 12000], ['1.234,5', 1234.5], ['2.45', 2.45], ['2,45', 2.45], ['0.5', 0.5], ['1.2.3', NaN], ['', NaN]]) {
    if (Number.isNaN(n)) assert.ok(Number.isNaN(C.parseNumber(txt)), txt); else assert.equal(C.parseNumber(txt), n, txt);
  }
  for (const [txt, b] of [['S', true], ['sim', true], ['1', true], ['n', false], ['NÃO', false], ['0', false]]) assert.equal(C.parseBool(txt), b, txt);
  const cg = C.validateCarga({ codigo: ' cg-1 ', destino: 'Demo', dataSaida: '31/12/2026', veiculo: '' }, ['CG-2'], null, ['v1']);
  assert.equal(cg.ok, true); assert.equal(cg.value.codigo, 'CG-1'); assert.equal(cg.value.dataSaida, '2026-12-31');
  const cgBad = C.validateCarga({ codigo: 'cg-2', destino: '', dataSaida: '31/02/2026', veiculo: 'nao-existe' }, ['CG-2'], null, ['v1']);
  assert.deepEqual(cgBad.errors.map((e) => e.field), ['codigo', 'destino', 'dataSaida', 'veiculo']);
  assert.equal(C.validateCarga({ codigo: 'CG-2', destino: 'D', dataSaida: HOJE }, ['CG-2'], 'CG-2', []).ok, true); // edição
  const vOk = C.validateVehicle({ nome: 'Novo', comprimento: '6,2', largura: 2.4, altura: 2.5, capacidade: 5000, custo: 0 }, ['VUC'], null);
  assert.equal(vOk.ok, true); assert.equal(vOk.value.comprimento, 6.2);
  const vBad = C.validateVehicle({ nome: 'vuc', comprimento: 0, largura: 2, altura: 6, capacidade: -1, custo: -5 }, ['VUC'], null);
  assert.deepEqual(vBad.errors.map((e) => e.field), ['nome', 'comprimento', 'altura', 'capacidade', 'custo']);
  assert.equal(C.validateVehicle({ nome: 'VUC', comprimento: 4, largura: 2, altura: 2, capacidade: 1, custo: 1 }, ['VUC'], 'VUC').ok, true);
  const prm = (o) => C.validateParams(Object.assign({}, C.DEFAULT_PARAMS, o));
  assert.equal(prm({ meta: 0, faixa: 100, fatorCubagem: 1000, aproveitamento: 50 }).ok, true);
  assert.equal(prm({ meta: 100, aproveitamento: 100 }).ok, true);
  for (const o of [{ meta: -1 }, { meta: 100.1 }, { faixa: 101 }, { fatorCubagem: 0 }, { fatorCubagem: 1000.5 }, { aproveitamento: 49.9 }, { aproveitamento: 101 }, { meta: 'x' }]) {
    assert.equal(prm(o).ok, false, JSON.stringify(o));
  }
});

test('parseCSV: ; ou ,, aspas, aspas escapadas, BOM e CRLF', () => {
  const a = C.parseCSV('\uFEFFa;b;c\r\n1;"x;y";"diz ""oi"""\r\n\r\n2;3;4\r\n');
  assert.equal(a.sep, ';');
  assert.deepEqual(a.rows.map((r) => [...r]), [['a', 'b', 'c'], ['1', 'x;y', 'diz "oi"'], ['2', '3', '4']]);
  assert.deepEqual(a.rows.map((r) => r.line), [1, 2, 4]);
  const b = C.parseCSV('a,b\n"1,5",2');
  assert.equal(b.sep, ','); assert.deepEqual([...b.rows[1]], ['1,5', '2']);
});

test('importação: agrupa por carga, erros com linha e motivo, recusa código existente', () => {
  const H = 'carga;destino;data_saida;descricao;quantidade;comprimento_cm;largura_cm;altura_cm;peso_kg;empilhavel\n';
  const csv = '\uFEFF' + H
    + 'CG-A;Demo A;28/12/2026;Caixa;10;60;40;40;12,5;S\n'          // 2
    + 'CG-A;Demo A;28/12/2026;"Palete ""PBR""; frágil";2;120;100;150;400;não\n' // 3
    + 'CG-B;Demo B;29/12/2026;Caixa;0;60;40;40;10;S\n'             // 4: quantidade 0
    + 'CG-B;Demo B;29/12/2026;Caixa;5;60;40;40;10;S\n'             // 5
    + 'CG-C;Demo C;30/12/2026;Fardo;3;100;50;40;30;talvez\n'       // 6: empilhável inválido
    + 'CG-DEMO-01;Demo;30/12/2026;Caixa;1;10;10;10;1;S\n'          // 7: já existe
    + 'CG-D;Demo D;31/12/2026;Caixa;1;10;10;10;1;1\n'              // 8
    + 'CG-D;Outro destino;31/12/2026;Caixa;1;10;10;10;1;0\n'       // 9: destino diferente
    + 'CG-E;Demo E;2026-12-31;Rolo;1;10;10;10;1,5;N\n';            // 10
  const r = C.importCSV(csv, ['CG-DEMO-01']);
  assert.deepEqual(r.cargas.map((c) => c.codigo), ['CG-A', 'CG-E']);
  assert.equal(r.cargas[0].volumes.length, 2);
  assert.equal(r.cargas[0].volumes[1].descricao, 'Palete "PBR"; frágil');
  assert.equal(r.cargas[0].volumes[1].empilhavel, false);
  assert.equal(r.cargas[0].volumes[0].peso, 12.5);
  assert.equal(r.cargas[1].dataSaida, '2026-12-31');
  const lines = r.errors.map((e) => e.line);
  assert.deepEqual(lines, [4, 4, 6, 7, 8, 9]);
  assert.match(r.errors[0].message, /Quantidade precisa ser pelo menos 1/);
  assert.match(r.errors.find((e) => e.line === 6).message, /Empilhável/);
  assert.match(r.errors.find((e) => e.line === 7).message, /já existe no plano e não foi alterada/);
  assert.match(r.errors.find((e) => e.line === 9).message, /diferente da primeira linha .* \(linha 8\)/);
  // vírgula como separador, colunas fora de ordem
  const r2 = C.importCSV('empilhavel,peso_kg,carga,destino,data_saida,descricao,quantidade,comprimento_cm,largura_cm,altura_cm\nS,"2,5",cg-x,Demo X,01/01/2027,Caixa,4,50,40,30\n', []);
  assert.equal(r2.errors.length, 0); assert.equal(r2.cargas[0].codigo, 'CG-X'); assert.equal(r2.cargas[0].volumes[0].peso, 2.5);
  assert.match(C.importCSV('carga;destino\nA;B', []).errors[0].message, /Faltam colunas/);
  assert.match(C.importCSV('', []).errors[0].message, /vazio/);
  const t = C.importCSV(C.templateCSV(HOJE), []);
  assert.equal(t.errors.length, 0); assert.equal(t.cargas.length, 2);
});

test('CSV exportado: BOM, ;, vírgula decimal, fórmulas neutralizadas e negativos preservados', () => {
  assert.equal(C.csvCell(1234.5), '1234,5');
  assert.equal(C.csvCell(-3), '-3');
  assert.equal(C.csvCell('-3,5'), '-3,5');
  assert.equal(C.csvCell('-12'), '-12');
  assert.equal(C.csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  for (const c of ['+1+1', '-A1', '@soma', '\tx', '\rx']) {
    const out = C.csvCell(c);
    assert.equal(out[0] === '"' ? out[1] : out[0], "'", JSON.stringify(c));
  }
  assert.equal(C.csvCell('a;b'), '"a;b"');
  assert.equal(C.csvCell(true), 'S');
  const rows = C.analyze(C.demoLoads(HOJE), C.demoVehicles(), C.DEFAULT_PARAMS);
  const plan = C.exportPlan(rows);
  assert.ok(plan.startsWith('\uFEFFcarga;destino;data_saida;veiculo;'));
  const lines = plan.trim().split('\r\n');
  assert.equal(lines.length, 15);
  assert.ok(lines[0].includes('ocupacao_efetiva_pct;limitante;custo_rs;custo_espaco_vazio_rs'));
  assert.match(lines.find((l) => l.startsWith('CG-DEMO-02;')), /;Truck;sugerido;1;10600;/);
  const comp = C.exportComparison(rows[0]);
  assert.equal(comp.trim().split('\r\n').length, 6);
  assert.match(comp, /CG-DEMO-01;Toco;S;/);
});

test('escapeHtml neutraliza texto digitado', () => {
  assert.equal(C.escapeHtml('<img src=x onerror="a">&\''), '&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;');
  assert.equal(C.escapeHtml(null), '');
});

test('store: CRUD de cargas, volumes e veículos, escolha, importação, parâmetros, restaurar e apagar', () => {
  const storage = memory();
  const s = C.createStore(storage, HOJE);
  const st0 = s.load();
  assert.equal(st0.cargas.length, 14); assert.equal(st0.veiculos.length, 5);
  assert.equal(s.addCarga({ codigo: 'cg-novo', destino: 'Demo', dataSaida: '30/12/2026' }).ok, true);
  assert.equal(s.addCarga({ codigo: 'CG-NOVO', destino: 'Demo', dataSaida: '30/12/2026' }).ok, false); // repetido
  const av = s.addVolume('CG-NOVO', { descricao: 'Palete', quantidade: 2, comprimento: 120, largura: 100, altura: 150, peso: 500, empilhavel: 'N' });
  assert.equal(av.ok, true);
  const vid = av.value.id;
  assert.equal(s.updateVolume('CG-NOVO', vid, { descricao: 'Palete', quantidade: 3, comprimento: 120, largura: 100, altura: 150, peso: 500, empilhavel: 'N' }).ok, true);
  assert.equal(s.addVolume('CG-NOVO', { descricao: '', quantidade: 1 }).ok, false);
  assert.equal(C.createStore(storage, HOJE).load().cargas.find((c) => c.codigo === 'CG-NOVO').volumes[0].quantidade, 3); // persiste
  assert.equal(s.escolherVeiculo('CG-NOVO', 'vei-truck').ok, true);
  assert.equal(s.escolherVeiculo('CG-NOVO', 'inexistente').ok, false);
  assert.equal(s.updateCarga('CG-NOVO', { codigo: 'CG-NOVO-2', destino: 'Demo 2', dataSaida: HOJE, veiculo: 'vei-truck' }).ok, true);
  assert.equal(s.get().cargas.find((c) => c.codigo === 'CG-NOVO-2').volumes.length, 1); // volumes acompanham
  // veículo: cadastrar, editar, excluir (cargas que o usavam voltam ao sugerido)
  const nv = s.addVeiculo({ nome: 'Rodotrem demo', comprimento: 20, largura: 2.5, altura: 2.8, capacidade: 40000, custo: 5000 });
  assert.equal(nv.ok, true);
  assert.equal(s.addVeiculo({ nome: 'rodotrem DEMO', comprimento: 1, largura: 1, altura: 1, capacidade: 1, custo: 1 }).ok, false);
  assert.equal(s.updateVeiculo('vei-truck', { nome: 'Truck', comprimento: 9, largura: 2.45, altura: 2.7, capacidade: 14000, custo: 1800 }).ok, true);
  assert.equal(s.get().veiculos.find((v) => v.id === 'vei-truck').capacidade, 14000);
  const rm = s.removeVeiculo('vei-truck');
  assert.equal(rm.ok, true); assert.equal(rm.afetadas, 1);
  assert.equal(s.get().cargas.find((c) => c.codigo === 'CG-NOVO-2').veiculo, '');
  assert.equal(s.removeVeiculo('vei-truck').ok, false);
  // importação acrescenta e recusa código existente
  const imp = s.importCargas([{ codigo: 'CG-IMP', destino: 'D', dataSaida: HOJE, volumes: [{ descricao: 'a', quantidade: 1, comprimento: 1, largura: 1, altura: 1, peso: 1, empilhavel: true }] },
    { codigo: 'CG-DEMO-01', destino: 'D', dataSaida: HOJE, volumes: [] }]);
  assert.deepEqual(imp, { added: ['CG-IMP'], refused: ['CG-DEMO-01'] });
  assert.equal(s.get().cargas.find((c) => c.codigo === 'CG-DEMO-01').volumes.length, 2); // intocada
  assert.equal(s.removeVolume('CG-NOVO-2', vid), true);
  assert.equal(s.removeVolume('CG-NOVO-2', vid), false);
  assert.equal(s.removeCarga('CG-NOVO-2'), true);
  assert.equal(s.removeCarga('CG-NOVO-2'), false);
  assert.equal(s.setParams({ meta: '80,5', fatorCubagem: '250' }).ok, true);
  assert.equal(s.get().params.meta, 80.5);
  assert.equal(s.setParams({ aproveitamento: 40 }).ok, false);
  assert.equal(s.get().params.aproveitamento, 90);
  const cl = s.clear();
  assert.equal(cl.cargas.length, 0); assert.equal(cl.veiculos.length, 0); assert.equal(cl.params.meta, 80.5);
  assert.equal(C.createStore(storage, HOJE).load().cargas.length, 0); // vazio continua vazio
  const rs = s.reset();
  assert.equal(rs.cargas.length, 14); assert.equal(rs.params.meta, 85);
  assert.equal(s.storageOk(), true);
});

test('store funciona sem storage, com storage que lança erro e com JSON quebrado', () => {
  const broken = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('cheio'); } };
  const s = C.createStore(broken, HOJE);
  assert.equal(s.load().cargas.length, 14);
  assert.equal(s.storageOk(), false);
  assert.equal(s.addCarga({ codigo: 'M', destino: 'D', dataSaida: HOJE }).ok, true);
  assert.equal(s.get().cargas.length, 15);
  const none = C.createStore(null, HOJE);
  assert.equal(none.load().cargas.length, 14); assert.equal(none.storageOk(), false);
  assert.equal(none.addVeiculo({ nome: 'X', comprimento: 1, largura: 1, altura: 1, capacidade: 1, custo: 1 }).ok, true);
  const bad = memory(); bad.setItem(C.KEY, '{json quebrado');
  const sb = C.createStore(bad, HOJE);
  assert.equal(sb.load().cargas.length, 14); assert.equal(sb.storageOk(), true);
  // dados adulterados são filtrados na carga
  const dirty = memory();
  dirty.setItem(C.KEY, JSON.stringify({ veiculos: [{ id: 'a', nome: 'A', comprimento: 5, largura: 2, altura: 2, capacidade: 1000, custo: 100 }, { id: 'b', nome: '', comprimento: -1 }],
    cargas: [{ codigo: 'OK', destino: 'D', dataSaida: HOJE, veiculo: 'b', volumes: [{ id: 'v', descricao: 'x', quantidade: -1 }] }, { codigo: '', destino: '' }], params: { meta: 500 } }));
  const sd = C.createStore(dirty, HOJE).load();
  assert.equal(sd.veiculos.length, 1); assert.equal(sd.cargas.length, 1);
  assert.equal(sd.cargas[0].veiculo, ''); assert.equal(sd.cargas[0].volumes.length, 0); assert.equal(sd.params.meta, 85);
});

test('demonstração determinística e relativa à data base', () => {
  assert.deepEqual(C.demoLoads(HOJE), C.demoLoads(HOJE));
  const a = C.demoLoads('2026-12-26'), b = C.demoLoads('2027-03-01');
  assert.equal(a[0].dataSaida, '2026-12-27'); assert.equal(b[0].dataSaida, '2027-03-02');
  assert.equal(a[13].dataSaida, '2027-01-01');
  assert.ok(a.every((c) => /^CG-DEMO-\d{2}$/.test(c.codigo) && /Demo|Loja Demo/.test(c.destino)));
  assert.ok(a.every((c) => c.volumes.every((v) => C.validateVolume(v).ok)));
  assert.ok(C.demoVehicles().every((v) => C.validateVehicle(v, [], null).ok));
  const ids = a.flatMap((c) => c.volumes.map((v) => v.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(C.createStore(memory(), '2027-03-01').load().cargas[0].dataSaida, '2027-03-02');
});
