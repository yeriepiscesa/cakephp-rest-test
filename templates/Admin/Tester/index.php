<?php
/**
 * @var \Cake\View\View $this
 * @var array<string, mixed> $bootstrap
 */
?>
<script id="rest-tester-bootstrap" type="application/json"><?= json_encode(
    $bootstrap,
    JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_THROW_ON_ERROR,
) ?></script>
<main id="rest-tester"></main>
<noscript><?= h(__d('rest_tester', 'REST Tester requires JavaScript.')) ?></noscript>
