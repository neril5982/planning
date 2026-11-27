<?php
// URL d'un CSS/JS local suffixée par ?v=<version>-<date de modif.> : chaque nouvelle version (ou
// fichier modifié) change l'URL et force le navigateur à recharger au lieu de servir son cache.
// Les URL externes (CDN) sont laissées telles quelles.
if (!function_exists('asset_url')) {
    function asset_url(string $path): string
    {
        if (!str_starts_with($path, '/') || str_starts_with($path, '//')) {
            return $path;
        }
        $mtime = @filemtime(dirname(__DIR__) . $path);
        $v     = (defined('APP_VERSION') ? APP_VERSION : '') . ($mtime ? '-' . $mtime : '');
        return $v !== '' ? $path . '?v=' . rawurlencode($v) : $path;
    }
}
?>
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noimageindex">
  <title><?= htmlspecialchars($page_title ?? 'Planning') ?> — Portail</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      theme: {
        extend: {
          colors: {
            accent: { DEFAULT: '#ADBF5E', dark: '#8CA34D', light: '#EEF2DE' },
            secondary: { DEFAULT: '#53727F' },
            danger: { DEFAULT: '#E24B4A', dark: '#CC3C3B' },
          }
        }
      }
    }
  </script>
  <link rel="stylesheet" href="<?= htmlspecialchars(asset_url('/assets/css/style.css')) ?>">
<?php foreach ($extra_styles ?? [] as $href): ?>
  <link rel="stylesheet" href="<?= htmlspecialchars(asset_url($href)) ?>">
<?php endforeach; ?>
</head>
<body class="page-bg text-gray-900 antialiased">
