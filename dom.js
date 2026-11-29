// Utilidades de interfaz. Todo el texto se inserta con textContent (nunca como HTML).

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) el.setAttribute(k, String(v));
  for (const c of children.flat(Infinity)) if (c) el.append(c);
  return el;
}

export function clear(el) {
  while (el.firstChild) el.firstChild.remove();
  return el;
}

let toastTimer = null;
export function toast(message, { action = null, duration = 4000 } = {}) {
  const host = document.getElementById('toast');
  clear(host);
  host.append(h('span', { text: message }));
  if (action) {
    host.append(h('button', { class: 'toast-action', type: 'button', onclick: () => { hideToast(); action.run(); } }, action.label));
  }
  host.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, duration);
}

function hideToast() {
  document.getElementById('toast').classList.remove('show');
}

/** Hoja inferior estilo iOS. Devuelve { close }. */
export function openSheet(title, body, { onClose = null } = {}) {
  const host = document.getElementById('sheet-host');
  clear(host);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    host.classList.remove('open');
    document.body.classList.remove('sheet-open');
    // Quita solo SUS elementos: si ya se abrió otra hoja, no la toca.
    setTimeout(() => { backdrop.remove(); panel.remove(); }, 250);
    onClose?.();
  };
  const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'sheet-head' },
      h('h2', { text: title }),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Cerrar', onclick: close }, '✕'),
    ),
    h('div', { class: 'sheet-body' }, body),
  );
  const backdrop = h('div', { class: 'sheet-backdrop', onclick: close });
  host.append(backdrop, panel);
  requestAnimationFrame(() => {
    host.classList.add('open');
    document.body.classList.add('sheet-open');
  });
  return { close, panel };
}

/** Confirmación sin usar window.confirm (que puede bloquear la app instalada). */
export function confirmSheet(title, message, confirmLabel, { danger = false } = {}) {
  return new Promise((resolve) => {
    let decided = false;
    const finish = (v) => { if (!decided) { decided = true; resolve(v); } };
    const body = h('div', { class: 'stack' },
      h('p', { text: message }),
      h('button', { class: danger ? 'btn btn-danger' : 'btn btn-primary', type: 'button', onclick: () => { finish(true); s.close(); } }, confirmLabel),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { finish(false); s.close(); } }, 'Cancelar'),
    );
    const s = openSheet(title, body, { onClose: () => finish(false) });
  });
}

export function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
