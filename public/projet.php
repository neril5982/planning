<?php
$current_page = '/projets.php';
require 'includes/auth_check.php';
$_can_previsionnel = in_array($current_user['role'] ?? '', ['admin', 'direction'], true);
$page_title    = 'Détail du projet';
$extra_scripts = ['/assets/js/projet.js'];
require 'includes/header.php';
?>
<script>const CAN_EDIT_PREVISIONNEL = <?= $_can_previsionnel ? 'true' : 'false' ?>;</script>
<div class="flex h-screen overflow-hidden">
  <?php require 'includes/sidebar.php'; ?>
  <main class="flex-1 overflow-y-auto page-bg" id="main-content">
    <div class="px-4 py-4 sm:px-6 sm:py-6">
      <a href="/projets.php" class="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 mb-4">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/>
        </svg>
        Retour aux projets
      </a>

      <section id="projet-header" class="card mb-6 px-5 py-5">
        <div class="flex justify-center py-6">
          <div class="w-6 h-6 border-4 rounded-full animate-spin spinner"></div>
        </div>
      </section>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section class="card">
          <div class="px-5 py-4 flex items-center justify-between gap-3" style="border-bottom:1px solid var(--c-card-border)">
            <h2 class="font-semibold text-gray-900">Prévisionnel</h2>
            <?php if ($_can_previsionnel): ?>
            <div id="prev-summary" class="text-right text-xs text-gray-400"></div>
            <?php endif; ?>
          </div>
          <?php if ($_can_previsionnel): ?>
          <div id="projet-previsionnel" class="px-5 py-4">
            <div class="flex justify-center py-8">
              <div class="w-6 h-6 border-4 rounded-full animate-spin spinner"></div>
            </div>
          </div>
          <div id="projet-achats" class="px-5 py-4" style="border-top:1px solid var(--c-card-border)"></div>
          <div id="projet-locations" class="px-5 py-4" style="border-top:1px solid var(--c-card-border)"></div>
          <div id="projet-sous-traitants" class="px-5 py-4" style="border-top:1px solid var(--c-card-border)"></div>
          <?php else: ?>
          <div class="px-5 py-8 text-sm text-gray-400 text-center">
            Section réservée à l'administration et la direction.
          </div>
          <?php endif; ?>
        </section>

        <section class="card">
          <div class="px-5 py-4 flex items-center justify-between gap-3" style="border-bottom:1px solid var(--c-card-border)">
            <h2 class="font-semibold text-gray-900">Réel</h2>
            <?php if ($_can_previsionnel): ?>
            <div id="reel-summary" class="text-right text-xs text-gray-400"></div>
            <?php endif; ?>
          </div>
          <?php if ($_can_previsionnel): ?>
          <div id="projet-reel">
            <div id="reel-mainoeuvre" class="px-5 py-4">
              <div class="flex justify-center py-8">
                <div class="w-6 h-6 border-4 rounded-full animate-spin spinner"></div>
              </div>
            </div>
            <?php foreach (['reel-achats', 'reel-locations', 'reel-sous-traitants'] as $key): ?>
            <div id="<?= $key ?>" class="px-5 py-4" style="border-top:1px solid var(--c-card-border)"></div>
            <?php endforeach; ?>
          </div>
          <?php else: ?>
          <div class="px-5 py-8 text-sm text-gray-400 text-center">
            Section réservée à l'administration et la direction.
          </div>
          <?php endif; ?>
        </section>
      </div>
    </div>
  </main>
</div>
<?php require 'includes/footer.php'; ?>
