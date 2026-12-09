<?php
use Cake\I18n\I18n;

/** @var \Cake\View\View $this */
/** @var \CakeVite\View\Helper\ViteHelper $vite */
$vite = $this->loadHelper('CakeVite.Vite');
$vite->script(['config' => 'rest-test']);
?>
<!doctype html>
<html lang="<?= h(str_replace('_', '-', I18n::getLocale())) ?>">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?= h(__d('rest_tester', 'RESTful API Tester')) ?></title>
    <?= $this->fetch('css') ?>
</head>
<body>
    <?= $this->fetch('content') ?>
    <?= $this->fetch('script') ?>
</body>
</html>
