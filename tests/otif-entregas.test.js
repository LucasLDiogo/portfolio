'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../apps/otif-entregas/otif.js');

const TODAY = '2026-12-19';
const P = { meta: 95, faixa: 5, tolPrazo: 0, tolQtd: 0 };
function order(over) {
  return Object.assign({ pedido: 'P1', cliente: 'Cliente Exemplo 001', transportadora: 'Rota Exemplo Cargas', uf: 'SP',
    prometida: '2026-12-10', entrega: '2026-12-10', qtdPedida: 100, qtdEntregue: 100, causa: '' }, over);
}
function memory() { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, dump: m }; }

test('datas: aceita AAAA-MM-DD e DD/MM/AAAA e rejeita datas impossíveis', () => {
  assert.equal(C.parseDate('2026-12-05'), '2026-12-05');
  assert.equal(C.parseDate('05/12/2026'), '2026-12-05');
  assert.equal(C.parseDate(' 5/1/2026 '), '2026-01-05');
  assert.equal(C.parseDate('31/02/2026'), null);
  assert.equal(C.parseDate('2026-13-01'), null);
  assert.equal(C.parseDate('29/02/2028'), '2028-02-29');
  assert.equal(C.parseDate('29/02/2027'), null);
  assert.equal(C.parseDate('12/2026'), null);
  assert.equal(C.parseDate(''), null);
});

test('diferença de dias atravessa horário de verão e virada de ano sem erro de fuso', () => {
  assert.equal(C.diffDays('2026-12-30', '2027-01-02'), 3);
  assert.equal(C.diffDays('2026-10-31', '2026-11-02'), 2);
  assert.equal(C.diffDays('2026-12-10', '2026-12-08'), -2);
  assert.equal(C.weekStart('2026-12-20'), '2026-12-14'); // domingo pertence à semana que começou na segunda
  assert.equal(C.weekStart('2026-12-14'), '2026-12-14');
});

test('números aceitam vírgula decimal e separador de milhar', () => {
  assert.equal(C.parseNumber('1.234,5'), 1234.5);
  assert.equal(C.parseNumber('12,5'), 12.5);
  assert.equal(C.parseNumber('12.5'), 12.5);
  assert.equal(C.parseNumber('1.200'), 1200);
  assert.equal(C.parseNumber(''), null);
  assert.ok(Number.isNaN(C.parseNumber('abc')));
});

test('situação: perfeito, atrasado, incompleto, atrasado e incompleto', () => {
  assert.equal(C.evaluate(order(), P, TODAY).status, 'perfeito');
  assert.equal(C.evaluate(order({ entrega: '2026-12-08' }), P, TODAY).status, 'perfeito'); // adiantado conta no prazo
  assert.equal(C.evaluate(order({ entrega: '2026-12-11' }), P, TODAY).status, 'atrasado');
  assert.equal(C.evaluate(order({ qtdEntregue: 99 }), P, TODAY).status, 'incompleto');
  const both = C.evaluate(order({ entrega: '2026-12-13', qtdEntregue: 50 }), P, TODAY);
  assert.equal(both.status, 'atrasado_incompleto');
  assert.equal(both.delayDays, 3);
  assert.equal(both.failure, true);
});

test('tolerâncias de prazo e de quantidade mudam a classificação no limite exato', () => {
  const late1 = order({ entrega: '2026-12-11' });
  assert.equal(C.evaluate(late1, { ...P, tolPrazo: 1 }, TODAY).onTime, true);
  assert.equal(C.evaluate(order({ entrega: '2026-12-12' }), { ...P, tolPrazo: 1 }, TODAY).onTime, false);
  assert.equal(C.evaluate(order({ qtdEntregue: 98 }), { ...P, tolQtd: 2 }, TODAY).complete, true);
  assert.equal(C.evaluate(order({ qtdEntregue: 97.9 }), { ...P, tolQtd: 2 }, TODAY).complete, false);
  assert.equal(C.evaluate(order({ qtdEntregue: 120 }), P, TODAY).complete, true); // entregar a mais não é incompleto
});

