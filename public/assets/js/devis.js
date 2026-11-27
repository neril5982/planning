const DV_MINI_LOGO = {
  Moncomble: '/assets/img/mini-Moncomble.png',
  RVM:       '/assets/img/mini-RVM.png',
};
const DV_STATUT_LABEL = { brouillon: 'Brouillon', finalise: 'Finalisé' };

const DV_ICON = {
  copy:  '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/></svg>',
  trash: '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 002 2h8a2 2 0 002-2l1-12M9 7V4h6v3"/></svg>',
  download: '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19h14"/></svg>',
  print: '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M7 9V3h10v6M7 18H5a2 2 0 01-2-2v-5a2 2 0 012-2h14a2 2 0 012 2v5a2 2 0 01-2 2h-2M7 14h10v7H7z"/></svg>',
};

let devisCache = [];
let devisStatutFilter = '';

function devisStatusBadge(statut) {
  return `<span class="dv-status dv-status-${statut}">${DV_STATUT_LABEL[statut] || statut}</span>`;
}

function renderDevisStats() {
  const brouillons = devisCache.filter(d => d.statut === 'brouillon');
  const finalises  = devisCache.filter(d => d.statut === 'finalise');
  const year = String(new Date().getFullYear());
  const finalisesAnnee = finalises.filter(d => (d.date_devis || '').startsWith(year));
  const sumHt = list => list.reduce((s, d) => s + d.total_ht, 0);
  const tile = (label, value, sub) => `
    <div class="card dv-stat"><div class="dv-stat-label">${label}</div>
      <div class="dv-stat-value">${value}</div><div class="dv-stat-sub">${sub}</div></div>`;
  document.getElementById('devis-stats').innerHTML =
    tile('Devis', devisCache.length, 'au total') +
    tile('Brouillons', brouillons.length, `${devisFmtEur(sumHt(brouillons))} HT en cours`) +
    tile('Finalisés', finalises.length, `${devisFmtEur(sumHt(finalises))} HT`) +
    tile(`Finalisés ${year}`, devisFmtEur(sumHt(finalisesAnnee)), `HT · ${finalisesAnnee.length} devis`);
}

function renderDevisTable() {
  const search = (document.getElementById('devis-search').value || '').trim().toLowerCase();
  const ent    = document.getElementById('devis-filter-entreprise').value;

  const rows = devisCache.filter(d => {
    if (devisStatutFilter && d.statut !== devisStatutFilter) return false;
    if (ent && d.entreprise !== ent) return false;
    if (!search) return true;
    return [d.numero, d.client_nom, d.objet, d.chantier_adresse].some(v => (v || '').toLowerCase().includes(search));
  });

  document.getElementById('devis-table').innerHTML = `
    <table class="w-full text-sm dv-table">
      <thead><tr class="text-xs text-gray-500 bg-gray-50">
        <th class="text-left font-medium">N°</th>
        <th class="text-left font-medium">Client / objet</th>
        <th class="text-left font-medium">Date</th>
        <th class="text-right font-medium">Montant HT</th>
        <th class="text-right font-medium">Montant TTC</th>
        <th class="text-left font-medium">Statut</th>
        <th></th>
      </tr></thead>
      <tbody>
        ${rows.map(d => `
          <tr data-id="${d.id}">
            <td class="dv-c-num whitespace-nowrap">
              <div class="flex items-center gap-2.5">
                <span class="inline-flex justify-center shrink-0" style="width:22px">
                  <img src="${DV_MINI_LOGO[d.entreprise] || ''}" alt="${esc(d.entreprise)}" title="${esc(d.entreprise)}" style="height:22px;object-fit:contain">
                </span>
                <span class="font-semibold text-gray-900">${esc(d.numero)}</span>
              </div>
            </td>
            <td class="dv-c-client" style="max-width:420px">
              <div class="font-medium text-gray-900 truncate">${esc(d.client_nom) || '<span class="text-gray-400 font-normal">Client non renseigné</span>'}</div>
              <div class="text-xs text-gray-500 truncate">${esc(d.objet) || '—'}</div>
            </td>
            <td class="dv-c-date text-gray-600 whitespace-nowrap">${devisFmtDate(d.date_devis)}</td>
            <td class="dv-c-ht text-right tabular-nums whitespace-nowrap">${devisFmtEur(d.total_ht)}</td>
            <td class="dv-c-ttc text-right tabular-nums font-semibold text-gray-900 whitespace-nowrap">${devisFmtEur(d.total_ttc)}</td>
            <td class="dv-c-statut">${devisStatusBadge(d.statut)}</td>
            <td class="dv-c-actions text-right whitespace-nowrap">
              <div class="dv-row-actions inline-flex gap-1">
                <button type="button" class="dv-icon-btn" data-action="pdf" title="Télécharger le PDF">${DV_ICON.download}</button>
                <button type="button" class="dv-icon-btn" data-action="print" title="Imprimer">${DV_ICON.print}</button>
                <button type="button" class="dv-icon-btn" data-action="duplicate" title="Dupliquer">${DV_ICON.copy}</button>
                ${d.statut === 'brouillon' ? `<button type="button" class="dv-icon-btn danger" data-action="delete" title="Supprimer">${DV_ICON.trash}</button>` : ''}
              </div>
            </td>
          </tr>`).join('') || `<tr style="cursor:default"><td colspan="7" class="text-center text-gray-400" style="padding:48px 16px">
            ${devisCache.length ? 'Aucun devis ne correspond aux filtres' : 'Aucun devis pour l\'instant — cliquez sur « Nouveau devis » pour commencer'}</td></tr>`}
      </tbody>
    </table>`;
}

