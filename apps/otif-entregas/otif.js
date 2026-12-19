/* ============================================================================
   OTIF de Entregas — regras e contas
   ----------------------------------------------------------------------------
   Funções puras (sem tela, sem DOM) para calcular OTIF, OT e IF, classificar
   cada pedido, montar Pareto, ranking por transportadora e tendência semanal,
   validar cadastro, importar e exportar CSV. Datas internas em AAAA-MM-DD e
   contas em UTC, para que o fuso do computador não mude o resultado.
   No Node: module.exports. No navegador: window.OtifCore.
   Todos os dados de demonstração são fictícios e gerados aqui.
   ========================================================================== */
(function (root) {
  'use strict';

  var DAY = 86400000;
  var KEY = 'otif-entregas-v1';

  var CAUSES = [
    { id: 'coleta', label: 'Atraso na coleta', owner: 'Transportadora' },
    { id: 'transito', label: 'Atraso em trânsito', owner: 'Transportadora' },
    { id: 'expedicao', label: 'Expedição do CD atrasou', owner: 'CD' },
    { id: 'separacao', label: 'Erro de separação', owner: 'CD' },
    { id: 'estoque', label: 'Falta de estoque', owner: 'Planejamento' },
    { id: 'fiscal', label: 'Problema fiscal ou documental', owner: 'Faturamento' },
    { id: 'ausente', label: 'Cliente ausente ou fechado', owner: 'Cliente' },
    { id: 'recusa', label: 'Recusa no recebimento', owner: 'Cliente' },
    { id: 'endereco', label: 'Endereço incorreto', owner: 'Comercial' },
    { id: 'clima', label: 'Clima ou bloqueio de rodovia', owner: 'Externo' }
  ];
  var OWNERS = ['Transportadora', 'CD', 'Planejamento', 'Faturamento', 'Cliente', 'Comercial', 'Externo'];
  var NO_CAUSE = { id: '', label: 'Sem causa informada', owner: 'Sem responsável' };

  var STATUS = {
    perfeito: 'Perfeito',
    atrasado: 'Atrasado',
    incompleto: 'Incompleto',
    atrasado_incompleto: 'Atrasado e incompleto',
    aberto: 'Em aberto',
    aberto_vencido: 'Em aberto, vencido'
  };

  var UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];

  var DEFAULT_PARAMS = { meta: 95, faixa: 5, tolPrazo: 0, tolQtd: 0 };

  var COLUMNS = ['pedido', 'cliente', 'transportadora', 'uf', 'data_prometida', 'data_entrega', 'qtd_pedida', 'qtd_entregue', 'causa'];
  var REQUIRED_COLUMNS = ['pedido', 'cliente', 'transportadora', 'uf', 'data_prometida', 'qtd_pedida'];

  /* --------------------------------------------------------------- utilidades */

  function pad(n, size) { return String(n).padStart(size || 2, '0'); }

  /** Remove acentos e passa para minúsculas, para comparar textos digitados. */
  function fold(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  function escapeHtml(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* -------------------------------------------------------------------- datas */

  /** Aceita AAAA-MM-DD ou DD/MM/AAAA e devolve AAAA-MM-DD; datas impossíveis (31/02) viram null. */
  function parseDate(v) {
    if (v == null) return null;
    var s = String(v).trim(), y, m, d, r;
    if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) { y = +r[1]; m = +r[2]; d = +r[3]; }
    else if ((r = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s))) { d = +r[1]; m = +r[2]; y = +r[3]; }
    else return null;
    if (y < 1900 || y > 2999 || m < 1 || m > 12 || d < 1) return null;
    var t = new Date(Date.UTC(y, m - 1, d));
    if (t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
    return y + '-' + pad(m) + '-' + pad(d);
  }

  function toUTC(iso) { var p = iso.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function fromUTC(ms) { var d = new Date(ms); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }

  /** Dias corridos de a até b (b − a). Positivo quando b é depois de a. */
  function diffDays(a, b) { return Math.round((toUTC(b) - toUTC(a)) / DAY); }
  function addDays(iso, n) { return fromUTC(toUTC(iso) + n * DAY); }

  /** Data do calendário local de "agora" (ms ou Date), em AAAA-MM-DD. */
  function todayISO(now) {
    var d = new Date(typeof now === 'number' ? now : now == null ? Date.now() : now.getTime());
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  /** Segunda-feira da semana (segunda a domingo) que contém a data. */
  function weekStart(iso) {
    var dow = new Date(toUTC(iso)).getUTCDay(); // 0 = domingo
    return addDays(iso, dow === 0 ? -6 : 1 - dow);
  }

  function formatDateBR(iso) { if (!iso) return ''; var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }

  /* ------------------------------------------------------------------ números */

  /** Número em formato brasileiro ("1.234,5") ou com ponto ("12.5"). Vazio → null; inválido → NaN. */
  function parseNumber(v) {
    if (v == null) return null;
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    var s = String(v).trim().replace(/\s/g, '');
    if (s === '') return null;
    if (s.indexOf(',') !== -1) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
    return Number(s);
  }

  /* ------------------------------------------------------------------- causas */

  function findCause(v) {
    var f = fold(v);
    if (!f) return NO_CAUSE;
    for (var i = 0; i < CAUSES.length; i++) {
      if (fold(CAUSES[i].id) === f || fold(CAUSES[i].label) === f) return CAUSES[i];
    }
    return null;
  }

  /* --------------------------------------------------------------- parâmetros */

  function validateParams(raw) {
    raw = raw || {};
    var errors = [], out = {};
    function num(key, label, min, max, integer) {
      var v = raw[key] === undefined ? DEFAULT_PARAMS[key] : parseNumber(raw[key]);
      if (v === null || isNaN(v)) { errors.push({ field: key, message: label + ': informe um número.' }); return; }
      if (integer && Math.floor(v) !== v) { errors.push({ field: key, message: label + ': use um número inteiro de dias.' }); return; }
      if (v < min || v > max) { errors.push({ field: key, message: label + ': use um valor entre ' + min + ' e ' + max + '.' }); return; }
      out[key] = v;
    }
    num('meta', 'Meta de OTIF', 1, 100, false);
    num('faixa', 'Faixa de atenção', 0, 50, false);
    num('tolPrazo', 'Tolerância de prazo', 0, 10, true);
    num('tolQtd', 'Tolerância de quantidade', 0, 20, false);
    return { ok: errors.length === 0, params: errors.length ? null : out, errors: errors };
  }

  function withParams(p) { var r = validateParams(p || {}); return r.ok ? r.params : Object.assign({}, DEFAULT_PARAMS); }

  /* ------------------------------------------------------------------ pedidos */

  /**
   * Valida um pedido vindo do formulário ou do CSV.
   * opts.ids: lista de números de pedido já existentes (para garantir unicidade)
   * opts.ignoreId: número do pedido que está sendo editado
   * opts.today: AAAA-MM-DD (a data de entrega não pode estar no futuro)
   */
  function validateOrder(raw, opts) {
    raw = raw || {}; opts = opts || {};
    var errors = [];
    function err(field, message) { errors.push({ field: field, message: message }); }
    function text(v) { return String(v == null ? '' : v).trim().replace(/\s+/g, ' '); }

    var pedido = text(raw.pedido), cliente = text(raw.cliente), transportadora = text(raw.transportadora);
    var uf = text(raw.uf).toUpperCase();

    if (!pedido) err('pedido', 'Informe o número do pedido.');
    else if (pedido.length > 30) err('pedido', 'O número do pedido tem no máximo 30 caracteres.');
    else {
      var key = fold(pedido), ignore = opts.ignoreId != null ? fold(opts.ignoreId) : null;
      var dup = (opts.ids || []).some(function (id) { var k = fold(id); return k === key && k !== ignore; });
      if (dup) err('pedido', 'Já existe um pedido com o número ' + pedido + '.');
    }
    if (!cliente) err('cliente', 'Informe o cliente.');
    else if (cliente.length > 80) err('cliente', 'O nome do cliente tem no máximo 80 caracteres.');
    if (!transportadora) err('transportadora', 'Informe a transportadora.');
    else if (transportadora.length > 60) err('transportadora', 'O nome da transportadora tem no máximo 60 caracteres.');
    if (!uf) err('uf', 'Informe a UF de destino.');
    else if (!/^[A-Z]{2}$/.test(uf)) err('uf', 'A UF tem 2 letras (ex.: SP).');
    else if (UFS.indexOf(uf) === -1) err('uf', 'UF desconhecida: ' + uf + '.');

    var prometida = parseDate(raw.prometida);
    if (!text(raw.prometida)) err('prometida', 'Informe a data prometida.');
    else if (!prometida) err('prometida', 'Data prometida inválida (' + text(raw.prometida) + '). Use DD/MM/AAAA ou AAAA-MM-DD.');

    var entregaTxt = text(raw.entrega), entrega = null;
    if (entregaTxt) {
      entrega = parseDate(entregaTxt);
      if (!entrega) err('entrega', 'Data de entrega inválida (' + entregaTxt + '). Use DD/MM/AAAA ou AAAA-MM-DD.');
      else if (opts.today && entrega > opts.today) err('entrega', 'A data de entrega não pode estar no futuro.');
    }

    var qtdPedida = parseNumber(raw.qtdPedida);
    if (qtdPedida === null) err('qtdPedida', 'Informe a quantidade pedida.');
    else if (isNaN(qtdPedida) || qtdPedida <= 0) err('qtdPedida', 'A quantidade pedida precisa ser maior que zero.');

    var qtdEntregue = parseNumber(raw.qtdEntregue);
    if (qtdEntregue !== null && (isNaN(qtdEntregue) || qtdEntregue < 0)) err('qtdEntregue', 'A quantidade entregue precisa ser zero ou mais.');
    else if (qtdEntregue !== null && !entregaTxt) err('qtdEntregue', 'Informe a data de entrega ou deixe a quantidade entregue vazia.');
    else if (qtdEntregue === null && entregaTxt && qtdPedida > 0) qtdEntregue = qtdPedida;

    var cause = findCause(raw.causa);
    if (!cause) err('causa', 'Causa não reconhecida: ' + text(raw.causa) + '.');

    if (errors.length) return { ok: false, errors: errors, order: null };
    return {
      ok: true, errors: [],
      order: {
        pedido: pedido, cliente: cliente, transportadora: transportadora, uf: uf,
        prometida: prometida, entrega: entrega, qtdPedida: qtdPedida,
        qtdEntregue: entrega ? qtdEntregue : null, causa: cause.id
      }
    };
  }

  /** Classifica um pedido: no prazo, completo, situação, dias de atraso, causa e responsável. */
  function evaluate(order, params, today) {
    var p = withParams(params);
    var cause = findCause(order.causa) || NO_CAUSE;
    var r = { pedido: order.pedido, delivered: !!order.entrega, onTime: null, complete: null, delayDays: null, overdue: false, status: '', failure: false, cause: cause };
    if (!order.entrega) {
      r.overdue = !!today && diffDays(order.prometida, today) > p.tolPrazo;
      r.status = r.overdue ? 'aberto_vencido' : 'aberto';
      r.delayDays = r.overdue ? diffDays(order.prometida, today) : null;
      return r;
    }
    r.delayDays = diffDays(order.prometida, order.entrega);
    r.onTime = r.delayDays <= p.tolPrazo;
    r.complete = order.qtdEntregue + 1e-9 >= order.qtdPedida * (1 - p.tolQtd / 100);
    r.status = r.onTime ? (r.complete ? 'perfeito' : 'incompleto') : (r.complete ? 'atrasado' : 'atrasado_incompleto');
    r.failure = r.status !== 'perfeito';
    return r;
  }

  /** Nível do indicador contra a meta: ok, atencao, critico ou sem-dados. */
  function level(value, meta, faixa) {
    if (value == null || isNaN(value)) return 'sem-dados';
    if (value + 1e-9 >= meta) return 'ok';
    if (value + 1e-9 >= meta - faixa) return 'atencao';
    return 'critico';
  }

  function pct(a, b) { return b > 0 ? (a / b) * 100 : null; }

  /** Indicadores do conjunto de pedidos. */
  function summarize(orders, params, today) {
    var p = withParams(params);
    var s = { total: 0, entregues: 0, abertos: 0, vencidos: 0, perfeitos: 0, soAtraso: 0, soIncompleto: 0, atrasadoIncompleto: 0,
      noPrazo: 0, completos: 0, falhas: 0, falhasSemCausa: 0, atrasoTotal: 0, atrasados: 0 };
    (orders || []).forEach(function (o) {
      var e = evaluate(o, p, today);
      s.total++;
      if (!e.delivered) { s.abertos++; if (e.overdue) s.vencidos++; return; }
      s.entregues++;
      if (e.onTime) s.noPrazo++; else { s.atrasados++; s.atrasoTotal += e.delayDays; }
      if (e.complete) s.completos++;
      if (e.status === 'perfeito') s.perfeitos++;
      else if (e.status === 'atrasado') s.soAtraso++;
      else if (e.status === 'incompleto') s.soIncompleto++;
      else s.atrasadoIncompleto++;
      if (e.failure) { s.falhas++; if (!e.cause.id) s.falhasSemCausa++; }
    });
    s.otif = pct(s.perfeitos, s.entregues);
    s.ot = pct(s.noPrazo, s.entregues);
    s.if = pct(s.completos, s.entregues);
    s.atrasoMedio = s.atrasados ? s.atrasoTotal / s.atrasados : null;
    s.level = level(s.otif, p.meta, p.faixa);
    s.faltam = s.entregues ? Math.max(0, Math.ceil(s.entregues * p.meta / 100 - s.perfeitos - 1e-9)) : null;
    s.gap = s.otif == null ? null : s.otif - p.meta;
    delete s.atrasoTotal;
    return s;
  }

  /** Falhas entregues agrupadas por causa ou por responsável, da maior para a menor, com % acumulado. */
  function pareto(orders, params, today, by) {
    var p = withParams(params), groups = {}, total = 0;
    (orders || []).forEach(function (o) {
      var e = evaluate(o, p, today);
      if (!e.failure) return;
      total++;
      var key = by === 'responsavel' ? e.cause.owner : (e.cause.id || '_sem');
      if (!groups[key]) groups[key] = { key: key, label: by === 'responsavel' ? e.cause.owner : e.cause.label, owner: e.cause.owner, semCausa: !e.cause.id, count: 0 };
      groups[key].count++;
    });
    var rows = Object.keys(groups).map(function (k) { return groups[k]; }).sort(function (a, b) {
      return b.count - a.count || (a.semCausa - b.semCausa) || a.label.localeCompare(b.label, 'pt-BR');
    });
    var cum = 0;
    rows.forEach(function (r) { cum += r.count; r.pct = r.count / total * 100; r.cumPct = cum / total * 100; });
    return { total: total, rows: rows };
  }

  /** Ranking por transportadora, pior OTIF primeiro (sem entregues vai para o fim). */
  function byCarrier(orders, params, today) {
    var p = withParams(params), groups = {};
    (orders || []).forEach(function (o) { (groups[o.transportadora] = groups[o.transportadora] || []).push(o); });
    return Object.keys(groups).map(function (name) {
      var list = groups[name], s = summarize(list, p, today), own = 0, internal = 0, none = 0;
      list.forEach(function (o) {
        var e = evaluate(o, p, today);
        if (!e.failure) return;
        if (!e.cause.id) none++; else if (e.cause.owner === 'Transportadora') own++; else internal++;
      });
      return { transportadora: name, entregues: s.entregues, ot: s.ot, if: s.if, otif: s.otif, level: s.level, vencidos: s.vencidos,
        abertos: s.abertos, falhas: s.falhas, falhasTransportadora: own, falhasOutras: internal, falhasSemCausa: none };
    }).sort(function (a, b) {
      if (a.otif == null && b.otif == null) return a.transportadora.localeCompare(b.transportadora, 'pt-BR');
      if (a.otif == null) return 1;
      if (b.otif == null) return -1;
      return a.otif - b.otif || b.entregues - a.entregues || a.transportadora.localeCompare(b.transportadora, 'pt-BR');
    });
  }

  /** OTIF por semana da data prometida (segunda a domingo), com semanas vazias preenchidas. */
  function weekly(orders, params, today) {
    var p = withParams(params), groups = {};
    (orders || []).forEach(function (o) {
      if (!o.entrega) return;
      var w = weekStart(o.prometida);
      (groups[w] = groups[w] || []).push(o);
    });
    var keys = Object.keys(groups).sort();
    if (!keys.length) return [];
    var out = [];
    for (var w = keys[0]; w <= keys[keys.length - 1]; w = addDays(w, 7)) {
      var s = summarize(groups[w] || [], p, today);
      out.push({ start: w, end: addDays(w, 6), entregues: s.entregues, perfeitos: s.perfeitos, otif: s.otif, level: s.level });
    }
    return out;
  }

  /**
   * Filtros: de/ate (data prometida), transportadora, uf, situacao e busca (q).
   * situacao aceita as chaves de STATUS, 'falhas' (entregues fora do OTIF) e 'sem-causa'.
   */
  function filterOrders(orders, f, params, today) {
    f = f || {};
    var p = withParams(params), q = fold(f.q);
    return (orders || []).filter(function (o) {
      if (f.de && o.prometida < f.de) return false;
      if (f.ate && o.prometida > f.ate) return false;
      if (f.transportadora && o.transportadora !== f.transportadora) return false;
      if (f.uf && o.uf !== f.uf) return false;
      if (f.situacao) {
        var e = evaluate(o, p, today);
        if (f.situacao === 'falhas') { if (!e.failure) return false; }
        else if (f.situacao === 'sem-causa') { if (!e.failure || e.cause.id) return false; }
        else if (f.situacao === 'atrasados') { if (e.onTime !== false) return false; }
        else if (f.situacao === 'incompletos') { if (e.complete !== false) return false; }
        else if (e.status !== f.situacao) return false;
      }
      if (q) {
        var c = findCause(o.causa) || NO_CAUSE;
        var hay = fold([o.pedido, o.cliente, o.transportadora, o.uf, c.id ? c.label : '', c.id ? c.owner : ''].join(' '));
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  /* ---------------------------------------------------------------------- CSV */

  function detectDelimiter(text) {
    var line = text.split(/\r?\n/)[0] || '', inQ = false, semi = 0, comma = 0;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (ch === '"') inQ = !inQ;
      else if (!inQ && ch === ';') semi++;
      else if (!inQ && ch === ',') comma++;
    }
    return semi >= comma && semi > 0 ? ';' : comma > 0 ? ',' : ';';
  }

  /** Lê CSV com ; ou , aspas, "" escapado, BOM e quebras de linha dentro de aspas. Devolve {line, cells}. */
  function parseCSVRows(text) {
    text = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    var delim = detectDelimiter(text), rows = [], cells = [], cell = '', inQ = false, line = 1, start = 1, i = 0;
    function endRow() {
      cells.push(cell);
      if (cells.some(function (c) { return c.trim() !== ''; })) rows.push({ line: start, cells: cells });
      cells = []; cell = '';
    }
    for (; i < text.length; i++) {
      var ch = text[i];
      if (inQ) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false; }
        else { if (ch === '\n') line++; cell += ch; }
      } else if (ch === '"') inQ = true;
      else if (ch === delim) { cells.push(cell); cell = ''; }
      else if (ch === '\r') { /* ignora: \r\n vira \n */ }
      else if (ch === '\n') { endRow(); line++; start = line; }
      else cell += ch;
    }
    if (cell !== '' || cells.length) endRow();
    return rows;
  }

  function parseCSV(text) { return parseCSVRows(text).map(function (r) { return r.cells; }); }

  var HEADER_ALIASES = {
    pedido: ['pedido', 'numero_pedido', 'n_pedido', 'id'],
    cliente: ['cliente'],
    transportadora: ['transportadora', 'transportador'],
    uf: ['uf', 'estado'],
    data_prometida: ['data_prometida', 'prometida', 'data_prevista'],
    data_entrega: ['data_entrega', 'entrega', 'data_entregue'],
    qtd_pedida: ['qtd_pedida', 'quantidade_pedida', 'pedida'],
    qtd_entregue: ['qtd_entregue', 'quantidade_entregue', 'entregue'],
    causa: ['causa', 'causa_falha', 'motivo']
  };

  function headerKey(h) {
    var k = fold(h).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    for (var col in HEADER_ALIASES) if (HEADER_ALIASES[col].indexOf(k) !== -1) return col;
    return null;
  }

  /** Importa CSV: devolve pedidos válidos (added) e linhas recusadas com número e motivo. */
  function importOrders(text, existing, today) {
    var rows = parseCSVRows(text), result = { added: [], errors: [], lines: 0 };
    if (!rows.length) { result.errors.push({ line: 1, pedido: '', motivo: 'Arquivo vazio.' }); return result; }
    var idx = {};
    rows[0].cells.forEach(function (h, i) { var k = headerKey(h); if (k && idx[k] === undefined) idx[k] = i; });
    var missing = REQUIRED_COLUMNS.filter(function (c) { return idx[c] === undefined; });
    if (missing.length) {
      result.errors.push({ line: rows[0].line, pedido: '', motivo: 'Cabeçalho sem a(s) coluna(s): ' + missing.join(', ') + '. Baixe o modelo de CSV.' });
      return result;
    }
    var ids = (existing || []).map(function (o) { return o.pedido; });
    rows.slice(1).forEach(function (r) {
      result.lines++;
      function get(c) { return idx[c] === undefined ? '' : (r.cells[idx[c]] || ''); }
      var v = validateOrder({
        pedido: get('pedido'), cliente: get('cliente'), transportadora: get('transportadora'), uf: get('uf'),
        prometida: get('data_prometida'), entrega: get('data_entrega'), qtdPedida: get('qtd_pedida'),
        qtdEntregue: get('qtd_entregue'), causa: get('causa')
      }, { ids: ids, today: today });
      if (!v.ok) {
        result.errors.push({ line: r.line, pedido: String(get('pedido')).trim(), motivo: v.errors.map(function (e) { return e.message; }).join(' ') });
        return;
      }
      ids.push(v.order.pedido);
      result.added.push(v.order);
    });
    return result;
  }

  /** Célula de CSV: número com vírgula; texto que começa com = + - @ tab ou CR recebe apóstrofo. */
  function csvCell(v) {
    if (v == null) return '';
    if (typeof v === 'number') return isFinite(v) ? String(v).replace('.', ',') : '';
    var s = String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^[-+]?\d+([.,]\d+)?$/.test(s)) s = "'" + s;
    if (/[;"\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function toCSV(header, rows) {
    return '\uFEFF' + [header].concat(rows).map(function (r) { return r.map(csvCell).join(';'); }).join('\r\n') + '\r\n';
  }

  function round1(n) { return Math.round(n * 10) / 10; }

  /** Exporta os pedidos com as colunas calculadas. */
  function exportOrders(orders, params, today) {
    var p = withParams(params);
    var header = COLUMNS.concat(['situacao', 'dias_atraso', 'no_prazo', 'completo', 'responsavel']);
    var rows = (orders || []).map(function (o) {
      var e = evaluate(o, p, today);
      return [o.pedido, o.cliente, o.transportadora, o.uf, formatDateBR(o.prometida), formatDateBR(o.entrega), o.qtdPedida,
        o.qtdEntregue == null ? '' : o.qtdEntregue, e.cause.id ? e.cause.label : '', STATUS[e.status],
        e.delayDays == null ? '' : Math.max(0, e.delayDays), e.onTime == null ? '' : e.onTime ? 'Sim' : 'Não',
        e.complete == null ? '' : e.complete ? 'Sim' : 'Não', e.cause.id ? e.cause.owner : ''];
    });
    return toCSV(header, rows);
  }

  function templateCSV(today) {
    var t = today || '2026-12-01', d = function (n) { return formatDateBR(addDays(t, n)); };
    return toCSV(COLUMNS, [
      ['PED-EX-0001', 'Cliente Exemplo 001', 'Rota Exemplo Cargas', 'SP', d(-6), d(-6), 120, 120, ''],
      ['PED-EX-0002', 'Cliente Exemplo 002', 'Via Fictícia Log', 'PR', d(-5), d(-3), 80, 80, 'Atraso em trânsito'],
      ['PED-EX-0003', 'Cliente Exemplo 003', 'Carga Amostra Sul', 'RS', d(-4), d(-4), 50, 42, 'estoque'],
      ['PED-EX-0004', 'Cliente Exemplo 004', 'TransModelo Express', 'MG', d(2), '', 30, '', '']
    ]);
  }

  /* --------------------------------------------------- cenário de demonstração */

  var DEMO_CARRIERS = [
    // nome, prob. de atraso, prob. de incompleto, peso no volume
    ['Rota Exemplo Cargas', 0.03, 0.02, 0.24],
    ['TransModelo Express', 0.06, 0.03, 0.22],
    ['Via Fictícia Log', 0.20, 0.07, 0.20],
    ['Carga Amostra Sul', 0.04, 0.04, 0.18],
    ['Expresso Demonstração', 0.08, 0.04, 0.16]
  ];
  var DEMO_SEED = 1969;
  var DEMO_UFS = ['SP', 'SP', 'SP', 'RJ', 'MG', 'MG', 'ES', 'PR', 'PR', 'SC', 'RS', 'RS'];
  var LATE_CAUSES = ['coleta', 'transito', 'transito', 'transito', 'expedicao', 'expedicao', 'fiscal', 'ausente', 'clima', 'endereco'];
  var SHORT_CAUSES = ['separacao', 'separacao', 'estoque', 'estoque', 'estoque', 'recusa'];

  /** ~160 pedidos fictícios nas últimas 8 semanas a partir de hoje. Mesmo "hoje" → mesmos pedidos. */
  function demoOrders(now, seedValue) {
    var today = typeof now === 'string' ? now : todayISO(now);
    var seed = seedValue || DEMO_SEED;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function pick(list) { return list[Math.floor(rnd() * list.length)]; }
    function carrier() {
      var x = rnd(), acc = 0;
      for (var i = 0; i < DEMO_CARRIERS.length; i++) { acc += DEMO_CARRIERS[i][3]; if (x < acc) return DEMO_CARRIERS[i]; }
      return DEMO_CARRIERS[DEMO_CARRIERS.length - 1];
    }
    var orders = [], n = 0, N = 160, first = addDays(weekStart(today), -49), span = diffDays(first, today) + 2;
    for (var k = 0; k < N; k++) {
      var c = carrier();
      // Data prometida da segunda-feira de 7 semanas atrás até 3 dias à frente.
      var prometida = addDays(first, Math.floor((k / N) * span) + Math.floor(rnd() * 3));
      var qtd = 10 * (2 + Math.floor(rnd() * 39));
      var o = { pedido: 'PED-' + pad(10001 + n++, 5), cliente: 'Cliente Exemplo ' + pad(1 + Math.floor(rnd() * 40), 3), transportadora: c[0],
        uf: pick(DEMO_UFS), prometida: prometida, entrega: null, qtdPedida: qtd, qtdEntregue: null, causa: '' };
      // A transportadora pior piora nas últimas semanas: a tendência mostra isso.
      var recent = diffDays(prometida, today) < 21;
      var pLate = c[1] * (c[0] === 'Via Fictícia Log' && recent ? 1.5 : 1);
      var late = rnd() < pLate, short = rnd() < c[2];
      if (late && !short && rnd() < 0.18) short = true; // atraso costuma vir junto com corte na carga
      var delay = late ? 1 + Math.floor(rnd() * 4) : -Math.floor(rnd() * 2);
      var entrega = addDays(prometida, delay);
      var stillOpen = entrega >= today || (diffDays(prometida, today) <= 1 && rnd() < 0.5);
      if (!stillOpen) {
        o.entrega = entrega;
        o.qtdEntregue = short ? Math.max(1, Math.floor(qtd * (0.55 + rnd() * 0.4))) : qtd;
        if (late || short) {
          var withCause = rnd() > 0.12;
          var lateCause = c[0] === 'Via Fictícia Log' && rnd() < 0.75 ? pick(['transito', 'transito', 'coleta']) : pick(LATE_CAUSES);
          if (withCause) o.causa = late && (!short || rnd() < 0.5) ? lateCause : pick(SHORT_CAUSES);
        }
      }
      orders.push(o);
    }
    // Pedidos vencidos em aberto (prometidos há alguns dias e sem entrega).
    [[3, 'Via Fictícia Log'], [5, 'Via Fictícia Log'], [8, 'Via Fictícia Log'], [4, 'Expresso Demonstração'], [2, 'TransModelo Express']].forEach(function (v) {
      orders.push({ pedido: 'PED-' + pad(10001 + n++, 5), cliente: 'Cliente Exemplo ' + pad(1 + Math.floor(rnd() * 40), 3), transportadora: v[1],
        uf: pick(DEMO_UFS), prometida: addDays(today, -v[0]), entrega: null, qtdPedida: 10 * (3 + Math.floor(rnd() * 20)), qtdEntregue: null, causa: '' });
    });
    return orders;
  }

  /* ---------------------------------------------------------------- armazenamento */

  /**
   * Guarda pedidos e parâmetros no storage (localStorage no navegador).
   * Funciona sem storage: segue em memória e avisa por store.persistent === false.
   */
  function createStore(storage, now) {
    var clock = typeof now === 'function' ? now : function () { return now == null ? Date.now() : now; };
    var state = null, api;
    function today() { return todayISO(clock()); }
    function copy(x) { return JSON.parse(JSON.stringify(x)); }
    function save() {
      try { storage.setItem(KEY, JSON.stringify(state)); api.persistent = true; }
      catch (e) { api.persistent = false; }
    }
    function fresh() { return { version: 1, orders: demoOrders(today()), params: Object.assign({}, DEFAULT_PARAMS) }; }
    function ids() { return state.orders.map(function (o) { return o.pedido; }); }
    function indexOf(pedido) { var k = fold(pedido); for (var i = 0; i < state.orders.length; i++) if (fold(state.orders[i].pedido) === k) return i; return -1; }

    api = {
      persistent: true,
      today: today,
      init: function () {
        var loaded = null;
        try { loaded = JSON.parse(storage.getItem(KEY)); } catch (e) { loaded = null; api.persistent = false; }
        if (loaded && Array.isArray(loaded.orders) && loaded.params) {
          state = { version: 1, orders: loaded.orders, params: withParams(loaded.params) };
        } else { state = fresh(); save(); }
        return api;
      },
      orders: function () { return copy(state.orders); },
      params: function () { return Object.assign({}, state.params); },
      reset: function () { state = fresh(); save(); },
      clear: function () { state.orders = []; save(); },
      add: function (raw) {
        var v = validateOrder(raw, { ids: ids(), today: today() });
        if (v.ok) { state.orders.push(v.order); save(); }
        return v;
      },
      update: function (pedido, raw) {
        var i = indexOf(pedido);
        if (i === -1) return { ok: false, errors: [{ field: 'pedido', message: 'Pedido não encontrado.' }], order: null };
        var v = validateOrder(raw, { ids: ids(), ignoreId: state.orders[i].pedido, today: today() });
        if (v.ok) { state.orders[i] = v.order; save(); }
        return v;
      },
      remove: function (pedido) {
        var i = indexOf(pedido);
        if (i === -1) return false;
        state.orders.splice(i, 1); save();
        return true;
      },
      importCSV: function (text) {
        var r = importOrders(text, state.orders, today());
        if (r.added.length) { state.orders = state.orders.concat(r.added); save(); }
        return r;
      },
      setParams: function (raw) {
        var v = validateParams(Object.assign({}, state.params, raw));
        if (v.ok) { state.params = v.params; save(); }
        return v;
      }
    };
    return api;
  }

  var api = {
    KEY: KEY, CAUSES: CAUSES, OWNERS: OWNERS, NO_CAUSE: NO_CAUSE, STATUS: STATUS, UFS: UFS, DEFAULT_PARAMS: DEFAULT_PARAMS, COLUMNS: COLUMNS,
    parseDate: parseDate, diffDays: diffDays, addDays: addDays, todayISO: todayISO, weekStart: weekStart, formatDateBR: formatDateBR,
    parseNumber: parseNumber, findCause: findCause, validateParams: validateParams, validateOrder: validateOrder,
    evaluate: evaluate, level: level, summarize: summarize, pareto: pareto, byCarrier: byCarrier, weekly: weekly,
    filterOrders: filterOrders, parseCSV: parseCSV, importOrders: importOrders, csvCell: csvCell, toCSV: toCSV,
    exportOrders: exportOrders, templateCSV: templateCSV, escapeHtml: escapeHtml, fold: fold, demoOrders: demoOrders,
    createStore: createStore, round1: round1
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OtifCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