test('pedido sem entrega fica em aberto e só vence depois da data prometida + tolerância', () => {
  const open = order({ entrega: null, qtdEntregue: null, prometida: '2026-12-19' });
  assert.equal(C.evaluate(open, P, TODAY).status, 'aberto');
  const old = order({ entrega: null, qtdEntregue: null, prometida: '2026-12-17' });
  assert.equal(C.evaluate(old, P, TODAY).status, 'aberto_vencido');
  assert.equal(C.evaluate(old, P, TODAY).delayDays, 2);
  assert.equal(C.evaluate(old, { ...P, tolPrazo: 2 }, TODAY).status, 'aberto');
});

test('OTIF, OT e IF contam só os entregues; em aberto fica fora do denominador', () => {
  const list = [
    order({ pedido: 'A' }), order({ pedido: 'B' }), order({ pedido: 'C' }),
    order({ pedido: 'D', entrega: '2026-12-12' }),
    order({ pedido: 'E', qtdEntregue: 10, causa: 'estoque' }),
    order({ pedido: 'F', entrega: null, qtdEntregue: null, prometida: '2026-12-01' })
  ];
  const s = C.summarize(list, P, TODAY);
  assert.equal(s.entregues, 5);
  assert.equal(s.perfeitos, 3);
  assert.equal(s.otif, 60);
  assert.equal(s.ot, 80);
  assert.equal(s.if, 80);
  assert.equal(s.vencidos, 1);
  assert.equal(s.falhas, 2);
  assert.equal(s.falhasSemCausa, 1); // D não tem causa
  assert.equal(s.atrasoMedio, 2);
  assert.equal(s.level, 'critico');
  assert.equal(s.faltam, 2); // ceil(5 × 0,95 − 3) = ceil(1,75)
});

test('nível: ok na meta, atenção dentro da faixa, crítico abaixo, sem dados sem entregues', () => {
  assert.equal(C.level(95, 95, 5), 'ok');
  assert.equal(C.level(94.99, 95, 5), 'atencao');
  assert.equal(C.level(90, 95, 5), 'atencao');
  assert.equal(C.level(89.9, 95, 5), 'critico');
  assert.equal(C.level(null, 95, 5), 'sem-dados');
  const empty = C.summarize([order({ entrega: null, qtdEntregue: null })], P, TODAY);
  assert.equal(empty.otif, null);
  assert.equal(empty.level, 'sem-dados');
  assert.equal(empty.faltam, null);
  assert.equal(C.summarize(Array.from({ length: 20 }, (_, i) => order({ pedido: 'X' + i })), P, TODAY).faltam, 0);
});

test('validação do cadastro: campos obrigatórios, UF, quantidades, causa e pedido único', () => {
  const bad = C.validateOrder({ pedido: '', cliente: '', transportadora: '', uf: 'S', prometida: '31/02/2026', qtdPedida: '0', causa: 'Chuva forte' }, { today: TODAY });
  const fields = bad.errors.map((e) => e.field).sort();
  assert.deepEqual(fields, ['causa', 'cliente', 'pedido', 'prometida', 'qtdPedida', 'transportadora', 'uf']);
  assert.match(C.validateOrder({ ...order(), pedido: 'x'.repeat(31), prometida: '10/12/2026' }).errors[0].message, /30 caracteres/);
  assert.equal(C.validateOrder({ ...order(), uf: 'XX' }).ok, false);
  const dup = C.validateOrder({ ...order(), pedido: ' p1 ' }, { ids: ['P1'] });
  assert.match(dup.errors[0].message, /Já existe/);
  assert.equal(C.validateOrder({ ...order() }, { ids: ['P1'], ignoreId: 'P1' }).ok, true); // edição do próprio pedido
  assert.equal(C.validateOrder({ ...order(), entrega: '2026-12-20' }, { today: TODAY }).ok, false); // entrega no futuro
  assert.equal(C.validateOrder({ ...order(), qtdEntregue: '-1' }).ok, false);
  assert.equal(C.validateOrder({ ...order(), entrega: '', qtdEntregue: '5' }).ok, false);
});

