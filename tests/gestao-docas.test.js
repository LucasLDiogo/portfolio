'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createStore, computeSlaState, operationalDate } = require('../apps/gestao-docas/dados-demo.js');

const MIN = 60000;
function memory() { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; }
function setup() {
  let now = new Date(2026, 11, 16, 14, 0).getTime();
  const storage = memory();
  const store = createStore(storage, () => now);
  store.init();
  let docks, appts;
  store.listenDocks((d) => { docks = d; });
  store.listenActiveAppointments((a) => { appts = a; });
  return { store, storage, docks: () => docks, appts: () => appts, tick: (min) => { now += min * MIN; }, now: () => now };
}
const arrival = { carrier: 'Transportes Exemplo', vtype: 'Truck', plate: 'DEMO-01' };

test('ciclo completo: chegada, carregamento, carregado e doca livre de novo', async () => {
  const s = setup();
  const id = await s.store.createWalkInAppointment('PV1-03', arrival);
  assert.equal(s.docks()['PV1-03'].status, 'OCCUPIED');
  for (const step of ['LOADING', 'LOADED']) { s.tick(10); await s.store.advance(id, step); assert.equal(s.appts()[id].status, step); }
  await s.store.releaseDock(id);
  assert.equal(s.docks()['PV1-03'].status, 'FREE');
  assert.equal(s.appts()[id], undefined);
});

test('não aceita dois caminhões na mesma doca', async () => {
  const s = setup();
  await s.store.createWalkInAppointment('PV1-03', arrival);
  await assert.rejects(s.store.createWalkInAppointment('PV1-03', arrival), { code: 'DOCK_NOT_FREE' });
});

test('não pula etapa nem cancela sem motivo', async () => {
  const s = setup();
  const id = await s.store.createWalkInAppointment('PV1-03', arrival);
  await assert.rejects(s.store.releaseDock(id), { code: 'INVALID_TRANSITION' });
  await assert.rejects(s.store.cancelAppointment(id, 'u', 'n', ''), { code: 'REASON_REQUIRED' });
  await s.store.cancelAppointment(id, 'u', 'n', 'Carga recusada');
  assert.equal(s.docks()['PV1-03'].status, 'FREE');
});

test('só bloqueia doca livre', async () => {
  const s = setup();
  await assert.rejects(s.store.blockDock('PV1-01', 'BLOCKED', 'x'), { code: 'DOCK_NOT_FREE' });
  await s.store.blockDock('PV1-03', 'MAINTENANCE', 'Niveladora');
  assert.equal(s.docks()['PV1-03'].status, 'MAINTENANCE');
  await s.store.unblockDock('PV1-03');
  assert.equal(s.docks()['PV1-03'].status, 'FREE');
});

test('SLA: verde até 75%, âmbar até 100%, vermelho a partir do limite', () => {
  const cfg = { AT_DOCK: 60, LOADING: 90 };
  const at = (min) => computeSlaState({ status: 'AT_DOCK', atDockAt: 0 }, cfg, min * MIN).level;
  assert.deepEqual([at(44), at(45), at(59), at(60)], ['ok', 'warn', 'warn', 'late']);
  assert.equal(computeSlaState({ status: 'LOADED' }, cfg, 0).level, 'na');
});

test('o dia operacional vira às 5h', () => {
  assert.equal(operationalDate(new Date(2026, 11, 16, 4, 59).getTime()), '2026-12-15');
  assert.equal(operationalDate(new Date(2026, 11, 16, 5, 0).getTime()), '2026-12-16');
});

test('histórico filtra por pavilhão e pagina sem repetir', async () => {
  const s = setup();
  const p1 = await s.store.queryHistorico({ pavilion: 'PV2', pageSize: 20, cursor: null });
  const p2 = await s.store.queryHistorico({ pavilion: 'PV2', pageSize: 20, cursor: p1.lastDoc });
  assert.ok(p1.rows.every((r) => r.pavilion === 'PV2'));
  assert.equal(new Set([...p1.rows, ...p2.rows].map((r) => r.id)).size, p1.rows.length + p2.rows.length);
});

test('os dados continuam depois de recarregar a página', async () => {
  const s = setup();
  const id = await s.store.createWalkInAppointment('PV1-03', arrival);
  const again = createStore(s.storage, s.now); again.init();
  let appts; again.listenActiveAppointments((a) => { appts = a; });
  assert.equal(appts[id].plate, 'DEMO-01');
});
