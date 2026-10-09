const PROJET_ENTREPRISE_LOGO = {
  Moncomble: '/assets/img/logoMoncomble.webp',
  RVM:       '/assets/img/logoRVM.webp',
};

function projetFormatDateFr(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function formatPrixVente(n) {
  return Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' € HT';
}

function renderPrixVenteBadge(c) {
  const canEdit = typeof CAN_EDIT_PREVISIONNEL !== 'undefined' && CAN_EDIT_PREVISIONNEL;
  if (!canEdit) return '';

  if (c.prix_vente == null) {
    return `
      <button type="button" id="prix-vente-badge"
        class="flex flex-col items-end px-4 py-2 rounded-xl border-2 border-dashed hover:opacity-80"
        style="border-color:var(--c-accent-dark)">
        <span class="text-xs font-semibold" style="color:var(--c-accent-dark)">+ Prix de vente</span>
        <span class="text-xs text-gray-400">non renseigné — cliquer pour saisir</span>
      </button>`;
  }

  return `
    <button type="button" id="prix-vente-badge" class="flex flex-col items-end px-4 py-2 rounded-xl hover:opacity-80" style="background:#F3F6E9">
      <span class="text-xs font-medium text-gray-500">Prix de vente (HT)</span>
      <span class="text-2xl font-bold leading-tight" style="color:var(--c-accent-dark)">${formatPrixVente(c.prix_vente)}</span>
    </button>`;
}

function wirePrixVenteBadge(c) {
  const badge = document.getElementById('prix-vente-badge');
  if (!badge) return;

  badge.addEventListener('click', () => {
    badge.outerHTML = `
      <div class="flex flex-col items-end px-4 py-2 rounded-xl" style="background:#F3F6E9">
        <span class="text-xs font-medium text-gray-500 mb-1">Prix de vente (HT)</span>
        <input id="prix-vente-input" type="number" min="0" step="0.01" value="${c.prix_vente ?? ''}"
          placeholder="Montant HT"
          class="text-xl font-bold text-right border border-gray-300 rounded-lg px-2 py-1 w-40 focus:outline-none focus:ring-2 focus:ring-accent"
          style="color:var(--c-accent-dark)">
      </div>`;
    const input = document.getElementById('prix-vente-input');
    input.focus();
    input.select();

    const save = async () => {
      const raw = input.value.trim();
      try {
        const updated = await API.req('PUT', `/chantiers/${c.id}/prix-vente`, { prix_vente: raw === '' ? null : Number(raw) });
        c.prix_vente = updated.prix_vente;
      } catch (err) {
        UI.toast(err.message || 'Erreur', 'error');
      }
      input.closest('div').outerHTML = renderPrixVenteBadge(c);
      wirePrixVenteBadge(c);
      updatePrevSummary();
      updateReelSummary();
    };

    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') input.blur();
      if (e.key === 'Escape') { input.value = c.prix_vente ?? ''; input.blur(); }
    });
    input.addEventListener('blur', save, { once: true });
  });
}

function headerMargeStatHtml(elId, label) {
  return `
    <div id="${elId}" class="flex flex-col items-center">
      <span class="text-xs text-gray-500">${label}</span>
      <span class="header-marge-amount text-sm font-medium" style="color:var(--c-accent-dark)">—</span>
      <span class="header-marge-pct text-2xl font-bold"></span>
    </div>`;
}

function renderProjetHeader(c) {
  const creneauxHtml = c.creneaux.length
    ? c.creneaux.map(cr => `
        <span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium badge-default">
          ${projetFormatDateFr(cr.date_debut)} → ${projetFormatDateFr(cr.date_fin)}
        </span>`).join(' ')
    : '<span class="text-sm text-gray-400">Aucun créneau</span>';

  const canEdit = typeof CAN_EDIT_PREVISIONNEL !== 'undefined' && CAN_EDIT_PREVISIONNEL;

  document.getElementById('projet-header').innerHTML = `
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div class="flex items-center gap-4">
        <img src="${PROJET_ENTREPRISE_LOGO[c.entreprise] || ''}" alt="${esc(c.entreprise)}" style="height:36px;width:auto;object-fit:contain">
        <div>
          <h1 class="page-title">${esc(c.nom)}</h1>
          ${c.ville ? `<p class="text-sm text-gray-500 mt-0.5">${esc(c.ville)}</p>` : ''}
        </div>
      </div>
      ${canEdit ? `
      <div class="flex items-center gap-6">
        ${headerMargeStatHtml('header-marge-prev', 'Marge prévisionnelle')}
        ${headerMargeStatHtml('header-marge-reel', 'Marge réelle')}
      </div>` : ''}
      <div class="flex items-center gap-3">
        ${renderPrixVenteBadge(c)}
      </div>
    </div>
    <div class="flex flex-wrap gap-2 mt-4">${creneauxHtml}</div>
  `;
  wirePrixVenteBadge(c);
}

