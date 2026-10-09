const PROJ_ENTREPRISE_MINI_LOGO = {
  Moncomble: '/assets/img/mini-Moncomble.png',
  RVM:       '/assets/img/mini-RVM.png',
};

function formatDateFr(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

let projetsCache = [];

function creneauxSummary(c) {
  if (!c.creneaux.length) return '<span class="text-gray-400">Aucun créneau</span>';
  return c.creneaux
    .map(cr => `<div class="whitespace-nowrap">${formatDateFr(cr.date_debut)} → ${formatDateFr(cr.date_fin)}</div>`)
    .join('');
}

function renderProjetsTable() {
  const search = (document.getElementById('proj-search').value || '').trim().toLowerCase();
  const entrepriseFilter = document.getElementById('proj-filter-entreprise').value;

  const rows = projetsCache.filter(c => {
    if (entrepriseFilter && c.entreprise !== entrepriseFilter) return false;
    if (!search) return true;
    return c.nom.toLowerCase().includes(search) || (c.ville || '').toLowerCase().includes(search);
  });

  document.getElementById('projets-table').innerHTML = `
    <table class="w-full text-sm">
      <thead><tr class="text-xs text-gray-500 bg-gray-50" style="border-bottom:1px solid var(--c-card-border)">
        <th class="px-4 py-3 text-left font-medium">Chantier</th>
        <th class="px-4 py-3 text-left font-medium">Ville</th>
        <th class="px-4 py-3 text-left font-medium">Entreprise</th>
        <th class="px-4 py-3 text-left font-medium">Créneaux</th>
        <th class="px-4 py-3 text-left font-medium">Couleur</th>
      </tr></thead>
      <tbody>
        ${rows.map(c => `
          <tr class="hover:bg-gray-50 cursor-pointer" style="border-bottom:1px solid var(--c-card-border)" onclick="window.location.href='/projet.php?id=${c.id}'">
            <td class="px-4 py-3 font-medium text-gray-900">${esc(c.nom)}</td>
            <td class="px-4 py-3 text-gray-500">${esc(c.ville || '')}</td>
            <td class="px-4 py-3">
              <div class="flex items-center gap-2">
                <img src="${PROJ_ENTREPRISE_MINI_LOGO[c.entreprise] || ''}" alt="${esc(c.entreprise)}"
                     style="width:20px;height:20px;object-fit:contain">
                <span>${esc(c.entreprise)}</span>
              </div>
            </td>
            <td class="px-4 py-3 text-gray-600 text-xs">${creneauxSummary(c)}</td>
            <td class="px-4 py-3">
              <span class="inline-block rounded-md border border-gray-300" style="width:20px;height:20px;background:${esc(c.couleur)}"></span>
            </td>
          </tr>`).join('') || `<tr><td colspan="5" class="px-4 py-6 text-center text-gray-400">Aucun projet trouvé</td></tr>`}
      </tbody>
    </table>`;
}

async function loadProjets() {
  projetsCache = await API.get('/chantiers');
  renderProjetsTable();
}

document.getElementById('proj-search').addEventListener('input', renderProjetsTable);
document.getElementById('proj-filter-entreprise').addEventListener('change', renderProjetsTable);

loadProjets();
