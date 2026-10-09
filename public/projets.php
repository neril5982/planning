<?php
$current_page = '/projets.php';
require 'includes/auth_check.php';
$page_title    = 'Projets';
$extra_scripts = ['/assets/js/projets.js'];
require 'includes/header.php';
?>
<div class="flex h-screen overflow-hidden">
  <?php require 'includes/sidebar.php'; ?>
  <main class="flex-1 overflow-y-auto page-bg" id="main-content">
    <div class="px-4 py-4 sm:px-6 sm:py-6">
      <div class="mb-4 flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 class="page-title">Projets</h1>
          <p class="text-sm text-gray-500 mt-0.5">Ensemble des chantiers initialisés sur le planning</p>
        </div>
        <div class="flex items-center gap-2">
          <input id="proj-search" type="text" placeholder="Rechercher un chantier..."
            class="text-sm px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-accent">
          <select id="proj-filter-entreprise"
            class="text-sm px-3 py-2 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-accent">
            <option value="">Toutes les entreprises</option>
            <option value="Moncomble">Moncomble</option>
            <option value="RVM">RVM</option>
          </select>
        </div>
      </div>

      <section class="card overflow-hidden">
        <div id="projets-table">
          <div class="flex justify-center py-10">
            <div class="w-6 h-6 border-4 rounded-full animate-spin spinner"></div>
          </div>
        </div>
      </section>
    </div>
  </main>
</div>
<?php require 'includes/footer.php'; ?>
