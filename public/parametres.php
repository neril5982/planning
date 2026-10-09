<?php
$current_page = '/parametres.php';
require 'includes/auth_check.php';
if (($current_user['role'] ?? '') !== 'admin') {
    header('Location: /index.php');
    exit;
}
$page_title    = 'Paramètres';
$extra_scripts = ['/assets/js/parametres.js'];
require 'includes/header.php';
?>
<div class="flex h-screen overflow-hidden">
  <?php require 'includes/sidebar.php'; ?>
  <main class="flex-1 overflow-y-auto page-bg" id="main-content">
    <div class="px-4 py-4 sm:px-6 sm:py-6 max-w-4xl">
      <h1 class="page-title mb-6">Paramètres</h1>

      <section class="card">
        <div class="px-5 py-4 flex items-center justify-between" style="border-bottom:1px solid var(--c-card-border)">
          <h2 class="font-semibold text-gray-900">Utilisateurs</h2>
          <button id="btn-add-user" class="text-xs px-3 py-1.5 rounded-lg font-medium btn-primary">
            + Ajouter
          </button>
        </div>
        <div id="users-table">
          <div class="flex justify-center py-10">
            <div class="w-6 h-6 border-4 rounded-full animate-spin spinner"></div>
          </div>
        </div>
      </section>

      <section class="card mt-6">
        <div class="px-5 py-4" style="border-bottom:1px solid var(--c-card-border)">
          <h2 class="font-semibold text-gray-900">Synchronisation</h2>
        </div>
        <div class="p-5">
          <!-- Synchronisation Pennylane (achats fournisseurs) -->
          <div class="flex items-start gap-4 p-4 rounded-lg"
               style="background:rgba(16,163,127,.06);border:1px solid rgba(16,163,127,.2)">
            <div class="shrink-0 w-9 h-9 rounded-full flex items-center justify-center"
                 style="background:rgba(16,163,127,.12)">
              <svg class="w-5 h-5" style="color:#10a37f" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                  d="M3 10h18M3 14h18M10 3v18M14 3v18M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2z"/>
              </svg>
            </div>
            <div class="flex-1">
              <h3 class="font-semibold text-sm" style="color:#0d8a6c">Pennylane — Achats fournisseurs</h3>
              <p class="text-xs text-gray-600 mt-1">
                Importe toutes les factures fournisseurs de <strong>Moncomble</strong> et <strong>RVM</strong> depuis
                Pennylane, avec leur PDF. L'opération parcourt toutes les pages et met à jour les données existantes ;
                les rattachements chantier/rubrique déjà saisis sont conservés.
              </p>
              <button id="btn-pennylane-sync" class="mt-3 text-xs px-4 py-2 rounded-lg font-medium text-white"
                      style="background:#10a37f">
                Synchroniser Pennylane
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  </main>
</div>
<?php require 'includes/footer.php'; ?>