// ── Prévisionnel : jours ouvrés du chantier + affectation des salariés ────────
function prevDate(iso) { return new Date(iso + 'T00:00:00'); }
function prevISO(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function prevAddDays(d, n) { const r = new Date(d); r.setDate(r.getDate() + n); return r; }

function prevEasterDate(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function prevFrenchHolidays(year) {
  const easter = prevEasterDate(year);
  return [
    new Date(year, 0, 1), prevAddDays(easter, 1), new Date(year, 4, 1), new Date(year, 4, 8),
    prevAddDays(easter, 39), prevAddDays(easter, 50), new Date(year, 6, 14), new Date(year, 7, 15),
    new Date(year, 10, 1), new Date(year, 10, 11), new Date(year, 11, 25),
  ].map(prevISO);
}

const PREV_DAY_NAMES = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const PREV_PERIODE_LABELS = { journee: 'Journée', matin: 'Matin', 'apres-midi': 'Après-midi' };

function joursOuvres(creneaux) {
  const days = new Set();
  const years = new Set();
  creneaux.forEach(cr => {
    years.add(prevDate(cr.date_debut).getFullYear());
    years.add(prevDate(cr.date_fin).getFullYear());
  });
  const holidays = new Set();
  years.forEach(y => prevFrenchHolidays(y).forEach(h => holidays.add(h)));

  creneaux.forEach(cr => {
    for (let d = prevDate(cr.date_debut); d <= prevDate(cr.date_fin); d = prevAddDays(d, 1)) {
      const iso = prevISO(d);
      if (d.getDay() === 0 || d.getDay() === 6 || holidays.has(iso)) continue;
      days.add(iso);
    }
  });
  return [...days].sort();
}

function salarieOptionsHtml(salaries, dateIso, selectedId) {
  const available = salaries.filter(s => !s.date_sortie || s.date_sortie >= dateIso);
  return `<option value="">-- Choisir --</option>` + available.map(s => `
    <option value="${s.id}" ${String(s.id) === String(selectedId) ? 'selected' : ''}>${esc(s.prenom)} ${esc(s.nom)}</option>
  `).join('');
}

function periodeOptionsHtml(selected) {
  return Object.entries(PREV_PERIODE_LABELS).map(([val, label]) => `
    <option value="${val}" ${val === selected ? 'selected' : ''}>${label}</option>
  `).join('');
}

function prevRowHtml(salaries, dateIso, assignment, dayLabel) {
  return `
    <div class="prev-row prev-line" data-id="${assignment?.id || ''}">
      <div class="text-xs font-semibold text-gray-700">${dayLabel ? esc(dayLabel) : ''}</div>
      <select class="prev-salarie w-full text-sm border border-gray-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-accent">
        ${salarieOptionsHtml(salaries, dateIso, assignment?.salarie_id)}
      </select>
      <select class="prev-periode w-full text-sm border border-gray-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-accent">
        ${periodeOptionsHtml(assignment?.periode || 'journee')}
      </select>
      <button type="button" class="prev-remove text-gray-400 hover:text-danger text-lg leading-none" title="Retirer">&times;</button>
    </div>`;
}

function prevAddRowHtml() {
  return `
    <div class="prev-line">
      <div></div>
      <button type="button" class="prev-add text-xs font-semibold text-left hover:underline" style="color:var(--c-accent-dark)">+ Ajouter un salarié</button>
      <div></div><div></div>
    </div>`;
}

let previsionnelChantierId = null;
let previsionnelSalaries = [];

function wirePrevRow(row, dateIso) {
  const salarieSelect = row.querySelector('.prev-salarie');
  const periodeSelect = row.querySelector('.prev-periode');
  const removeBtn     = row.querySelector('.prev-remove');

  salarieSelect.addEventListener('change', async () => {
    const salarieId = salarieSelect.value;
    const periode   = periodeSelect.value;
    const existingId = row.dataset.id;

    try {
      if (existingId) {
        if (!salarieId) {
          await API.req('DELETE', `/previsionnel/${existingId}`);
          row.dataset.id = '';
        } else {
          await API.req('PUT', `/previsionnel/${existingId}`, { salarie_id: Number(salarieId), periode });
        }
      } else if (salarieId) {
        const created = await API.post(`/chantiers/${previsionnelChantierId}/previsionnel`, {
          date: dateIso, salarie_id: Number(salarieId), periode,
        });
        row.dataset.id = created.id;
      }
    } catch (err) {
      UI.toast(err.message || 'Erreur', 'error');
      salarieSelect.value = existingId ? salarieSelect.dataset.lastValue || '' : '';
    }
    salarieSelect.dataset.lastValue = salarieSelect.value;
    recomputeMainOeuvreCost();
  });
  salarieSelect.dataset.lastValue = salarieSelect.value;

  periodeSelect.addEventListener('change', async () => {
    const existingId = row.dataset.id;
    if (existingId) {
      try {
        await API.req('PUT', `/previsionnel/${existingId}`, { salarie_id: Number(salarieSelect.value), periode: periodeSelect.value });
      } catch (err) {
        UI.toast(err.message || 'Erreur', 'error');
      }
    }
    recomputeMainOeuvreCost();
  });

  removeBtn.addEventListener('click', async () => {
    const wrap = row.parentElement;
    const existingId = row.dataset.id;
    try {
      if (existingId) await API.req('DELETE', `/previsionnel/${existingId}`);
    } catch (err) {
      UI.toast(err.message || 'Erreur', 'error');
      return;
    }
    if (wrap.children.length > 1) {
      row.remove();
    } else {
      row.dataset.id = '';
      salarieSelect.value = '';
      periodeSelect.value = 'journee';
      salarieSelect.dataset.lastValue = '';
    }
    recomputeMainOeuvreCost();
  });
}

function formatCoutTotal(n) {
  return n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
}

let projetCourant = null;
let mainOeuvreTotal = 0;
let achatsTotal = 0;
let locationsTotal = 0;
let sousTraitantsTotal = 0;
let reelMoTotal = 0;
let margePrevValue = null;

function computeMarge(charges) {
  if (!projetCourant || projetCourant.prix_vente == null) return null;
  const marge    = projetCourant.prix_vente - charges;
  const margePct = charges > 0 ? (marge / charges) * 100 : 0;
  return { marge, margePct };
}

function renderChargesMargeSummary(elId, charges) {
  const el = document.getElementById(elId);
  if (!el || !projetCourant) return;

  const chargesHtml = `<div>Charges HT : <span class="font-semibold text-gray-700">${formatCoutTotal(charges)}</span></div>`;

  const result = computeMarge(charges);
  if (!result) {
    el.innerHTML = chargesHtml;
    return;
  }

  const { marge, margePct } = result;
  const margeColor = marge >= 0 ? 'var(--c-accent-dark)' : 'var(--c-error)';

  el.innerHTML = `
    ${chargesHtml}
    <div>Marge HT : <span class="font-semibold" style="color:${margeColor}">${formatCoutTotal(marge)} (${margePct.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}%)</span></div>`;
}

const HEADER_MARGE_BLACK = '#111827';

function renderHeaderMargeStat(elId, charges, color) {
  const el = document.getElementById(elId);
  if (!el) return;
  const amountEl = el.querySelector('.header-marge-amount');
  const pctEl    = el.querySelector('.header-marge-pct');

  const result = computeMarge(charges);
  if (!result) {
    amountEl.textContent = '—';
    amountEl.style.color = HEADER_MARGE_BLACK;
    pctEl.textContent = '';
    pctEl.style.color = HEADER_MARGE_BLACK;
    return;
  }

  const { marge, margePct } = result;
  amountEl.textContent = formatCoutTotal(marge);
  amountEl.style.color = color;
  pctEl.textContent = `${margePct.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}%`;
  pctEl.style.color = color;

  return marge;
}

function updatePrevSummary() {
  const charges = mainOeuvreTotal + achatsTotal + locationsTotal + sousTraitantsTotal;
  renderChargesMargeSummary('prev-summary', charges);
  margePrevValue = renderHeaderMargeStat('header-marge-prev', charges, HEADER_MARGE_BLACK) ?? null;
  colorReelPennylaneTotals();
  updateReelHeaderStat();
}

function reelCharges() {
  return reelMoTotal + Object.values(reelPennylaneTotals).reduce((s, t) => s + t, 0);
}

function updateReelSummary() {
  renderChargesMargeSummary('reel-summary', reelCharges());
  updateReelHeaderStat();
}

function updateReelHeaderStat() {
  const charges = reelCharges();
  const result = computeMarge(charges);
  const color = (margePrevValue == null || !result || result.marge >= margePrevValue)
    ? 'var(--c-accent-dark)'
    : 'var(--c-error)';
  renderHeaderMargeStat('header-marge-reel', charges, color);
}

function recomputeMainOeuvreCost() {
  const costEl     = document.getElementById('prev-total-cost');
  const staffingEl = document.getElementById('prev-staffing');
  if (!costEl) return;

  let total = 0;
  let staffedDays = 0;
  const dayEls = document.querySelectorAll('#projet-previsionnel .prev-day');

  dayEls.forEach(dayEl => {
    let dayHours = 0;
    dayEl.querySelectorAll('.prev-row').forEach(row => {
      const salarieId = row.querySelector('.prev-salarie').value;
      if (!salarieId) return;
      const salarie = previsionnelSalaries.find(s => String(s.id) === salarieId);
      if (!salarie) return;
      const periode = row.querySelector('.prev-periode').value;
      const heures  = periode === 'journee' ? 8 : 4;
      total += Number(salarie.cout_horaire) * heures;
      dayHours += heures;
    });
    if (dayHours >= 8) staffedDays++;
  });

  costEl.textContent = formatCoutTotal(total);
  if (staffingEl) {
    const pct = dayEls.length ? Math.round((staffedDays / dayEls.length) * 100) : 0;
    staffingEl.textContent = `${pct}% jours staffés (${staffedDays}/${dayEls.length})`;
  }

  mainOeuvreTotal = total;
  updatePrevSummary();
  recomputeReelMoCost();
}

function renderPrevisionnel(c, assignments) {
  const days = joursOuvres(c.creneaux);
  const container = document.getElementById('projet-previsionnel');

  if (!days.length) {
    container.innerHTML = `<div class="text-sm text-gray-400 text-center py-8">Aucun jour ouvré sur les créneaux de ce chantier.</div>`;
    return;
  }

  const byDate = {};
  assignments.forEach(a => { (byDate[a.date] ||= []).push(a); });

  container.innerHTML = `
    <button type="button" id="prev-toggle" class="w-full flex items-center justify-between py-1 -mx-1 px-1 rounded-lg hover:bg-gray-50">
      <span class="flex items-center gap-2">
        <svg id="prev-chevron" class="w-4 h-4 text-gray-400" style="transition:transform .15s" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/>
        </svg>
        <span class="text-sm font-semibold text-gray-900">Main d'œuvre</span>
      </span>
      <span class="flex items-center gap-3">
        <span id="prev-staffing" class="text-xs text-gray-500">0% jours staffés</span>
        <span id="prev-total-cost" class="text-sm font-semibold" style="color:var(--c-accent-dark)">0,00 €</span>
      </span>
    </button>
    <div id="prev-days-wrap" class="hidden mt-2">
      <div class="prev-days">
        ${days.map(dateIso => {
          const dayAssignments = byDate[dateIso] || [];
          const label = `${PREV_DAY_NAMES[prevDate(dateIso).getDay()]} ${projetFormatDateFr(dateIso)}`;
          const rows = (dayAssignments.length ? dayAssignments : [null])
            .map((a, idx) => prevRowHtml(previsionnelSalaries, dateIso, a, idx === 0 ? label : ''))
            .join('');
          return `
            <div class="prev-day" data-date="${dateIso}" style="border-bottom:1px solid var(--c-card-border)">
              <div class="prev-rows">${rows}</div>
              ${prevAddRowHtml()}
            </div>`;
        }).join('')}
      </div>
    </div>`;

  const toggleBtn = document.getElementById('prev-toggle');
  const daysWrap  = document.getElementById('prev-days-wrap');
  const chevron   = document.getElementById('prev-chevron');
  toggleBtn.addEventListener('click', () => {
    const open = daysWrap.classList.toggle('hidden') === false;
    chevron.style.transform = open ? 'rotate(90deg)' : '';
  });

  container.querySelectorAll('.prev-day').forEach(dayEl => {
    const dateIso = dayEl.dataset.date;
    const rowsWrap = dayEl.querySelector('.prev-rows');

    rowsWrap.querySelectorAll('.prev-row').forEach(row => wirePrevRow(row, dateIso));

    dayEl.querySelector('.prev-add').addEventListener('click', () => {
      rowsWrap.insertAdjacentHTML('beforeend', prevRowHtml(previsionnelSalaries, dateIso, null, ''));
      wirePrevRow(rowsWrap.lastElementChild, dateIso);
    });
  });

  recomputeMainOeuvreCost();
}

let salariesPromise = null;
function loadSalariesOnce() {
  if (!salariesPromise) salariesPromise = API.get('/salaries');
  return salariesPromise;
}

async function loadPrevisionnel(c) {
  previsionnelChantierId = c.id;
  const [salaries, assignments] = await Promise.all([
    loadSalariesOnce(),
    API.get(`/chantiers/${c.id}/previsionnel`),
  ]);
  previsionnelSalaries = salaries;
  renderPrevisionnel(c, assignments);
}

// ── Main d'œuvre réelle : mêmes lignes que le prévisionnel, table séparée ──
let reelMoChantierId = null;

function reelMoRowHtml(salaries, dateIso, assignment, dayLabel) {
  return `
    <div class="reel-mo-row prev-line" data-id="${assignment?.id || ''}">
      <div class="text-xs font-semibold text-gray-700">${dayLabel ? esc(dayLabel) : ''}</div>
      <select class="reel-mo-salarie w-full text-sm border border-gray-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-accent">
        ${salarieOptionsHtml(salaries, dateIso, assignment?.salarie_id)}
      </select>
      <select class="reel-mo-periode w-full text-sm border border-gray-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-accent">
        ${periodeOptionsHtml(assignment?.periode || 'journee')}
      </select>
      <button type="button" class="reel-mo-remove text-gray-400 hover:text-danger text-lg leading-none" title="Retirer">&times;</button>
    </div>`;
}

function reelMoAddRowHtml() {
  return `
    <div class="prev-line">
      <div></div>
      <button type="button" class="reel-mo-add text-xs font-semibold text-left hover:underline" style="color:var(--c-accent-dark)">+ Ajouter un salarié</button>
      <div></div><div></div>
    </div>`;
}

function recomputeReelMoCost() {
  const costEl = document.getElementById('reel-mo-total-cost');
  if (!costEl) return;

  let total = 0;
  document.querySelectorAll('#reel-mainoeuvre .reel-mo-day').forEach(dayEl => {
    dayEl.querySelectorAll('.reel-mo-row').forEach(row => {
      const salarieId = row.querySelector('.reel-mo-salarie').value;
      if (!salarieId) return;
      const salarie = previsionnelSalaries.find(s => String(s.id) === salarieId);
      if (!salarie) return;
      const periode = row.querySelector('.reel-mo-periode').value;
      total += Number(salarie.cout_horaire) * (periode === 'journee' ? 8 : 4);
    });
  });
  costEl.textContent = formatCoutTotal(total);
  costEl.style.color = total > mainOeuvreTotal ? 'var(--c-error)' : 'var(--c-accent-dark)';

  reelMoTotal = total;
  updateReelSummary();
}

function wireReelMoRow(row, dateIso) {
  const salarieSelect = row.querySelector('.reel-mo-salarie');
  const periodeSelect = row.querySelector('.reel-mo-periode');
  const removeBtn     = row.querySelector('.reel-mo-remove');

  salarieSelect.addEventListener('change', async () => {
    const salarieId = salarieSelect.value;
    const periode   = periodeSelect.value;
    const existingId = row.dataset.id;

    try {
      if (existingId) {
        if (!salarieId) {
          await API.req('DELETE', `/reel-mainoeuvre/${existingId}`);
          row.dataset.id = '';
        } else {
          await API.req('PUT', `/reel-mainoeuvre/${existingId}`, { salarie_id: Number(salarieId), periode });
        }
      } else if (salarieId) {
        const created = await API.post(`/chantiers/${reelMoChantierId}/reel-mainoeuvre`, {
          date: dateIso, salarie_id: Number(salarieId), periode,
        });
        row.dataset.id = created.id;
      }
    } catch (err) {
      UI.toast(err.message || 'Erreur', 'error');
      salarieSelect.value = existingId ? salarieSelect.dataset.lastValue || '' : '';
    }
    salarieSelect.dataset.lastValue = salarieSelect.value;
    recomputeReelMoCost();
  });
  salarieSelect.dataset.lastValue = salarieSelect.value;

  periodeSelect.addEventListener('change', async () => {
    const existingId = row.dataset.id;
    if (existingId) {
      try {
        await API.req('PUT', `/reel-mainoeuvre/${existingId}`, { salarie_id: Number(salarieSelect.value), periode: periodeSelect.value });
      } catch (err) {
        UI.toast(err.message || 'Erreur', 'error');
      }
    }
    recomputeReelMoCost();
  });

  removeBtn.addEventListener('click', async () => {
    const wrap = row.parentElement;
    const existingId = row.dataset.id;
    try {
      if (existingId) await API.req('DELETE', `/reel-mainoeuvre/${existingId}`);
    } catch (err) {
      UI.toast(err.message || 'Erreur', 'error');
      return;
    }
    if (wrap.children.length > 1) {
      row.remove();
    } else {
      row.dataset.id = '';
      salarieSelect.value = '';
      periodeSelect.value = 'journee';
      salarieSelect.dataset.lastValue = '';
    }
    recomputeReelMoCost();
  });
}

function reelMoDayBlockHtml(dateIso, dayAssignments) {
  const label = `${PREV_DAY_NAMES[prevDate(dateIso).getDay()]} ${projetFormatDateFr(dateIso)}`;
  const rows = (dayAssignments.length ? dayAssignments : [null])
    .map((a, idx) => reelMoRowHtml(previsionnelSalaries, dateIso, a, idx === 0 ? label : ''))
    .join('');
  return `
    <div class="reel-mo-day" data-date="${dateIso}" style="border-bottom:1px solid var(--c-card-border)">
      <div class="reel-mo-rows">${rows}</div>
      ${reelMoAddRowHtml()}
    </div>`;
}

function wireReelMoDayBlock(dayEl) {
  const dateIso  = dayEl.dataset.date;
  const rowsWrap = dayEl.querySelector('.reel-mo-rows');

  rowsWrap.querySelectorAll('.reel-mo-row').forEach(row => wireReelMoRow(row, dateIso));

  dayEl.querySelector('.reel-mo-add').addEventListener('click', () => {
    rowsWrap.insertAdjacentHTML('beforeend', reelMoRowHtml(previsionnelSalaries, dateIso, null, ''));
    wireReelMoRow(rowsWrap.lastElementChild, dateIso);
  });
}

function insertReelMoDay(dateIso) {
  const daysWrap = document.getElementById('reel-mo-days');
  if (!daysWrap) return;
  if (daysWrap.querySelector(`.reel-mo-day[data-date="${dateIso}"]`)) {
    UI.toast('Ce jour est déjà présent', 'error');
    return;
  }

  daysWrap.querySelector('.reel-mo-empty')?.remove();

  const html = reelMoDayBlockHtml(dateIso, []);
  const next = [...daysWrap.querySelectorAll('.reel-mo-day')].find(el => el.dataset.date > dateIso);
  if (next) next.insertAdjacentHTML('beforebegin', html);
  else daysWrap.insertAdjacentHTML('beforeend', html);

  wireReelMoDayBlock(daysWrap.querySelector(`.reel-mo-day[data-date="${dateIso}"]`));

  const wrap    = document.getElementById('reel-mo-days-wrap');
  const chevron = document.getElementById('reel-mo-chevron');
  wrap.classList.remove('hidden');
  chevron.style.transform = 'rotate(90deg)';

  recomputeReelMoCost();
}

function renderReelMainOeuvre(c, assignments) {
  const container = document.getElementById('reel-mainoeuvre');
  if (!container) return;

  const planDays = joursOuvres(c.creneaux);
  const days = [...new Set([...planDays, ...assignments.map(a => a.date)])].sort();

  const byDate = {};
  assignments.forEach(a => { (byDate[a.date] ||= []).push(a); });

  container.innerHTML = `
    <div id="reel-mo-toggle" class="w-full flex items-center justify-between py-1 -mx-1 px-1 rounded-lg hover:bg-gray-50 cursor-pointer">
      <span class="flex items-center gap-2">
        <svg id="reel-mo-chevron" class="w-4 h-4 text-gray-400" style="transition:transform .15s" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/>
        </svg>
        <span class="text-sm font-semibold text-gray-900">Main d'œuvre</span>
      </span>
      <span class="flex items-center gap-3">
        <span class="flex items-center gap-1.5">
          <button type="button" id="reel-mo-adddaybtn" class="text-xs font-semibold hover:underline" style="color:var(--c-accent-dark)">+ Ajouter un jour</button>
          <input type="date" id="reel-mo-add-day" class="hidden text-xs border border-gray-300 rounded-lg px-2 py-1">
        </span>
        <button type="button" id="reel-mo-init" class="text-xs font-semibold hover:underline" style="color:var(--c-accent-dark)">Initialiser depuis le prévisionnel</button>
        <span id="reel-mo-total-cost" class="text-sm font-semibold" style="color:var(--c-accent-dark)">0,00 €</span>
      </span>
    </div>
    <div id="reel-mo-days-wrap" class="hidden mt-2">
      <div class="prev-days" id="reel-mo-days">
        ${days.length
          ? days.map(dateIso => reelMoDayBlockHtml(dateIso, byDate[dateIso] || [])).join('')
          : '<div class="reel-mo-empty text-sm text-gray-400 text-center py-4">Aucun jour pour le moment.</div>'}
      </div>
    </div>`;

  const toggleBtn = document.getElementById('reel-mo-toggle');
  const daysWrap  = document.getElementById('reel-mo-days-wrap');
  const chevron   = document.getElementById('reel-mo-chevron');
  toggleBtn.addEventListener('click', () => {
    const open = daysWrap.classList.toggle('hidden') === false;
    chevron.style.transform = open ? 'rotate(90deg)' : '';
  });

  container.querySelectorAll('.reel-mo-day').forEach(wireReelMoDayBlock);

  const addDayBtn   = document.getElementById('reel-mo-adddaybtn');
  const addDayInput = document.getElementById('reel-mo-add-day');
  addDayBtn.addEventListener('click', e => {
    e.stopPropagation();
    addDayInput.classList.remove('hidden');
    if (addDayInput.showPicker) addDayInput.showPicker();
    else addDayInput.focus();
  });
  addDayInput.addEventListener('click', e => e.stopPropagation());
  addDayInput.addEventListener('change', () => {
    const dateIso = addDayInput.value;
    addDayInput.value = '';
    addDayInput.classList.add('hidden');
    if (dateIso) insertReelMoDay(dateIso);
  });

  document.getElementById('reel-mo-init').addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!confirm("Initialiser la main d'œuvre réelle depuis le prévisionnel ? Cela remplace toutes les lignes réelles existantes.")) {
      return;
    }
    try {
      const created = await API.post(`/chantiers/${reelMoChantierId}/reel-mainoeuvre/init`, {});
      renderReelMainOeuvre(c, created);
      UI.toast("Main d'œuvre réelle initialisée", 'success');
    } catch (err) {
      UI.toast(err.message || 'Erreur', 'error');
    }
  });

  recomputeReelMoCost();
}

