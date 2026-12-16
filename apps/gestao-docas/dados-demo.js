/* ============================================================================
   Gestão de Docas — camada de dados da demonstração
   ----------------------------------------------------------------------------
   Expõe a mesma interface (DocaData) que a versão de produção usa com banco em
   tempo real, mas grava só no navegador (localStorage). Todos os dados são
   fictícios e gerados aqui, de forma determinística.
   ========================================================================== */
(function (root) {
  'use strict';

  var KEY = 'gestao-docas-demo-v1';
  var MIN = 60000, DAY = 86400000;

  // Máquina de estados do atendimento: só estas passagens são aceitas.
  var TRANSITIONS = {
    SCHEDULED: ['CHECKED_IN', 'CANCELED', 'NO_SHOW'],
    CHECKED_IN: ['AT_DOCK', 'CANCELED'],
    AT_DOCK: ['LOADING', 'CANCELED'],
    LOADING: ['LOADED', 'CANCELED'],
    LOADED: ['RELEASED'],
    RELEASED: [], CANCELED: [], NO_SHOW: []
  };
  var STAMP = { AT_DOCK: 'atDockAt', LOADING: 'loadingAt', LOADED: 'loadedAt', RELEASED: 'releasedAt', CANCELED: 'canceledAt' };
  var ACTIVE = ['AT_DOCK', 'LOADING', 'LOADED'];
  var PAVILIONS = ['PV1', 'PV2', 'PV3'];
  var DOCKS_PER_PAVILION = 8;
  var CARRIERS = ['Transportes Exemplo', 'Rota Fictícia Log', 'Via Modelo Cargas', 'Expresso Amostra', 'TransDemo Sul', 'Carga Hipotética'];
  var VTYPES = ['Carreta', 'Truck', 'Bitruck'];

  function error(code, message) { var e = new Error(message); e.code = code; return e; }
  function pad(n, size) { return String(n).padStart(size, '0'); }
  function random(seed) { return function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }

  /** Dia operacional: antes das 5h o atendimento ainda pertence ao dia anterior. */
  function operationalDate(ms) {
    var d = new Date(ms);
    if (d.getHours() < 5) d.setDate(d.getDate() - 1);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2);
  }

  /** Tempo na etapa atual contra o limite: ok, warn (75%) ou late (100%). */
  function computeSlaState(appt, cfg, now) {
    var since = appt.status === 'AT_DOCK' ? appt.atDockAt : appt.status === 'LOADING' ? appt.loadingAt : null;
    var limit = cfg && cfg[appt.status];
    if (since === null || since === undefined || !limit) return { level: 'na', minutes: 0, limit: limit || 0 };
    var minutes = Math.max(0, Math.floor((now - since) / MIN));
    return { level: minutes >= limit ? 'late' : minutes >= limit * 0.75 ? 'warn' : 'ok', minutes: minutes, limit: limit };
  }

  function seed(now) {
    var rnd = random(107), n = 0;
    var db = { docks: {}, appts: {}, events: [], sla: { AT_DOCK: 60, LOADING: 90 }, seq: 0 };
    function pick(list) { return list[Math.floor(rnd() * list.length)]; }
    function appointment(dockId, status, atDockAt) {
      var id = 'AT-' + pad(++n, 5);
      return {
        id: id, dockId: dockId, pavilion: dockId.split('-')[0], status: status, carrier: pick(CARRIERS), vtype: pick(VTYPES),
        plate: 'DEMO-' + pad(1 + Math.floor(rnd() * 98), 2), stores: [pad(1 + Math.floor(rnd() * 60), 3), pad(61 + Math.floor(rnd() * 60), 3)].join(', '),
        notes: '', atDockAt: atDockAt, loadingAt: null, loadedAt: null, releasedAt: null, operationalDate: operationalDate(atDockAt)
      };
    }
    PAVILIONS.forEach(function (pv) {
      for (var i = 1; i <= DOCKS_PER_PAVILION; i++) {
        db.docks[pv + '-' + pad(i, 2)] = { number: pad(i, 2), pavilion: pv, status: 'FREE', activeAppointmentId: null, blockedReason: null, blockedAt: null };
      }
    });
    // Histórico dos últimos 14 dias
    for (var day = 14; day >= 1; day--) {
      for (var k = 0; k < 14; k++) {
        var start = new Date(now - day * DAY); start.setHours(6 + Math.floor(rnd() * 15), Math.floor(rnd() * 60), 0, 0);
        var past = appointment(pick(Object.keys(db.docks)), 'RELEASED', start.getTime());
        past.loadingAt = past.atDockAt + (10 + Math.floor(rnd() * 60)) * MIN;
        past.loadedAt = past.loadingAt + (35 + Math.floor(rnd() * 75)) * MIN;
        past.releasedAt = past.loadedAt + (5 + Math.floor(rnd() * 20)) * MIN;
        if (rnd() < 0.05) { past.status = 'CANCELED'; past.loadingAt = past.loadedAt = past.releasedAt = null; }
        db.appts[past.id] = past;
      }
    }
    // Situação agora: [doca, etapa, minutos desde a chegada, minutos desde o início do carregamento, minutos desde o fim]
    [['PV1-01', 'LOADING', 70, 48], ['PV1-02', 'AT_DOCK', 22], ['PV1-04', 'LOADED', 125, 100, 8], ['PV1-06', 'LOADING', 130, 104],
     ['PV2-01', 'AT_DOCK', 51], ['PV2-03', 'LOADING', 95, 74], ['PV2-04', 'LOADED', 140, 112, 15], ['PV2-07', 'LOADING', 45, 20],
     ['PV3-02', 'AT_DOCK', 73], ['PV3-03', 'LOADING', 60, 33], ['PV3-06', 'AT_DOCK', 9]].forEach(function (r) {
      var a = appointment(r[0], r[1], now - r[2] * MIN);
      if (r[3]) a.loadingAt = now - r[3] * MIN;
      if (r[4]) a.loadedAt = now - r[4] * MIN;
      db.appts[a.id] = a;
      db.docks[r[0]].status = 'OCCUPIED'; db.docks[r[0]].activeAppointmentId = a.id;
    });
    Object.assign(db.docks['PV1-08'], { status: 'MAINTENANCE', blockedReason: 'Niveladora em manutenção preventiva', blockedAt: now - 180 * MIN });
    Object.assign(db.docks['PV3-08'], { status: 'BLOCKED', blockedReason: 'Piso em reparo', blockedAt: now - 320 * MIN });
    db.seq = n;
    return db;
  }

  function createStore(storage, clock) {
    var db = null, displayName = '', dockListeners = [], apptListeners = [];
    function load() {
      try { db = JSON.parse(storage.getItem(KEY)); } catch (e) { db = null; }
      if (!db || !db.docks) { db = seed(clock()); save(); }
    }
    function save() { try { storage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* sem armazenamento: segue em memória */ } }
    function copy(x) { return JSON.parse(JSON.stringify(x)); }
    function active() {
      var out = {};
      Object.keys(db.appts).forEach(function (id) { if (ACTIVE.indexOf(db.appts[id].status) !== -1) out[id] = db.appts[id]; });
      return copy(out);
    }
    function publish() {
      save();
      apptListeners.forEach(function (cb) { cb(active()); });
      dockListeners.forEach(function (cb) { cb(copy(db.docks)); });
    }
    function listen(list, cb, value) { list.push(cb); cb(value); return function () { var i = list.indexOf(cb); if (i >= 0) list.splice(i, 1); }; }
    function log(apptId, type, detail) { db.events.push({ apptId: apptId, type: type, detail: detail || '', by: displayName || 'Operador', at: clock() }); }
    function run(fn) { return new Promise(function (resolve) { var r = fn(); publish(); resolve(r); }); }
    function getAppt(id) { var a = db.appts[id]; if (!a) throw error('NOT_FOUND', 'Atendimento não encontrado.'); return a; }
    function getDock(id) { var d = db.docks[id]; if (!d) throw error('NOT_FOUND', 'Doca não encontrada.'); return d; }
    function move(id, to, note) {
      var a = getAppt(id);
      if (TRANSITIONS[a.status].indexOf(to) === -1) throw error('INVALID_TRANSITION', 'Passagem não permitida: ' + a.status + ' → ' + to + '.');
      a.status = to;
      if (STAMP[to]) a[STAMP[to]] = clock();
      if (ACTIVE.indexOf(to) === -1) { var d = db.docks[a.dockId]; if (d && d.activeAppointmentId === id) { d.status = 'FREE'; d.activeAppointmentId = null; } }
      log(id, to, note);
    }
    return {
      TRANSITIONS: TRANSITIONS, computeSlaState: computeSlaState, operationalDate: operationalDate, pavilions: PAVILIONS,
      init: load,
      reset: function () { db = seed(clock()); publish(); },
      onAuth: function (cb) { cb({ uid: 'demo', name: displayName || 'Operador' }); },
      can: function () { return true; },
      setDisplayName: function (v) { displayName = v; },
      listenDocks: function (cb) { return listen(dockListeners, cb, copy(db.docks)); },
      listenActiveAppointments: function (cb) { return listen(apptListeners, cb, active()); },
      getSlaConfig: function () { return Promise.resolve(copy(db.sla)); },
      setSlaConfig: function (cfg) { return run(function () { db.sla = { AT_DOCK: cfg.AT_DOCK, LOADING: cfg.LOADING }; }); },
      createWalkInAppointment: function (dockId, f) {
        return run(function () {
          var d = getDock(dockId);
          if (d.status !== 'FREE') throw error('DOCK_NOT_FREE', 'A doca não está livre.');
          var now = clock(), id = 'AT-' + pad(++db.seq, 5);
          db.appts[id] = { id: id, dockId: dockId, pavilion: d.pavilion, status: 'AT_DOCK', carrier: f.carrier, vtype: f.vtype, plate: f.plate, stores: f.stores || '', notes: f.notes || '',
            atDockAt: now, loadingAt: null, loadedAt: null, releasedAt: null, operationalDate: operationalDate(now) };
          d.status = 'OCCUPIED'; d.activeAppointmentId = id; log(id, 'AT_DOCK');
          return id;
        });
      },
      advance: function (id, to, uid, name, note) { return run(function () { move(id, to, note); }); },
      releaseDock: function (id) { return run(function () { move(id, 'RELEASED'); }); },
      cancelAppointment: function (id, uid, name, reason) {
        return run(function () { if (!reason) throw error('REASON_REQUIRED', 'informe o motivo do cancelamento.'); move(id, 'CANCELED', reason); });
      },
      editAppointment: function (id, f) {
        return run(function () { var a = getAppt(id); ['carrier', 'plate', 'stores', 'notes'].forEach(function (k) { if (f[k] !== undefined) a[k] = f[k]; }); log(id, 'EDIT'); });
      },
      blockDock: function (dockId, type, reason) {
        return run(function () {
          var d = getDock(dockId);
          if (d.status !== 'FREE') throw error('DOCK_NOT_FREE', 'A doca não está livre.');
          d.status = type === 'MAINTENANCE' ? 'MAINTENANCE' : 'BLOCKED'; d.blockedReason = reason || ''; d.blockedAt = clock();
        });
      },
      unblockDock: function (dockId) { return run(function () { var d = getDock(dockId); if (d.status !== 'BLOCKED' && d.status !== 'MAINTENANCE') throw error('NOT_BLOCKED', 'A doca não está bloqueada.'); d.status = 'FREE'; d.blockedReason = null; d.blockedAt = null; }); },
      queryHistorico: function (q) {
        var rows = Object.keys(db.appts).map(function (id) { return db.appts[id]; }).filter(function (a) {
          return (!q.fromDate || a.operationalDate >= q.fromDate) && (!q.toDate || a.operationalDate <= q.toDate) && (!q.pavilion || a.pavilion === q.pavilion);
        }).sort(function (a, b) { return b.atDockAt - a.atDockAt; });
        var start = q.cursor || 0, end = start + q.pageSize;
        return Promise.resolve({ rows: copy(rows.slice(start, end)), lastDoc: end, hasMore: rows.length > end });
      }
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { createStore: createStore, computeSlaState: computeSlaState, operationalDate: operationalDate };
  else root.DocaData = createStore(root.localStorage, Date.now);
})(typeof window !== 'undefined' ? window : globalThis);
