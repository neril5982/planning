function formatEuro(n) {
  return Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €/h';
}

function formatDateFrOrDash(iso) {
  if (!iso) return '<span class="text-gray-400">—</span>';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

let salariesCache = [];

async function loadSalaries() {
  const salaries = await API.get('/salaries');
  salariesCache = salaries;
  document.getElementById('salaries-table').innerHTML = `
    <table class="w-full text-sm">
      <thead><tr class="text-xs text-gray-500 bg-gray-50" style="border-bottom:1px solid var(--c-card-border)">
        <th class="px-4 py-3 text-left font-medium">Nom</th>
        <th class="px-4 py-3 text-left font-medium">Prénom</th>
        <th class="px-4 py-3 text-left font-medium">Coût horaire</th>
        <th class="px-4 py-3 text-left font-medium">Date de sortie</th>
        <th class="px-4 py-3 text-right font-medium">Actions</th>
      </tr></thead>
      <tbody>
        ${salaries.map(s => `
          <tr class="hover:bg-gray-50" style="border-bottom:1px solid var(--c-card-border)">
            <td class="px-4 py-3 font-medium">${esc(s.nom)}</td>
            <td class="px-4 py-3">${esc(s.prenom)}</td>
            <td class="px-4 py-3 text-gray-500">${formatEuro(s.cout_horaire)}</td>
            <td class="px-4 py-3 text-gray-500">${formatDateFrOrDash(s.date_sortie)}</td>
            <td class="px-4 py-3 text-right">
              <button onclick="showSalarieModal(${s.id})" class="text-xs hover:underline mr-3" style="color:var(--c-accent-dark)">Modifier</button>
              <button onclick="deleteSalarie(${s.id})" class="text-xs hover:underline" style="color:var(--c-error)">Supprimer</button>
            </td>
          </tr>`).join('') || `<tr><td colspan="5" class="px-4 py-6 text-center text-gray-400">Aucun salarié</td></tr>`}
      </tbody>
    </table>`;
}

function showSalarieModal(id) {
  const s = id != null ? salariesCache.find(x => x.id === id) : null;
  const isEdit = !!s;
  openModal(`
    <h3 class="font-bold text-gray-900 mb-4">${isEdit ? 'Modifier' : 'Ajouter'} un salarié</h3>
    <form id="salarie-form" class="flex flex-col gap-3">
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="text-xs font-medium text-gray-700 block mb-1">Nom</label>
          <input id="s-nom" required value="${esc(s?.nom || '')}" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-accent">
        </div>
        <div>
          <label class="text-xs font-medium text-gray-700 block mb-1">Prénom</label>
          <input id="s-prenom" required value="${esc(s?.prenom || '')}" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-accent">
        </div>
      </div>
      <div>
        <label class="text-xs font-medium text-gray-700 block mb-1">Coût horaire (€/h)</label>
        <input id="s-cout" type="number" step="0.01" min="0" required value="${s?.cout_horaire ?? ''}" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-accent">
      </div>
      <div>
        <label class="text-xs font-medium text-gray-700 block mb-1">Date de sortie (facultatif)</label>
        <input id="s-sortie" type="date" value="${s?.date_sortie || ''}" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-accent">
      </div>
      <div id="s-err" class="hidden text-xs px-3 py-2 rounded-lg badge-error"></div>
      <div class="flex gap-3 justify-end pt-1">
        <button type="button" onclick="closeModal()" class="text-sm px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Annuler</button>
        <button type="submit" class="text-sm px-4 py-2 rounded-lg font-medium btn-primary">${isEdit ? 'Enregistrer' : 'Créer'}</button>
      </div>
    </form>
  `);

  document.getElementById('salarie-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('s-err');
    errEl.classList.add('hidden');

    const body = {
      nom: document.getElementById('s-nom').value.trim(),
      prenom: document.getElementById('s-prenom').value.trim(),
      cout_horaire: document.getElementById('s-cout').value,
      date_sortie: document.getElementById('s-sortie').value,
    };

    try {
      if (isEdit) {
        await API.req('PUT', `/salaries/${s.id}`, body);
      } else {
        await API.post('/salaries', body);
      }
      closeModal();
      UI.toast(isEdit ? 'Salarié mis à jour' : 'Salarié créé', 'success');
      await loadSalaries();
    } catch (err) {
      errEl.textContent = err.message || 'Erreur';
      errEl.classList.remove('hidden');
    }
  });
}

function deleteSalarie(id) {
  const s = salariesCache.find(x => x.id === id);
  openModal(`
    <h3 class="font-bold text-gray-900 mb-2">Supprimer ${esc((s?.prenom || '') + ' ' + (s?.nom || ''))} ?</h3>
    <p class="text-sm text-gray-600 mb-4">Cette action est irréversible.</p>
    <div class="flex gap-3 justify-end">
      <button onclick="closeModal()" class="text-sm px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Annuler</button>
      <button id="confirm-delete-btn" class="text-sm px-4 py-2 rounded-lg font-medium btn-danger">Supprimer</button>
    </div>
  `);
  document.getElementById('confirm-delete-btn').addEventListener('click', async () => {
    try {
      await API.req('DELETE', `/salaries/${id}`);
      closeModal();
      UI.toast('Salarié supprimé', 'success');
      await loadSalaries();
    } catch (err) {
      UI.toast(err.message || 'Erreur', 'error');
    }
  });
}

document.getElementById('btn-add-salarie').addEventListener('click', () => showSalarieModal(null));

loadSalaries();