test('qtd entregue vazia com data de entrega assume a quantidade pedida; causa aceita id ou texto', () => {
  const v = C.validateOrder({ ...order(), entrega: '12/12/2026', qtdEntregue: '', qtdPedida: '1.200', causa: 'atraso EM transito', uf: 'pr' });
  assert.equal(v.ok, true);
  assert.equal(v.order.qtdEntregue, 1200);
  assert.equal(v.order.entrega, '2026-12-12');
  assert.equal(v.order.causa, 'transito');
  assert.equal(v.order.uf, 'PR');
  assert.equal(C.validateOrder({ ...order(), causa: 'estoque' }).order.causa, 'estoque');
});

test('parâmetros validados: meta 1–100, faixa 0–50, prazo inteiro 0–10, quantidade 0–20%', () => {
  assert.equal(C.validateParams({ meta: '92,5', faixa: '3', tolPrazo: '1', tolQtd: '2' }).ok, true);
  assert.equal(C.validateParams({ meta: '92,5' }).params.meta, 92.5);
  assert.equal(C.validateParams({ meta: 0 }).ok, false);
  assert.equal(C.validateParams({ meta: 101 }).ok, false);
  assert.equal(C.validateParams({ faixa: 51 }).ok, false);
  assert.equal(C.validateParams({ tolPrazo: 1.5 }).ok, false);
  assert.equal(C.validateParams({ tolPrazo: 11 }).ok, false);
  assert.equal(C.validateParams({ tolQtd: 21 }).ok, false);
  assert.equal(C.validateParams({ meta: 'abc' }).errors[0].field, 'meta');
});

test('Pareto por causa e por responsável, com acumulado chegando a 100%', () => {
  const list = [
    order({ pedido: 'A', entrega: '2026-12-11', causa: 'transito' }),
    order({ pedido: 'B', entrega: '2026-12-11', causa: 'transito' }),
    order({ pedido: 'C', entrega: '2026-12-11', causa: 'coleta' }),
    order({ pedido: 'D', qtdEntregue: 1, causa: 'estoque' }),
    order({ pedido: 'E', qtdEntregue: 1 }),
    order({ pedido: 'F', causa: 'estoque' }) // perfeito: causa ignorada
  ];
  const byCause = C.pareto(list, P, TODAY);
  assert.equal(byCause.total, 5);
  assert.deepEqual(byCause.rows.map((r) => [r.key, r.count]), [['transito', 2], ['coleta', 1], ['estoque', 1], ['_sem', 1]]);
  assert.equal(byCause.rows[0].pct, 40);
  assert.equal(Math.round(byCause.rows.at(-1).cumPct), 100);
  const byOwner = C.pareto(list, P, TODAY, 'responsavel');
  assert.deepEqual(byOwner.rows.map((r) => [r.label, r.count]), [['Transportadora', 3], ['Planejamento', 1], ['Sem responsável', 1]]);
});

test('ranking por transportadora vem do pior para o melhor e separa falha da transportadora de falha interna', () => {
  const list = [
    order({ pedido: 'A', transportadora: 'Boa' }), order({ pedido: 'B', transportadora: 'Boa' }),
    order({ pedido: 'C', transportadora: 'Ruim', entrega: '2026-12-12', causa: 'transito' }),
    order({ pedido: 'D', transportadora: 'Ruim', qtdEntregue: 5, causa: 'separacao' }),
    order({ pedido: 'E', transportadora: 'Ruim' }),
    order({ pedido: 'F', transportadora: 'Nova', entrega: null, qtdEntregue: null, prometida: '2026-12-25' })
  ];
  const r = C.byCarrier(list, P, TODAY);
  assert.deepEqual(r.map((x) => x.transportadora), ['Ruim', 'Boa', 'Nova']);
  assert.equal(Math.round(r[0].otif), 33);
  assert.equal(r[0].falhasTransportadora, 1);
  assert.equal(r[0].falhasOutras, 1);
  assert.equal(r[2].otif, null);
});

