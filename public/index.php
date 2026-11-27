<?php
$current_page = '/index.php';
require 'includes/auth_check.php';
$page_title = 'Accueil';
require 'includes/header.php';

$_role_labels = ['admin' => 'Administrateur', 'direction' => 'Direction', 'user' => 'Utilisateur'];
?>
<div class="flex h-screen overflow-hidden">
  <?php require 'includes/sidebar.php'; // définit $_nav_sections / $_nav_admin, réutilisés ci-dessous ?>
  <main class="flex-1 overflow-y-auto page-bg" id="main-content">
    <div class="px-4 py-4 sm:px-6 sm:py-6 max-w-6xl">
      <div class="mb-6">
        <h1 class="page-title">Bienvenue, <?= htmlspecialchars(($current_user['prenom'] ?? '') ?: ($current_user['email'] ?? '')) ?></h1>
        <p class="text-sm text-gray-500 mt-0.5">
          <?= htmlspecialchars($_role_labels[$current_user['role']] ?? $current_user['role']) ?> · <?= count(array_merge(...array_column($_nav_sections, 'subs'))) + count($_nav_admin) ?> applications disponibles
        </p>
      </div>

      <?php
      // Mêmes entrées que le menu (sidebar.php) : un module ajouté au menu apparaît ici.
      $_home_groups = array_values(array_map(fn($s) => [
          'label' => $s['label'],
          'items' => array_map(fn($sub) => $sub + ['icon' => $s['icon']], $s['subs']),
      ], $_nav_sections));
      if ($_nav_admin) {
          $_home_groups[] = ['label' => 'Administration', 'items' => $_nav_admin];
      }
      ?>
      <?php foreach ($_home_groups as $_group): ?>
      <section class="mb-6">
        <h2 class="sidebar-section-label mb-2"><?= htmlspecialchars($_group['label']) ?></h2>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <?php foreach ($_group['items'] as $_item): ?>
          <a href="<?= htmlspecialchars($_item['path']) ?>" class="home-tile card group">
            <span class="home-tile-icon">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="<?= htmlspecialchars($_item['icon']) ?>"/>
              </svg>
            </span>
            <span class="min-w-0 flex-1">
              <span class="block font-semibold text-gray-900"><?= htmlspecialchars($_item['label']) ?></span>
              <?php if (!empty($_item['desc'])): ?>
              <span class="block text-sm text-gray-500 mt-0.5"><?= htmlspecialchars($_item['desc']) ?></span>
              <?php endif; ?>
            </span>
            <svg class="home-tile-arrow w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/>
            </svg>
          </a>
          <?php endforeach; ?>
        </div>
      </section>
      <?php endforeach; ?>
    </div>
  </main>
</div>
<?php require 'includes/footer.php'; ?>
