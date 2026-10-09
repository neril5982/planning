<?php
$current_page = '/achats.php';
require 'includes/auth_check.php';
if (!in_array($current_user['role'] ?? '', ['admin', 'direction'], true)) {
    header('Location: /index.php');
    exit;
}
$page_title    = 'Achats';
$extra_scripts = ['/assets/js/achats.js'];
require 'includes/header.php';
?>
<div class="flex h-screen overflow-hidden">
  <?php require 'includes/sidebar.php'; ?>
  <main class="flex-1 overflow-y-auto page-bg" id="main-content">
    <div class="px-4 py-4 sm:px-6 sm:py-6">
      <h1 class="page-title mb-1">Achats</h1>
      <p class="text-sm text-gray-500 mb-6">
        Factures d'achat fournisseurs importées de Pennylane. Rattachez chaque facture à un chantier et à une
        rubrique pour l'intégrer au Réel du projet.
      </p>

      <section class="card">
        <div class="px-5 py-4 flex flex-wrap items-center gap-3" style="border-bottom:1px solid var(--c-card-border)">
          <input id="ac-search" type="search" placeholder="Fournisseur, n° de facture…"
            class="flex-1 min-w-[200px] text-sm border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-accent">
          <select id="ac-entreprise" class="text-sm border border-gray-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-accent">
            <option value="">Toutes les entreprises</option>
            <option value="Moncomble">Moncomble</option>
            <option value="RVM">RVM</option>
          </select>
          <select id="ac-statut" class="text-sm border border-gray-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-accent">
            <option value="a_affecter">À rattacher</option>
            <option value="affectees">Rattachées</option>
            <option value="">Toutes</option>
          </select>
          <span id="ac-total" class="text-xs text-gray-500"></span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead><tr class="text-xs text-gray-500 bg-gray-50" style="border-bottom:1px solid var(--c-card-border)">
              <th class="px-4 py-3 text-left font-medium">Facture</th>
              <th class="px-4 py-3 text-left font-medium hidden sm:table-cell">Date</th>
              <th class="px-4 py-3 text-right font-medium">Montant</th>
              <th class="px-4 py-3 text-left font-medium">Chantier</th>
              <th class="px-4 py-3 text-left font-medium">Rubrique</th>
            </tr></thead>
            <tbody id="ac-tbody">
              <tr><td colspan="5" class="py-10">
                <div class="flex justify-center"><div class="w-6 h-6 border-4 rounded-full animate-spin spinner"></div></div>
              </td></tr>
            </tbody>
          </table>
        </div>
        <div id="ac-pagination" class="px-5 py-3 flex items-center justify-end gap-3 text-xs text-gray-500" style="border-top:1px solid var(--c-card-border)"></div>
      </section>
    </div>
  </main>
</div>
<?php require 'includes/footer.php'; ?>
