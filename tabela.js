/**
 * tabela.js
 * Página: tabela.html
 * Namespace: TabelaApp (evita colisões globais)
 *
 * Regras:
 * - Lê os bancos via localStorage:
 *    manicure_tasks_v3_final
 *    manicure_clients_v3_final
 *    manicure_procs_v3_final
 *    manicure_canceled_v3 (opcional)
 * - Filtra por: Day, Week, Month, Year, Interval
 * - Soma apenas itens concluídos (status: 'done' | 'concluded' | 'completed')
 * - Mostra cliente, procedimento, horário, motivo (se cancelado)
 */

const TabelaApp = (() => {
  const KEYS = {
    TASKS: 'manicure_tasks_v3_final',
    CLIENTS: 'manicure_clients_v3_final',
    PROCS: 'manicure_procs_v3_final',
    CANCELED: 'manicure_canceled_v3'
  };

  // Utilities
  function safeParseJSON(raw) {
    try { return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }

  function loadFromStorage(key) {
    return safeParseJSON(localStorage.getItem(key)) || [];
  }

  function asDate(d) {
    // accepts Date, string, timestamp
    if (!d) return null;
    if (d instanceof Date) return d;
    // try ISO parse
    const parsed = new Date(d);
    if (!isNaN(parsed)) return parsed;
    return null;
  }

  function startOfDay(date) {
    const d = new Date(date);
    d.setHours(0,0,0,0);
    return d;
  }
  function endOfDay(date) {
    const d = new Date(date);
    d.setHours(23,59,59,999);
    return d;
  }

  function startOfWeek(date) {
    // Monday = 1
    const d = new Date(date);
    const day = d.getDay() || 7; // Sunday -> 7
    d.setDate(d.getDate() - (day - 1));
    d.setHours(0,0,0,0);
    return d;
  }
  function endOfWeek(date) {
    const s = startOfWeek(date);
    const d = new Date(s);
    d.setDate(s.getDate() + 6);
    d.setHours(23,59,59,999);
    return d;
  }

  function startOfMonth(date) {
    const d = new Date(date);
    d.setDate(1); d.setHours(0,0,0,0);
    return d;
  }
  function endOfMonth(date) {
    const d = new Date(date);
    d.setMonth(d.getMonth()+1);
    d.setDate(0);
    d.setHours(23,59,59,999);
    return d;
  }

  function startOfYear(date) {
    const d = new Date(date);
    d.setMonth(0, date.getDate()); // keep day
    d.setDate(1);
    d.setHours(0,0,0,0);
    d.setMonth(0);
    return d;
  }
  function endOfYear(date) {
    const d = new Date(date);
    d.setMonth(11); d.setDate(31); d.setHours(23,59,59,999);
    return d;
  }

  function isConcluded(task) {
    if (!task) return false;
    const s = (task.status || task.state || task.statusName || '').toString().toLowerCase();
    return ['done','concluded','completed','finished','ok'].includes(s);
  }
  function isCancelled(task) {
    if (!task) return false;
    const s = (task.status || task.state || task.statusName || '').toString().toLowerCase();
    return ['cancelled','canceled','canc','cancel'].includes(s);
  }

  function taskStartDate(task) {
    // Try common properties, robust
    const cand = task.start || task.datetime || task.date || task.startsAt || task.dt || task.time;
    return asDate(cand);
  }

  function formatMoney(v) {
    const n = Number(v || 0);
    return n.toLocaleString('pt-BR', { style:'currency', currency:'BRL', minimumFractionDigits: 0 });
  }

  function formatTime(date) {
    if (!date) return '';
    const d = new Date(date);
    return d.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
  }

  function formatDateShort(date) {
    if (!date) return '';
    const d = new Date(date);
    return d.toLocaleDateString();
  }

  // Core load
  function loadData() {
    const tasks = loadFromStorage(KEYS.TASKS) || [];
    const clients = loadFromStorage(KEYS.CLIENTS) || [];
    const procs = loadFromStorage(KEYS.PROCS) || [];
    const canceled = loadFromStorage(KEYS.CANCELED) || [];
    // build maps
    const clientsMap = {};
    for (const c of clients) {
      if (c && (c.id || c.uid || c._id)) clientsMap[c.id || c.uid || c._id] = c;
    }
    const procsMap = {};
    for (const p of procs) {
      if (p && (p.id || p.uid || p._id || p.code)) procsMap[p.id || p.uid || p._id || p.code] = p;
    }
    return { tasks, clients, procs, canceled, clientsMap, procsMap };
  }

  // Filtering
  function filterTasksByRange(tasks, from, to) {
    if (!from || !to) return [];
    return tasks.filter(t => {
      const s = taskStartDate(t);
      if (!s) return false;
      return (s >= from && s <= to);
    });
  }

  // UI Rendering
  function clearReportTable() {
    const el = document.getElementById('reportTable');
    if (el) el.innerHTML = '';
  }

  function renderReportRows(tasks, maps) {
    const el = document.getElementById('reportTable');
    if (!el) return;
    el.innerHTML = '';

    if (!tasks || tasks.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'Nenhum item encontrado para o período selecionado.';
      el.appendChild(empty);
      return;
    }

    // create rows
    tasks.sort((a,b) => {
      const aa = taskStartDate(a) || new Date(0);
      const bb = taskStartDate(b) || new Date(0);
      return aa - bb;
    });

    for (const t of tasks) {
      const row = document.createElement('div');
      row.className = 'row';

      const left = document.createElement('div');
      left.className = 'left';

      const avatar = document.createElement('div');
      avatar.className = 'avatar';
      // initials from client
      let clientName = (t.clientName || t.client || '');
      if (!clientName && t.clientId && maps.clientsMap[t.clientId]) clientName = maps.clientsMap[t.clientId].name || '';
      if (!clientName && t.clientId && typeof t.clientId === 'string') clientName = t.clientId;
      if (!clientName) clientName = 'CL';
      const initials = clientName.split(' ').map(s => s[0]).filter(Boolean).slice(0,2).join('').toUpperCase();
      avatar.textContent = initials;

      const meta = document.createElement('div');
      meta.className = 'meta';
      const nameEl = document.createElement('div');
      nameEl.className = 'name';
      nameEl.textContent = clientName;

      const procName = t.procName || t.procedure || (t.procId && maps.procsMap[t.procId] ? (maps.procsMap[t.procId].name || maps.procsMap[t.procId].title || '') : '');
      const procEl = document.createElement('div');
      procEl.className = 'proc';
      procEl.textContent = procName ? procName : (t.description || '');

      meta.appendChild(nameEl);
      meta.appendChild(procEl);

      left.appendChild(avatar);
      left.appendChild(meta);

      const right = document.createElement('div');
      right.className = 'right';

      // time & duration
      const sDate = taskStartDate(t);
      const timeSpan = document.createElement('div');
      timeSpan.style.textAlign = 'right';
      timeSpan.innerHTML = `<div style="font-weight:800">${formatTime(sDate)}</div><div style="font-size:12px;color:var(--muted)">${formatDateShort(sDate)}</div>`;

      // price
      const price = (t.price !== undefined && t.price !== null) ? Number(t.price) : Number((t.amount || t.value || t.priceValue) || 0);

      const priceEl = document.createElement('div');
      priceEl.style.minWidth = '80px';
      priceEl.style.textAlign = 'right';
      priceEl.innerHTML = `<div style="font-weight:800">${formatMoney(price)}</div>`;

      // status badge
      const badge = document.createElement('div');
      badge.className = 'badge ' + (isConcluded(t) ? 'done' : (isCancelled(t) ? 'cancel' : 'pending'));
      badge.textContent = isConcluded(t) ? 'CONCLUÍDO' : (isCancelled(t) ? 'CANCELADO' : 'PENDENTE');

      // assemble right block
      right.appendChild(timeSpan);
      right.appendChild(priceEl);
      right.appendChild(badge);

      row.appendChild(left);
      row.appendChild(right);

      // cancellation reason
      if (isCancelled(t)) {
        const reason = document.createElement('div');
        reason.className = 'reason';
        reason.textContent = 'Motivo: ' + (t.cancelReason || t.cancellationReason || t.reason || '—');
        const container = document.createElement('div');
        container.style.display = 'flex';
        container.style.flexDirection = 'column';
        container.style.gap = '8px';
        container.appendChild(row);
        container.appendChild(reason);
        el.appendChild(container);
      } else {
        el.appendChild(row);
      }
    }
  }

  function computeTotals(tasks) {
    let totalConcluded = 0;
    let totalCanceled = 0;
    let totalPending = 0;
    let countServices = tasks.length || 0;

    for (const t of tasks) {
      const price = (t.price !== undefined && t.price !== null) ? Number(t.price) : Number((t.amount || t.value || t.priceValue) || 0);
      if (isConcluded(t)) totalConcluded += (price || 0);
      else if (isCancelled(t)) totalCanceled += 1;
      else totalPending += 1;
    }
    return { totalConcluded, totalCanceled, totalPending, countServices };
  }

  // Public behavior
  let state = {
    mode: 'day', // day, week, month, year, range
    date: new Date(),
    from: null,
    to: null
  };

  function setMode(mode) {
    state.mode = mode;
    // UI highlight chips
    ['filterDay','filterWeek','filterMonth','filterYear','filterRange'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.toggle('active', id.toLowerCase().includes(mode));
    });
    // show/hide inputs
    const datePicker = document.getElementById('datePicker');
    const dateStart = document.getElementById('dateStart');
    const dateEnd = document.getElementById('dateEnd');
    if (!datePicker || !dateStart || !dateEnd) return;

    if (mode === 'range') {
      datePicker.style.display = 'none';
      dateStart.style.display = 'inline-block';
      dateEnd.style.display = 'inline-block';
    } else {
      datePicker.style.display = 'inline-block';
      dateStart.style.display = 'none';
      dateEnd.style.display = 'none';
    }
  }

  function applyFilterAndRender() {
    const { tasks, clientsMap, procsMap } = loadData();
    let from, to;
    const baseDate = state.date || new Date();

    if (state.mode === 'day') {
      from = startOfDay(baseDate);
      to = endOfDay(baseDate);
    } else if (state.mode === 'week') {
      from = startOfWeek(baseDate);
      to = endOfWeek(baseDate);
    } else if (state.mode === 'month') {
      from = startOfMonth(baseDate);
      to = endOfMonth(baseDate);
    } else if (state.mode === 'year') {
      from = startOfYear(baseDate);
      to = endOfYear(baseDate);
    } else if (state.mode === 'range') {
      from = state.from ? startOfDay(state.from) : null;
      to = state.to ? endOfDay(state.to) : null;
    } else {
      from = startOfDay(baseDate);
      to = endOfDay(baseDate);
    }

    // filter tasks
    const filtered = from && to ? filterTasksByRange(tasks, from, to) : [];

    // render
    renderReportRows(filtered, { clientsMap, procsMap });

    // totals
    const totals = computeTotals(filtered);
    const elTotalConcluded = document.getElementById('totalConcluded');
    const elTotalCanceled = document.getElementById('totalCanceled');
    const elTotalPending = document.getElementById('totalPending');
    const elTotalServices = document.getElementById('totalServices');
    if (elTotalConcluded) elTotalConcluded.textContent = formatMoney(totals.totalConcluded);
    if (elTotalCanceled) elTotalCanceled.textContent = totals.totalCanceled;
    if (elTotalPending) elTotalPending.textContent = totals.totalPending;
    if (elTotalServices) elTotalServices.textContent = totals.countServices;

    // range label
    const rangeLabel = document.getElementById('reportRangeLabel');
    if (rangeLabel) {
      if (from && to) {
        rangeLabel.textContent = `${formatDateShort(from)} → ${formatDateShort(to)}`;
      } else {
        rangeLabel.textContent = '—';
      }
    }
  }

  // wire UI
  function attachUI() {
    // chips
    const map = {
      filterDay: 'day',
      filterWeek: 'week',
      filterMonth: 'month',
      filterYear: 'year',
      filterRange: 'range'
    };
    Object.keys(map).forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('click', () => {
        setMode(map[id]);
      });
    });

    const datePicker = document.getElementById('datePicker');
    if (datePicker) {
      datePicker.valueAsDate = new Date();
      datePicker.addEventListener('change', (e) => {
        const d = e.target.value ? new Date(e.target.value) : new Date();
        state.date = d;
      });
    }
    const dateStart = document.getElementById('dateStart');
    const dateEnd = document.getElementById('dateEnd');
    if (dateStart) {
      dateStart.addEventListener('change', (e) => {
        state.from = e.target.value ? new Date(e.target.value) : null;
      });
    }
    if (dateEnd) {
      dateEnd.addEventListener('change', (e) => {
        state.to = e.target.value ? new Date(e.target.value) : null;
      });
    }

    const btnApply = document.getElementById('btnApply');
    if (btnApply) btnApply.addEventListener('click', () => {
      // make sure if mode is not range we pick datePicker
      if (state.mode !== 'range') {
        const dp = document.getElementById('datePicker');
        if (dp && dp.value) state.date = new Date(dp.value);
      }
      if (state.mode === 'range') {
        const ds = document.getElementById('dateStart');
        const de = document.getElementById('dateEnd');
        state.from = ds && ds.value ? new Date(ds.value) : null;
        state.to = de && de.value ? new Date(de.value) : null;
      }
      applyFilterAndRender();
    });

    const btnReload = document.getElementById('btnReload');
    if (btnReload) btnReload.addEventListener('click', () => {
      // re-read storage and reapply
      applyFilterAndRender();
    });

    const btnExportCSV = document.getElementById('btnExportCSV');
    if (btnExportCSV) btnExportCSV.addEventListener('click', () => {
      exportCurrentToCSV();
    });

    const btnOpenMain = document.getElementById('btnOpenMain');
    if (btnOpenMain) {
      btnOpenMain.addEventListener('click', () => {
        // safe navigation to main app
        window.location.href = window.location.origin + window.location.pathname.replace(/[^\/]*$/, '') + 'index.html';
        // If your main app filename is different, replace 'index.html' with your file (app.html or similar).
      });
    }

    // initial mode and render
    setMode('day');
    // set date picker's default
    const dp = document.getElementById('datePicker');
    if (dp) dp.valueAsDate = new Date();
    applyFilterAndRender();
  }

  function exportCurrentToCSV() {
    // get currently visible rows from DOM (fallback: re-filter)
    const { tasks } = loadData();
    let from, to;
    const baseDate = state.date || new Date();

    if (state.mode === 'day') {
      from = startOfDay(baseDate); to = endOfDay(baseDate);
    } else if (state.mode === 'week') {
      from = startOfWeek(baseDate); to = endOfWeek(baseDate);
    } else if (state.mode === 'month') {
      from = startOfMonth(baseDate); to = endOfMonth(baseDate);
    } else if (state.mode === 'year') {
      from = startOfYear(baseDate); to = endOfYear(baseDate);
    } else if (state.mode === 'range') {
      from = state.from ? startOfDay(state.from) : null;
      to = state.to ? endOfDay(state.to) : null;
    }
    const rows = from && to ? filterTasksByRange(tasks, from, to) : [];

    // build CSV
    const header = ['cliente','procedimento','data','hora','duracao_min','preco','status','motivo_cancelamento'];
    const lines = [ header.join(',') ];
    for (const t of rows) {
      const client = t.clientName || t.client || (t.clientId || '');
      const proc = t.procName || t.procedure || (t.procId || '');
      const s = taskStartDate(t);
      const date = formatDateShort(s);
      const time = formatTime(s);
      const dur = t.duration || t.minutes || t.length || '';
      const price = (t.price !== undefined && t.price !== null) ? t.price : (t.amount || t.value || 0);
      const status = isConcluded(t) ? 'CONCLUÍDO' : (isCancelled(t) ? 'CANCELADO' : 'PENDENTE');
      const reason = t.cancelReason || t.cancellationReason || t.reason || '';
      const row = [escapeCsv(client), escapeCsv(proc), escapeCsv(date), escapeCsv(time), escapeCsv(dur), escapeCsv(price), escapeCsv(status), escapeCsv(reason)];
      lines.push(row.join(','));
    }
    const csv = lines.join('\n');
    downloadString(csv, `relatorio_${(new Date()).toISOString().slice(0,10)}.csv`, 'text/csv');
  }

  function escapeCsv(val) {
    if (val === null || val === undefined) return '';
    const s = String(val).replace(/"/g, '""');
    if (s.includes(',') || s.includes('\n') || s.includes('"')) return `"${s}"`;
    return s;
  }
  function downloadString(str, filename, mime) {
    const blob = new Blob([str], { type: mime || 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename || 'download.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // Public init
  function init() {
    document.addEventListener('DOMContentLoaded', () => {
      try {
        attachUI();
      } catch (err) {
        console.error('TabelaApp init error', err);
      }
    });
  }

  return { init, loadData, applyFilterAndRender, setMode };
})();

TabelaApp.init();
