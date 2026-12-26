/* ============================================================================
   Conferência Cega — regras e contas do recebimento
   ----------------------------------------------------------------------------
   Funções puras (sem tela) para cadastro de recebimentos (NF), contagem cega,
   recontagem, classificação de divergências, indicadores, ranking de
   fornecedores, filtros, CSV e o armazenamento da demonstração. Roda no
   navegador (window.ConferenciaCore) e no Node (module.exports), onde é
   testado com node:test. Fornecedores, NFs e SKUs são fictícios e gerados
   aqui, de forma determinística.
   ========================================================================== */
(function (root) {
  'use strict';

  var KEY = 'conferencia-cega-v1';
  var DAY_MS = 86400000;
  var EPS = 1e-9;
  var MAX_QTD = 999999;
  var MAX_LINHAS = 200;

  var DEFAULT_PARAMS = {
    meta: 95,        // % mínimo de NF perfeita
    faixa: 5,        // p.p. abaixo da meta ainda tratados como atenção
    tolerancia: 0,   // % do esperado aceito como falta/sobra sem divergência (por linha)
    nfsMinimas: 3    // NFs concluídas para um fornecedor entrar em alerta
  };

  var STATUS = {
    aguardando: { label: 'Aguardando conferência', short: 'Aguardando' },
    recontagem: { label: 'Em recontagem', short: 'Recontagem' },
    concluido: { label: 'Concluído', short: 'Concluído' }
  };
  var STATUS_ORDER = ['aguardando', 'recontagem', 'concluido'];

  // Resultado da linha. A ordem de TYPE_ORDER desempata o "tipo principal".
  var TYPES = {
    falta: { label: 'Falta', div: true },
    avaria: { label: 'Avaria', div: true },
    sobra: { label: 'Sobra', div: true },
    nao_previsto: { label: 'Não previsto', div: true },
    conforme: { label: 'Conforme', div: false }
  };
  var TYPE_ORDER = ['falta', 'avaria', 'sobra', 'nao_previsto', 'conforme'];
  var DIV_TYPES = ['falta', 'avaria', 'sobra', 'nao_previsto'];

  function round(n, d) { var f = Math.pow(10, d || 0); return Math.round((n + (n >= 0 ? EPS : -EPS)) * f) / f; }
  function fmt(n, d) { return round(n, d).toFixed(d).replace('.', ','); }
  function str(v) { return v === undefined || v === null ? '' : String(v); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ----------------------------------------------------------- textos ---- */

  /** Tira espaços das pontas e junta espaços repetidos. */
  function normText(v) { return str(v).replace(/\s+/g, ' ').trim(); }
  /** Chave de comparação: sem acento, minúscula, espaços normalizados. */
  function keyText(v) { return normText(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  /** Chave única do recebimento: NF + fornecedor. */
  function receiptKey(nf, fornecedor) { return str(nf) + '|' + keyText(fornecedor); }

  /** NF: só dígitos, até 9, sem zeros à esquerda. */
  function parseNf(v) {
    var s = str(v).trim();
    if (!s) return { ok: false, message: 'Informe o número da NF.' };
    if (!/^\d+$/.test(s)) return { ok: false, message: 'O número da NF aceita só dígitos.' };
    if (s.length > 9) return { ok: false, message: 'O número da NF tem no máximo 9 dígitos.' };
    var n = s.replace(/^0+/, '');
    if (!n) return { ok: false, message: 'O número da NF não pode ser zero.' };
    return { ok: true, value: n };
  }

  /** Data DD/MM/AAAA ou AAAA-MM-DD → 'AAAA-MM-DD'; null se inválida. */
  function parseDate(v) {
    var s = str(v).trim(), m, y, mo, d;
    if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
    else if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else return null;
    var dt = new Date(Date.UTC(y, mo - 1, d));
    if (y < 1900 || dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }
  function isoToDay(iso) { var p = iso.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / DAY_MS; }
  function dayToIso(n) {
    var dt = new Date(n * DAY_MS);
    return dt.getUTCFullYear() + '-' + String(dt.getUTCMonth() + 1).padStart(2, '0') + '-' + String(dt.getUTCDate()).padStart(2, '0');
  }
  function addDays(iso, n) { return dayToIso(isoToDay(iso) + n); }
  /** 'AAAA-MM-DD' → 'DD/MM/AAAA'. */
  function formatDate(iso) { var p = str(iso).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : str(iso); }
  /** Data local de hoje em 'AAAA-MM-DD'. */
  function todayIso() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /** Número com vírgula ou ponto decimal; NaN quando inválido. */
  function parseNumber(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    var s = str(v).trim().replace(/\s/g, '');
    if (!s) return NaN;
    if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    else if (s.indexOf(',') >= 0) s = s.replace(',', '.');
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
    return Number(s);
  }

  /**
   * Quantidade inteira digitada. Campo em branco NÃO vira zero.
   * Devolve { blank: true } | { ok: true, value } | { ok: false, message }.
   */
  function parseQty(v) {
    if (typeof v === 'number') {
      if (!isFinite(v)) return { ok: false, message: 'informe um número inteiro.' };
      if (v < 0) return { ok: false, message: 'não pode ser negativa.' };
      if (Math.floor(v) !== v) return { ok: false, message: 'use número inteiro (sem casas decimais).' };
      if (v > MAX_QTD) return { ok: false, message: 'no máximo ' + MAX_QTD + '.' };
      return { ok: true, value: v };
    }
    var s = str(v).trim();
    if (!s) return { blank: true };
    if (/^-\s*\d/.test(s)) return { ok: false, message: 'não pode ser negativa.' };
    if (/^\d+[.,]\d+$/.test(s)) return { ok: false, message: 'use número inteiro (sem casas decimais).' };
    if (!/^\d+$/.test(s)) return { ok: false, message: 'informe um número inteiro.' };
    var n = Number(s);
    if (n > MAX_QTD) return { ok: false, message: 'no máximo ' + MAX_QTD + '.' };
    return { ok: true, value: n };
  }

  /** SKU: maiúsculo, letras, dígitos e . _ - / (até 30). */
  function parseSku(v) {
    var s = str(v).trim().toUpperCase();
    if (!s) return { ok: false, message: 'Informe o SKU.' };
    if (s.length > 30) return { ok: false, message: 'O SKU tem no máximo 30 caracteres.' };
    if (!/^[A-Z0-9][A-Z0-9._\/-]*$/.test(s)) return { ok: false, message: 'O SKU aceita letras, números e . _ - / (sem espaço nem acento).' };
    return { ok: true, value: s };
  }

  /* --------------------------------------------------- recebimento ---- */

  /**
   * Valida um recebimento (formulário ou CSV). `existingKeys` são as chaves
   * NF|fornecedor já cadastradas. Linhas totalmente em branco são ignoradas.
   * Campos de erro: nf, fornecedor, data, linhas, l{i}-sku, l{i}-descricao,
   * l{i}-esperado, l{i}-custo (i = índice original da linha).
   */
  function validateReceipt(raw, existingKeys) {
    raw = raw || {};
    var errors = [];
    var nf = parseNf(raw.nf);
    if (!nf.ok) errors.push({ field: 'nf', message: nf.message });
    var fornecedor = normText(raw.fornecedor);
    if (!fornecedor) errors.push({ field: 'fornecedor', message: 'Informe o fornecedor.' });
    else if (fornecedor.length > 80) errors.push({ field: 'fornecedor', message: 'O nome do fornecedor tem no máximo 80 caracteres.' });
    var data = parseDate(raw.data);
    if (!str(raw.data).trim()) errors.push({ field: 'data', message: 'Informe a data da NF.' });
    else if (!data) errors.push({ field: 'data', message: 'Data inválida. Use DD/MM/AAAA ou AAAA-MM-DD.' });
    if (nf.ok && fornecedor && (existingKeys || []).indexOf(receiptKey(nf.value, fornecedor)) >= 0) {
      errors.push({ field: 'nf', message: 'A NF ' + nf.value + ' de ' + fornecedor + ' já está cadastrada.' });
    }
    var linhas = [], seen = {};
    (raw.linhas || []).forEach(function (l, i) {
      l = l || {};
      if (!str(l.sku).trim() && !str(l.descricao).trim() && !str(l.esperado).trim() && !str(l.custo).trim()) return;
      var p = 'l' + i + '-';
      var sku = parseSku(l.sku);
      if (!sku.ok) errors.push({ field: p + 'sku', message: sku.message });
      else if (seen[sku.value] !== undefined) errors.push({ field: p + 'sku', message: 'SKU ' + sku.value + ' repetido nesta NF (linha ' + (seen[sku.value] + 1) + ').' });
      else seen[sku.value] = i;
      var descricao = normText(l.descricao);
      if (!descricao) errors.push({ field: p + 'descricao', message: 'Informe a descrição.' });
      else if (descricao.length > 120) errors.push({ field: p + 'descricao', message: 'A descrição tem no máximo 120 caracteres.' });
      var q = parseQty(l.esperado), esperado = null;
      if (q.blank) errors.push({ field: p + 'esperado', message: 'Informe a quantidade da NF.' });
      else if (!q.ok) errors.push({ field: p + 'esperado', message: 'Quantidade da NF: ' + q.message });
      else if (q.value <= 0) errors.push({ field: p + 'esperado', message: 'A quantidade da NF precisa ser maior que zero.' });
      else esperado = q.value;
      var custo = str(l.custo).trim() === '' ? 0 : parseNumber(l.custo);
      if (isNaN(custo)) errors.push({ field: p + 'custo', message: 'Custo unitário: informe um número.' });
      else if (custo < 0) errors.push({ field: p + 'custo', message: 'O custo unitário não pode ser negativo.' });
      linhas.push({ sku: sku.value, descricao: descricao, esperado: esperado, custo: isNaN(custo) ? 0 : round(custo, 4), naoPrevisto: false, recontar: false, c1: null, c2: null });
    });
    if (!linhas.length) errors.push({ field: 'linhas', message: 'Inclua pelo menos uma linha com SKU, descrição e quantidade.' });
    else if (linhas.length > MAX_LINHAS) errors.push({ field: 'linhas', message: 'Uma NF pode ter no máximo ' + MAX_LINHAS + ' linhas.' });
    if (errors.length) return { ok: false, value: null, errors: errors };
    return {
      ok: true, errors: [],
      value: { id: receiptKey(nf.value, fornecedor), nf: nf.value, fornecedor: fornecedor, data: data, status: 'aguardando', tolerancia: null, linhas: linhas }
    };
  }

  /* -------------------------------------------------------- contas ---- */

  /** Unidades de tolerância da linha: piso(esperado × tolerância% / 100). */
  function toleranceUnits(esperado, tolPct) { return Math.floor(round(esperado * (tolPct || 0) / 100, 6)); }

  /**
   * Classifica uma linha. Ordem: não previsto → avaria → falta → sobra → conforme.
   * Falta e sobra só divergem quando passam da tolerância em unidades.
   */
  function classify(esperado, boa, avaria, tolPct, naoPrevisto) {
    var total = boa + avaria;
    var falta = Math.max(0, esperado - total);
    var sobra = Math.max(0, total - esperado);
    var tolUn = toleranceUnits(esperado, tolPct);
    var resultado = naoPrevisto || esperado === 0 ? 'nao_previsto'
      : avaria > 0 ? 'avaria'
      : falta > tolUn ? 'falta'
      : sobra > tolUn ? 'sobra'
      : 'conforme';
    return { total: total, falta: falta, sobra: sobra, avaria: avaria, tolUn: tolUn, resultado: resultado };
  }

  function sameCount(a, b) { return !!a && !!b && a.boa === b.boa && a.avaria === b.avaria; }

  /** Avalia uma linha com a contagem que prevalece (2ª, se houver; senão 1ª). */
  function evalLine(line, tolPct) {
    var fin = line.c2 || line.c1;
    if (!fin) return null;
    var c = classify(line.esperado, fin.boa, fin.avaria, tolPct, line.naoPrevisto);
    return {
      sku: line.sku, descricao: line.descricao, esperado: line.esperado, custo: line.custo, naoPrevisto: !!line.naoPrevisto,
      c1: line.c1, c2: line.c2, boa: fin.boa, avaria: fin.avaria, total: c.total, falta: c.falta, sobra: c.sobra, tolUn: c.tolUn,
      resultado: c.resultado, divergente: TYPES[c.resultado].div,
      recontado: !!line.c2,
      recontagem: line.c2 ? (sameCount(line.c1, line.c2) ? 'confirmada' : 'corrigida') : null,
      primeiraOk: !line.c2 || sameCount(line.c1, line.c2),
      unidadesDiv: c.falta + c.sobra + c.avaria,
      valor: round((c.falta + c.avaria) * line.custo, 2)
    };
  }

  /** Avalia o recebimento inteiro com a tolerância gravada na conferência. */
  function evaluateReceipt(r) {
    var tol = r.tolerancia === null || r.tolerancia === undefined ? 0 : r.tolerancia;
    var porTipo = {}; TYPE_ORDER.forEach(function (t) { porTipo[t] = 0; });
    var out = { linhas: [], divergentes: 0, porTipo: porTipo, esperado: 0, unidadesDiv: 0, falta: 0, sobra: 0, avaria: 0, valor: 0, primeiraOk: 0, recontadas: 0, perfeita: null, concluido: r.status === 'concluido' };
    r.linhas.forEach(function (l) {
      out.esperado += l.esperado;
      var e = evalLine(l, tol);
      if (!e) return;
      out.linhas.push(e);
      porTipo[e.resultado]++;
      if (e.divergente) out.divergentes++;
      out.unidadesDiv += e.unidadesDiv; out.falta += e.falta; out.sobra += e.sobra; out.avaria += e.avaria;
      out.valor += e.valor;
      if (e.primeiraOk) out.primeiraOk++;
      if (e.recontado) out.recontadas++;
    });
    out.valor = round(out.valor, 2);
    if (out.concluido) out.perfeita = out.divergentes === 0;
    return out;
  }

  /** Estado do indicador: ok se ≥ meta, atenção se ≥ meta − faixa, crítico abaixo. */
  function level(pct, meta, faixa) {
    if (pct === null || pct === undefined) return 'vazio';
    if (pct >= meta - EPS) return 'ok';
    if (pct >= meta - faixa - EPS) return 'atencao';
    return 'critico';
  }

  /* ----------------------------------------------------- contagem ---- */

  function countErrors(prefix, label, input) {
    var errors = [], value = {};
    [['boa', 'Quantidade boa'], ['avaria', 'Quantidade avariada']].forEach(function (k) {
      var q = parseQty(input ? input[k[0]] : undefined);
      if (q.blank) errors.push({ field: prefix + k[0], message: k[1] + ' de ' + label + ': campo em branco. Se não chegou nada, digite 0.' });
      else if (!q.ok) errors.push({ field: prefix + k[0], message: k[1] + ' de ' + label + ': ' + q.message });
      else value[k[0]] = q.value;
    });
    return { errors: errors, value: errors.length ? null : value };
  }

  /**
   * 1ª contagem cega. `input.counts[i]` = { boa, avaria } da linha i (todas
   * as linhas da NF); `input.extras` = itens não previstos { sku, descricao,
   * boa, avaria }. Campos de erro: l{i}-boa, l{i}-avaria, x{j}-sku, x{j}-boa...
   * Devolve o recebimento novo: 'recontagem' se alguma linha divergiu
   * (só essas ficam com recontar = true) ou 'concluido' direto.
   */
  function applyFirstCount(receipt, input, tolPct) {
    if (!receipt || receipt.status !== 'aguardando') return { ok: false, errors: [{ field: 'status', message: 'Esta NF não está aguardando a 1ª contagem.' }] };
    input = input || {};
    var tol = tolPct === undefined ? DEFAULT_PARAMS.tolerancia : tolPct;
    var errors = [], r = clone(receipt);
    var counts = input.counts || [];
    r.linhas.forEach(function (l, i) {
      var c = countErrors('l' + i + '-', l.sku, counts[i]);
      errors = errors.concat(c.errors);
      l.c1 = c.value; l.c2 = null; l.recontar = false;
    });
    var inNf = {}; r.linhas.forEach(function (l) { inNf[l.sku] = true; });
    var seen = {};
    (input.extras || []).forEach(function (x, j) {
      x = x || {};
      var p = 'x' + j + '-';
      var sku = parseSku(x.sku);
      if (!sku.ok) errors.push({ field: p + 'sku', message: 'Item não previsto: ' + sku.message });
      else if (inNf[sku.value]) errors.push({ field: p + 'sku', message: 'O SKU ' + sku.value + ' já está na NF: conte na linha dele.' });
      else if (seen[sku.value]) errors.push({ field: p + 'sku', message: 'O SKU ' + sku.value + ' foi incluído duas vezes como não previsto.' });
      else seen[sku.value] = true;
      var descricao = normText(x.descricao) || 'Item não previsto';
      if (descricao.length > 120) errors.push({ field: p + 'descricao', message: 'A descrição tem no máximo 120 caracteres.' });
      var c = countErrors(p, sku.ok ? sku.value : 'item não previsto ' + (j + 1), x);
      errors = errors.concat(c.errors);
      if (c.value && c.value.boa + c.value.avaria <= 0) errors.push({ field: p + 'boa', message: 'Item não previsto ' + (sku.ok ? sku.value : j + 1) + ': a quantidade (boa + avariada) precisa ser maior que zero.' });
      r.linhas.push({ sku: sku.value, descricao: descricao, esperado: 0, custo: 0, naoPrevisto: true, recontar: false, c1: c.value, c2: null });
    });
    if (errors.length) return { ok: false, errors: errors, value: null };
    r.tolerancia = tol;
    var rec = [];
    r.linhas.forEach(function (l, i) {
      var e = evalLine(l, tol);
      if (e.divergente) { l.recontar = true; rec.push(i); }
    });
    r.status = rec.length ? 'recontagem' : 'concluido';
    return { ok: true, errors: [], value: r, recount: rec };
  }

  /**
   * Recontagem (2ª contagem, ainda cega) só das linhas com recontar = true.
   * A 2ª prevalece. Item não previsto que zera na recontagem sai da NF.
   */
  function applyRecount(receipt, input) {
    if (!receipt || receipt.status !== 'recontagem') return { ok: false, errors: [{ field: 'status', message: 'Esta NF não está em recontagem.' }] };
    input = input || {};
    var errors = [], r = clone(receipt), counts = input.counts || [];
    r.linhas.forEach(function (l, i) {
      if (!l.recontar) return;
      var c = countErrors('l' + i + '-', l.sku, counts[i]);
      errors = errors.concat(c.errors);
      l.c2 = c.value;
    });
    if (errors.length) return { ok: false, errors: errors, value: null };
    var removed = [];
    r.linhas = r.linhas.filter(function (l) {
      if (l.naoPrevisto && l.c2 && l.c2.boa + l.c2.avaria === 0) { removed.push(l.sku); return false; }
      return true;
    });
    r.status = 'concluido';
    return { ok: true, errors: [], value: r, removed: removed };
  }

  /* ---------------------------------------------------- indicadores ---- */

  function pct(n, d) { return d > 0 ? n / d * 100 : null; }

  /** Painel: % NF perfeita e secundários (só recebimentos concluídos). */
  function summary(receipts, params) {
    var p = Object.assign({}, DEFAULT_PARAMS, params || {});
    var s = {
      total: receipts.length, aguardando: 0, recontagem: 0, concluidas: 0, perfeitas: 0,
      linhas: 0, conformes: 0, esperado: 0, unidadesDiv: 0, valor: 0, primeiraOk: 0, recontadas: 0, porTipo: {}
    };
    TYPE_ORDER.forEach(function (t) { s.porTipo[t] = 0; });
    receipts.forEach(function (r) {
      if (r.status !== 'concluido') { s[r.status]++; return; }
      var e = evaluateReceipt(r);
      s.concluidas++;
      if (e.perfeita) s.perfeitas++;
      s.linhas += e.linhas.length;
      s.conformes += e.porTipo.conforme;
      s.esperado += e.esperado;
      s.unidadesDiv += e.unidadesDiv;
      s.valor += e.valor;
      s.primeiraOk += e.primeiraOk;
      s.recontadas += e.recontadas;
      TYPE_ORDER.forEach(function (t) { s.porTipo[t] += e.porTipo[t]; });
    });
    s.valor = round(s.valor, 2);
    s.pctPerfeita = pct(s.perfeitas, s.concluidas);
    s.acuraciaLinhas = pct(s.conformes, s.linhas);
    s.pctUnidadesDiv = pct(s.unidadesDiv, s.esperado);
    s.acuraciaPrimeira = pct(s.primeiraOk, s.linhas);
    s.nivel = level(s.pctPerfeita, p.meta, p.faixa);
    if (s.nivel === 'vazio') s.alerta = 'Nenhuma NF concluída ainda. Conclua uma conferência para medir.';
    else if (s.nivel === 'ok') s.alerta = 'Dentro da meta: ' + fmt(s.pctPerfeita, 1) + '% das NFs concluídas sem divergência (meta ≥ ' + fmt(p.meta, 1) + '%).';
    else if (s.nivel === 'atencao') s.alerta = 'Atenção: ' + fmt(s.pctPerfeita, 1) + '% de NF perfeita, abaixo da meta de ' + fmt(p.meta, 1) + '%, ainda dentro da faixa de ' + fmt(p.faixa, 1) + ' p.p.';
    else s.alerta = 'Crítico: ' + fmt(s.pctPerfeita, 1) + '% de NF perfeita, ' + fmt(p.meta - s.pctPerfeita, 1) + ' p.p. abaixo da meta. Abra ocorrência das NFs divergentes e cobre os fornecedores em alerta.';
    return s;
  }

  /** Ranking por fornecedor (só concluídos), do pior para o melhor % de NF perfeita. */
  function supplierRanking(receipts, params) {
    var p = Object.assign({}, DEFAULT_PARAMS, params || {});
    var by = {};
    receipts.forEach(function (r) {
      if (r.status !== 'concluido') return;
      var k = keyText(r.fornecedor);
      var g = by[k] || (by[k] = { fornecedor: r.fornecedor, nfs: 0, perfeitas: 0, linhas: 0, divergentes: 0, porTipo: { falta: 0, avaria: 0, sobra: 0, nao_previsto: 0 }, valor: 0, ultima: r.data });
      var e = evaluateReceipt(r);
      g.nfs++;
      if (e.perfeita) g.perfeitas++;
      g.linhas += e.linhas.length;
      g.divergentes += e.divergentes;
      DIV_TYPES.forEach(function (t) { g.porTipo[t] += e.porTipo[t]; });
      g.valor += e.valor;
      if (r.data > g.ultima) g.ultima = r.data;
    });
    var list = Object.keys(by).map(function (k) {
      var g = by[k];
      g.valor = round(g.valor, 2);
      g.pctPerfeita = pct(g.perfeitas, g.nfs);
      g.nivel = level(g.pctPerfeita, p.meta, p.faixa);
      g.alerta = g.nfs >= p.nfsMinimas && g.nivel !== 'ok';
      var best = null;
      DIV_TYPES.forEach(function (t) { if (g.porTipo[t] > 0 && (best === null || g.porTipo[t] > g.porTipo[best])) best = t; });
      g.tipoPrincipal = best;
      return g;
    });
    list.sort(function (a, b) {
      return a.pctPerfeita - b.pctPerfeita || b.valor - a.valor || b.nfs - a.nfs || (keyText(a.fornecedor) < keyText(b.fornecedor) ? -1 : 1);
    });
    return list;
  }

  /** Linhas divergentes de NFs concluídas, da mais recente para a mais antiga. */
  function divergences(receipts) {
    var out = [];
    receipts.forEach(function (r) {
      if (r.status !== 'concluido') return;
      evaluateReceipt(r).linhas.forEach(function (e) {
        if (e.divergente) out.push(Object.assign({ id: r.id, nf: r.nf, fornecedor: r.fornecedor, data: r.data }, e));
      });
    });
    out.sort(function (a, b) {
      return (a.data < b.data ? 1 : a.data > b.data ? -1 : 0) || Number(b.nf) - Number(a.nf) || TYPE_ORDER.indexOf(a.resultado) - TYPE_ORDER.indexOf(b.resultado);
    });
    return out;
  }

  /** Ordem da lista: mais recente primeiro, depois NF maior. */
  function byDateDesc(a, b) { return (a.data < b.data ? 1 : a.data > b.data ? -1 : 0) || Number(b.nf) - Number(a.nf) || (a.id < b.id ? -1 : 1); }

  /**
   * Filtros: de/até (AAAA-MM-DD, inclusivos), fornecedor, status,
   * resultado ('perfeita' | 'divergente', só concluídos) e busca q
   * (NF, fornecedor, SKU ou descrição, sem diferenciar acento e maiúscula).
   */
  function filterReceipts(receipts, f) {
    f = f || {};
    var q = keyText(f.q);
    var qNf = q.replace(/^0+(?=\d)/, '');
    var forn = keyText(f.fornecedor);
    return receipts.filter(function (r) {
      if (f.de && r.data < f.de) return false;
      if (f.ate && r.data > f.ate) return false;
      if (forn && keyText(r.fornecedor) !== forn) return false;
      if (f.status && r.status !== f.status) return false;
      if (f.resultado) {
        if (r.status !== 'concluido') return false;
        var perf = evaluateReceipt(r).perfeita;
        if (f.resultado === 'perfeita' && !perf) return false;
        if (f.resultado === 'divergente' && perf) return false;
      }
      if (q) {
        var hit = r.nf.indexOf(qNf) >= 0 || keyText(r.fornecedor).indexOf(q) >= 0 ||
          r.linhas.some(function (l) { return keyText(l.sku).indexOf(q) >= 0 || keyText(l.descricao).indexOf(q) >= 0; });
        if (!hit) return false;
      }
      return true;
    });
  }

  /* ------------------------------------------------------- validação ---- */

  function validateParams(raw) {
    var errors = [], value = {};
    function num(key, label, check, msg, integer) {
      var v = parseNumber(raw[key]);
      if (isNaN(v)) errors.push({ field: key, message: label + ': informe um número.' });
      else if (integer && Math.floor(v) !== v) errors.push({ field: key, message: label + ': use número inteiro.' });
      else if (!check(v)) errors.push({ field: key, message: msg });
      else value[key] = v;
    }
    num('meta', 'Meta', function (v) { return v >= 0 && v <= 100; }, 'A meta precisa estar entre 0% e 100%.');
    num('faixa', 'Faixa de atenção', function (v) { return v >= 0 && v <= 100; }, 'A faixa de atenção precisa estar entre 0 e 100 p.p.');
    num('tolerancia', 'Tolerância', function (v) { return v >= 0 && v <= 20; }, 'A tolerância precisa estar entre 0% e 20%.');
    num('nfsMinimas', 'NFs mínimas', function (v) { return v >= 1 && v <= 100; }, 'NFs mínimas precisa ser um inteiro de 1 a 100.', true);
    return { ok: errors.length === 0, value: errors.length ? null : value, errors: errors };
  }

  /* ------------------------------------------------------------- CSV ---- */

  /** Lê CSV com ; ou , (detectado no cabeçalho), aspas, "" escapado, BOM e CRLF. */
  function parseCSV(text) {
    var s = str(text).replace(/^\uFEFF/, '');
    var first = s.split(/\r?\n/)[0] || '';
    var semi = 0, comma = 0, q = false;
    for (var k = 0; k < first.length; k++) {
      var ch0 = first[k];
      if (ch0 === '"') q = !q; else if (!q && ch0 === ';') semi++; else if (!q && ch0 === ',') comma++;
    }
    var sep = semi >= comma ? ';' : ',';
    var rows = [], row = [], cell = '', inQ = false, line = 1, rowLine = 1;
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (inQ) {
        if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else inQ = false; }
        else { if (ch === '\n') line++; cell += ch; }
      } else if (ch === '"') inQ = true;
      else if (ch === sep) { row.push(cell); cell = ''; }
      else if (ch === '\r') { /* ignora */ }
      else if (ch === '\n') { row.push(cell); row.line = rowLine; rows.push(row); row = []; cell = ''; line++; rowLine = line; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); row.line = rowLine; rows.push(row); }
    return { sep: sep, rows: rows.filter(function (r) { return r.some(function (c) { return str(c).trim() !== ''; }); }) };
  }

  function normalizeHeader(h) {
    return str(h).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }

  var CSV_COLS = ['nf', 'fornecedor', 'data', 'sku', 'descricao', 'quantidade', 'custo_unitario'];
  var CSV_ALIASES = {
    nf: ['nf', 'nota', 'nota_fiscal', 'numero_nf', 'nf_numero', 'n_nf', 'numero_nota', 'num_nf'],
    fornecedor: ['fornecedor', 'emitente', 'nome_fornecedor', 'fornecedor_nome', 'razao_social'],
    data: ['data', 'data_nf', 'data_emissao', 'emissao', 'data_recebimento', 'dt_emissao'],
    sku: ['sku', 'codigo', 'codigo_sku', 'cod_produto', 'codigo_produto', 'item'],
    descricao: ['descricao', 'descricao_produto', 'produto_descricao', 'desc', 'nome_produto'],
    quantidade: ['quantidade', 'qtd', 'qtde', 'quantidade_nf', 'qtd_nf', 'qtd_esperada', 'quantidade_esperada'],
    custo_unitario: ['custo_unitario', 'custo', 'valor_unitario', 'preco_unitario', 'vl_unitario', 'custo_unit']
  };

  /**
   * Importa o aviso de recebimento: nf;fornecedor;data;sku;descricao;quantidade;custo_unitario.
   * Linhas com a mesma NF + fornecedor formam um recebimento. Uma NF com
   * qualquer linha errada fica de fora inteira (para não conferir NF pela metade).
   */
  function importReceipts(text, existingKeys) {
    var parsed = parseCSV(text);
    if (!parsed.rows.length) return { receipts: [], errors: [{ line: 1, message: 'O arquivo está vazio.' }], rejected: [] };
    var header = parsed.rows[0].map(normalizeHeader);
    var map = {};
    CSV_COLS.forEach(function (c) {
      var idx = header.findIndex(function (h) { return CSV_ALIASES[c].indexOf(h) >= 0; });
      if (idx >= 0) map[c] = idx;
    });
    var missing = CSV_COLS.filter(function (c) { return map[c] === undefined; });
    if (missing.length) return { receipts: [], errors: [{ line: parsed.rows[0].line, message: 'Faltam colunas no cabeçalho: ' + missing.join(', ') + '. Baixe o modelo de CSV.' }], rejected: [] };
    if (parsed.rows.length < 2) return { receipts: [], errors: [{ line: parsed.rows[0].line, message: 'O arquivo só tem o cabeçalho, sem nenhuma linha de NF.' }], rejected: [] };
    var groups = {}, order = [], errors = [];
    var keys = existingKeys || [];
    parsed.rows.slice(1).forEach(function (r) {
      var cell = function (c) { return r[map[c]]; };
      var why = [];
      var nf = parseNf(cell('nf'));
      if (!nf.ok) why.push(nf.message);
      var forn = normText(cell('fornecedor'));
      if (!forn) why.push('Fornecedor vazio.');
      else if (forn.length > 80) why.push('Fornecedor com mais de 80 caracteres.');
      var data = parseDate(cell('data'));
      if (!data) why.push('Data inválida (use DD/MM/AAAA ou AAAA-MM-DD).');
      var sku = parseSku(cell('sku'));
      if (!sku.ok) why.push(sku.message);
      var desc = normText(cell('descricao'));
      if (!desc) why.push('Descrição vazia.');
      else if (desc.length > 120) why.push('Descrição com mais de 120 caracteres.');
      var q = parseQty(cell('quantidade'));
      if (q.blank) why.push('Quantidade vazia.');
      else if (!q.ok) why.push('Quantidade inválida: ' + q.message);
      else if (q.value <= 0) why.push('Quantidade inválida: precisa ser maior que zero.');
      var custoRaw = str(cell('custo_unitario')).trim();
      var custo = custoRaw === '' ? 0 : parseNumber(custoRaw);
      if (isNaN(custo)) why.push('Custo unitário não é número.');
      else if (custo < 0) why.push('Custo unitário negativo.');
      var key = nf.ok && forn ? receiptKey(nf.value, forn) : null;
      var g = key ? groups[key] : null;
      if (key && !g) {
        g = groups[key] = { key: key, nf: nf.value, fornecedor: forn, data: data, firstLine: r.line, linhas: [], skus: {}, bad: false };
        order.push(key);
      }
      if (g && data && g.data && data !== g.data) why.push('Data ' + formatDate(data) + ' diferente da primeira linha desta NF (' + formatDate(g.data) + ', linha ' + g.firstLine + ').');
      if (g && !g.data && data) g.data = data;
      if (g && sku.ok && g.skus[sku.value]) why.push('SKU ' + sku.value + ' repetido nesta NF (primeiro na linha ' + g.skus[sku.value] + ').');
      if (why.length) { errors.push({ line: r.line, message: why.join(' ') }); if (g) g.bad = true; return; }
      g.skus[sku.value] = r.line;
      g.linhas.push({ sku: sku.value, descricao: desc, esperado: q.value, custo: round(custo, 4), naoPrevisto: false, recontar: false, c1: null, c2: null });
    });
    var receipts = [], rejected = [];
    order.forEach(function (k) {
      var g = groups[k];
      if (keys.indexOf(k) >= 0) {
        errors.push({ line: g.firstLine, message: 'A NF ' + g.nf + ' de ' + g.fornecedor + ' já está cadastrada.' });
        rejected.push({ nf: g.nf, fornecedor: g.fornecedor, motivo: 'já cadastrada' });
        return;
      }
      if (g.bad || !g.linhas.length) { rejected.push({ nf: g.nf, fornecedor: g.fornecedor, motivo: 'linha com erro' }); return; }
      if (g.linhas.length > MAX_LINHAS) {
        errors.push({ line: g.firstLine, message: 'A NF ' + g.nf + ' tem mais de ' + MAX_LINHAS + ' linhas.' });
        rejected.push({ nf: g.nf, fornecedor: g.fornecedor, motivo: 'linhas demais' });
        return;
      }
      receipts.push({ id: k, nf: g.nf, fornecedor: g.fornecedor, data: g.data, status: 'aguardando', tolerancia: null, linhas: g.linhas });
    });
    errors.sort(function (a, b) { return a.line - b.line; });
    return { receipts: receipts, errors: errors, rejected: rejected };
  }

  /** Célula de CSV: ; como separador, vírgula decimal e fórmulas neutralizadas. */
  function csvCell(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'number') return isFinite(v) ? String(v).replace('.', ',') : '';
    var s = String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = "'" + s;
    if (/[;"\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function toCSV(rows) {
    return '\uFEFF' + rows.map(function (r) { return r.map(csvCell).join(';'); }).join('\r\n') + '\r\n';
  }

  /** Modelo do aviso de recebimento. */
  function templateCSV() {
    return toCSV([CSV_COLS,
      ['4521', 'Fornecedor Exemplo Ltda', '21/12/2026', 'SKU-EXEMPLO-01', 'Garrafa térmica inox 1 L', 24, 64.9],
      ['4521', 'Fornecedor Exemplo Ltda', '21/12/2026', 'SKU-EXEMPLO-02', 'Jarra de vidro 1,5 L', 12, 27.9],
      ['4522', 'Fornecedor Exemplo Ltda', '22/12/2026', 'SKU-EXEMPLO-01', 'Garrafa térmica inox 1 L', 36, 64.9]]);
  }

  /** Divergências (base para ocorrência / nota de débito). */
  function exportDivergences(receipts) {
    return toCSV([['nf', 'fornecedor', 'data', 'sku', 'descricao', 'qtd_nf', 'contado_bom', 'contado_avariado', 'falta', 'sobra', 'resultado', 'recontado', 'valor']]
      .concat(divergences(receipts).map(function (d) {
        return [d.nf, d.fornecedor, formatDate(d.data), d.sku, d.descricao, d.esperado, d.boa, d.avaria, d.falta, d.sobra, TYPES[d.resultado].label,
          d.recontado ? 'sim' : 'não', d.valor];
      })));
  }

  /** Lista de recebimentos com o resultado de cada NF. */
  function exportReceipts(receipts) {
    return toCSV([['nf', 'fornecedor', 'data', 'status', 'linhas', 'qtd_nf', 'linhas_divergentes', 'resultado', 'falta', 'sobra', 'avaria', 'tolerancia_pct', 'valor_falta_avaria']]
      .concat(receipts.slice().sort(byDateDesc).map(function (r) {
        var e = evaluateReceipt(r), done = r.status === 'concluido';
        return [r.nf, r.fornecedor, formatDate(r.data), STATUS[r.status].short, r.linhas.length, e.esperado,
          done ? e.divergentes : '', done ? (e.perfeita ? 'perfeita' : 'divergente') : '',
          done ? e.falta : '', done ? e.sobra : '', done ? e.avaria : '', r.tolerancia === null ? '' : r.tolerancia, done ? e.valor : ''];
      })));
  }

  /** Ranking de fornecedores. */
  function exportRanking(ranking) {
    var LV = { ok: 'ok', atencao: 'atenção', critico: 'crítico', vazio: 'sem dados' };
    return toCSV([['fornecedor', 'nfs', 'nfs_perfeitas', 'pct_nf_perfeita', 'nivel', 'alerta', 'linhas_falta', 'linhas_avaria', 'linhas_sobra', 'linhas_nao_previsto', 'tipo_principal', 'valor_falta_avaria']]
      .concat(ranking.map(function (g) {
        return [g.fornecedor, g.nfs, g.perfeitas, round(g.pctPerfeita, 1), LV[g.nivel], g.alerta ? 'sim' : 'não',
          g.porTipo.falta, g.porTipo.avaria, g.porTipo.sobra, g.porTipo.nao_previsto, g.tipoPrincipal ? TYPES[g.tipoPrincipal].label : '', g.valor];
      })));
  }

  function escapeHtml(v) {
    return str(v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ------------------------------------------------------ demonstração ---- */

  /** PRNG mulberry32: mesma semente, mesma sequência. */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // [sufixo, descrição, unidades por caixa, custo unitário]
  var PRODUCTS = {
    101: ['Jogo de panelas antiaderente 5 peças', 4, 289.9],
    102: ['Garrafa térmica inox 1 L', 12, 64.9],
    103: ['Conjunto de potes herméticos 10 peças', 6, 49.9],
    104: ['Escorredor de louça inox', 6, 79.9],
    105: ['Tábua de corte de bambu 40 cm', 12, 32.5],
    106: ['Jarra de vidro 1,5 L com tampa', 12, 27.9],
    107: ['Faqueiro inox 24 peças', 6, 119],
    108: ['Assadeira retangular antiaderente', 12, 38.9],
    109: ['Pano de prato de algodão (kit com 5)', 24, 22.9],
    110: ['Lixeira com pedal 12 L', 6, 69.9],
    111: ['Cabide de madeira (kit com 10)', 12, 29.9],
    112: ['Organizador de gaveta modular', 12, 24.9],
    113: ['Varal de chão dobrável', 4, 89.9],
    114: ['Balde 10 L com espremedor', 6, 54.9],
    115: ['Copo de vidro 300 ml (kit com 6)', 12, 26.9],
    116: ['Xícara de porcelana com pires', 24, 14.9],
    117: ['Panela de pressão 4,5 L', 6, 159.9],
    118: ['Frigideira antiaderente 24 cm', 12, 74.9],
    119: ['Porta-temperos giratório 12 potes', 6, 59.9],
    120: ['Cesto de roupa com tampa', 6, 44.9],
    121: ['Toalha de banho de algodão', 12, 39.9],
    122: ['Tapete de banheiro antiderrapante', 12, 29.9],
    123: ['Pote de vidro com tampa 800 ml', 24, 12.9],
    124: ['Espremedor de alho inox', 24, 18.9]
  };

  // Perfis: catálogo e roteiro de eventos de cada NF concluída.
  // ok · falta (confirmada) · falta2 (recontagem muda o número, falta continua)
  // avaria · erro1 (1ª contagem errada, corrigida na 2ª) · sobra · np (item não previsto)
  var SUPPLIERS = [
    { nome: 'Fornecedor Demo Aurora', base: 18240, cat: [101, 107, 117, 118, 108], roteiro: [[], [], ['erro1'], [], []], pendente: 'aguardando' },
    { nome: 'Fornecedor Demo Basalto', base: 3310, cat: [103, 112, 119, 123, 114], roteiro: [[], ['falta'], [], [], ['falta2', 'avaria'], []], pendente: 'recontagem' },
    { nome: 'Fornecedor Demo Cedro', base: 70815, cat: [106, 115, 116, 102, 105], roteiro: [['avaria'], [], [], ['avaria'], []], pendente: 'aguardando' },
    { nome: 'Fornecedor Demo Duna', base: 951, cat: [109, 121, 122, 111], roteiro: [[], ['erro1'], [], [], []], pendente: 'aguardando' },
    { nome: 'Fornecedor Demo Estrela', base: 44102, cat: [104, 110, 113, 120, 124], roteiro: [[], [], ['sobra', 'np'], [], []], pendente: null },
    { nome: 'Fornecedor Demo Farol', base: 260077, cat: [102, 105, 124, 108, 123], roteiro: [[], [], [], [], []], pendente: 'aguardando' }
  ];

  /**
   * Cenário fictício e determinístico: 36 recebimentos nas ~5 semanas até
   * `hojeIso`, de 6 fornecedores com perfis diferentes de divergência.
   */
  function demoReceipts(hojeIso) {
    var hoje = parseDate(hojeIso) || todayIso();
    var rnd = mulberry32(20261226);
    var ri = function (a, b) { return a + Math.floor(rnd() * (b - a + 1)); };
    function pickLines(cat) {
      var pool = cat.slice(), n = Math.min(pool.length, ri(3, 5)), out = [];
      for (var i = 0; i < n; i++) {
        var k = pool.splice(ri(0, pool.length - 1), 1)[0], pr = PRODUCTS[k];
        out.push({ sku: 'SKU-DEMO-' + k, descricao: pr[0], esperado: pr[1] * ri(2, 8), custo: pr[2], naoPrevisto: false, recontar: false, c1: null, c2: null, pack: pr[1] });
      }
      out.sort(function (a, b) { return a.sku < b.sku ? -1 : 1; });
      return out;
    }
    var done = [], pend = [];
    SUPPLIERS.forEach(function (s, si) {
      s.roteiro.forEach(function (events) {
        var linhas = pickLines(s.cat), free = linhas.map(function (_, i) { return i; });
        var take = function () { return free.splice(ri(0, free.length - 1), 1)[0]; };
        linhas.forEach(function (l) { l.c1 = { boa: l.esperado, avaria: 0 }; });
        events.forEach(function (ev) {
          if (ev === 'np') {
            var other = SUPPLIERS[(si + 1) % SUPPLIERS.length].cat[0], pr = PRODUCTS[other];
            var q = { boa: pr[1] / 2, avaria: 0 };
            linhas.push({ sku: 'SKU-DEMO-' + other, descricao: pr[0], esperado: 0, custo: 0, naoPrevisto: true, recontar: true, c1: q, c2: { boa: q.boa, avaria: 0 } });
            return;
          }
          var l = linhas[take()], c;
          if (ev === 'falta') { c = { boa: l.esperado - l.pack, avaria: 0 }; l.c1 = c; l.c2 = { boa: c.boa, avaria: 0 }; }
          else if (ev === 'falta2') { l.c1 = { boa: l.esperado - 2 * l.pack, avaria: 0 }; l.c2 = { boa: l.esperado - l.pack, avaria: 0 }; }
          else if (ev === 'avaria') { var a = ri(1, 3); c = { boa: l.esperado - a, avaria: a }; l.c1 = c; l.c2 = { boa: c.boa, avaria: a }; }
          else if (ev === 'erro1') { l.c1 = { boa: l.esperado - l.pack, avaria: 0 }; l.c2 = { boa: l.esperado, avaria: 0 }; }
          else if (ev === 'sobra') { c = { boa: l.esperado + l.pack, avaria: 0 }; l.c1 = c; l.c2 = { boa: c.boa, avaria: 0 }; }
          l.recontar = true;
        });
        done.push({ si: si, linhas: linhas, status: 'concluido' });
      });
      if (s.pendente) {
        var linhas = pickLines(s.cat);
        if (s.pendente === 'recontagem') {
          var j = ri(0, linhas.length - 1);
          linhas.forEach(function (l, i) { l.c1 = { boa: i === j ? l.esperado - l.pack : l.esperado, avaria: 0 }; l.recontar = i === j; });
        }
        pend.push({ si: si, linhas: linhas, status: s.pendente });
      }
    });
    // Embaralha as concluídas e espalha de hoje − 34 até hoje − 2.
    for (var i = done.length - 1; i > 0; i--) { var j = ri(0, i), t = done[i]; done[i] = done[j]; done[j] = t; }
    done.forEach(function (d, k) { d.data = addDays(hoje, -34 + Math.floor(k * 32 / (done.length - 1))); });
    pend.forEach(function (d, k) { d.data = addDays(hoje, d.status === 'recontagem' ? -1 : -(k % 2)); });
    var all = done.concat(pend);
    all.sort(function (a, b) { return a.data < b.data ? -1 : a.data > b.data ? 1 : a.si - b.si; });
    var next = SUPPLIERS.map(function (s) { return s.base; });
    return all.map(function (d) {
      var s = SUPPLIERS[d.si];
      next[d.si] += ri(3, 37);
      var nf = String(next[d.si]);
      d.linhas.forEach(function (l) { delete l.pack; });
      return {
        id: receiptKey(nf, s.nome), nf: nf, fornecedor: s.nome, data: d.data, status: d.status,
        tolerancia: d.status === 'aguardando' ? null : 0, linhas: d.linhas
      };
    }).reverse();
  }

  /* ---------------------------------------------------- armazenamento ---- */

  function isCount(c) { return c === null || (c && Number.isInteger(c.boa) && c.boa >= 0 && Number.isInteger(c.avaria) && c.avaria >= 0); }
  /** Confere a forma de um recebimento lido do storage. */
  function isStoredReceipt(r) {
    if (!r || typeof r !== 'object' || !parseNf(r.nf).ok || parseNf(r.nf).value !== r.nf || !normText(r.fornecedor) || !parseDate(r.data) || !STATUS[r.status]) return false;
    if (!Array.isArray(r.linhas) || !r.linhas.length) return false;
    if (r.id !== receiptKey(r.nf, r.fornecedor)) return false;
    if (r.status !== 'aguardando' && !(typeof r.tolerancia === 'number' && r.tolerancia >= 0 && r.tolerancia <= 20)) return false;
    return r.linhas.every(function (l) {
      return l && parseSku(l.sku).ok && typeof l.descricao === 'string' && Number.isInteger(l.esperado) && l.esperado >= 0 &&
        typeof l.custo === 'number' && l.custo >= 0 && isCount(l.c1 === undefined ? null : l.c1) && isCount(l.c2 === undefined ? null : l.c2) &&
        (r.status === 'aguardando' || l.c1) && (r.status !== 'concluido' || !l.recontar || l.c2);
    });
  }

  /**
   * Guarda recebimentos e parâmetros no storage informado (localStorage no
   * navegador). Toda leitura e escrita tem try/catch: sem storage, funciona
   * só em memória e storageOk() devolve false.
   */
  function createStore(storage, hojeIso) {
    var hoje = parseDate(hojeIso) || todayIso();
    var state = null, storageOk = true;
    function save() {
      try { if (!storage) throw new Error('sem storage'); storage.setItem(KEY, JSON.stringify(state)); storageOk = true; }
      catch (e) { storageOk = false; }
    }
    function fresh() { return { receipts: demoReceipts(hoje), params: Object.assign({}, DEFAULT_PARAMS) }; }
    function keys() { return state.receipts.map(function (r) { return r.id; }); }
    function find(id) { return state.receipts.findIndex(function (r) { return r.id === id; }); }
    function snapshot() { return clone(state); }
    function ensure() { if (!state) load(); }
    function load() {
      var loaded = null;
      try { var raw = storage && storage.getItem(KEY); if (raw) loaded = JSON.parse(raw); if (!storage) storageOk = false; }
      catch (e) { storageOk = false; loaded = null; }
      if (loaded && Array.isArray(loaded.receipts) && loaded.params && typeof loaded.params === 'object') {
        var seen = {};
        state = {
          receipts: loaded.receipts.filter(function (r) { if (!isStoredReceipt(r) || seen[r.id]) return false; seen[r.id] = true; return true; }),
          params: Object.assign({}, DEFAULT_PARAMS, loaded.params)
        };
        if (!validateParams(state.params).ok) state.params = Object.assign({}, DEFAULT_PARAMS);
      } else { state = fresh(); save(); }
      return snapshot();
    }
    return {
      load: load,
      get: function () { ensure(); return snapshot(); },
      storageOk: function () { return storageOk; },
      reset: function () { state = fresh(); save(); return snapshot(); },
      clear: function () { ensure(); state.receipts = []; save(); return snapshot(); },
      add: function (raw) {
        ensure();
        var v = validateReceipt(raw, keys());
        if (!v.ok) return v;
        state.receipts.push(v.value); save(); return v;
      },
      /** Recebimentos já validados por importReceipts; ignora chaves repetidas. */
      import: function (receipts) {
        ensure();
        var ks = keys(), added = 0, skipped = 0;
        (receipts || []).forEach(function (r) {
          if (ks.indexOf(r.id) >= 0 || !isStoredReceipt(r)) { skipped++; return; }
          state.receipts.push(clone(r)); ks.push(r.id); added++;
        });
        save(); return { added: added, skipped: skipped };
      },
      remove: function (id) {
        ensure();
        var before = state.receipts.length;
        state.receipts = state.receipts.filter(function (r) { return r.id !== id; });
        save(); return state.receipts.length < before;
      },
      firstCount: function (id, input) {
        ensure();
        var i = find(id);
        if (i < 0) return { ok: false, errors: [{ field: 'id', message: 'Recebimento não encontrado.' }] };
        var res = applyFirstCount(state.receipts[i], input, state.params.tolerancia);
        if (res.ok) { state.receipts[i] = res.value; save(); }
        return res;
      },
      recount: function (id, input) {
        ensure();
        var i = find(id);
        if (i < 0) return { ok: false, errors: [{ field: 'id', message: 'Recebimento não encontrado.' }] };
        var res = applyRecount(state.receipts[i], input);
        if (res.ok) { state.receipts[i] = res.value; save(); }
        return res;
      },
      setParams: function (raw) {
        ensure();
        var v = validateParams(Object.assign({}, state.params, raw));
        if (!v.ok) return v;
        state.params = v.value; save(); return v;
      }
    };
  }

  var api = {
    KEY: KEY, DEFAULT_PARAMS: DEFAULT_PARAMS, STATUS: STATUS, STATUS_ORDER: STATUS_ORDER, TYPES: TYPES, TYPE_ORDER: TYPE_ORDER, DIV_TYPES: DIV_TYPES,
    normText: normText, keyText: keyText, receiptKey: receiptKey, parseNf: parseNf, parseDate: parseDate, formatDate: formatDate,
    addDays: addDays, todayIso: todayIso, parseNumber: parseNumber, parseQty: parseQty, parseSku: parseSku,
    validateReceipt: validateReceipt, toleranceUnits: toleranceUnits, classify: classify, evalLine: evalLine, evaluateReceipt: evaluateReceipt,
    level: level, applyFirstCount: applyFirstCount, applyRecount: applyRecount, summary: summary, supplierRanking: supplierRanking,
    divergences: divergences, byDateDesc: byDateDesc, filterReceipts: filterReceipts, validateParams: validateParams,
    parseCSV: parseCSV, importReceipts: importReceipts, csvCell: csvCell, toCSV: toCSV, templateCSV: templateCSV,
    exportDivergences: exportDivergences, exportReceipts: exportReceipts, exportRanking: exportRanking, escapeHtml: escapeHtml,
    mulberry32: mulberry32, demoReceipts: demoReceipts, createStore: createStore
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ConferenciaCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