test('tendência semanal agrupa pela semana da data prometida e preenche semanas vazias', () => {
  const list = [
    order({ pedido: 'A', prometida: '2026-11-30', entrega: '2026-11-30' }), // segunda
    order({ pedido: 'B', prometida: '2026-12-06', entrega: '2026-12-08' }), // domingo, mesma semana, atrasado
    order({ pedido: 'C', prometida: '2026-12-16', entrega: '2026-12-16' })
  ];
  const w = C.weekly(list, P, TODAY);
  assert.deepEqual(w.map((x) => x.start), ['2026-11-30', '2026-12-07', '2026-12-14']);
  assert.deepEqual(w.map((x) => x.otif), [50, null, 100]);
});

test('filtros: período, transportadora, UF, situação, falhas sem causa e busca sem acento', () => {
  const list = [
    order({ pedido: 'A', uf: 'RS', prometida: '2026-12-01', entrega: '2026-12-01' }),
    order({ pedido: 'B', entrega: '2026-12-12', causa: 'transito' }),
    order({ pedido: 'C', qtdEntregue: 3, transportadora: 'Via Fictícia Log' }),
    order({ pedido: 'D', entrega: null, qtdEntregue: null, prometida: '2026-12-15' })
  ];
  const ids = (f) => C.filterOrders(list, f, P, TODAY).map((o) => o.pedido);
  assert.deepEqual(ids({ de: '2026-12-05' }), ['B', 'C', 'D']);
  assert.deepEqual(ids({ ate: '2026-12-05' }), ['A']);
  assert.deepEqual(ids({ uf: 'RS' }), ['A']);
  assert.deepEqual(ids({ transportadora: 'Via Fictícia Log' }), ['C']);
  assert.deepEqual(ids({ situacao: 'falhas' }), ['B', 'C']);
  assert.deepEqual(ids({ situacao: 'sem-causa' }), ['C']);
  assert.deepEqual(ids({ situacao: 'aberto_vencido' }), ['D']);
  assert.deepEqual(ids({ q: 'ficticia' }), ['C']);
  assert.deepEqual(ids({ q: 'transito' }), ['B']);
});

test('CSV: lê ; ou , com aspas, BOM, quebra de linha dentro de aspas e linhas vazias', () => {
  assert.deepEqual(C.parseCSV('\uFEFFa;b;c\r\n1;"x;y";"diz ""oi"""\r\n\r\n'), [['a', 'b', 'c'], ['1', 'x;y', 'diz "oi"']]);
  assert.deepEqual(C.parseCSV('a,b\n"linha\nquebrada",2'), [['a', 'b'], ['linha\nquebrada', '2']]);
});

test('importação: aceita as linhas boas e devolve as ruins com número da linha e motivo', () => {
  const existing = [order({ pedido: 'JA-EXISTE' })];
  const csv = [
    'Pedido;Cliente;Transportadora;UF;Data prometida;Data entrega;Qtd pedida;Qtd entregue;Causa',
    'N1;Cliente Exemplo 010;Rota Exemplo Cargas;SP;10/12/2026;11/12/2026;100;;Atraso em trânsito',
    'N2;Cliente Exemplo 011;Rota Exemplo Cargas;sc;2026-12-10;;"1.200";;',
    'N3;Cliente Exemplo 012;Rota Exemplo Cargas;SP;31/02/2026;;10;;',
    '',
    'JA-EXISTE;Cliente Exemplo 013;Rota Exemplo Cargas;SP;10/12/2026;;10;;',
    'N1;Cliente Exemplo 014;Rota Exemplo Cargas;SP;10/12/2026;;10;;',
    'N5;Cliente Exemplo 015;Rota Exemplo Cargas;SP;10/12/2026;10/12/2026;10;8;chuva'
  ].join('\r\n');
  const r = C.importOrders(csv, existing, TODAY);
  assert.deepEqual(r.added.map((o) => o.pedido), ['N1', 'N2']);
  assert.equal(r.added[0].qtdEntregue, 100);
  assert.equal(r.added[1].qtdPedida, 1200);
  assert.deepEqual(r.errors.map((e) => e.line), [4, 6, 7, 8]);
  assert.match(r.errors[0].motivo, /Data prometida inválida/);
  assert.match(r.errors[1].motivo, /Já existe/);
  assert.match(r.errors[2].motivo, /Já existe/); // duplicado dentro do próprio arquivo
  assert.match(r.errors[3].motivo, /Causa não reconhecida/);
});