async function loadReelMainOeuvre(c) {
  reelMoChantierId = c.id;
  const [salaries, assignments] = await Promise.all([
    loadSalariesOnce(),
    API.get(`/chantiers/${c.id}/reel-mainoeuvre`),
  ]);
  previsionnelSalaries = salaries;
  renderReelMainOeuvre(c, assignments);
}

// ── Sections "libellé + prix HT" (Achats, Location...) ─────────────────────
function makeLibellePrixSection({ key, endpoint, containerId, label, addLabel, onTotalChange }) {
  let chantierId = null;
  const cls = `${key}-row`;

  function rowHtml(item) {
    return `
      <div class="${cls} ${key}-line" data-id="${item?.id || ''}">
        <input type="text" placeholder="Libellé" value="${item ? esc(item.libelle) : ''}"
          class="${key}-libelle w-full text-sm border border-gray-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-accent">
        <input type="number" min="0" step="0.01" placeholder="Prix HT" value="${item ? item.prix_ht : ''}"
          class="${key}-prix w-full text-sm border border-gray-300 rounded-lg px-2 py-1.5 text-right focus:outline-none focus:ring-2 focus:ring-accent">
        <button type="button" class="${key}-remove text-gray-400 hover:text-danger text-lg leading-none" title="Retirer">&times;</button>
      </div>`;
  }

  function recomputeTotal() {
    const costEl = document.getElementById(`${key}-total-cost`);
    if (!costEl) return;
    let total = 0;
    document.querySelectorAll(`#${containerId} .${cls}`).forEach(row => {
      const prix = Number(row.querySelector(`.${key}-prix`).value);
      if (!isNaN(prix)) total += prix;
    });
    costEl.textContent = formatCoutTotal(total);
    onTotalChange(total);
    updatePrevSummary();
  }

  function wireRow(row) {
    const libelleInput = row.querySelector(`.${key}-libelle`);
    const prixInput     = row.querySelector(`.${key}-prix`);
    const removeBtn     = row.querySelector(`.${key}-remove`);

    const save = async () => {
      const libelle = libelleInput.value.trim();
      const prix    = prixInput.value.trim();
      const existingId = row.dataset.id;

      if (!libelle || prix === '') {
        recomputeTotal();
        return;
      }

      try {
        if (existingId) {
          await API.req('PUT', `/${endpoint}/${existingId}`, { libelle, prix_ht: Number(prix) });
        } else {
          const created = await API.post(`/chantiers/${chantierId}/${endpoint}`, { libelle, prix_ht: Number(prix) });
          row.dataset.id = created.id;
        }
      } catch (err) {
        UI.toast(err.message || 'Erreur', 'error');
      }
      recomputeTotal();
    };

    libelleInput.addEventListener('blur', save);
    prixInput.addEventListener('blur', save);
    prixInput.addEventListener('input', recomputeTotal);

    removeBtn.addEventListener('click', async () => {
      const wrap = row.parentElement;
      const existingId = row.dataset.id;
      try {
        if (existingId) await API.req('DELETE', `/${endpoint}/${existingId}`);
      } catch (err) {
        UI.toast(err.message || 'Erreur', 'error');
        return;
      }
      if (wrap.children.length > 1) {
        row.remove();
      } else {
        row.dataset.id = '';
        libelleInput.value = '';
        prixInput.value = '';
      }
      recomputeTotal();
    });
  }

  function render(items) {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = `
      <button type="button" id="${key}-toggle" class="w-full flex items-center justify-between py-1 -mx-1 px-1 rounded-lg hover:bg-gray-50">
        <span class="flex items-center gap-2">
          <svg id="${key}-chevron" class="w-4 h-4 text-gray-400" style="transition:transform .15s" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/>
          </svg>
          <span class="text-sm font-semibold text-gray-900">${label}</span>
        </span>
        <span id="${key}-total-cost" class="text-sm font-semibold" style="color:var(--c-accent-dark)">0,00 €</span>
      </button>
      <div id="${key}-wrap" class="hidden mt-2">
        <div id="${key}-rows" class="prev-days">
          ${(items.length ? items : [null]).map(rowHtml).join('')}
        </div>
        <button type="button" id="${key}-add" class="text-xs font-semibold text-left hover:underline mt-2" style="color:var(--c-accent-dark)">+ ${addLabel}</button>
      </div>`;

    const toggleBtn = document.getElementById(`${key}-toggle`);
    const wrap      = document.getElementById(`${key}-wrap`);
    const chevron   = document.getElementById(`${key}-chevron`);
    toggleBtn.addEventListener('click', () => {
      const open = wrap.classList.toggle('hidden') === false;
      chevron.style.transform = open ? 'rotate(90deg)' : '';
    });

    const rowsWrap = document.getElementById(`${key}-rows`);
    rowsWrap.querySelectorAll(`.${cls}`).forEach(wireRow);

    document.getElementById(`${key}-add`).addEventListener('click', () => {
      rowsWrap.insertAdjacentHTML('beforeend', rowHtml(null));
      wireRow(rowsWrap.lastElementChild);
    });

    recomputeTotal();
  }

  return {
    async load(c) {
      chantierId = c.id;
      const items = await API.get(`/chantiers/${c.id}/${endpoint}`);
      render(items);
    },
  };
}

