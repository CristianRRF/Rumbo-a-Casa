import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildExport, validateImport, canonicalJSON } from '../js/storage/backup.js';
import { buildFixtures } from '../js/data/fixtures.js';

test('Una copia recién exportada se valida', async () => {
  const data = buildFixtures('2026-11-27');
  const exp = await buildExport(data, { appVersion: 'test' });
  const v = await validateImport(JSON.parse(JSON.stringify(exp)));
  assert.equal(v.ok, true, v.errors.join(' | '));
  assert.equal(v.summary.counts.movements, data.movements.length);
});

test('Una copia modificada se rechaza por la huella', async () => {
  const exp = await buildExport(buildFixtures('2026-11-27'), { appVersion: 'test' });
  exp.data.movements[0].amountCents += 1;
  const v = await validateImport(exp);
  assert.equal(v.ok, false);
  assert.match(v.errors.join(' '), /huella/);
});

test('Una copia de una versión futura se rechaza', async () => {
  const exp = await buildExport(buildFixtures('2026-11-27'), { appVersion: 'test' });
  exp.schemaVersion = 99;
  const v = await validateImport(exp);
  assert.equal(v.ok, false);
});

test('Un JSON cualquiera se rechaza', async () => {
  assert.equal((await validateImport({ hola: 1 })).ok, false);
  assert.equal((await validateImport(null)).ok, false);
});

test('Referencias rotas se detectan aunque la huella cuadre', async () => {
  const data = buildFixtures('2026-11-27');
  data.movements[0].accountId = 'no-existe';
  const exp = await buildExport(data, { appVersion: 'test' });
  const v = await validateImport(exp);
  assert.equal(v.ok, false);
});

test('El orden de las claves no cambia la huella', () => {
  assert.equal(canonicalJSON({ b: 1, a: [1, { d: 2, c: 3 }] }), canonicalJSON({ a: [1, { c: 3, d: 2 }], b: 1 }));
});
