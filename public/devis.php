<?php
$current_page = '/devis.php';
require 'includes/auth_check.php';
if (!in_array($current_user['role'] ?? '', ['admin', 'direction'], true)) {
    header('Location: /index.php');
    exit;
}
$page_title    = 'Devis';
$extra_styles  = ['/assets/css/devis.css'];
$extra_scripts = ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
                  'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js',
                  '/assets/js/devis_doc.js', '/assets/js/devis_pdf.js', '/assets/js/devis.js'];
require 'includes/header.php';
?>
<script>const DEVIS_EMETTEURS = <?= json_encode(DEVIS_EMETTEURS, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE) ?>;</script>
<div class="flex h-screen overflow-hidden">
  <?php require 'includes/sidebar.php'; ?>
  <main class="flex-1 overflow-y-auto page-bg" id="main-content">
    <div class="px-4 py-4 sm:px-6 sm:py-6 max-w-7xl">
      <div class="mb-5 flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 class="page-title">Devis</h1>
          <p class="text-sm text-gray-500 mt-0.5">Créez, modifiez et imprimez les devis Moncomble et RVM</p>
        </div>
        <button id="btn-new-devis" type="button" class="dve-btn dve-btn-primary" style="padding:9px 16px">
          <svg fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" d="M12 5v14M5 12h14"/></svg>
          Nouveau devis
        </button>
      </div>

      <div id="devis-stats" class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5"></div>

      <section class="card overflow-hidden">
        <div class="px-4 py-3 flex items-center justify-between flex-wrap gap-3" style="border-bottom:1px solid var(--c-card-border)">
          <div class="dv-segmented" id="devis-filter-statut">
            <button type="button" data-statut="" class="active">Tous</button>
            <button type="button" data-statut="brouillon">Brouillons</button>
            <button type="button" data-statut="finalise">Finalisés</button>
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <input id="devis-search" type="search" placeholder="N°, client, objet…"
              class="text-sm px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-accent" style="min-width:220px">
            <select id="devis-filter-entreprise"
              class="text-sm px-3 py-2 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-accent">
              <option value="">Toutes les entreprises</option>
              <option value="Moncomble">Moncomble</option>
              <option value="RVM">RVM</option>
            </select>
          </div>
        </div>
        <div id="devis-table" class="overflow-x-auto">
          <div class="flex justify-center py-10">
            <div class="w-6 h-6 border-4 rounded-full animate-spin spinner"></div>
          </div>
        </div>
      </section>
    </div>
  </main>
</div>
<?php require 'includes/footer.php'; ?>