const achatsSection = makeLibellePrixSection({
  key: 'achats', endpoint: 'achats', containerId: 'projet-achats',
  label: 'Achats', addLabel: 'Ajouter un achat',
  onTotalChange: total => { achatsTotal = total; },
});

const locationsSection = makeLibellePrixSection({
  key: 'locations', endpoint: 'locations', containerId: 'projet-locations',
  label: 'Location', addLabel: 'Ajouter une location',
  onTotalChange: total => { locationsTotal = total; },
});

const sousTraitantsSection = makeLibellePrixSection({
  key: 'sous-traitants', endpoint: 'sous-traitants', containerId: 'projet-sous-traitants',
  label: 'Sous-traitants', addLabel: 'Ajouter un sous-traitant',
  onTotalChange: total => { sousTraitantsTotal = total; },
});

// ── Réel : factures fournisseurs Pennylane rattachées au chantier ─────────────
// Rattachement (chantier + rubrique) fait sur /achats.php ; ici lecture seule.
const REEL_PENNYLANE_RUBRIQUES = [
  { rubrique: 'achats',         containerId: 'reel-achats',         label: 'Achats',         prevTotal: () => achatsTotal },
  { rubrique: 'locations',      containerId: 'reel-locations',      label: 'Location',       prevTotal: () => locationsTotal },
  { rubrique: 'sous_traitants', containerId: 'reel-sous-traitants', label: 'Sous-traitants', prevTotal: () => sousTraitantsTotal },
];

