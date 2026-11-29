// Pantallas. Cada función devuelve un nodo; las acciones llegan en el objeto A.

import { h, svg, openSheet } from './dom.js';
import { formatCents, parseEuros } from '../domain/money.js';
import { formatShort, formatMonthYear, compareCivil, isoWeekday } from '../domain/dates.js';
import { MOVEMENT_TYPES, ACCOUNT_TYPES, goalProgress } from '../domain/ledger.js';
import { settingsMap, accountLabel } from './compute.js';
import { PARAMS } from '../data/params.js';

const money = (c, opts) => formatCents(c, opts);
const pct = (x) => `${Math.round(x * 100)} %`;

function card(...children) {
  return h('section', { class: 'card' }, ...children);
}

function catById(S, id) {
  return (S.categories ?? []).find((c) => c.id === id);
}

function accById(S, id) {
  return (S.accounts ?? []).find((a) => a.id === id);
}

function demoBanner(S) {
  if (!settingsMap(S).demoData) return null;
  return h('div', { class: 'banner' },
    h('strong', { text: 'Datos ficticios. ' }),
    'Sirven para probar la app. Puedes borrarlos en Ajustes.');
}

// ---------------------------------------------------------------- Hoy

function weekChart(D) {
  const W = 320, H = 96, pad = 18, bw = 26;
  const max = Math.max(D.week.perDayCents * 1.6, ...D.week.days.map((d) => d.spent), 1);
  const y = (v) => H - pad - (v / max) * (H - pad - 8);
  const letters = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  const bars = D.week.days.map((d, i) => {
    const x = 12 + i * ((W - 24) / 7) + ((W - 24) / 7 - bw) / 2;
    const top = y(d.spent);
    const over = d.spent > D.week.perDayCents;
    return [
      svg('rect', { x, y: top, width: bw, height: Math.max(0, H - pad - top), rx: 6, class: d.future ? 'bar bar-future' : over ? 'bar bar-over' : 'bar' }),
      svg('text', { x: x + bw / 2, y: H - 4, 'text-anchor': 'middle', class: 'bar-label' }, document.createTextNode(letters[i])),
    ];
  });
  const ly = y(D.week.perDayCents);
  return svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'week-chart', role: 'img', 'aria-label': 'Gasto de cada día de la semana frente al presupuesto diario' },
    svg('line', { x1: 8, x2: W - 8, y1: ly, y2: ly, class: 'budget-line' }),
    bars);
}

function casaCard(S, D, A) {
  const c = D.casa;
  if (!c) return null;
  const r = c.readiness;
  let headline;
  let sub;
  if (r.status === 'listo') { headline = 'Condiciones cumplidas'; sub = 'Falta la aprobación del banco'; }
  else if (r.status === 'fecha') { const t = formatMonthYear(r.date); headline = t.charAt(0).toUpperCase() + t.slice(1); sub = `Preparación financiera estimada · en ${r.months} ${r.months === 1 ? 'mes' : 'meses'}`; }
  else if (r.status === 'bloqueado') { headline = 'Bloqueado por la cuota'; sub = `Hipoteca + deudas = ${pct(r.dti)} de tus ingresos (límite ${pct(settingsMap(S).dtiLimit ?? 0.35)})`; }
  else { headline = 'Sin fecha calculable'; sub = 'Con el ahorro actual no se llega en 20 años'; }
  return h('button', { class: 'card card-casa', type: 'button', onclick: () => casaSheet(S, D) },
    h('div', { class: 'card-kicker' }, '🏠 Casa'),
    h('div', { class: 'casa-date', text: headline }),
    h('div', { class: 'muted small', text: sub }),
    h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(c.progress * 100) },
      h('div', { class: 'progress-fill', dataset: { w: String(Math.round(c.progress * 100)) } })),
    h('div', { class: 'row-between small' },
      h('span', { text: `Ahorrado ${money(c.savingsCasaCents, { decimals: false })}` }),
      h('span', { class: 'muted', text: `de ${money(c.needs.totalCents, { decimals: false })}` })),
  );
}