function openNewDevisModal() {
  openModal(`
    <div class="flex items-center justify-between mb-1">
      <h3 class="text-base font-bold text-gray-900">Nouveau devis</h3>
      <button type="button" onclick="closeModal()" class="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
    </div>
    <p class="text-sm text-gray-500 mb-5">Pour quelle entreprise ?</p>
    <div class="grid grid-cols-2 gap-3">
      ${Object.entries(DEVIS_EMETTEURS).map(([key, e]) => `
        <button type="button" class="dv-entreprise-choice" data-entreprise="${esc(key)}">
          <img src="${esc(e.logo)}" alt="${esc(key)}">
        </button>`).join('')}
    </div>`, { wide: true });

  document.querySelectorAll('[data-entreprise]').forEach(btn => btn.addEventListener('click', async () => {
    btn.disabled = true;
    try {
      const d = await API.post('/devis', { entreprise: btn.dataset.entreprise });
      window.location.href = `/devis_edit.php?id=${d.id}`;
    } catch (e) { UI.toast(e.message, 'error'); btn.disabled = false; }
  }));
}

async function duplicateDevis(id) {
  try {
    const d = await API.post(`/devis/${id}/dupliquer`);
    UI.toast(`Devis dupliqué : ${d.numero}`, 'success');
    window.location.href = `/devis_edit.php?id=${d.id}`;
  } catch (e) { UI.toast(e.message, 'error'); }
}

function confirmDeleteDevis(id) {
  const d = devisCache.find(x => x.id === id);
  if (!d) return;
  openModal(`
    <h3 class="text-base font-bold text-gray-900 mb-2">Supprimer le brouillon ?</h3>
    <p class="text-sm text-gray-600 mb-5">Le devis <strong>${esc(d.numero)}</strong>${d.client_nom ? ` (${esc(d.client_nom)})` : ''} sera définitivement supprimé.</p>
    <div class="flex justify-end gap-2">
      <button type="button" onclick="closeModal()" class="dve-btn">Annuler</button>
      <button type="button" id="confirm-delete-devis" class="dve-btn btn-danger" style="border-color:transparent">Supprimer</button>
    </div>`);
  document.getElementById('confirm-delete-devis').addEventListener('click', async () => {
    try {
      await API.req('DELETE', `/devis/${id}`);
      closeModal();
      UI.toast('Devis supprimé', 'success');
      loadDevis();
    } catch (e) { UI.toast(e.message, 'error'); }
  });
}

async function printDevisById(id) {
  try {
    const d = await API.get(`/devis/${id}`);
    printDevis(d, DEVIS_EMETTEURS[d.entreprise]);
  } catch (e) { UI.toast(e.message, 'error'); }
}

async function downloadDevisPdfById(id) {
  try {
    const d = await API.get(`/devis/${id}`);
    await downloadDevisPdf(d, DEVIS_EMETTEURS[d.entreprise]);
  } catch (e) { UI.toast(e.message, 'error'); }
}

async function loadDevis() {
  devisCache = await API.get('/devis');
  renderDevisStats();
  renderDevisTable();
}

document.getElementById('devis-table').addEventListener('click', e => {
  const tr = e.target.closest('tr[data-id]');
  if (!tr) return;
  const id = Number(tr.dataset.id);
  const action = e.target.closest('[data-action]')?.dataset.action;
  if (action === 'duplicate') return duplicateDevis(id);
  if (action === 'delete')    return confirmDeleteDevis(id);
  if (action === 'print')     return printDevisById(id);
  if (action === 'pdf')       return downloadDevisPdfById(id);
  window.location.href = `/devis_edit.php?id=${id}`;
});

document.getElementById('devis-filter-statut').addEventListener('click', e => {
  const btn = e.target.closest('button[data-statut]');
  if (!btn) return;
  devisStatutFilter = btn.dataset.statut;
  document.querySelectorAll('#devis-filter-statut button').forEach(b => b.classList.toggle('active', b === btn));
  renderDevisTable();
});
document.getElementById('devis-search').addEventListener('input', renderDevisTable);
document.getElementById('devis-filter-entreprise').addEventListener('change', renderDevisTable);
document.getElementById('btn-new-devis').addEventListener('click', openNewDevisModal);

loadDevis();