let reelPennylaneTotals = { achats: 0, locations: 0, sous_traitants: 0 };

function reelPennylaneFournisseur(label) {
  const m = /^Facture\s+(.+?)\s+-\s+/iu.exec(label || '');
  return m ? m[1] : (label || '—');
}

function reelPennylaneRowHtml(a) {
  const filename = a.filename || `${a.invoice_number || 'facture'}.pdf`;
  return `
    <div class="reel-pl-line">
      <div class="min-w-0">
        <div class="text-sm text-gray-900 truncate">${esc(reelPennylaneFournisseur(a.label))}</div>
        <div class="text-xs text-gray-400 truncate">${esc(a.invoice_number || '—')} · ${projetFormatDateFr(a.date_facture)}</div>
      </div>
      <div class="text-sm text-right font-medium whitespace-nowrap">${formatCoutTotal(a.montant_ht || 0)}</div>
      ${a.has_facture ? `
        <button type="button" class="reel-pl-facture-btn text-gray-400 hover:text-red-600" data-id="${a.id}" data-filename="${esc(filename)}" title="Voir la facture PDF">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
        </button>` : '<div></div>'}
    </div>`;
}

// Total réel en rouge s'il dépasse le prévisionnel de la même rubrique (comme la main d'œuvre)
function colorReelPennylaneTotals() {
  REEL_PENNYLANE_RUBRIQUES.forEach(({ rubrique, containerId, prevTotal }) => {
    const el = document.querySelector(`#${containerId} .reel-pl-total`);
    if (!el) return;
    el.style.color = reelPennylaneTotals[rubrique] > prevTotal() ? 'var(--c-error)' : 'var(--c-accent-dark)';
  });
}

