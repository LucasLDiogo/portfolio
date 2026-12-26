/* ============================================================================
   Cubagem e Ocupação de Carga — regras e contas
   ----------------------------------------------------------------------------
   Funções puras (sem tela) para cubagem, encaixe no baú, viagens, ocupação,
   sugestão de veículo, indicador do plano, consolidação, CSV e o
   armazenamento da demonstração. Roda no navegador (window.CubagemCore) e no
   Node (module.exports), onde é testado com node:test.
   Veículos, capacidades, custos e cargas são exemplos fictícios e editáveis:
   referência ilustrativa — confirme com a transportadora.
   ========================================================================== */
(function (root) {
  'use strict';

  var KEY = 'cubagem-carga-v1';
  var DAY_MS = 86400000;
  var EPS = 1e-9;

  var DEFAULT_PARAMS = {
    meta: 85,           // % mínimo de ocupação efetiva média das viagens
    faixa: 10,          // p.p. abaixo da meta ainda tratados como atenção
    fatorCubagem: 300,  // kg/m³ (convenção usual do rodoviário; confirme com a transportadora)
    aproveitamento: 90  // % do volume geométrico do baú aproveitável (perdas de arrumação)
  };

  // Situação da carga, em ordem de risco (a ordem define a ordenação).
  var STATUS = {
    nao_cabe: { label: 'Não cabe', rank: 0 },
    critico: { label: 'Frete morto', rank: 1 },
    atencao: { label: 'Atenção', rank: 2 },
    ok: { label: 'OK', rank: 3 },
    sem_volumes: { label: 'Sem volumes', rank: 4 }
  };
  var STATUS_ORDER = ['nao_cabe', 'critico', 'atencao', 'ok', 'sem_volumes'];

  var LIMITANTE_LABEL = { peso: 'Peso', volume: 'Volume' };

  function error(code, message) { var e = new Error(message); e.code = code; return e; }
  function round(n, d) { var f = Math.pow(10, d || 0); return Math.round((n + (n >= 0 ? EPS : -EPS)) * f) / f; }
  function fmt(n, d) {
    var s = round(n, d).toFixed(d), neg = s[0] === '-';
    if (neg) s = s.slice(1);
    var parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (neg ? '-' : '') + parts.join(',');
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ------------------------------------------------------------ contas ---- */

  /** Volume de uma linha de volumes em m³ (dimensões em cm). */
  function itemVolume(v) { return v.quantidade * v.comprimento * v.largura * v.altura / 1e6; }

  /** Totais da carga: volume geométrico, peso real, cubado e taxável. */
  function loadTotals(volumes, fatorCubagem) {
    var fator = fatorCubagem === undefined ? DEFAULT_PARAMS.fatorCubagem : fatorCubagem;
    var vol = 0, peso = 0, qtd = 0, naoEmp = 0;
    (volumes || []).forEach(function (v) {
      vol += itemVolume(v);
      peso += v.quantidade * v.peso;
      qtd += v.quantidade;
      if (!v.empilhavel) naoEmp += v.quantidade;
    });
    var cubado = vol * fator;
    return { linhas: (volumes || []).length, quantidade: qtd, naoEmpilhaveis: naoEmp, volume: vol, pesoReal: peso, pesoCubado: cubado, pesoTaxavel: Math.max(peso, cubado) };
  }

  /** Volume geométrico do baú (m³). */
  function bodyVolume(veic) { return veic.comprimento * veic.largura * veic.altura; }
  /** Volume útil = volume geométrico × aproveitamento %. */
  function usableVolume(veic, aproveitamento) {
    var ap = aproveitamento === undefined ? DEFAULT_PARAMS.aproveitamento : aproveitamento;
    return bodyVolume(veic) * ap / 100;
  }

  /**
   * Volume efetivo no baú (m³): empilháveis ocupam C×L×A; não empilháveis
   * ocupam a coluna inteira, C×L×altura do baú (nada vai em cima deles).
   */
  function effectiveVolume(volumes, veic) {
    var hBau = veic.altura * 100;
    return (volumes || []).reduce(function (t, v) {
      var h = v.empilhavel ? v.altura : Math.max(v.altura, hBau);
      return t + v.quantidade * v.comprimento * v.largura * h / 1e6;
    }, 0);
  }

  /**
   * Encaixe dimensional de um volume no baú: altura ≤ altura do baú e a base
   * cabe no piso, de frente ou girada 90° (C×L ou L×C).
   * Devolve null quando cabe, ou o motivo ('altura' | 'piso').
   */
  function fitProblem(v, veic) {
    var C = veic.comprimento * 100, L = veic.largura * 100, A = veic.altura * 100;
    if (v.altura > A + EPS) return 'altura';
    var reto = v.comprimento <= C + EPS && v.largura <= L + EPS;
    var girado = v.largura <= C + EPS && v.comprimento <= L + EPS;
    return reto || girado ? null : 'piso';
  }
  function fits(v, veic) { return fitProblem(v, veic) === null; }

  /** Viagens = teto da razão (mínimo 1). 1,0 → 1; 1,0001 → 2. */
  function tripsFor(razao) { return Math.max(1, Math.ceil(razao - 1e-9)); }

  /**
   * Avalia uma carga num veículo: encaixe, razões de peso e volume, viagens,
   * ocupação por viagem, limitante e custos.
   */
  function evaluate(volumes, veic, params) {
    var p = Object.assign({}, DEFAULT_PARAMS, params || {});
    var probs = [];
    (volumes || []).forEach(function (v) {
      var m = fitProblem(v, veic);
      if (m) probs.push({ descricao: v.descricao, motivo: m, comprimento: v.comprimento, largura: v.largura, altura: v.altura });
    });
    var tot = loadTotals(volumes, p.fatorCubagem);
    var util = usableVolume(veic, p.aproveitamento);
    var volEf = effectiveVolume(volumes, veic);
    var rPeso = veic.capacidade > 0 ? tot.pesoReal / veic.capacidade : Infinity;
    var rVol = util > 0 ? volEf / util : Infinity;
    var razao = Math.max(rPeso, rVol);
    var viavel = probs.length === 0 && isFinite(razao) && tot.linhas > 0;
    var viagens = isFinite(razao) ? tripsFor(razao) : null;
    var ocup = viagens ? razao / viagens : null;
    var custo = viagens ? viagens * veic.custo : null;
    return {
      id: veic.id, nome: veic.nome, capacidade: veic.capacidade, custoViagem: veic.custo,
      viavel: viavel, problemas: probs,
      volumeUtil: util, volumeEfetivo: volEf,
      razaoPeso: rPeso, razaoVolume: rVol, razao: razao, viagens: viagens,
      pctPeso: viagens ? rPeso / viagens * 100 : null,
      pctVolume: viagens ? rVol / viagens * 100 : null,
      pctEfetiva: ocup === null ? null : ocup * 100,
      limitante: rPeso >= rVol ? 'peso' : 'volume',
      custo: custo,
      custoM3: custo !== null && tot.volume > 0 ? custo / tot.volume : null,
      custoKg: custo !== null && tot.pesoReal > 0 ? custo / tot.pesoReal : null,
      custoVazio: custo !== null ? custo * (1 - ocup) : null
    };
  }

  /**
   * Sugestão: entre os veículos viáveis, menor custo total; empate → maior
   * ocupação efetiva; empate → menor capacidade; empate → nome.
   */
  function suggest(evals) {
    var ok = evals.filter(function (e) { return e.viavel; });
    if (!ok.length) return null;
    ok.sort(function (a, b) {
      if (Math.abs(a.custo - b.custo) > 0.005) return a.custo - b.custo;
      if (Math.abs(a.pctEfetiva - b.pctEfetiva) > 1e-6) return b.pctEfetiva - a.pctEfetiva;
      if (a.capacidade !== b.capacidade) return a.capacidade - b.capacidade;
      return a.nome < b.nome ? -1 : a.nome > b.nome ? 1 : 0;
    });
    return ok[0];
  }

  /** Estado do indicador: ok ≥ meta; atenção ≥ meta − faixa; crítico abaixo; vazio sem dados. */
  function level(pct, meta, faixa) {
    if (pct === null || pct === undefined || !isFinite(pct)) return 'vazio';
    if (pct >= meta - EPS) return 'ok';
    if (pct >= meta - faixa - EPS) return 'atencao';
    return 'critico';
  }

  function dims(v) { return fmt(v.comprimento, 0) + '×' + fmt(v.largura, 0) + '×' + fmt(v.altura, 0) + ' cm'; }
  function bauCm(veic) { return fmt(veic.comprimento * 100, 0) + '×' + fmt(veic.largura * 100, 0) + '×' + fmt(veic.altura * 100, 0) + ' cm'; }

  /** Motivo, em texto, de um volume não caber num veículo. */
  function problemText(pr, veic) {
    return '"' + pr.descricao + '" (' + dims(pr) + ') ' + (pr.motivo === 'altura' ? 'é mais alto que o baú' : 'não cabe no piso, nem girado,') + ' do ' + veic.nome + ' (' + bauCm(veic) + ').';
  }

  /**
   * Analisa uma carga contra o catálogo inteiro. O veículo usado é o escolhido
   * pelo usuário ou, sem escolha, o sugerido.
   * Situação: sem volumes → não cabe → frete morto (< meta − faixa) → atenção (< meta) → ok.
   */
  function analyzeLoad(carga, veiculos, params) {
    var p = Object.assign({}, DEFAULT_PARAMS, params || {});
    var vols = carga.volumes || [];
    var tot = loadTotals(vols, p.fatorCubagem);
    var comp = (veiculos || []).map(function (v) { return evaluate(vols, v, p); });
    var sug = vols.length ? suggest(comp) : null;
    var escolhido = carga.veiculo ? comp.filter(function (e) { return e.id === carga.veiculo; })[0] || null : null;
    var usado = escolhido || sug;
    var origem = escolhido ? 'escolhido' : sug ? 'sugerido' : null;
    var st, motivo = '';
    if (!vols.length) { st = 'sem_volumes'; motivo = 'Cadastre os volumes da carga.'; }
    else if (!comp.length) { st = 'nao_cabe'; motivo = 'Catálogo de veículos vazio: cadastre ao menos um veículo.'; }
    else if (escolhido && !escolhido.viavel) {
      st = 'nao_cabe';
      var vEsc = veiculos.filter(function (v) { return v.id === escolhido.id; })[0];
      motivo = 'Não cabe no veículo escolhido: ' + problemText(escolhido.problemas[0], vEsc) + (sug ? ' Sugerido: ' + sug.nome + '.' : '');
    } else if (!sug) {
      st = 'nao_cabe';
      var pr = null;
      vols.some(function (v) {
        if (!(veiculos || []).some(function (veic) { return fits(v, veic); })) { pr = v; return true; }
        return false;
      });
      motivo = pr ? 'O volume "' + pr.descricao + '" (' + dims(pr) + ') não cabe em nenhum veículo do catálogo.'
        : 'Nenhum veículo do catálogo comporta todos os volumes juntos.';
    } else {
      st = level(usado.pctEfetiva, p.meta, p.faixa);
      if (st === 'critico') motivo = 'Ocupação de ' + fmt(usado.pctEfetiva, 1) + '%: frete morto. Consolide com outra carga ou use um veículo menor.';
      else if (st === 'atencao') motivo = 'Ocupação de ' + fmt(usado.pctEfetiva, 1) + '%, abaixo da meta de ' + fmt(p.meta, 1) + '%.';
    }
    var planejada = st === 'ok' || st === 'atencao' || st === 'critico';
    var economia = 0;
    if (planejada && origem === 'escolhido' && sug && escolhido.custo > sug.custo + 0.005) economia = escolhido.custo - sug.custo;
    return {
      codigo: carga.codigo, destino: carga.destino, dataSaida: carga.dataSaida, veiculoEscolhido: carga.veiculo || '',
      totais: tot, comparacao: comp, sugerido: sug, usado: usado,
      origem: origem, status: st, statusLabel: STATUS[st].label, rank: STATUS[st].rank, motivo: motivo, planejada: planejada,
      economia: economia,
      viagens: planejada ? usado.viagens : null,
      pctPeso: planejada ? usado.pctPeso : null,
      pctVolume: planejada ? usado.pctVolume : null,
      pctEfetiva: planejada ? usado.pctEfetiva : null,
      limitante: planejada ? usado.limitante : null,
      custo: planejada ? usado.custo : null,
      custoVazio: planejada ? usado.custoVazio : null
    };
  }

  function analyze(cargas, veiculos, params) {
    return (cargas || []).map(function (c) { return analyzeLoad(c, veiculos, params); });
  }

  /** Ordem por risco: situação, menor ocupação, data de saída, código. */
  function byRisk(a, b) {
    var oa = a.pctEfetiva === null ? Infinity : a.pctEfetiva, ob = b.pctEfetiva === null ? Infinity : b.pctEfetiva;
    return a.rank - b.rank || oa - ob || (a.dataSaida < b.dataSaida ? -1 : a.dataSaida > b.dataSaida ? 1 : 0) || (a.codigo < b.codigo ? -1 : a.codigo > b.codigo ? 1 : 0);
  }

  /**
   * Resumo do plano (das linhas já filtradas). Indicador principal:
   * ocupação efetiva média = Σ razão ÷ Σ viagens das cargas planejadas.
   */
  function summary(rows, params) {
    var p = Object.assign({}, DEFAULT_PARAMS, params || {});
    var counts = {};
    STATUS_ORDER.forEach(function (k) { counts[k] = 0; });
    var somaRazao = 0, viagens = 0, custo = 0, vazio = 0, economia = 0, cargasEconomia = 0, peso = 0, volume = 0;
    var lim = { peso: 0, volume: 0 };
    rows.forEach(function (r) {
      counts[r.status]++;
      if (!r.planejada) return;
      somaRazao += r.usado.razao; viagens += r.viagens; custo += r.custo; vazio += r.custoVazio;
      peso += r.totais.pesoReal; volume += r.totais.volume;
      lim[r.limitante]++;
      if (r.economia > 0) { economia += r.economia; cargasEconomia++; }
    });
    var planejadas = counts.ok + counts.atencao + counts.critico;
    var pct = viagens > 0 ? somaRazao / viagens * 100 : null;
    var lvl = level(pct, p.meta, p.faixa);
    var alerta;
    if (lvl === 'vazio') alerta = 'Sem cargas planejadas no filtro. Cadastre ou importe cargas com volumes, ou limpe os filtros.';
    else if (lvl === 'ok') alerta = 'Dentro da meta: ocupação efetiva média de ' + fmt(pct, 1) + '% nas ' + viagens + ' viagens (meta ≥ ' + fmt(p.meta, 1) + '%).';
    else if (lvl === 'atencao') alerta = 'Atenção: ocupação média de ' + fmt(pct, 1) + '%, abaixo da meta de ' + fmt(p.meta, 1) + '%, ainda dentro da faixa de ' + fmt(p.faixa, 1) + ' p.p. Revise as cargas abaixo da meta.';
    else alerta = 'Crítico: ocupação média de ' + fmt(pct, 1) + '%, ' + fmt(p.meta - pct, 1) + ' p.p. abaixo da meta. Há frete morto: consolide cargas do mesmo dia ou peça veículos menores.';
    return {
      total: rows.length, planejadas: planejadas, viagens: viagens, pctOcupacao: pct, nivel: lvl, alerta: alerta, counts: counts,
      custoTotal: custo, custoVazio: vazio, economia: economia, cargasEconomia: cargasEconomia,
      naoCabe: counts.nao_cabe, limitante: lim, pesoTotal: peso, volumeTotal: volume
    };
  }

  /**
   * Consolidação: para cada data de saída com 2+ cargas planejadas abaixo da
   * meta, simula todas juntas num só plano e compara o custo. Só aparece
   * quando juntar sai mais barato (supõe que a rota permite as entregas).
   */
  function consolidation(rows, cargas, veiculos, params) {
    var p = Object.assign({}, DEFAULT_PARAMS, params || {});
    var byCode = {};
    (cargas || []).forEach(function (c) { byCode[c.codigo] = c; });
    var groups = {};
    rows.forEach(function (r) {
      if (!r.planejada || r.pctEfetiva >= p.meta - EPS || !byCode[r.codigo]) return;
      (groups[r.dataSaida] = groups[r.dataSaida] || []).push(r);
    });
    var out = [];
    Object.keys(groups).sort().forEach(function (d) {
      var g = groups[d].slice().sort(function (a, b) { return a.codigo < b.codigo ? -1 : 1; });
      if (g.length < 2) return;
      var vols = [];
      g.forEach(function (r) { vols = vols.concat(byCode[r.codigo].volumes); });
      var comp = (veiculos || []).map(function (v) { return evaluate(vols, v, p); });
      var s = suggest(comp);
      if (!s) return;
      var antes = g.reduce(function (t, r) { return t + r.custo; }, 0);
      var viagensAntes = g.reduce(function (t, r) { return t + r.viagens; }, 0);
      if (s.custo < antes - 0.005) {
        out.push({ dataSaida: d, cargas: g.map(function (r) { return r.codigo; }), destinos: g.map(function (r) { return r.destino; }),
          custoAntes: antes, viagensAntes: viagensAntes, veiculo: s.nome, veiculoId: s.id, viagens: s.viagens, custoDepois: s.custo,
          pctEfetiva: s.pctEfetiva, economia: antes - s.custo });
      }
    });
    return out;
  }

  /* ----------------------------------------------------------- filtros ---- */

  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

  /** Filtra por busca (código/destino), período de saída, situação e veículo usado. */
  function filterRows(rows, f) {
    f = f || {};
    var q = norm(f.busca).trim();
    return rows.filter(function (r) {
      if (q && norm(r.codigo).indexOf(q) < 0 && norm(r.destino).indexOf(q) < 0) return false;
      if (f.de && r.dataSaida < f.de) return false;
      if (f.ate && r.dataSaida > f.ate) return false;
      if (f.status && r.status !== f.status) return false;
      if (f.veiculo) {
        var vid = r.veiculoEscolhido || (r.sugerido ? r.sugerido.id : '');
        if (vid !== f.veiculo) return false;
      }
      return true;
    });
  }

  /* ------------------------------------------------------- validação ---- */

  /**
   * Número em texto no formato brasileiro ou com ponto decimal; NaN quando
   * inválido. "1.234,5" → 1234,5; "3.000" e "12.000" (grupos de 3) → milhar;
   * "2.45" → 2,45.
   */
  function parseNumber(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    var s = String(v === undefined || v === null ? '' : v).trim().replace(/\s/g, '');
    if (!s) return NaN;
    if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    else if (s.indexOf(',') >= 0) s = s.replace(',', '.');
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
    return Number(s);
  }

  /** S/N, sim/não, 1/0, true/false → boolean; null se não reconhecido. */
  function parseBool(v) {
    if (v === true || v === false) return v;
    var s = norm(v).trim();
    if (['s', 'sim', '1', 'true', 'y', 'yes'].indexOf(s) >= 0) return true;
    if (['n', 'nao', '0', 'false', 'no'].indexOf(s) >= 0) return false;
    return null;
  }

  /** Data DD/MM/AAAA ou AAAA-MM-DD → 'AAAA-MM-DD'; null se inválida. */
  function parseDate(v) {
    var s = String(v || '').trim(), m, y, mo, d;
    if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
    else if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else return null;
    var t = Date.UTC(y, mo - 1, d), dt = new Date(t);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return dt.toISOString().slice(0, 10);
  }
  function addDays(iso, n) { return new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY_MS).toISOString().slice(0, 10); }
  function formatDate(iso) { return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : ''; }

  var VOLUME_FIELDS = [
    { key: 'quantidade', label: 'Quantidade', int: true, min: 1, max: 100000 },
    { key: 'comprimento', label: 'Comprimento (cm)', min: 0, strict: true, max: 3000 },
    { key: 'largura', label: 'Largura (cm)', min: 0, strict: true, max: 1000 },
    { key: 'altura', label: 'Altura (cm)', min: 0, strict: true, max: 1000 },
    { key: 'peso', label: 'Peso unitário (kg)', min: 0, strict: true, max: 100000 }
  ];

  function numField(raw, f, errors, value) {
    var v = parseNumber(raw[f.key]);
    if (isNaN(v)) { errors.push({ field: f.key, message: f.label + ': informe um número.' }); return; }
    if (f.int && Math.floor(v) !== v) { errors.push({ field: f.key, message: f.label + ' precisa ser um número inteiro.' }); return; }
    if (f.strict ? !(v > f.min) : v < f.min) { errors.push({ field: f.key, message: f.label + (f.strict ? ' precisa ser maior que zero.' : f.min === 0 ? ' não pode ser negativo.' : ' precisa ser pelo menos ' + f.min + '.') }); return; }
    if (f.max !== undefined && v > f.max) { errors.push({ field: f.key, message: f.label + ' pode ser no máximo ' + fmt(f.max, 0) + '.' }); return; }
    value[f.key] = v;
  }

  /** Valida uma linha de volumes (formulário ou CSV). */
  function validateVolume(raw) {
    var errors = [], value = {};
    var desc = String(raw.descricao === undefined || raw.descricao === null ? '' : raw.descricao).trim();
    if (!desc) errors.push({ field: 'descricao', message: 'Informe a descrição do volume.' });
    else if (desc.length > 80) errors.push({ field: 'descricao', message: 'A descrição pode ter no máximo 80 caracteres.' });
    value.descricao = desc;
    VOLUME_FIELDS.forEach(function (f) { numField(raw, f, errors, value); });
    var emp = parseBool(raw.empilhavel);
    if (emp === null) errors.push({ field: 'empilhavel', message: 'Empilhável: use S ou N.' });
    value.empilhavel = emp;
    if (raw.id) value.id = String(raw.id);
    return { ok: errors.length === 0, value: errors.length ? null : value, errors: errors };
  }

  /**
   * Valida o cabeçalho de uma carga. `codigos` são os códigos existentes,
   * `editando` o código original numa edição, `veiculoIds` os ids do catálogo.
   */
  function validateCarga(raw, codigos, editando, veiculoIds) {
    var errors = [], value = {};
    var codigo = String(raw.codigo === undefined || raw.codigo === null ? '' : raw.codigo).trim().toUpperCase();
    var destino = String(raw.destino === undefined || raw.destino === null ? '' : raw.destino).trim();
    if (!codigo) errors.push({ field: 'codigo', message: 'Informe o código da carga.' });
    else if (codigo.length > 30) errors.push({ field: 'codigo', message: 'O código pode ter no máximo 30 caracteres.' });
    else if ((codigos || []).some(function (c) { return c === codigo && c !== editando; })) errors.push({ field: 'codigo', message: 'Já existe uma carga com o código ' + codigo + '.' });
    if (!destino) errors.push({ field: 'destino', message: 'Informe o destino.' });
    else if (destino.length > 80) errors.push({ field: 'destino', message: 'O destino pode ter no máximo 80 caracteres.' });
    var data = parseDate(raw.dataSaida);
    if (!data) errors.push({ field: 'dataSaida', message: 'Data de saída inválida (use DD/MM/AAAA).' });
    var veic = String(raw.veiculo || '');
    if (veic && veiculoIds && veiculoIds.indexOf(veic) < 0) errors.push({ field: 'veiculo', message: 'Veículo não encontrado no catálogo.' });
    value.codigo = codigo; value.destino = destino; value.dataSaida = data; value.veiculo = veic;
    return { ok: errors.length === 0, value: errors.length ? null : value, errors: errors };
  }

  var VEHICLE_FIELDS = [
    { key: 'comprimento', label: 'Comprimento útil (m)', min: 0, strict: true, max: 30 },
    { key: 'largura', label: 'Largura útil (m)', min: 0, strict: true, max: 5 },
    { key: 'altura', label: 'Altura útil (m)', min: 0, strict: true, max: 5 },
    { key: 'capacidade', label: 'Capacidade (kg)', min: 0, strict: true, max: 100000 },
    { key: 'custo', label: 'Custo por viagem (R$)', min: 0, max: 1000000 }
  ];

  /** Valida um veículo do catálogo. `nomes` são os nomes existentes (comparação sem maiúsculas). */
  function validateVehicle(raw, nomes, editandoNome) {
    var errors = [], value = {};
    var nome = String(raw.nome === undefined || raw.nome === null ? '' : raw.nome).trim();
    var n = norm(nome), ed = norm(editandoNome || '');
    if (!nome) errors.push({ field: 'nome', message: 'Informe o nome do veículo.' });
    else if (nome.length > 40) errors.push({ field: 'nome', message: 'O nome pode ter no máximo 40 caracteres.' });
    else if ((nomes || []).some(function (x) { return norm(x) === n && norm(x) !== ed; })) errors.push({ field: 'nome', message: 'Já existe um veículo chamado ' + nome + '.' });
    value.nome = nome;
    VEHICLE_FIELDS.forEach(function (f) { numField(raw, f, errors, value); });
    return { ok: errors.length === 0, value: errors.length ? null : value, errors: errors };
  }

  /** Parâmetros: meta 0–100, faixa 0–100, fator > 0 e ≤ 1000, aproveitamento 50–100. */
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
    num('fatorCubagem', 'Fator de cubagem', function (v) { return v > 0 && v <= 1000; }, 'O fator de cubagem precisa ser maior que 0 e no máximo 1.000 kg/m³.');
    num('aproveitamento', 'Aproveitamento do baú', function (v) { return v >= 50 && v <= 100; }, 'O aproveitamento precisa estar entre 50% e 100%.');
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

  var CSV_COLS = [
    { key: 'carga', col: 'carga', alias: ['codigo', 'codigo_carga', 'romaneio'] },
    { key: 'destino', col: 'destino', alias: ['cliente'] },
    { key: 'dataSaida', col: 'data_saida', alias: ['data', 'saida', 'data_de_saida'] },
    { key: 'descricao', col: 'descricao', alias: ['volume', 'item', 'produto'] },
    { key: 'quantidade', col: 'quantidade', alias: ['qtd', 'qtde'] },
    { key: 'comprimento', col: 'comprimento_cm', alias: ['comprimento', 'c_cm'] },
    { key: 'largura', col: 'largura_cm', alias: ['largura', 'l_cm'] },
    { key: 'altura', col: 'altura_cm', alias: ['altura', 'a_cm'] },
    { key: 'peso', col: 'peso_kg', alias: ['peso', 'peso_unitario', 'peso_unitario_kg'] },
    { key: 'empilhavel', col: 'empilhavel', alias: ['empilha', 'empilhamento'] }
  ];

  /**
   * Importa volumes de um CSV. Linhas da mesma carga se agrupam numa carga
   * NOVA. Código que já existe no plano é recusado (nada é alterado); carga
   * com qualquer linha inválida fica de fora inteira, para não planejar um
   * romaneio incompleto. Erros voltam com o número da linha e o motivo.
   */
  function importCSV(text, codigosExistentes) {
    var parsed = parseCSV(text);
    if (!parsed.rows.length) return { cargas: [], errors: [{ line: 1, message: 'O arquivo está vazio.' }] };
    var header = parsed.rows[0].map(normalizeHeader);
    var map = {};
    header.forEach(function (h, i) {
      CSV_COLS.forEach(function (c) { if ((c.col === h || c.alias.indexOf(h) >= 0) && map[c.key] === undefined) map[c.key] = i; });
    });
    var missing = CSV_COLS.filter(function (c) { return map[c.key] === undefined; }).map(function (c) { return c.col; });
    if (missing.length) return { cargas: [], errors: [{ line: 1, message: 'Faltam colunas no cabeçalho: ' + missing.join(', ') + '. Baixe o modelo de CSV.' }] };
    var existing = {};
    (codigosExistentes || []).forEach(function (c) { existing[String(c).toUpperCase()] = true; });
    var groups = {}, order = [], errors = [], bad = {}, firstLine = {};
    parsed.rows.slice(1).forEach(function (r) {
      function cell(k) { var v = r[map[k]]; return v === undefined ? '' : v; }
      var head = validateCarga({ codigo: cell('carga'), destino: cell('destino'), dataSaida: cell('dataSaida') }, [], null, null);
      var vol = validateVolume({ descricao: cell('descricao'), quantidade: cell('quantidade'), comprimento: cell('comprimento'), largura: cell('largura'), altura: cell('altura'), peso: cell('peso'), empilhavel: cell('empilhavel') });
      var code = String(cell('carga')).trim().toUpperCase();
      if (code && !firstLine[code]) firstLine[code] = r.line;
      var msgs = head.errors.concat(vol.errors).map(function (e) { return e.message; });
      if (!msgs.length) {
        var g = groups[code];
        if (g && (norm(g.destino) !== norm(head.value.destino) || g.dataSaida !== head.value.dataSaida)) {
          msgs.push('Destino ou data de saída diferente da primeira linha da carga ' + code + ' (linha ' + g.line + ').');
        }
      }
      if (msgs.length) { errors.push({ line: r.line, message: msgs.join(' ') }); if (code) bad[code] = true; return; }
      if (!groups[code]) { groups[code] = { codigo: code, destino: head.value.destino, dataSaida: head.value.dataSaida, veiculo: '', volumes: [], line: r.line }; order.push(code); }
      groups[code].volumes.push(vol.value);
    });
    var cargas = [];
    order.forEach(function (code) {
      var g = groups[code];
      if (existing[code]) { errors.push({ line: g.line, message: 'A carga ' + code + ' já existe no plano e não foi alterada. Exclua a carga antes ou use outro código.' }); return; }
      if (bad[code]) { errors.push({ line: firstLine[code], message: 'A carga ' + code + ' ficou de fora inteira porque tem linha com erro.' }); return; }
      delete g.line;
      cargas.push(g);
    });
    errors.sort(function (a, b) { return a.line - b.line; });
    return { cargas: cargas, errors: errors };
  }

  /** Célula de CSV: ; como separador, vírgula decimal e fórmulas neutralizadas. */
  function csvCell(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'number') return isFinite(v) ? String(v).replace('.', ',') : '';
    if (typeof v === 'boolean') return v ? 'S' : 'N';
    var s = String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = "'" + s;
    if (/[;"\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function toCSV(rows) {
    return '\uFEFF' + rows.map(function (r) { return r.map(csvCell).join(';'); }).join('\r\n') + '\r\n';
  }

  var CSV_HEADER = CSV_COLS.map(function (c) { return c.col; });

  /** Modelo de CSV de volumes. */
  function templateCSV(hojeIso) {
    var d1 = formatDate(addDays(hojeIso || '2026-12-28', 1)), d2 = formatDate(addDays(hojeIso || '2026-12-28', 2));
    return toCSV([CSV_HEADER,
      ['CG-EXEMPLO-01', 'Cliente Exemplo A — Região Leste', d1, 'Caixa de utilidades 60x40x40', 80, 60, 40, 40, 14.5, 'S'],
      ['CG-EXEMPLO-01', 'Cliente Exemplo A — Região Leste', d1, 'Palete de vasos de barro', 4, 120, 100, 160, 420, 'N'],
      ['CG-EXEMPLO-02', 'Cliente Exemplo B — Região Oeste', d2, 'Fardo de tecido', 30, 100, 50, 40, 55, 'sim']]);
  }

  function r1(n) { return n === null || n === undefined ? null : round(n, 1); }
  function r2(n) { return n === null || n === undefined ? null : round(n, 2); }
  function r3(n) { return n === null || n === undefined ? null : round(n, 3); }

  /** Plano de carregamento: uma linha por carga, na ordem recebida. */
  function exportPlan(rows) {
    return toCSV([['carga', 'destino', 'data_saida', 'veiculo', 'origem_veiculo', 'viagens', 'peso_kg', 'volume_m3', 'peso_cubado_kg', 'ocupacao_peso_pct', 'ocupacao_volume_pct', 'ocupacao_efetiva_pct', 'limitante', 'custo_rs', 'custo_espaco_vazio_rs', 'economia_possivel_rs', 'veiculo_sugerido', 'situacao']]
      .concat(rows.map(function (r) {
        var u = r.planejada ? r.usado : null;
        return [r.codigo, r.destino, formatDate(r.dataSaida), u ? u.nome : '', r.origem || '', r.viagens, r2(r.totais.pesoReal), r3(r.totais.volume), r2(r.totais.pesoCubado),
          r1(r.pctPeso), r1(r.pctVolume), r1(r.pctEfetiva), r.limitante ? LIMITANTE_LABEL[r.limitante] : '', r2(r.custo), r2(r.custoVazio), r2(r.economia),
          r.sugerido ? r.sugerido.nome : '', r.statusLabel];
      })));
  }

  /** Comparação de todos os veículos para uma carga. */
  function exportComparison(row) {
    return toCSV([['carga', 'veiculo', 'viavel', 'motivo', 'viagens', 'ocupacao_peso_pct', 'ocupacao_volume_pct', 'ocupacao_efetiva_pct', 'limitante', 'custo_rs', 'custo_por_m3_rs', 'custo_por_kg_rs', 'custo_espaco_vazio_rs', 'sugerido', 'em_uso']]
      .concat(row.comparacao.map(function (e) {
        var mot = e.problemas.length ? e.problemas.map(function (p) { return p.descricao + ' (' + (p.motivo === 'altura' ? 'altura' : 'piso') + ')'; }).join(', ') : '';
        return [row.codigo, e.nome, e.viavel ? 'S' : 'N', mot, e.viagens, r1(e.pctPeso), r1(e.pctVolume), r1(e.pctEfetiva), LIMITANTE_LABEL[e.limitante], r2(e.custo), r2(e.custoM3), r3(e.custoKg), r2(e.custoVazio),
          row.sugerido && row.sugerido.id === e.id ? 'S' : 'N', row.usado && row.usado.id === e.id ? 'S' : 'N'];
      })));
  }

  function escapeHtml(v) {
    return String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ------------------------------------------------------ demonstração ---- */

  // Referência ilustrativa e editável — confirme medidas, capacidade e custo com a transportadora.
  // [id, nome, comprimento m, largura m, altura m, capacidade kg, custo R$/viagem]
  var DEMO_VEHICLES = [
    ['vei-vuc', 'VUC', 4.30, 2.10, 2.10, 3000, 650],
    ['vei-34', '3/4', 5.50, 2.30, 2.40, 4000, 850],
    ['vei-toco', 'Toco', 7.00, 2.45, 2.60, 6000, 1200],
    ['vei-truck', 'Truck', 9.00, 2.45, 2.70, 12000, 1700],
    ['vei-carreta', 'Carreta baú', 14.60, 2.48, 2.70, 25000, 3200]
  ];

  function demoVehicles() {
    return DEMO_VEHICLES.map(function (d) { return { id: d[0], nome: d[1], comprimento: d[2], largura: d[3], altura: d[4], capacidade: d[5], custo: d[6] }; });
  }

  // Volumes: [descrição, qtd, C, L, A (cm), peso kg, empilhável]
  // [código, destino, dia após a data base, veículo escolhido, volumes]
  var DEMO_LOADS = [
    ['CG-DEMO-01', 'Cliente Demo 01 — Região Norte', 1, '', [
      ['Caixa de utilidades domésticas', 210, 60, 40, 40, 9, true],
      ['Fardo de tecido', 40, 100, 50, 40, 32, true]]],
    ['CG-DEMO-02', 'Cliente Demo 02 — Região Sul', 1, '', [
      ['Palete de piso cerâmico', 8, 120, 100, 80, 1250, true],
      ['Caixa de argamassa', 30, 40, 30, 25, 20, true]]],
    ['CG-DEMO-03', 'Cliente Demo 03 — Região Leste', 1, '', [
      ['Caixa de copos descartáveis', 40, 50, 40, 40, 4, true]]],
    ['CG-DEMO-04', 'Cliente Demo 04 — Região Oeste', 1, '', [
      ['Caixa de papel sulfite', 60, 45, 30, 25, 12, true]]],
    ['CG-DEMO-05', 'Loja Demo 05 — Centro', 2, '', [
      ['Colchão casal embalado', 36, 188, 138, 30, 28, true],
      ['Cabeceira estofada', 12, 160, 20, 120, 18, false]]],
    ['CG-DEMO-06', 'Loja Demo 06 — Vale Azul (fictício)', 2, 'vei-carreta', [
      ['Palete de bebidas', 10, 120, 100, 150, 650, false],
      ['Caixa de petiscos', 120, 40, 30, 30, 6, true]]],
    ['CG-DEMO-07', 'Cliente Demo 07 — Região Norte', 2, '', [
      ['Bobina de chapa fina', 5, 120, 120, 100, 2300, false]]],
    ['CG-DEMO-08', 'Cliente Demo 08 — Serra Clara (fictício)', 3, 'vei-vuc', [
      ['Feixe de tubos de PVC 5 m', 12, 500, 30, 30, 48, true],
      ['Caixa de conexões', 40, 40, 30, 30, 9, true]]],
    ['CG-DEMO-09', 'Cliente Demo 09 — Região Sul', 3, '', [
      ['Geladeira duplex', 22, 75, 72, 185, 78, false],
      ['Fogão 4 bocas', 30, 60, 60, 90, 32, true]]],
    ['CG-DEMO-10', 'Cliente Demo 10 — Região Leste', 3, '', [
      ['Saco de ração 25 kg (palete)', 20, 120, 100, 140, 1000, false]]],
    ['CG-DEMO-11', 'Loja Demo 11 — Porto Fictício', 4, '', [
      ['Sofá 3 lugares', 8, 210, 90, 85, 58, false],
      ['Poltrona', 6, 80, 80, 95, 22, false],
      ['Caixa de almofadas', 24, 60, 60, 50, 6, true]]],
    ['CG-DEMO-12', 'Cliente Demo 12 — Região Oeste', 4, '', [
      ['Caixa de peças automotivas', 160, 50, 40, 35, 22, true],
      ['Palete de discos de freio', 4, 120, 100, 70, 900, true]]],
    ['CG-DEMO-13', 'Cliente Demo 13 — Região Norte', 5, '', [
      ['Caixa de brinquedos', 260, 60, 50, 50, 7, true],
      ['Bicicleta embalada', 30, 150, 25, 80, 17, false]]],
    ['CG-DEMO-14', 'Cliente Demo 14 — Região Sul', 6, '', []]
  ];

  /** Cargas fictícias e determinísticas, com saída relativa à data base (AAAA-MM-DD). */
  function demoLoads(hojeIso) {
    var base = parseDate(hojeIso) || '2026-12-28';
    return DEMO_LOADS.map(function (d) {
      return {
        codigo: d[0], destino: d[1], dataSaida: addDays(base, d[2]), veiculo: d[3],
        volumes: d[4].map(function (v, i) {
          return { id: d[0].replace('CG-DEMO-', 'd') + '-' + (i + 1), descricao: v[0], quantidade: v[1], comprimento: v[2], largura: v[3], altura: v[4], peso: v[5], empilhavel: v[6] };
        })
      };
    });
  }

  function todayIso() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /* ---------------------------------------------------- armazenamento ---- */

  /**
   * Guarda veículos, cargas e parâmetros no storage informado (localStorage no
   * navegador). Toda leitura e escrita tem try/catch: sem storage, funciona só
   * em memória e storageOk() devolve false.
   */
  function createStore(storage, hojeIso) {
    var hoje = parseDate(hojeIso) || todayIso();
    var state = null, storageOk = true;
    function save() {
      try { if (!storage) throw new Error('sem storage'); storage.setItem(KEY, JSON.stringify(state)); storageOk = true; }
      catch (e) { storageOk = false; }
    }
    function fresh() { return { versao: 1, seq: 1, veiculos: demoVehicles(), cargas: demoLoads(hoje), params: Object.assign({}, DEFAULT_PARAMS) }; }
    function nextId(prefix) { state.seq = (state.seq || 1) + 1; return prefix + '-' + state.seq; }
    function find(codigo) { return state.cargas.filter(function (c) { return c.codigo === codigo; })[0] || null; }
    function codes() { return state.cargas.map(function (c) { return c.codigo; }); }
    function vids() { return state.veiculos.map(function (v) { return v.id; }); }
    function notFound(codigo) { return { ok: false, errors: [{ field: 'codigo', message: 'Carga ' + codigo + ' não encontrada.' }] }; }
    function sanitize(loaded) {
      var veics = (Array.isArray(loaded.veiculos) ? loaded.veiculos : []).filter(function (v) { return v && v.id && validateVehicle(v, [], null).ok; });
      var ids = veics.map(function (v) { return v.id; });
      var cargas = (Array.isArray(loaded.cargas) ? loaded.cargas : []).filter(function (c) { return c && validateCarga(c, [], null, null).ok; }).map(function (c) {
        return { codigo: c.codigo, destino: c.destino, dataSaida: c.dataSaida, veiculo: ids.indexOf(c.veiculo) >= 0 ? c.veiculo : '',
          volumes: (Array.isArray(c.volumes) ? c.volumes : []).filter(function (v) { return v && v.id && validateVolume(v).ok; }) };
      });
      var params = Object.assign({}, DEFAULT_PARAMS, loaded.params || {});
      if (!validateParams(params).ok) params = Object.assign({}, DEFAULT_PARAMS);
      return { versao: 1, seq: Number(loaded.seq) > 0 ? Number(loaded.seq) : 1000, veiculos: veics, cargas: cargas, params: params };
    }
    var api = {
      load: function () {
        var loaded = null;
        try { var raw = storage && storage.getItem(KEY); if (raw) loaded = JSON.parse(raw); }
        catch (e) { loaded = null; if (!(e instanceof SyntaxError)) storageOk = false; }
        if (!storage) storageOk = false;
        if (loaded && typeof loaded === 'object' && Array.isArray(loaded.cargas) && Array.isArray(loaded.veiculos)) state = sanitize(loaded);
        else { state = fresh(); save(); }
        return clone(state);
      },
      get: function () { return clone(state); },
      storageOk: function () { return storageOk; },
      hoje: function () { return hoje; },
      reset: function () { state = fresh(); save(); return clone(state); },
      /** Apaga cargas e veículos; os parâmetros continuam. */
      clear: function () { state.cargas = []; state.veiculos = []; save(); return clone(state); },

      addCarga: function (raw) {
        var v = validateCarga(raw, codes(), null, vids());
        if (!v.ok) return v;
        state.cargas.push(Object.assign(v.value, { volumes: [] })); save(); return v;
      },
      updateCarga: function (codigo, raw) {
        var c = find(codigo);
        if (!c) return notFound(codigo);
        var v = validateCarga(raw, codes(), codigo, vids());
        if (!v.ok) return v;
        c.codigo = v.value.codigo; c.destino = v.value.destino; c.dataSaida = v.value.dataSaida; c.veiculo = v.value.veiculo;
        save(); return v;
      },
      removeCarga: function (codigo) {
        var before = state.cargas.length;
        state.cargas = state.cargas.filter(function (c) { return c.codigo !== codigo; });
        save(); return state.cargas.length < before;
      },
      /** Escolhe o veículo da carga; '' volta para o sugerido. */
      escolherVeiculo: function (codigo, id) {
        var c = find(codigo);
        if (!c) return notFound(codigo);
        if (id && vids().indexOf(id) < 0) return { ok: false, errors: [{ field: 'veiculo', message: 'Veículo não encontrado no catálogo.' }] };
        c.veiculo = id || ''; save(); return { ok: true };
      },

      addVolume: function (codigo, raw) {
        var c = find(codigo);
        if (!c) return notFound(codigo);
        var v = validateVolume(raw);
        if (!v.ok) return v;
        v.value.id = nextId('vol'); c.volumes.push(v.value); save(); return v;
      },
      updateVolume: function (codigo, id, raw) {
        var c = find(codigo);
        if (!c) return notFound(codigo);
        var idx = c.volumes.findIndex(function (x) { return x.id === id; });
        if (idx < 0) return { ok: false, errors: [{ field: 'descricao', message: 'Volume não encontrado.' }] };
        var v = validateVolume(raw);
        if (!v.ok) return v;
        v.value.id = id; c.volumes[idx] = v.value; save(); return v;
      },
      removeVolume: function (codigo, id) {
        var c = find(codigo);
        if (!c) return false;
        var before = c.volumes.length;
        c.volumes = c.volumes.filter(function (x) { return x.id !== id; });
        save(); return c.volumes.length < before;
      },

      addVeiculo: function (raw) {
        var v = validateVehicle(raw, state.veiculos.map(function (x) { return x.nome; }), null);
        if (!v.ok) return v;
        v.value.id = nextId('vei'); state.veiculos.push(v.value); save(); return v;
      },
      updateVeiculo: function (id, raw) {
        var cur = state.veiculos.filter(function (x) { return x.id === id; })[0];
        if (!cur) return { ok: false, errors: [{ field: 'nome', message: 'Veículo não encontrado.' }] };
        var v = validateVehicle(raw, state.veiculos.map(function (x) { return x.nome; }), cur.nome);
        if (!v.ok) return v;
        Object.assign(cur, v.value, { id: id }); save(); return v;
      },
      /** Exclui o veículo; cargas que o tinham escolhido voltam para o sugerido. */
      removeVeiculo: function (id) {
        var before = state.veiculos.length;
        state.veiculos = state.veiculos.filter(function (x) { return x.id !== id; });
        if (state.veiculos.length === before) return { ok: false, afetadas: 0 };
        var n = 0;
        state.cargas.forEach(function (c) { if (c.veiculo === id) { c.veiculo = ''; n++; } });
        save(); return { ok: true, afetadas: n };
      },

      /** Acrescenta cargas novas vindas do CSV; código que já existe é recusado. */
      importCargas: function (cargas) {
        var added = [], refused = [];
        cargas.forEach(function (c) {
          if (find(c.codigo)) { refused.push(c.codigo); return; }
          state.cargas.push({ codigo: c.codigo, destino: c.destino, dataSaida: c.dataSaida, veiculo: '',
            volumes: c.volumes.map(function (v) { return Object.assign({}, v, { id: nextId('vol') }); }) });
          added.push(c.codigo);
        });
        save(); return { added: added, refused: refused };
      },
      setParams: function (raw) {
        var v = validateParams(Object.assign({}, state.params, raw));
        if (!v.ok) return v;
        state.params = v.value; save(); return v;
      }
    };
    api.init = api.load;
    return api;
  }

  var api = {
    KEY: KEY, DEFAULT_PARAMS: DEFAULT_PARAMS, STATUS: STATUS, STATUS_ORDER: STATUS_ORDER, LIMITANTE_LABEL: LIMITANTE_LABEL,
    VOLUME_FIELDS: VOLUME_FIELDS, VEHICLE_FIELDS: VEHICLE_FIELDS, CSV_HEADER: CSV_HEADER,
    itemVolume: itemVolume, loadTotals: loadTotals, bodyVolume: bodyVolume, usableVolume: usableVolume, effectiveVolume: effectiveVolume,
    fitProblem: fitProblem, fits: fits, tripsFor: tripsFor, evaluate: evaluate, suggest: suggest, level: level,
    analyzeLoad: analyzeLoad, analyze: analyze, byRisk: byRisk, summary: summary, consolidation: consolidation, filterRows: filterRows,
    parseNumber: parseNumber, parseBool: parseBool, parseDate: parseDate, addDays: addDays, formatDate: formatDate, fmt: fmt,
    validateVolume: validateVolume, validateCarga: validateCarga, validateVehicle: validateVehicle, validateParams: validateParams,
    parseCSV: parseCSV, importCSV: importCSV, csvCell: csvCell, toCSV: toCSV, templateCSV: templateCSV,
    exportPlan: exportPlan, exportComparison: exportComparison, escapeHtml: escapeHtml,
    demoVehicles: demoVehicles, demoLoads: demoLoads, todayIso: todayIso, createStore: createStore
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CubagemCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
