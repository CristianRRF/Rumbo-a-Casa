import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { APP_VERSION } from '../js/version.js';

const root = new URL('..', import.meta.url).pathname;
const sw = readFileSync(join(root, 'sw.js'), 'utf8');

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

test('La versión del service worker coincide con la de la app', () => {
  const m = /CACHE_VERSION = '([^']+)'/.exec(sw);
  assert.equal(m?.[1], APP_VERSION);
});

test('El service worker guarda todos los archivos de la app', () => {
  const files = [...walk(join(root, 'js')), ...walk(join(root, 'css')), ...walk(join(root, 'icons'))]
    .map((p) => './' + relative(root, p));
  for (const f of [...files, './index.html', './manifest.webmanifest']) {
    assert.ok(sw.includes(`'${f}'`), `Falta en la caché: ${f}`);
  }
});

test('Ningún archivo pide recursos externos', () => {
  const files = [...walk(join(root, 'js')), join(root, 'index.html'), join(root, 'css/app.css')];
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    const external = src.match(/(?:src|href)=["']https?:\/\/|fetch\(\s*['"]https?:|@import\s+url\(['"]?https?:/);
    assert.equal(external, null, `Recurso externo en ${relative(root, f)}`);
  }
});