function renderReelPennylane(items) {
  REEL_PENNYLANE_RUBRIQUES.forEach(({ rubrique, containerId, label }) => {
    const container = document.getElementById(containerId);
    if (!container) return;

    const rubriqueItems = items.filter(a => a.rubrique === rubrique);
    reelPennylaneTotals[rubrique] = rubriqueItems.reduce((s, a) => s + (a.montant_ht || 0), 0);

    container.innerHTML = `
      <button type="button" class="reel-toggle w-full flex items-center justify-between py-1 -mx-1 px-1 rounded-lg hover:bg-gray-50">
        <span class="flex items-center gap-2">
          <svg class="reel-chevron w-4 h-4 text-gray-400" style="transition:transform .15s" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/>
          </svg>
          <span class="text-sm font-semibold text-gray-900">${label}</span>
          <span class="text-xs italic text-gray-400">(récupéré de Pennylane)</span>
        </span>
        <span class="reel-pl-total text-sm font-semibold" style="color:var(--c-accent-dark)">${formatCoutTotal(reelPennylaneTotals[rubrique])}</span>
      </button>
      <div class="reel-wrap hidden mt-2">
        ${rubriqueItems.length
          ? `<div class="prev-days">${rubriqueItems.map(reelPennylaneRowHtml).join('')}</div>`
          : '<div class="text-sm text-gray-400 text-center py-4">Aucune facture rattachée.</div>'}
        <a href="/achats.php" class="inline-block text-xs font-semibold hover:underline mt-2" style="color:var(--c-accent-dark)">Rattacher des factures (Compta → Achats) →</a>
      </div>`;

    const toggleBtn = container.querySelector('.reel-toggle');
    const wrap      = container.querySelector('.reel-wrap');
    const chevron   = container.querySelector('.reel-chevron');
    toggleBtn.addEventListener('click', () => {
      const open = wrap.classList.toggle('hidden') === false;
      chevron.style.transform = open ? 'rotate(90deg)' : '';
    });

    container.querySelectorAll('.reel-pl-facture-btn').forEach(btn => {
      btn.addEventListener('click', () => openPdfModal(`/api/pennylane-achats/${btn.dataset.id}/facture`, btn.dataset.filename));
    });
  });

  colorReelPennylaneTotals();
  updateReelSummary();
}

async function loadReelPennylane(c) {
  const items = await API.get(`/chantiers/${c.id}/pennylane-achats`);
  renderReelPennylane(items);
}

async function loadProjet() {
  const id = Number(new URLSearchParams(window.location.search).get('id'));
  if (!id) {
    window.location.href = '/projets.php';
    return;
  }
  const chantiers = await API.get('/chantiers');
  const c = chantiers.find(x => x.id === id);
  if (!c) {
    UI.toast('Projet introuvable', 'error');
    window.location.href = '/projets.php';
    return;
  }
  projetCourant = c;
  renderProjetHeader(c);
  if (typeof CAN_EDIT_PREVISIONNEL !== 'undefined' && CAN_EDIT_PREVISIONNEL) {
    loadPrevisionnel(c);
    achatsSection.load(c);
    locationsSection.load(c);
    sousTraitantsSection.load(c);
    loadReelMainOeuvre(c);
    loadReelPennylane(c);
  }
}

loadProjet();
