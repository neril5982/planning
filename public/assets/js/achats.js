const AC_ENTREPRISE_MINI = {
  Moncomble: '/assets/img/mini-Moncomble.png',
  RVM:       '/assets/img/mini-RVM.png',
};

const AC_RUBRIQUE_LABELS = {
  achats:         'Achats',
  locations:      'Location',
  sous_traitants: 'Sous-traitants',
};

function fmtEur(n) {
  if (n == null) return '—';
  return Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
}

function fmtDateFr(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

// Libellé Pennylane au format "Facture FOURNISSEUR - …" (même extraction que piastrella)
function extractFournisseur(label) {
  const m = /^Facture\s+(.+?)\s+-\s+/iu.exec(label || '');
  return m ? m[1] : (label || '—');
}

let acChantiers = [];
let acItems     = [];
let acPage      = 1;

function acChantierOptions(a) {
  const same  = acChantiers.filter(c => c.entreprise === a.entreprise);
  const other = acChantiers.filter(c => c.entreprise !== a.entreprise);
  const opt   = c => `<option value="${c.id}" ${c.id === a.chantier_id ? 'selected' : ''}>${esc(c.nom)}${c.ville ? ' — ' + esc(c.ville) : ''}</option>`;
  return `<option value="">— Non rattachée —</option>`
    + (same.length  ? `<optgroup label="${esc(a.entreprise)}">${same.map(opt).join('')}</optgroup>` : '')
    + (other.length ? `<optgroup label="Autre entreprise">${other.map(opt).join('')}</optgroup>` : '');
}

function acRubriqueOptions(a) {
  return `<option value="">— Rubrique —</option>` + Object.entries(AC_RUBRIQUE_LABELS).map(([val, label]) => `
    <option value="${val}" ${val === a.rubrique ? 'selected' : ''}>${label}</option>
  `).join('');
}

function acRowHtml(a) {
  const filename = a.filename || `${a.invoice_number || 'facture'}.pdf`;
  return `
    <tr data-id="${a.id}" style="border-bottom:1px solid var(--c-card-border)">
      <td class="px-4 py-3">
        <div class="flex items-center gap-2.5">
          <div class="shrink-0 flex items-center justify-center" style="width:28px">
            <img src="${AC_ENTREPRISE_MINI[a.entreprise] || ''}" alt="${esc(a.entreprise)}" style="max-height:22px;max-width:28px;object-fit:contain">
          </div>
          <div class="min-w-0">
            <div class="font-medium text-gray-900 flex items-center gap-1.5">
              <span class="truncate">${esc(extractFournisseur(a.label))}</span>
              ${a.has_facture ? `<button type="button" class="ac-facture-btn text-gray-400 hover:text-red-600 transition-colors" data-id="${a.id}" data-filename="${esc(filename)}" title="Voir la facture PDF">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                </button>` : ''}
            </div>
            <div class="text-xs text-gray-400">${esc(a.invoice_number || '—')}<span class="sm:hidden"> · ${fmtDateFr(a.date_facture)}</span></div>
          </div>
        </div>
      </td>
      <td class="px-4 py-3 text-gray-600 text-xs hidden sm:table-cell">${fmtDateFr(a.date_facture)}</td>
      <td class="px-4 py-3 text-right whitespace-nowrap">
        <div class="font-medium">${fmtEur(a.montant_ht)} <span class="text-xs text-gray-400">HT</span></div>
        <div class="text-xs text-gray-400 mt-0.5">TTC ${fmtEur(a.montant_ttc)}</div>
      </td>
      <td class="px-4 py-3">
        <select class="ac-chantier w-full min-w-[180px] text-sm border border-gray-300 rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-accent">
          ${acChantierOptions(a)}
        </select>
      </td>
      <td class="px-4 py-3">
        <select class="ac-rubrique w-full min-w-[140px] text-sm border border-gray-300 rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-accent">
          ${acRubriqueOptions(a)}
        </select>
      </td>
    </tr>`;
}

function wireAcRow(tr) {
  const a              = acItems.find(x => String(x.id) === tr.dataset.id);
  const chantierSelect = tr.querySelector('.ac-chantier');
  const rubriqueSelect = tr.querySelector('.ac-rubrique');

  const save = async () => {
    const chantierId = chantierSelect.value;
    const rubrique   = rubriqueSelect.value;

    // Chantier choisi sans rubrique : on attend la rubrique avant d'enregistrer
    rubriqueSelect.style.borderColor = '';
    if (chantierId && !rubrique) {
      rubriqueSelect.style.borderColor = 'var(--c-error)';
      rubriqueSelect.focus();
      return;
    }

    try {
      const updated = await API.req('PUT', `/pennylane-achats/${a.id}`, {
        chantier_id: chantierId ? Number(chantierId) : null,
        rubrique:    rubrique || null,
      });
      Object.assign(a, updated);
      UI.toast(updated.chantier_id ? `Rattachée à ${updated.chantier_nom}` : 'Facture mise à jour', 'success');
    } catch (err) {
      UI.toast(err.message || 'Erreur', 'error');
      chantierSelect.value = a.chantier_id ?? '';
      rubriqueSelect.value = a.rubrique ?? '';
    }
  };

  chantierSelect.addEventListener('change', save);
  rubriqueSelect.addEventListener('change', save);
}

function renderAcPagination(data) {
  const el = document.getElementById('ac-pagination');
  el.innerHTML = `
    <button type="button" id="ac-prev" class="px-2.5 py-1 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-40" ${data.page <= 1 ? 'disabled' : ''}>← Précédent</button>
    <span>Page ${data.page} / ${data.pages}</span>
    <button type="button" id="ac-next" class="px-2.5 py-1 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-40" ${data.page >= data.pages ? 'disabled' : ''}>Suivant →</button>`;
  document.getElementById('ac-prev').addEventListener('click', () => loadAchats(acPage - 1));
  document.getElementById('ac-next').addEventListener('click', () => loadAchats(acPage + 1));
}

async function loadAchats(page = 1) {
  acPage = page;
  const params = new URLSearchParams({ page });
  const q          = document.getElementById('ac-search').value.trim();
  const entreprise = document.getElementById('ac-entreprise').value;
  const statut     = document.getElementById('ac-statut').value;
  if (q)          params.set('q', q);
  if (entreprise) params.set('entreprise', entreprise);
  if (statut)     params.set('statut', statut);

  const tbody = document.getElementById('ac-tbody');
  let data;
  try {
    data = await API.get(`/pennylane-achats?${params}`);
  } catch (err) {
    UI.toast(err.message || 'Erreur', 'error');
    return;
  }
  acItems = data.items;

  document.getElementById('ac-total').textContent = `${data.total} facture${data.total > 1 ? 's' : ''}`;
  tbody.innerHTML = acItems.map(acRowHtml).join('')
    || `<tr><td colspan="5" class="px-4 py-8 text-center text-gray-400">Aucune facture. Lancez la synchronisation Pennylane depuis Paramètres.</td></tr>`;

  tbody.querySelectorAll('tr[data-id]').forEach(wireAcRow);
  tbody.querySelectorAll('.ac-facture-btn').forEach(btn => {
    btn.addEventListener('click', () => openPdfModal(`/api/pennylane-achats/${btn.dataset.id}/facture`, btn.dataset.filename));
  });

  renderAcPagination(data);
}

let acSearchTimer = null;
document.getElementById('ac-search').addEventListener('input', () => {
  clearTimeout(acSearchTimer);
  acSearchTimer = setTimeout(() => loadAchats(1), 300);
});
document.getElementById('ac-entreprise').addEventListener('change', () => loadAchats(1));
document.getElementById('ac-statut').addEventListener('change', () => loadAchats(1));

(async () => {
  acChantiers = await API.get('/chantiers');
  loadAchats(1);
})();