test('importação recusa cabeçalho sem colunas obrigatórias e aceita o modelo baixado', () => {
  const r = C.importOrders('pedido,cliente\nA,B', [], TODAY);
  assert.equal(r.added.length, 0);
  assert.match(r.errors[0].motivo, /transportadora/);
  const tpl = C.importOrders(C.templateCSV(TODAY), [], TODAY);
  assert.equal(tpl.errors.length, 0);
  assert.equal(tpl.added.length, 4);
});

test('exportação: BOM, ;, vírgula decimal, colunas calculadas e fórmulas neutralizadas', () => {
  const csv = C.exportOrders([
    order({ pedido: '=HYPERLINK("x")', cliente: '+Cliente', entrega: '2026-12-12', qtdPedida: 10.5, qtdEntregue: 10.5, causa: 'transito' })
  ], P, TODAY);
  assert.ok(csv.startsWith('\uFEFFpedido;cliente;'));
  const line = csv.split('\r\n')[1];
  assert.ok(line.startsWith(`"'=HYPERLINK(""x"")";'+Cliente;`));
  assert.match(line, /;10,5;10,5;Atraso em trânsito;Atrasado;2;Não;Sim;Transportadora$/);
  assert.equal(C.csvCell(-3), '-3');
  assert.equal(C.csvCell('-3'), '-3');
  assert.equal(C.csvCell('@soma'), "'@soma");
  assert.equal(C.csvCell('\tx'), "'\tx");
});

test('escapeHtml neutraliza marcação digitada', () => {
  assert.equal(C.escapeHtml('<img src=x onerror="a">&\''), '&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;');
});

test('cenário fictício é determinístico e tem uma transportadora claramente pior', () => {
  const a = C.demoOrders(TODAY), b = C.demoOrders(TODAY);
  assert.deepEqual(a, b);
  assert.ok(a.length >= 150 && a.length <= 175);
  assert.ok(a.every((o) => C.validateOrder(o, { today: TODAY }).ok));
  assert.equal(new Set(a.map((o) => o.pedido)).size, a.length);
  const rank = C.byCarrier(a, P, TODAY);
  assert.equal(rank.length, 5);
  assert.equal(rank[0].transportadora, 'Via Fictícia Log');
  assert.ok(rank[1].otif - rank[0].otif >= 5);
  const s = C.summarize(a, P, TODAY);
  assert.ok(s.vencidos > 0 && s.abertos > s.vencidos);
  assert.ok(s.falhasSemCausa > 0);
});

test('store: grava, edita, exclui, importa, limpa e sobrevive sem storage', () => {
  const storage = memory();
  const now = Date.UTC(2026, 11, 19, 15);
  const s = C.createStore(storage, () => now).init();
  const n = s.orders().length;
  assert.ok(n > 100);
  assert.equal(s.add({ ...order({ pedido: 'NOVO-1' }) }).ok, true);
  assert.equal(s.add({ ...order({ pedido: 'NOVO-1' }) }).ok, false);
  assert.equal(s.update('novo-1', { ...order({ pedido: 'NOVO-2', uf: 'RJ' }) }).ok, true);
  const again = C.createStore(storage, () => now).init();
  assert.equal(again.orders().find((o) => o.pedido === 'NOVO-2').uf, 'RJ');
  assert.equal(again.remove('NOVO-2'), true);
  assert.equal(again.remove('NOVO-2'), false);
  assert.equal(again.setParams({ meta: 120 }).ok, false);
  assert.equal(again.setParams({ meta: 90 }).ok, true);
  assert.equal(again.params().meta, 90);
  again.clear();
  assert.equal(C.createStore(storage, () => now).init().orders().length, 0); // lista vazia continua vazia
  again.reset();
  assert.equal(again.orders().length, n);
  assert.equal(again.params().meta, 95);

  const broken = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); } };
  const mem = C.createStore(broken, () => now).init();
  assert.equal(mem.persistent, false);
  assert.equal(mem.add({ ...order({ pedido: 'MEM-1' }) }).ok, true);
  assert.ok(mem.orders().some((o) => o.pedido === 'MEM-1'));
});
