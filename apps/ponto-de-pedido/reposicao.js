/* ============================================================================
   Ponto de Pedido — regras e contas de reposição
   ----------------------------------------------------------------------------
   Funções puras (sem tela) para estoque de segurança, ponto de pedido,
   sugestão de compra, curva ABC, histórico de demanda, CSV e o armazenamento
   da demonstração. Roda no navegador (window.ReposicaoCore) e no Node
   (module.exports), onde é testado com node:test.
   Todos os SKUs são fictícios e gerados aqui, de forma determinística.
   ========================================================================== */
(function (root) {
  'use strict';

  var KEY = 'ponto-de-pedido-v1';
  var DAY_MS = 86400000;
  var EPS = 1e-9;

  var DEFAULT_PARAMS = {
    meta: 10,          // % máximo de SKUs ativos em risco
    faixa: 5,          // p.p. acima da meta ainda tratados como atenção
    nsA: 98, nsB: 95, nsC: 90, // nível de serviço (%) por classe ABC
    coberturaCompra: 15, // dias de consumo que a compra cobre além do PP
    limiteExcesso: 90    // cobertura (dias) acima da qual o SKU está em excesso
  };

  // Situações em ordem de risco (a ordem define a ordenação "por risco").
  var STATUS = {
    ruptura: { label: 'Ruptura', rank: 0, risk: true },
    critico: { label: 'Crítico', rank: 1, risk: true },
    comprar: { label: 'Comprar', rank: 2, risk: true },
    excesso: { label: 'Excesso', rank: 3, risk: false },
    sem_giro: { label: 'Sem giro', rank: 4, risk: false },
    ok: { label: 'OK', rank: 5, risk: false }
  };
  var STATUS_ORDER = ['ruptura', 'critico', 'comprar', 'excesso', 'sem_giro', 'ok'];

  // Campos do SKU: chave interna, rótulo na tela, coluna do CSV e regra.
  var FIELDS = [
    { key: 'codigo', label: 'Código', col: 'codigo', type: 'text' },
    { key: 'descricao', label: 'Descrição', col: 'descricao', type: 'text' },
    { key: 'demanda', label: 'Demanda média diária (d̄)', col: 'demanda_media_dia', type: 'num', min: 0 },
    { key: 'desvioDemanda', label: 'Desvio padrão diário (σd)', col: 'desvio_demanda_dia', type: 'num', min: 0 },
    { key: 'leadTime', label: 'Lead time médio (dias)', col: 'lead_time_dias', type: 'num', min: 0, strict: true },
    { key: 'desvioLeadTime', label: 'Desvio do lead time (dias)', col: 'desvio_lead_time_dias', type: 'num', min: 0 },
    { key: 'emMao', label: 'Estoque em mão', col: 'em_mao', type: 'num', min: 0 },
    { key: 'emTransito', label: 'Em trânsito', col: 'em_transito', type: 'num', min: 0 },
    { key: 'reservado', label: 'Reservado', col: 'reservado', type: 'num', min: 0 },
    { key: 'loteMinimo', label: 'Lote mínimo', col: 'lote_minimo', type: 'num', min: 0 },
    { key: 'multiplo', label: 'Múltiplo de compra', col: 'multiplo_compra', type: 'num', min: 1 },
    { key: 'custo', label: 'Custo unitário (R$)', col: 'custo_unitario', type: 'num', min: 0 }
  ];
  // Nomes alternativos aceitos no cabeçalho do CSV de SKUs.
  var ALIASES = {
    sku: 'codigo', codigo_sku: 'codigo', descricao_sku: 'descricao', demanda: 'demanda', demanda_media: 'demanda',
    demanda_media_diaria: 'demanda', desvio_demanda: 'desvioDemanda', desvio_padrao_diario: 'desvioDemanda',
    lead_time: 'leadTime', lt: 'leadTime', desvio_lead_time: 'desvioLeadTime', desvio_lt: 'desvioLeadTime',
    estoque_em_mao: 'emMao', estoque: 'emMao', transito: 'emTransito', pedidos_abertos: 'emTransito',
    lote_min: 'loteMinimo', multiplo: 'multiplo', custo: 'custo'
  };

  function error(code, message) { var e = new Error(message); e.code = code; return e; }
  function round(n, d) { var f = Math.pow(10, d || 0); return Math.round((n + (n >= 0 ? EPS : -EPS)) * f) / f; }

  /* ---------------------------------------------------------------- Z ---- */

  /** Inversa da normal padrão (aproximação racional de Peter J. Acklam). */
  function invNorm(p) {
    if (!(p > 0 && p < 1)) throw error('PROB_INVALIDA', 'A probabilidade precisa estar entre 0 e 1.');
    var a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
    var b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
    var c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549671010422340e+00, 4.374664141464968e+00, 2.938163982698783e+00];
    var d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
    var low = 0.02425, q, r, x;
    if (p < low) {
      q = Math.sqrt(-2 * Math.log(p));
      x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    } else if (p <= 1 - low) {
      q = p - 0.5; r = q * q;
      x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
    } else {
      q = Math.sqrt(-2 * Math.log(1 - p));
      x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    }
    return x === 0 ? 0 : x; // evita -0
  }

  /** Z para um nível de serviço em %, aceito de 50 (Z = 0) até abaixo de 100. */
  function zFor(ns) {
    var v = Number(ns);
    if (!isFinite(v) || v < 50 || v >= 100) throw error('NS_INVALIDO', 'O nível de serviço precisa estar entre 50% e 99,99%.');
    return invNorm(v / 100);
  }

  /* ------------------------------------------------------------ contas ---- */

  /** Média e desvio amostral (n − 1) de uma série diária. */
  function demandStats(series) {
    var n = series.length;
    if (!n) return { mean: 0, sd: 0, n: 0 };
    var sum = 0, i;
    for (i = 0; i < n; i++) sum += series[i];
    var mean = sum / n;
    if (n < 2) return { mean: mean, sd: 0, n: n };
    var sq = 0;
    for (i = 0; i < n; i++) sq += (series[i] - mean) * (series[i] - mean);
    return { mean: mean, sd: Math.sqrt(sq / (n - 1)), n: n };
  }

  /** ES = Z × √(LT × σd² + d̄² × σLT²). */
  function safetyStock(z, d, sdD, lt, sdLT) {
    return z * Math.sqrt(lt * sdD * sdD + d * d * sdLT * sdLT);
  }

  /** PP = d̄ × LT + ES. */
  function reorderPoint(d, lt, ss) { return d * lt + ss; }

  /** Posição = em mão + em trânsito − reservado. */
  function position(sku) { return sku.emMao + sku.emTransito - sku.reservado; }

  /** Cobertura em dias de estoque em mão; null quando não há giro. */
  function coverage(emMao, d) { return d > 0 ? emMao / d : null; }

  /**
   * Revisão contínua: se posição ≤ PP, compra o que leva a posição a
   * PP + d̄ × cobertura de compra, arredondado para cima ao múltiplo e nunca
   * abaixo do lote mínimo. SKU sem giro não gera compra automática.
   */
  function suggestion(o) {
    var empty = { need: 0, qty: 0, trigger: false };
    if (!(o.d > 0) || o.position > o.pp + EPS) return empty;
    var need = o.pp + o.d * o.coberturaCompra - o.position;
    if (need <= EPS) return { need: 0, qty: 0, trigger: true };
    var mult = o.multiplo >= 1 ? o.multiplo : 1;
    var rounded = Math.ceil(round(need / mult, 6)) * mult;
    return { need: need, qty: Math.max(o.loteMinimo || 0, rounded), trigger: true };
  }

  /** Situação, nesta precedência: sem giro, ruptura, crítico, comprar, excesso, ok. */
  function status(o) {
    if (!(o.d > 0)) return 'sem_giro';
    if (o.emMao <= 0) return 'ruptura';
    if (o.emMao < o.ss - EPS) return 'critico';
    if (o.position <= o.pp + EPS) return 'comprar';
    if (o.cobertura !== null && o.cobertura > o.limiteExcesso + EPS) return 'excesso';
    return 'ok';
  }

  /** Curva ABC por valor de consumo anual (d̄ × 365 × custo). Devolve { codigo: 'A'|'B'|'C' }. */
  function abcClassify(skus) {
    var items = skus.map(function (s) { return { codigo: s.codigo, valor: Math.max(0, s.demanda) * 365 * Math.max(0, s.custo) }; });
    var total = items.reduce(function (t, i) { return t + i.valor; }, 0);
    items.sort(function (a, b) { return b.valor - a.valor || (a.codigo < b.codigo ? -1 : a.codigo > b.codigo ? 1 : 0); });
    var out = {}, acc = 0;
    items.forEach(function (i) {
      var before = total > 0 ? acc / total : 1;
      out[i.codigo] = i.valor <= 0 ? 'C' : before < 0.8 - EPS ? 'A' : before < 0.95 - EPS ? 'B' : 'C';
      acc += i.valor;
    });
    return out;
  }

  /** Aplica todas as contas a uma lista de SKUs. */
  function analyze(skus, params) {
    var p = Object.assign({}, DEFAULT_PARAMS, params || {});
    var abc = abcClassify(skus);
    return skus.map(function (s) {
      var classe = abc[s.codigo];
      var ns = p['ns' + classe];
      var z = zFor(ns);
      var ss = safetyStock(z, s.demanda, s.desvioDemanda, s.leadTime, s.desvioLeadTime);
      var pp = reorderPoint(s.demanda, s.leadTime, ss);
      var pos = position(s);
      var cob = coverage(s.emMao, s.demanda);
      var sug = suggestion({ d: s.demanda, pp: pp, position: pos, coberturaCompra: p.coberturaCompra, loteMinimo: s.loteMinimo, multiplo: s.multiplo });
      var st = status({ d: s.demanda, emMao: s.emMao, ss: ss, pp: pp, position: pos, cobertura: cob, limiteExcesso: p.limiteExcesso });
      return Object.assign({}, s, {
        classe: classe, ns: ns, z: z, es: ss, pp: pp, posicao: pos, cobertura: cob,
        necessidade: sug.need, sugestao: sug.qty, valorCompra: sug.qty * s.custo, valorES: ss * s.custo,
        consumoAnual: s.demanda * 365 * s.custo, status: st, statusLabel: STATUS[st].label, rank: STATUS[st].rank
      });
    });
  }

  function median(values) {
    if (!values.length) return null;
    var v = values.slice().sort(function (a, b) { return a - b; });
    var m = Math.floor(v.length / 2);
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  }

  /** Estado do indicador: ok se ≤ meta, atenção se ≤ meta + faixa, crítico acima. */
  function level(pct, meta, faixa) {
    if (pct === null || pct === undefined) return 'vazio';
    if (pct <= meta + EPS) return 'ok';
    if (pct <= meta + faixa + EPS) return 'atencao';
    return 'critico';
  }

  function fmt(n, d) { return round(n, d).toFixed(d).replace('.', ','); }

  /** Resumo do painel: contagens, % em risco, capital em ES, compra sugerida, cobertura mediana. */
  function summary(rows, params) {
    var p = Object.assign({}, DEFAULT_PARAMS, params || {});
    var counts = {};
    STATUS_ORDER.forEach(function (k) { counts[k] = 0; });
    var capitalES = 0, valorCompra = 0, itensCompra = 0, emRisco = 0;
    rows.forEach(function (r) {
      counts[r.status]++;
      capitalES += r.valorES;
      if (r.sugestao > 0) { valorCompra += r.valorCompra; itensCompra++; }
      if (STATUS[r.status].risk) emRisco++;
    });
    var ativos = rows.length - counts.sem_giro;
    var pct = ativos > 0 ? emRisco / ativos * 100 : null;
    var lvl = level(pct, p.meta, p.faixa);
    var cobs = rows.filter(function (r) { return r.cobertura !== null; }).map(function (r) { return r.cobertura; });
    var alerta;
    if (lvl === 'vazio') alerta = 'Sem SKUs ativos para medir. Cadastre ou importe SKUs com demanda.';
    else if (lvl === 'ok') alerta = 'Dentro da meta: ' + fmt(pct, 1) + '% dos SKUs ativos em risco (meta ≤ ' + fmt(p.meta, 1) + '%).';
    else if (lvl === 'atencao') alerta = 'Atenção: ' + fmt(pct, 1) + '% em risco, acima da meta de ' + fmt(p.meta, 1) + '%, ainda dentro da faixa de ' + fmt(p.faixa, 1) + ' p.p.';
    else alerta = 'Crítico: ' + fmt(pct, 1) + '% em risco, ' + fmt(pct - p.meta, 1) + ' p.p. acima da meta. Compre primeiro os itens em ruptura e críticos.';
    return {
      total: rows.length, ativos: ativos, emRisco: emRisco, pctRisco: pct, nivel: lvl, alerta: alerta, counts: counts,
      capitalES: capitalES, valorCompra: valorCompra, itensCompra: itensCompra, coberturaMediana: median(cobs)
    };
  }

  /**
   * Estoque projetado (dente-de-serra). Consome d̄ por dia; quando a posição
   * chega a ≤ PP entra um pedido com a quantidade sugerida, que chega após LT
   * dias. Premissa: o que já está em trânsito chega na metade do lead time.
   * O estoque físico não fica negativo (falta = venda perdida).
   */
  function projectSawtooth(row, params, days) {
    var p = Object.assign({}, DEFAULT_PARAMS, params || {});
    var horizon = days || 60;
    var lt = Math.max(1, Math.round(row.leadTime));
    var stock = Math.max(0, row.emMao - row.reservado);
    var pipeline = []; // { day, qty, kind }
    if (row.emTransito > 0) pipeline.push({ day: Math.max(1, Math.round(row.leadTime / 2)), qty: row.emTransito, kind: 'transito' });
    var points = [], orders = [], arrivals = [], firstStockout = null;
    for (var day = 0; day <= horizon; day++) {
      var pre = stock;
      if (day > 0) {
        stock = Math.max(0, stock - row.demanda);
        pre = stock;
        for (var i = pipeline.length - 1; i >= 0; i--) {
          if (pipeline[i].day === day) { stock += pipeline[i].qty; arrivals.push({ day: day, qty: pipeline[i].qty, kind: pipeline[i].kind, stock: stock }); pipeline.splice(i, 1); }
        }
      }
      var open = pipeline.reduce(function (t, o) { return t + o.qty; }, 0);
      var pos = stock + open;
      if (row.demanda > 0 && pos <= row.pp + EPS) {
        var s = suggestion({ d: row.demanda, pp: row.pp, position: pos, coberturaCompra: p.coberturaCompra, loteMinimo: row.loteMinimo, multiplo: row.multiplo });
        if (s.qty > 0) {
          pipeline.push({ day: day + lt, qty: s.qty, kind: 'pedido' });
          orders.push({ day: day, qty: s.qty, arrival: day + lt, stock: stock });
          pos += s.qty;
        }
      }
      if (firstStockout === null && pre <= EPS && row.demanda > 0) firstStockout = day;
      points.push({ day: day, pre: pre, stock: stock, position: pos });
    }
    var max = Math.max(row.pp, row.es, 1);
    points.forEach(function (pt) { max = Math.max(max, pt.stock); });
    return { points: points, orders: orders, arrivals: arrivals, es: row.es, pp: row.pp, max: max, horizon: horizon, leadTime: lt, firstStockout: firstStockout };
  }

  /* ------------------------------------------------------- validação ---- */

  /** Número em texto com vírgula ou ponto decimal; NaN quando inválido. */
  function parseNumber(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    var s = String(v === undefined || v === null ? '' : v).trim().replace(/\s/g, '');
    if (!s) return NaN;
    if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    else if (s.indexOf(',') >= 0) s = s.replace(',', '.');
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
    return Number(s);
  }

  /**
   * Valida um SKU vindo do formulário ou do CSV. `codigos` são os códigos já
   * cadastrados; `editando` é o código original quando se edita um SKU.
   */
  function validateSku(raw, codigos, editando) {
    var errors = [], value = {};
    var codigo = String(raw.codigo === undefined ? '' : raw.codigo).trim().toUpperCase();
    var descricao = String(raw.descricao === undefined ? '' : raw.descricao).trim();
    if (!codigo) errors.push({ field: 'codigo', message: 'Informe o código do SKU.' });
    else if (codigo.length > 40) errors.push({ field: 'codigo', message: 'O código pode ter no máximo 40 caracteres.' });
    else if ((codigos || []).some(function (c) { return c === codigo && c !== editando; })) errors.push({ field: 'codigo', message: 'Já existe um SKU com o código ' + codigo + '.' });
    if (!descricao) errors.push({ field: 'descricao', message: 'Informe a descrição.' });
    else if (descricao.length > 120) errors.push({ field: 'descricao', message: 'A descrição pode ter no máximo 120 caracteres.' });
    value.codigo = codigo; value.descricao = descricao;
    FIELDS.forEach(function (f) {
      if (f.type !== 'num') return;
      var v = parseNumber(raw[f.key]);
      if (isNaN(v)) { errors.push({ field: f.key, message: f.label + ': informe um número.' }); return; }
      if (f.strict && !(v > f.min)) { errors.push({ field: f.key, message: f.label + ' precisa ser maior que zero.' }); return; }
      if (!f.strict && v < f.min) { errors.push({ field: f.key, message: f.label + (f.min === 0 ? ' não pode ser negativo.' : ' precisa ser pelo menos ' + f.min + '.') }); return; }
      value[f.key] = v;
    });
    return { ok: errors.length === 0, value: errors.length ? null : value, errors: errors };
  }

  /** Valida os parâmetros da tela. */
  function validateParams(raw) {
    var errors = [], value = {};
    function num(key, label, check, msg) {
      var v = parseNumber(raw[key]);
      if (isNaN(v)) errors.push({ field: key, message: label + ': informe um número.' });
      else if (!check(v)) errors.push({ field: key, message: msg });
      else value[key] = v;
    }
    num('meta', 'Meta', function (v) { return v >= 0 && v <= 100; }, 'A meta precisa estar entre 0% e 100%.');
    num('faixa', 'Faixa de atenção', function (v) { return v >= 0 && v <= 100; }, 'A faixa de atenção precisa estar entre 0 e 100 p.p.');
    ['A', 'B', 'C'].forEach(function (c) { num('ns' + c, 'Nível de serviço ' + c, function (v) { return v >= 50 && v < 100; }, 'O nível de serviço da classe ' + c + ' precisa estar entre 50% e 99,99%.'); });
    num('coberturaCompra', 'Cobertura de compra', function (v) { return v >= 0 && v <= 365; }, 'A cobertura de compra precisa estar entre 0 e 365 dias.');
    num('limiteExcesso', 'Limite de excesso', function (v) { return v > 0 && v <= 3650; }, 'O limite de excesso precisa ser maior que zero.');
    return { ok: errors.length === 0, value: errors.length ? null : value, errors: errors };
  }

  /* ------------------------------------------------------------- CSV ---- */

  /** Lê CSV com ; ou , (detectado no cabeçalho), aspas, "" escapado, BOM e CRLF. */
  function parseCSV(text) {
    var s = String(text || '').replace(/^\uFEFF/, '');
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
    return { sep: sep, rows: rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); }) };
  }

  function normalizeHeader(h) {
    return String(h).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }

  /** Importa SKUs de um CSV. Linhas com erro voltam com o número e o motivo. */
  function importSkus(text) {
    var parsed = parseCSV(text);
    if (!parsed.rows.length) return { skus: [], errors: [{ line: 1, message: 'O arquivo está vazio.' }] };
    var header = parsed.rows[0].map(normalizeHeader);
    var map = {};
    header.forEach(function (h, i) {
      var f = FIELDS.filter(function (x) { return x.col === h || normalizeHeader(x.key) === h; })[0];
      var key = f ? f.key : ALIASES[h];
      if (key && map[key] === undefined) map[key] = i;
    });
    var missing = FIELDS.filter(function (f) { return map[f.key] === undefined; }).map(function (f) { return f.col; });
    if (missing.length) return { skus: [], errors: [{ line: 1, message: 'Faltam colunas no cabeçalho: ' + missing.join(', ') + '. Baixe o modelo de CSV de SKUs.' }] };
    var skus = [], errors = [], seen = {};
    parsed.rows.slice(1).forEach(function (r) {
      var raw = {};
      FIELDS.forEach(function (f) { raw[f.key] = r[map[f.key]]; });
      var v = validateSku(raw, [], null);
      if (!v.ok) { errors.push({ line: r.line, message: v.errors.map(function (e) { return e.message; }).join(' ') }); return; }
      if (seen[v.value.codigo]) { errors.push({ line: r.line, message: 'Código ' + v.value.codigo + ' repetido no arquivo (primeiro na linha ' + seen[v.value.codigo] + ').' }); return; }
      seen[v.value.codigo] = r.line;
      skus.push(v.value);
    });
    return { skus: skus, errors: errors };
  }

  /** Data DD/MM/AAAA ou AAAA-MM-DD em número de dia (UTC); null se inválida. */
  function parseDate(v) {
    var s = String(v || '').trim(), m, y, mo, d;
    if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
    else if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else return null;
    var t = Date.UTC(y, mo - 1, d), dt = new Date(t);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return t / DAY_MS;
  }
  function formatDay(n) {
    var dt = new Date(n * DAY_MS);
    return String(dt.getUTCDate()).padStart(2, '0') + '/' + String(dt.getUTCMonth() + 1).padStart(2, '0') + '/' + dt.getUTCFullYear();
  }

  /**
   * Histórico de demanda (sku; data; quantidade). Recalcula d̄ e σd de cada
   * SKU no período do arquivo, com zero nos dias sem venda e soma dos
   * lançamentos do mesmo dia. SKUs fora do cadastro voltam em `unknown`.
   */
  function importHistory(text, codigos) {
    var parsed = parseCSV(text), errors = [];
    if (!parsed.rows.length) return { stats: {}, unknown: [], errors: [{ line: 1, message: 'O arquivo está vazio.' }], period: null };
    var header = parsed.rows[0].map(normalizeHeader);
    var iSku = header.findIndex(function (h) { return h === 'sku' || h === 'codigo'; });
    var iData = header.findIndex(function (h) { return h === 'data' || h === 'dia'; });
    var iQtd = header.findIndex(function (h) { return h === 'quantidade' || h === 'qtd' || h === 'demanda'; });
    if (iSku < 0 || iData < 0 || iQtd < 0) return { stats: {}, unknown: [], errors: [{ line: 1, message: 'O cabeçalho precisa ter as colunas sku, data e quantidade.' }], period: null };
    var known = {}; (codigos || []).forEach(function (c) { known[c] = true; });
    var bySku = {}, unknown = {}, min = Infinity, max = -Infinity;
    parsed.rows.slice(1).forEach(function (r) {
      var sku = String(r[iSku] || '').trim().toUpperCase();
      var day = parseDate(r[iData]);
      var qty = parseNumber(r[iQtd]);
      var why = [];
      if (!sku) why.push('SKU vazio.');
      if (day === null) why.push('Data inválida (use DD/MM/AAAA).');
      if (isNaN(qty)) why.push('Quantidade não é número.');
      else if (qty < 0) why.push('Quantidade negativa.');
      if (why.length) { errors.push({ line: r.line, message: why.join(' ') }); return; }
      min = Math.min(min, day); max = Math.max(max, day);
      if (!known[sku]) { unknown[sku] = true; return; }
      var m = bySku[sku] || (bySku[sku] = {});
      m[day] = (m[day] || 0) + qty;
    });
    if (min === Infinity) return { stats: {}, unknown: Object.keys(unknown).sort(), errors: errors.length ? errors : [{ line: 1, message: 'Nenhuma linha válida.' }], period: null };
    var days = max - min + 1;
    if (days < 2) return { stats: {}, unknown: Object.keys(unknown).sort(), errors: errors.concat([{ line: 1, message: 'O histórico precisa cobrir pelo menos 2 dias para medir o desvio.' }]), period: null };
    var stats = {};
    Object.keys(bySku).forEach(function (sku) {
      var series = [], total = 0;
      for (var d = min; d <= max; d++) { var q = bySku[sku][d] || 0; series.push(q); total += q; }
      var st = demandStats(series);
      stats[sku] = { mean: st.mean, sd: st.sd, days: days, total: total };
    });
    return { stats: stats, unknown: Object.keys(unknown).sort(), errors: errors, period: { from: formatDay(min), to: formatDay(max), days: days } };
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

  var SKU_HEADER = FIELDS.map(function (f) { return f.col; });

  /** Modelo do CSV de SKUs. */
  function templateSkus() {
    return toCSV([SKU_HEADER,
      ['SKU-EXEMPLO-001', 'Fita adesiva 48 mm', 40, 12, 7, 1.5, 320, 0, 20, 100, 50, 6.9],
      ['SKU-EXEMPLO-002', 'Palete PBR reformado', 25, 8, 5, 1, 90, 60, 0, 50, 10, 48]]);
  }
  /** Modelo do CSV de histórico de demanda. */
  function templateHistory() {
    return toCSV([['sku', 'data', 'quantidade'],
      ['SKU-DEMO-001', '01/12/2026', 38], ['SKU-DEMO-001', '02/12/2026', 45], ['SKU-DEMO-001', '03/12/2026', 41],
      ['SKU-DEMO-002', '01/12/2026', 17], ['SKU-DEMO-002', '03/12/2026', 22]]);
  }

  function r2(n) { return n === null ? null : round(n, 2); }
  function r1(n) { return n === null ? null : round(n, 1); }

  /** Sugestão de compra: só SKUs com quantidade > 0, do maior risco ao menor. */
  function exportPurchase(rows) {
    var list = rows.filter(function (r) { return r.sugestao > 0; }).sort(byRisk);
    return toCSV([['codigo', 'descricao', 'classe_abc', 'situacao', 'posicao', 'ponto_de_pedido', 'quantidade_sugerida', 'custo_unitario', 'valor_compra']]
      .concat(list.map(function (r) { return [r.codigo, r.descricao, r.classe, r.statusLabel, r2(r.posicao), r2(r.pp), r.sugestao, r.custo, r2(r.valorCompra)]; })));
  }
  /** Tabela completa com cadastro e contas. */
  function exportTable(rows) {
    return toCSV([SKU_HEADER.concat(['classe_abc', 'nivel_servico', 'z', 'estoque_seguranca', 'ponto_de_pedido', 'posicao', 'cobertura_dias', 'situacao', 'quantidade_sugerida', 'valor_compra'])]
      .concat(rows.map(function (r) {
        return FIELDS.map(function (f) { return r[f.key]; }).concat([r.classe, r.ns, round(r.z, 3), r2(r.es), r2(r.pp), r2(r.posicao), r1(r.cobertura), r.statusLabel, r.sugestao, r2(r.valorCompra)]);
      })));
  }

  /** Ordem por risco: situação, depois menor cobertura, depois código. */
  function byRisk(a, b) {
    var ca = a.cobertura === null ? Infinity : a.cobertura, cb = b.cobertura === null ? Infinity : b.cobertura;
    return a.rank - b.rank || ca - cb || (a.codigo < b.codigo ? -1 : a.codigo > b.codigo ? 1 : 0);
  }

  function escapeHtml(v) {
    return String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ------------------------------------------------------ demonstração ---- */

  // [descrição, d̄, σd, LT, σLT, em mão, em trânsito, reservado, lote mín., múltiplo, custo]
  var DEMO = [
    ['Palete PBR reformado', 40, 12, 6, 1.5, 0, 150, 0, 100, 25, 52],
    ['Filme stretch 500 mm x 25 µm', 24, 7, 10, 2, 170, 120, 12, 60, 12, 58],
    ['Estrado de madeira reforçado', 8, 3, 9, 2, 275, 0, 5, 30, 10, 95],
    ['Caixa de papelão 40x30x30 cm', 160, 45, 7, 1.5, 6150, 0, 160, 1000, 250, 3.4],
    ['Fita adesiva 48 mm x 100 m', 45, 14, 7, 1.5, 87, 0, 20, 108, 36, 6.9],
    ['Etiqueta térmica 100x150 mm (rolo)', 12, 4, 12, 3, 416, 0, 0, 40, 10, 28],
    ['Luva nitrílica (caixa com 100)', 6, 2, 8, 2, 910, 0, 0, 24, 12, 39],
    ['Fita de arquear PP 12 mm', 3, 1.2, 15, 3, 0, 0, 0, 20, 5, 72],
    ['Lacre numerado plástico (pacote com 100)', 8, 2.5, 12, 2, 232, 0, 10, 50, 10, 18],
    ['Saco plástico 60x80 cm (pacote com 100)', 4, 1.5, 10, 2, 132, 0, 0, 20, 10, 34],
    ['Bolha plástica 1,30 m x 100 m', 0.6, 0.3, 14, 3, 28, 0, 0, 5, 5, 210],
    ['Cantoneira de papelão 50 mm', 70, 22, 6, 1, 1120, 0, 0, 500, 100, 1.1],
    ['Capa plástica para palete', 10, 3.5, 9, 2, 20, 0, 0, 100, 50, 7.5],
    ['Selo metálico para fita PET (milheiro)', 1.5, 0.6, 18, 4, 71, 0, 0, 10, 5, 45],
    ['Rolo de etiqueta 50x30 mm', 9, 3, 10, 2, 69, 30, 0, 50, 10, 12],
    ['Pallet plástico 1200x1000 mm', 0.3, 0.2, 30, 6, 65, 0, 0, 10, 5, 320],
    ['Calço de madeira para carga', 30, 10, 5, 1, 750, 0, 0, 200, 50, 2.5],
    ['Saco de ráfia 60x90 cm', 20, 6, 8, 2, 720, 0, 0, 200, 100, 1.9],
    ['Ribbon de cera 110 mm x 300 m', 2, 0.8, 14, 3, 31, 0, 0, 12, 6, 32],
    ['Envelope plástico para nota fiscal (pacote)', 3, 1, 7, 1, 70, 0, 0, 20, 10, 22],
    ['Bateria para coletor de dados', 0.2, 0.15, 25, 5, 11, 0, 0, 4, 2, 260],
    ['Divisória de papelão 12 casas', 12, 4, 8, 2, 3080, 0, 0, 200, 50, 2.8],
    ['Fita crepe 18 mm', 8, 3, 6, 1, 146, 0, 4, 48, 12, 4.3],
    ['Papel kraft bobina 60 cm', 0.4, 0.2, 20, 4, 18, 0, 0, 4, 2, 165],
    ['Cinta de amarração 5 t', 0.5, 0.3, 15, 3, 22, 0, 0, 5, 1, 75],
    ['Marcador permanente (caixa com 12)', 0.8, 0.4, 10, 2, 16, 0, 0, 5, 1, 30],
    ['Pneu de paleteira (par)', 0.2, 0.15, 30, 7, 11, 0, 0, 2, 1, 140],
    ['Óleo hidráulico ISO 68 (balde 20 L)', 0.15, 0.1, 20, 5, 45, 0, 0, 2, 1, 390],
    ['Elástico para caixa (pacote com 500)', 2, 0.9, 9, 2, 79, 0, 0, 10, 5, 16],
    ['Lona plástica preta 4 x 100 m', 0, 0, 20, 4, 6, 0, 0, 2, 1, 410]
  ];

  /** Cenário fictício e determinístico (~30 SKUs de um CD de materiais). */
  function demoSkus() {
    return DEMO.map(function (d, i) {
      return {
        codigo: 'SKU-DEMO-' + String(i + 1).padStart(3, '0'), descricao: d[0], demanda: d[1], desvioDemanda: d[2], leadTime: d[3], desvioLeadTime: d[4],
        emMao: d[5], emTransito: d[6], reservado: d[7], loteMinimo: d[8], multiplo: d[9], custo: d[10]
      };
    });
  }

  /* ---------------------------------------------------- armazenamento ---- */

  /**
   * Guarda SKUs e parâmetros no storage informado (localStorage no navegador).
   * Toda leitura e escrita tem try/catch: sem storage, funciona só em memória.
   */
  function createStore(storage) {
    var state = null, storageOk = true;
    function save() {
      try { if (!storage) throw new Error('sem storage'); storage.setItem(KEY, JSON.stringify(state)); storageOk = true; }
      catch (e) { storageOk = false; }
    }
    function fresh() { return { skus: demoSkus(), params: Object.assign({}, DEFAULT_PARAMS) }; }
    function codes(except) { return state.skus.map(function (s) { return s.codigo; }).filter(function (c) { return c !== except; }); }
    function snapshot() { return JSON.parse(JSON.stringify(state)); }
    return {
      init: function () {
        var loaded = null;
        try { var raw = storage && storage.getItem(KEY); if (raw) loaded = JSON.parse(raw); } catch (e) { storageOk = false; loaded = null; }
        if (loaded && Array.isArray(loaded.skus) && loaded.params) {
          state = { skus: loaded.skus.filter(function (s) { return validateSku(s, [], null).ok; }), params: Object.assign({}, DEFAULT_PARAMS, loaded.params) };
          if (!validateParams(state.params).ok) state.params = Object.assign({}, DEFAULT_PARAMS);
        } else { state = fresh(); save(); }
        return snapshot();
      },
      get: snapshot,
      storageOk: function () { return storageOk; },
      reset: function () { state = fresh(); save(); return snapshot(); },
      add: function (raw) {
        var v = validateSku(raw, codes(null), null);
        if (!v.ok) return v;
        state.skus.push(v.value); save(); return v;
      },
      update: function (codigo, raw) {
        var idx = state.skus.findIndex(function (s) { return s.codigo === codigo; });
        if (idx < 0) return { ok: false, errors: [{ field: 'codigo', message: 'SKU ' + codigo + ' não encontrado.' }] };
        var v = validateSku(raw, codes(null), codigo);
        if (!v.ok) return v;
        state.skus[idx] = v.value; save(); return v;
      },
      remove: function (codigo) {
        var before = state.skus.length;
        state.skus = state.skus.filter(function (s) { return s.codigo !== codigo; });
        save(); return state.skus.length < before;
      },
      /** Importa SKUs já validados: atualiza os códigos existentes e acrescenta os novos. */
      import: function (skus) {
        var added = 0, updated = 0;
        skus.forEach(function (s) {
          var idx = state.skus.findIndex(function (x) { return x.codigo === s.codigo; });
          if (idx >= 0) { state.skus[idx] = s; updated++; } else { state.skus.push(s); added++; }
        });
        save(); return { added: added, updated: updated };
      },
      /** Aplica d̄ e σd calculados pelo histórico de demanda. */
      applyHistory: function (stats) {
        var n = 0;
        state.skus.forEach(function (s) {
          var st = stats[s.codigo];
          if (st) { s.demanda = round(st.mean, 4); s.desvioDemanda = round(st.sd, 4); n++; }
        });
        save(); return n;
      },
      clear: function () { state.skus = []; save(); return snapshot(); },
      setParams: function (raw) {
        var v = validateParams(Object.assign({}, state.params, raw));
        if (!v.ok) return v;
        state.params = v.value; save(); return v;
      }
    };
  }

  var api = {
    KEY: KEY, DEFAULT_PARAMS: DEFAULT_PARAMS, STATUS: STATUS, STATUS_ORDER: STATUS_ORDER, FIELDS: FIELDS,
    invNorm: invNorm, zFor: zFor, demandStats: demandStats, safetyStock: safetyStock, reorderPoint: reorderPoint,
    position: position, suggestion: suggestion, coverage: coverage, status: status, abcClassify: abcClassify,
    analyze: analyze, summary: summary, level: level, projectSawtooth: projectSawtooth, byRisk: byRisk,
    parseNumber: parseNumber, validateSku: validateSku, validateParams: validateParams,
    parseCSV: parseCSV, parseDate: parseDate, importSkus: importSkus, importHistory: importHistory,
    csvCell: csvCell, toCSV: toCSV, templateSkus: templateSkus, templateHistory: templateHistory,
    exportPurchase: exportPurchase, exportTable: exportTable, escapeHtml: escapeHtml, demoSkus: demoSkus, createStore: createStore
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ReposicaoCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