function casaSheet(S, D) {
  const c = D.casa;
  const rows = [
    ['Precio objetivo', c.plan.priceCents],
    ['Préstamo (' + pct(c.plan.ltv) + ')', c.needs.loanCents],
    ['Entrada', c.needs.downPaymentCents],
    ...c.needs.taxBreakdown.map((t) => [t.label, t.cents]),
    ['Notaría, registro, gestoría y tasación', c.needs.feesCents],
    ['Colchón posterior a la compra', c.plan.reserveCents],
  ];
  const body = h('div', { class: 'stack' },
    h('table', { class: 'kv' },
      h('tbody', {}, rows.map(([k, v]) => h('tr', {}, h('th', { text: k }), h('td', { text: money(v, { decimals: false }) }))),
        h('tr', { class: 'kv-total' }, h('th', { text: 'Total a tener ahorrado' }), h('td', { text: money(c.needs.totalCents, { decimals: false }) })))),
    h('table', { class: 'kv' }, h('tbody', {},
      h('tr', {}, h('th', { text: 'Cuota estimada' }), h('td', { text: `${money(c.mortgagePaymentCents)} /mes` })),
      h('tr', {}, h('th', { text: 'Otras cuotas de deuda' }), h('td', { text: `${money(c.otherDebtPaymentsCents)} /mes` })),
      h('tr', {}, h('th', { text: 'Endeudamiento' }), h('td', { text: pct(c.readiness.dti) })),
      h('tr', {}, h('th', { text: 'Fondo de emergencia' }), h('td', { text: `${money(c.emergencyCents, { decimals: false })} de ${money(c.emergencyTargetCents, { decimals: false })}` })),
      h('tr', {}, h('th', { text: 'Ahorro mensual usado' }), h('td', { text: `${money(c.plan.monthlySavingsCents, { decimals: false })} (manual, provisional)` })),
    )),
    h('div', { class: 'note' },
      h('strong', { text: 'Supuestos: ' }),
      [...c.needs.assumptions, ...c.readiness.notes, `TIN ${String(c.plan.annualRate * 100).replace('.', ',')} % a ${c.plan.years} años`, 'Sin ayudas en el escenario base'].join(' · ')),
    h('p', { class: 'muted small', text: `Euríbor de referencia: ${String(PARAMS['euribor.12m'].value * 100).replace('.', ',')} % (${PARAMS['euribor.12m'].period}). Cálculo orientativo; no es asesoramiento financiero. La fecha es de preparación financiera, no de firma.` }),
  );
  openSheet('Cómo se calcula la casa', body);
}

