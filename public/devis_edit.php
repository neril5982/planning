<?php
$current_page = '/devis_edit.php';
require 'includes/auth_check.php';
if (!in_array($current_user['role'] ?? '', ['admin', 'direction'], true)) {
    header('Location: /index.php');
    exit;
}
$_devis_id = (int)($_GET['id'] ?? 0);
if (!$_devis_id) {
    header('Location: /devis.php');
    exit;
}
$page_title    = 'Devis';
$extra_styles  = ['/assets/css/devis.css'];
$extra_scripts = ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
                  'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js',
                  '/assets/js/devis_doc.js', '/assets/js/devis_pdf.js', '/assets/js/devis_edit.js'];
require 'includes/header.php';
?>
<script>
const DEVIS_ID = <?= $_devis_id ?>;
const DEVIS_EMETTEURS = <?= json_encode(DEVIS_EMETTEURS, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE) ?>;
</script>
<div class="flex h-screen overflow-hidden">
  <?php require 'includes/sidebar.php'; ?>
  <main class="flex-1 overflow-y-auto page-bg" id="main-content">
    <div id="dve-root">
      <div class="flex justify-center py-16">
        <div class="w-6 h-6 border-4 rounded-full animate-spin spinner"></div>
      </div>
    </div>
  </main>
</div>
<datalist id="dve-unites"></datalist>
<?php require 'includes/footer.php'; ?>
