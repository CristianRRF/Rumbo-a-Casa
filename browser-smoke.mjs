// Prueba de navegador (Chrome sin ventana) con Playwright.
// Uso: servir la carpeta en http://localhost:8765 y ejecutar
//   PLAYWRIGHT=<ruta a playwright> node tests/browser-smoke.mjs [carpeta-capturas]
// No sustituye la prueba en un iPhone real (Safari/WebKit).

import { mkdirSync } from 'node:fs';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const BASE = process.env.BASE_URL ?? 'http://localhost:8765/';
const OUT = process.argv[2] ?? 'test-results';
mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'OK  ' : 'FALLO'} ${name}${detail ? ' — ' + detail : ''}`); };

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? undefined });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  acceptDownloads: true, locale: 'es-ES', timezoneId: 'Europe/Madrid',
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(BASE);
await page.waitForSelector('.hero-amount', { timeout: 10000 });
check('La pantalla Hoy se muestra con datos ficticios', await page.isVisible('.banner'));

// Esperar al service worker y recargar para que controle la página.
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload();
await page.waitForSelector('.hero-amount');
await page.screenshot({ path: `${OUT}/01-hoy.png`, fullPage: true });

const noHScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
check('Sin desplazamiento horizontal en vertical (390 px)', noHScroll);

// Hoja de la casa
await page.click('.card-casa');
await page.waitForSelector('.sheet .kv');
await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}/02-casa.png` });
await page.click('.sheet .icon-btn');
await page.waitForTimeout(300);

// Alta rápida
const before = await page.evaluate(async () => (await new Promise((res) => {
  const r = indexedDB.open('rumbo-a-casa');
  r.onsuccess = () => { const q = r.result.transaction('movements').objectStore('movements').count(); q.onsuccess = () => res(q.result); };
})));
await page.click('#fab');
await page.waitForSelector('.amount-input');
await page.waitForTimeout(300);
await page.fill('.amount-input', '12,50');
await page.screenshot({ path: `${OUT}/03-anadir.png` });
const saveVisible = await page.evaluate(() => {
  const b = document.querySelector('.btn-save').getBoundingClientRect();
  return b.bottom <= window.innerHeight && b.top >= 0;
});
check('El botón Guardar queda visible', saveVisible);
await page.click('.btn-save');
await page.waitForSelector('#toast.show');
const after = await page.evaluate(async () => (await new Promise((res) => {
  const r = indexedDB.open('rumbo-a-casa');
  r.onsuccess = () => { const q = r.result.transaction('movements').objectStore('movements').count(); q.onsuccess = () => res(q.result); };
})));
check('Guardar un gasto crea exactamente un movimiento', after === before + 1, `${before} → ${after}`);

// Importe vacío no se guarda
await page.click('#fab');
await page.waitForSelector('.amount-input');
await page.waitForTimeout(300);
await page.click('.btn-save');
const err = await page.textContent('.sheet .error');
check('Un importe vacío no se guarda como cero', /importe/i.test(err ?? ''), err ?? '');
await page.click('.sheet .icon-btn');
await page.waitForTimeout(300);

await page.goto(BASE + '#movimientos');
await page.waitForSelector('.day-group');
check('El gasto aparece en Movimientos', (await page.textContent('#main')).includes('12,50'));
await page.screenshot({ path: `${OUT}/04-movimientos.png` });

await page.goto(BASE + '#cuentas');
await page.waitForSelector('.goal');
await page.screenshot({ path: `${OUT}/05-cuentas.png`, fullPage: true });

// Ajustes: estado offline y autocomprobación
await page.goto(BASE + '#ajustes');
await page.waitForFunction(() => document.querySelector('#main').textContent.includes('Funciona sin conexión'));
await page.waitForTimeout(800);
await page.screenshot({ path: `${OUT}/06-ajustes.png`, fullPage: true });
await page.click('text=Ejecutar autocomprobación');
await page.waitForSelector('.check-list');
const summary = await page.textContent('.sheet .stack > p');
const m = /(\d+) de (\d+)/.exec(summary);
check('Autocomprobación en el navegador', m && m[1] === m[2], summary);
await page.screenshot({ path: `${OUT}/07-autocomprobacion.png` });
await page.click('.sheet .icon-btn');
await page.waitForTimeout(300);

// Exportar copia
const [download] = await Promise.all([page.waitForEvent('download'), page.click('text=Exportar copia')]);
const backupPath = `${OUT}/copia.json`;
await download.saveAs(backupPath);
check('Exportar genera un archivo', Boolean(download.suggestedFilename().startsWith('rumbo-a-casa-copia-')));

// Borrar todo y restaurar
await page.waitForTimeout(500);
await page.click('text=Borrar todos los datos');
await page.click('.sheet .btn-danger');
await page.waitForTimeout(500);
const emptied = await page.evaluate(async () => (await new Promise((res) => {
  const r = indexedDB.open('rumbo-a-casa');
  r.onsuccess = () => { const q = r.result.transaction('movements').objectStore('movements').count(); q.onsuccess = () => res(q.result); };
})));
check('Borrar todo deja la base vacía', emptied === 0);
await page.setInputFiles('input[type=file]', backupPath);
await page.waitForSelector('text=Copia válida');
await page.click('text=Sustituir mis datos');
await page.waitForTimeout(300);
await page.click('.sheet .btn-danger >> text=Sustituir');
await page.waitForTimeout(600);
const restored = await page.evaluate(async () => (await new Promise((res) => {
  const r = indexedDB.open('rumbo-a-casa');
  r.onsuccess = () => { const q = r.result.transaction('movements').objectStore('movements').count(); q.onsuccess = () => res(q.result); };
})));
check('Restaurar recupera todos los movimientos', restored === after, `${restored} de ${after}`);

// Copia dañada: rechazada sin tocar datos
const { writeFileSync, readFileSync } = await import('node:fs');
const broken = JSON.parse(readFileSync(backupPath, 'utf8'));
broken.data.movements[0].amountCents += 1;
writeFileSync(`${OUT}/copia-danada.json`, JSON.stringify(broken));
await page.setInputFiles('input[type=file]', `${OUT}/copia-danada.json`);
await page.waitForSelector('text=No se puede restaurar');
check('Una copia dañada se rechaza', true);
await page.click('.sheet .icon-btn');
await page.waitForTimeout(300);

// Sin conexión
await context.setOffline(true);
await page.goto(BASE + '#hoy');
await page.waitForSelector('.hero-amount', { timeout: 5000 }).catch(() => null);
check('Abre sin conexión', await page.isVisible('.hero-amount'));
const offlineCount = await page.evaluate(async () => (await new Promise((res) => {
  const r = indexedDB.open('rumbo-a-casa');
  r.onsuccess = () => { const q = r.result.transaction('movements').objectStore('movements').count(); q.onsuccess = () => res(q.result); };
})));
check('Sin conexión conserva los mismos movimientos', offlineCount === after);
await context.setOffline(false);

// Modo oscuro
await page.emulateMedia({ colorScheme: 'dark' });
await page.goto(BASE + '#hoy');
await page.waitForSelector('.hero-amount');
await page.screenshot({ path: `${OUT}/08-hoy-oscuro.png`, fullPage: true });

check('Sin errores en la consola', errors.length === 0, errors.join(' | '));

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} de ${results.length} comprobaciones correctas`);
process.exit(failed.length ? 1 : 0);