export function renderHoy(S, D, today, A) {
  const a = D.available;
  const hero = card(
    h('div', { class: 'card-kicker', text: 'Disponible esta semana' }),
    h('div', { class: a.availableCents < 0 ? 'hero-amount negative' : 'hero-amount', text: money(a.availableCents) }),
    h('div', { class: 'muted small', text: `Presupuesto ${money(D.week.totalCents, { decimals: false })} · Gastado ${money(D.week.spentCents)}` }),
    a.limitedBy === 'efectivo'
      ? h('div', { class: 'pill pill-warn', text: D.nextIncome ? `Limitado por el efectivo hasta el ${formatShort(D.nextIncome.date)}` : 'Limitado por el efectivo disponible' })
      : null,
    weekChart(D),
  );

  const upcoming = card(
    h('div', { class: 'card-kicker', text: 'Próximos cargos e ingresos' }),
    D.upcoming.length === 0
      ? h('p', { class: 'muted small', text: 'Nada en los próximos 14 días.' })
      : h('ul', { class: 'list' }, D.upcoming.map((o) => {
        const isIncome = o.rule.template.type === 'income';
        const late = compareCivil(o.date, today) < 0;
        return h('li', { class: 'list-row' },
          h('div', { class: 'grow' },
            h('div', { text: o.rule.name ?? o.rule.template.note ?? 'Recurrente' }),
            h('div', { class: late ? 'small warn' : 'muted small', text: late ? `Atrasado · ${formatShort(o.date)}` : formatShort(o.date) })),
          h('div', { class: isIncome ? 'amount in' : 'amount', text: (isIncome ? '+' : '−') + money(o.expectedCents) }),
          compareCivil(o.date, today) <= 0
            ? h('button', { class: 'btn btn-small', type: 'button', onclick: () => A.confirmOccurrence(o) }, 'Confirmar')
            : null);
      })),
  );

  const m = D.month;
  const month = card(
    h('div', { class: 'card-kicker', text: 'Este mes' }),
    h('div', { class: 'grid-2' },
      stat('Ingresos', money(m.incomeCents, { decimals: false }), 'in'),
      stat('Gasto de consumo', money(m.consumptionCents, { decimals: false })),
      stat('Intereses y comisiones', money(m.interestFeesCents)),
      stat('Deuda amortizada', money(m.principalPaidCents, { decimals: false })),
    ),
    h('div', { class: 'row-between top-gap' },
      h('span', { class: 'muted', text: 'Patrimonio neto' }),
      h('strong', { text: money(D.netWorthCents, { decimals: false }) })),
  );

  return h('div', { class: 'view' }, demoBanner(S), hero, casaCard(S, D, A), upcoming, month);
}

function stat(label, value, tone = '') {
  return h('div', { class: 'stat' }, h('div', { class: 'muted small', text: label }), h('div', { class: `stat-value ${tone}`, text: value }));
}

// ---------------------------------------------------------------- Movimientos

