<?php
declare(strict_types=1);

use Cake\Core\Configure;

// The optional host config is copied from RestTester/config/rest_test_assets.json.
$defaults = json_decode((string)file_get_contents(__DIR__ . '/rest_test_assets.json'), true, 512, JSON_THROW_ON_ERROR);
$hostConfig = CONFIG . 'rest_test_assets.json';
$settings = is_file($hostConfig)
    ? array_replace($defaults, json_decode((string)file_get_contents($hostConfig), true, 512, JSON_THROW_ON_ERROR))
    : $defaults;
$buildDirectory = $settings['buildDirectory'];
if (!is_string($buildDirectory) || !preg_match('#^webroot/[a-zA-Z0-9_-]+(?:/[a-zA-Z0-9_-]+)*$#', $buildDirectory)) {
    throw new RuntimeException('RestTester buildDirectory must be a project-relative path inside webroot/.');
}
$publicDirectory = substr($buildDirectory, strlen('webroot/'));

return [
    'CakeVite' => [
        'configs' => [
            'rest-test' => [
                'build' => [
                    'outDirectory' => $publicDirectory,
                    'manifestPath' => WWW_ROOT . str_replace('/', DS, $publicDirectory)
                        . DS . '.vite' . DS . 'manifest.json',
                ],
                'devServer' => [
                    'url' => $settings['devServerUrl'],
                    'hostHints' => ['localhost', '.test', '.local'],
                    'entries' => [
                        'script' => [
                            'resources/js/app.tsx',
                        ],
                        'style' => [],
                    ],
                ],
                'forceProductionMode' => Configure::read('ViteHelper.mode') === 'production',
                // Assets now live in the host webroot, so no plugin URL prefix.
                'plugin' => null,
                'preload' => 'none',
                'productionModeHint' => 'vprod',
                'viewBlocks' => ['css' => 'css', 'script' => 'script'],
            ],
        ],
    ],
];