export function renderMovimientos(S, today, A, query = '') {
  const q = query.trim().toLowerCase();
  const list = [...(S.movements ?? [])]
    .filter((m) => {
      if (!q) return true;
      const cat = catById(S, m.categoryId)?.name ?? '';
      return `${m.note ?? ''} ${cat} ${MOVEMENT_TYPES[m.type]}`.toLowerCase().includes(q);
    })
    .sort((a, b) => compareCivil(b.date, a.date) || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  const groups = new Map();
  for (const m of list) {
    if (!groups.has(m.date)) groups.set(m.date, []);
    groups.get(m.date).push(m);
  }
  const search = h('input', {
    class: 'search', type: 'search', placeholder: 'Buscar', value: query, 'aria-label': 'Buscar movimientos',
    oninput: (e) => A.setQuery(e.target.value),
  });
  const body = list.length === 0
    ? h('p', { class: 'empty', text: q ? 'Sin resultados.' : 'Aún no hay movimientos. Pulsa + para añadir el primero.' })
    : [...groups.entries()].map(([date, items]) => h('section', { class: 'day-group' },
      h('h3', { class: 'day-title', text: date === today ? 'Hoy' : formatShort(date) }),
      h('ul', { class: 'list card' }, items.map((m) => movementRow(S, m, A)))));
  return h('div', { class: 'view' }, demoBanner(S), search, body);
}

function movementRow(S, m, A) {
  const cat = catById(S, m.categoryId);
  const icon = m.type === 'transfer' ? '⇄' : m.type === 'debt_payment' ? '🏦' : m.type === 'adjustment' ? '⚖️' : m.type === 'loan_received' ? '🏦' : cat?.icon ?? '•';
  const title = m.note || cat?.name || MOVEMENT_TYPES[m.type];
  const acc = accById(S, m.accountId);
  const to = m.type === 'transfer' ? accById(S, m.toAccountId) : null;
  const inflow = m.type === 'income' || m.type === 'refund' || m.type === 'loan_received' || (m.type === 'adjustment' && m.direction === 'in');
  const neutral = m.type === 'transfer';
  return h('li', {},
    h('button', { class: 'list-row row-btn', type: 'button', onclick: () => A.openMovement(m) },
      h('span', { class: 'row-icon', 'aria-hidden': 'true', text: icon }),
      h('div', { class: 'grow' },
        h('div', { text: title }),
        h('div', { class: 'muted small', text: to ? `${acc?.name ?? '?'} → ${to.name}` : `${acc?.name ?? '?'}${m.occurrenceId ? ' · recurrente' : ''}` })),
      h('div', { class: neutral ? 'amount muted' : inflow ? 'amount in' : 'amount', text: (neutral ? '' : inflow ? '+' : '−') + money(m.amountCents) })));
}

export function movementSheet(S, m, A) {
  const cat = catById(S, m.categoryId);
  const rows = [
    ['Tipo', MOVEMENT_TYPES[m.type]],
    ['Fecha', formatShort(m.date) + ' ' + m.date.slice(0, 4)],
    ['Importe', money(m.amountCents)],
    ['Cuenta', accById(S, m.accountId)?.name ?? '?'],
    m.type === 'transfer' ? ['Destino', accById(S, m.toAccountId)?.name ?? '?'] : null,
    cat ? ['Categoría', `${cat.icon} ${cat.name}`] : null,
    m.type === 'debt_payment' ? ['Principal / intereses', `${money(m.principalCents)} / ${money(m.interestCents ?? 0)}`] : null,
    m.note ? ['Nota', m.note] : null,
  ].filter(Boolean);
  const body = h('div', { class: 'stack' },
    h('table', { class: 'kv' }, h('tbody', {}, rows.map(([k, v]) => h('tr', {}, h('th', { text: k }), h('td', { text: v }))))),
    h('button', { class: 'btn btn-danger', type: 'button', onclick: () => A.deleteMovement(m) }, 'Borrar movimiento'),
    m.occurrenceId ? h('p', { class: 'muted small', text: 'Es un recurrente confirmado: al borrarlo vuelve a quedar pendiente.' }) : null,
  );
  return openSheet('Movimiento', body);
}

// ---------------------------------------------------------------- Añadir

export function addSheet(S, today, A, { type = 'expense' } = {}) {
  const cfg = settingsMap(S);
  const state = { type, categoryId: null };
  const accounts = (S.accounts ?? []).filter((a) => !a.archived);
  const defaultAccount = cfg.lastAccountId && accounts.some((a) => a.id === cfg.lastAccountId)
    ? cfg.lastAccountId
    : (accounts.find((a) => a.type === 'bank') ?? accounts[0])?.id;

  const amount = h('input', { class: 'amount-input', type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', 'aria-label': 'Importe en euros' });
  const accountSel = h('select', { class: 'input', 'aria-label': 'Cuenta' }, accounts.map((a) => h('option', { value: a.id, selected: a.id === defaultAccount }, a.name)));
  const toSel = h('select', { class: 'input', 'aria-label': 'Cuenta de destino' }, accounts.map((a) => h('option', { value: a.id }, a.name)));
  const date = h('input', { class: 'input', type: 'date', value: today, 'aria-label': 'Fecha' });
  const note = h('input', { class: 'input', type: 'text', placeholder: 'Concepto (opcional)', maxlength: 80, 'aria-label': 'Concepto' });
  const error = h('p', { class: 'error', role: 'alert' });
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Categoría' });
  const toRow = h('label', { class: 'field' }, h('span', { text: 'A la cuenta' }), toSel);

  const usage = new Map();
  for (const m of S.movements ?? []) if (m.categoryId) usage.set(m.categoryId, (usage.get(m.categoryId) ?? 0) + 1);

  const renderChips = () => {
    chips.replaceChildren();
    if (state.type === 'transfer') { chips.hidden = true; toRow.hidden = false; return; }
    chips.hidden = false; toRow.hidden = true;
    const cats = (S.categories ?? []).filter((c) => c.type === state.type)
      .sort((a, b) => (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0));
    if (!cats.some((c) => c.id === state.categoryId)) state.categoryId = cats[0]?.id ?? null;
    for (const c of cats) {
      chips.append(h('button', {
        type: 'button', class: c.id === state.categoryId ? 'chip chip-on' : 'chip', 'aria-pressed': String(c.id === state.categoryId),
        onclick: () => { state.categoryId = c.id; renderChips(); },
      }, `${c.icon} ${c.name}`));
    }
  };

  const seg = h('div', { class: 'segmented', role: 'tablist' }, [['expense', 'Gasto'], ['income', 'Ingreso'], ['transfer', 'Traspaso']].map(([k, label]) =>
    h('button', { type: 'button', role: 'tab', class: k === state.type ? 'seg seg-on' : 'seg', dataset: { k },
      onclick: (e) => {
        state.type = k;
        seg.querySelectorAll('.seg').forEach((b) => b.classList.toggle('seg-on', b.dataset.k === k));
        renderChips();
      } }, label)));

  const save = async () => {
    error.textContent = '';
    const p = parseEuros(amount.value);
    if (!p.ok) { error.textContent = p.empty ? 'Escribe un importe.' : p.error; amount.focus(); return; }
    if (p.cents <= 0) { error.textContent = 'El importe debe ser mayor que cero.'; return; }
    const m = {
      type: state.type, date: date.value, amountCents: p.cents, accountId: accountSel.value,
      note: note.value.trim() || undefined, status: 'confirmed',
    };
    if (state.type === 'transfer') m.toAccountId = toSel.value;
    else m.categoryId = state.categoryId ?? undefined;
    const errs = await A.addMovement(m);
    if (errs.length) { error.textContent = errs.join('. '); return; }
    sheet.close();
  };

  const body = h('form', { class: 'stack', onsubmit: (e) => { e.preventDefault(); save(); } },
    seg,
    h('div', { class: 'amount-wrap' }, amount, h('span', { class: 'amount-suffix', text: '€' })),
    chips,
    h('label', { class: 'field' }, h('span', { text: 'Cuenta' }), accountSel),
    toRow,
    h('div', { class: 'grid-2' },
      h('label', { class: 'field' }, h('span', { text: 'Fecha' }), date),
      h('label', { class: 'field' }, h('span', { text: 'Concepto' }), note)),
    error,
    h('button', { class: 'btn btn-primary btn-save', type: 'submit' }, 'Guardar'),
  );
  renderChips();
  const sheet = openSheet('Añadir', body);
  setTimeout(() => amount.focus(), 260);
  return sheet;
}

// ---------------------------------------------------------------- Cuentas

export function renderCuentas(S, D, A) {
  const b = D.balances;
  const accounts = card(
    h('div', { class: 'card-kicker', text: 'Cuentas' }),
    h('ul', { class: 'list' }, (S.accounts ?? []).filter((a) => !a.archived).map((a) => {
      const bal = b.accounts.get(a.id) ?? 0;
      const reserved = (S.allocations ?? []).filter((al) => al.accountId === a.id).reduce((s, al) => s + al.amountCents, 0);
      return h('li', { class: 'list-row' },
        h('div', { class: 'grow' },
          h('div', { text: a.name }),
          h('div', { class: 'muted small', text: accountLabel(a) + (reserved ? ` · reservado ${money(reserved, { decimals: false })}` : '') })),
        h('div', { class: bal < 0 ? 'amount' : 'amount strong', text: money(bal) }),
        h('button', { class: 'btn btn-small btn-ghost', type: 'button', onclick: () => reconcileSheet(a, bal, A) }, 'Cuadrar'));
    })),
  );
  const debts = card(
    h('div', { class: 'card-kicker', text: 'Deudas' }),
    (S.debts ?? []).length === 0 ? h('p', { class: 'muted small', text: 'Sin deudas registradas.' }) :
      h('ul', { class: 'list' }, (S.debts ?? []).map((d) => h('li', { class: 'list-row' },
        h('div', { class: 'grow' },
          h('div', { text: d.creditor }),
          h('div', { class: 'muted small', text: `Cuota ${money(d.paymentCents ?? 0)} · TIN ${d.tin != null ? String(Math.round(d.tin * 1000) / 10).replace('.', ',') + ' %' : 'sin dato'}` })),
        h('div', { class: 'amount strong', text: money(b.debts.get(d.id) ?? 0) })))),
  );
  const goals = card(
    h('div', { class: 'card-kicker', text: 'Metas (dinero reservado)' }),
    h('ul', { class: 'list' }, (S.goals ?? []).map((g) => {
      const p = goalProgress(S.allocations ?? [], g.id);
      const target = g.target === 'casa' && D.casa ? D.casa.needs.totalCents : g.targetCents;
      return h('li', { class: 'goal' },
        h('div', { class: 'row-between' }, h('span', { text: g.name }), h('span', { class: 'muted small', text: `${money(p, { decimals: false })} de ${money(target, { decimals: false })}` })),
        h('div', { class: 'progress thin' }, h('div', { class: 'progress-fill', dataset: { w: String(Math.min(100, Math.round((p / Math.max(1, target)) * 100))) } })));
    })),
    h('p', { class: 'muted small', text: 'Reservar dinero para una meta no lo mueve ni crea ingresos: solo lo aparta.' }),
  );
  return h('div', { class: 'view' }, demoBanner(S), accounts, debts, goals);
}

function reconcileSheet(account, computed, A) {
  const input = h('input', { class: 'amount-input', type: 'text', inputmode: 'decimal', placeholder: '0,00', 'aria-label': 'Saldo real' });
  const error = h('p', { class: 'error', role: 'alert' });
  const body = h('form', { class: 'stack', onsubmit: async (e) => {
    e.preventDefault();
    const p = parseEuros(input.value);
    if (!p.ok) { error.textContent = p.empty ? 'Escribe el saldo que ves en tu banco.' : p.error; return; }
    await A.reconcile(account.id, p.cents, computed);
    s.close();
  } },
  h('p', { text: `Saldo según la app: ${formatCents(computed)}. Escribe el saldo real; la diferencia se guarda como «Ajuste de saldo», no como gasto ni ingreso.` }),
  h('div', { class: 'amount-wrap' }, input, h('span', { class: 'amount-suffix', text: '€' })),
  error,
  h('button', { class: 'btn btn-primary', type: 'submit' }, 'Cuadrar'));
  const s = openSheet(`Cuadrar ${account.name}`, body);
}

// ---------------------------------------------------------------- Ajustes

export function renderAjustes(S, info, A) {
  const cfg = settingsMap(S);
  const last = cfg.lastBackupAt ? new Date(cfg.lastBackupAt) : null;
  const ageDays = last ? Math.floor((Date.now() - last.getTime()) / 86400000) : null;
  const backupText = last ? `Última copia: hace ${ageDays} ${ageDays === 1 ? 'día' : 'días'}` : 'Aún no has hecho ninguna copia';
  const mb = (n) => (n == null ? '—' : `${(n / 1048576).toFixed(1).replace('.', ',')} MB`);

  return h('div', { class: 'view' },
    card(
      h('div', { class: 'card-kicker', text: 'Estado' }),
      statusRow('Funciona sin conexión', info.offlineReady ? 'Sí' : info.swSupported ? 'Preparando…' : 'No compatible', info.offlineReady),
      statusRow('Instalada en pantalla de inicio', info.standalone ? 'Sí' : 'No (ábrela desde el icono)', info.standalone),
      statusRow('Almacenamiento persistente', info.storage.persisted === true ? 'Concedido' : info.storage.persisted === false ? 'No concedido' : 'Desconocido', info.storage.persisted === true),
      statusRow('Espacio usado', `${mb(info.storage.usage)} de ${mb(info.storage.quota)}`, null),
      statusRow('Versión', info.version, null),
      info.storage.persisted !== true
        ? h('button', { class: 'btn btn-small btn-ghost top-gap', type: 'button', onclick: A.requestPersist }, 'Pedir almacenamiento persistente')
        : null,
    ),
    card(
      h('div', { class: 'card-kicker', text: 'Copia de seguridad' }),
      h('p', { class: ageDays === null || ageDays > 7 ? 'warn small' : 'muted small', text: backupText + (ageDays === null || ageDays > 7 ? '. Haz una ahora.' : '.') }),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: A.exportBackup }, 'Exportar copia'),
      h('label', { class: 'btn btn-ghost file-btn' }, 'Restaurar desde archivo',
        h('input', { type: 'file', accept: 'application/json,.json', class: 'visually-hidden', onchange: (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) A.importFile(f); } })),
      h('p', { class: 'muted small', text: 'La copia es un archivo .json. Guárdala en Archivos o iCloud Drive. No incluye fotos (aún no hay).' }),
    ),
    card(
      h('div', { class: 'card-kicker', text: 'Comprobaciones' }),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: A.runSelfCheck }, 'Ejecutar autocomprobación'),
      h('p', { class: 'muted small', text: 'Ejecuta en tu iPhone las pruebas del motor de cálculo y del almacenamiento.' }),
    ),
    card(
      h('div', { class: 'card-kicker', text: 'Datos' }),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: A.loadDemo }, 'Cargar datos ficticios'),
      h('button', { class: 'btn btn-danger', type: 'button', onclick: A.wipe }, 'Borrar todos los datos'),
    ),
    h('p', { class: 'muted small center', text: 'Rumbo a Casa · tus datos se guardan solo en este dispositivo. Cálculos orientativos, no son asesoramiento financiero.' }),
  );
}

function statusRow(label, value, good) {
  return h('div', { class: 'row-between status-row' },
    h('span', { text: label }),
    h('span', { class: good === true ? 'ok' : good === false ? 'warn' : 'muted', text: value }));
}

export function importPreviewSheet(result, A) {
  const c = result.summary?.counts ?? {};
  const body = h('div', { class: 'stack' },
    result.ok
      ? h('p', { text: `Copia válida del ${result.summary.exportedAt ? new Date(result.summary.exportedAt).toLocaleString('es-ES') : '?'}.` })
      : h('div', { class: 'error-box' }, h('strong', { text: 'No se puede restaurar:' }), h('ul', {}, result.errors.map((e) => h('li', { text: e })))),
    result.ok ? h('table', { class: 'kv' }, h('tbody', {},
      h('tr', {}, h('th', { text: 'Cuentas' }), h('td', { text: String(c.accounts) })),
      h('tr', {}, h('th', { text: 'Movimientos' }), h('td', { text: String(c.movements) })),
      h('tr', {}, h('th', { text: 'Deudas' }), h('td', { text: String(c.debts) })),
      h('tr', {}, h('th', { text: 'Metas' }), h('td', { text: String(c.goals) })))) : null,
    result.ok ? h('p', { class: 'warn small', text: 'Restaurar SUSTITUYE todos los datos actuales. Si quieres conservarlos, exporta antes una copia.' }) : null,
    result.ok ? h('button', { class: 'btn btn-ghost', type: 'button', onclick: A.exportBackup }, 'Exportar copia de lo actual') : null,
    result.ok ? h('button', { class: 'btn btn-danger', type: 'button', onclick: A.confirmRestore }, 'Sustituir mis datos') : null,
  );
  return openSheet(result.ok ? 'Restaurar copia' : 'Copia no válida', body);
}

export function selfCheckSheet(results) {
  const passed = results.filter((r) => r.ok).length;
  const body = h('div', { class: 'stack' },
    h('p', { class: passed === results.length ? 'ok' : 'warn', text: `${passed} de ${results.length} comprobaciones correctas` }),
    h('ul', { class: 'list check-list' }, results.map((r) => h('li', { class: 'list-row' },
      h('span', { class: r.ok ? 'ok' : 'warn', text: r.ok ? '✓' : '✗' }),
      h('div', { class: 'grow' }, h('div', { text: r.name }), r.detail ? h('div', { class: 'small warn', text: r.detail }) : null)))),
  );
  return openSheet('Autocomprobación', body);
}

export { ACCOUNT_TYPES, isoWeekday };
