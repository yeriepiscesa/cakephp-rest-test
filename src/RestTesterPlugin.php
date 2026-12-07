<?php
declare(strict_types=1);

namespace RestTester;

use Cake\Core\BasePlugin;
use Cake\Core\Configure;
use Cake\Core\PluginApplicationInterface;

final class RestTesterPlugin extends BasePlugin
{
    /**
     * Add only the tester asset configuration, preserving other named builds.
     */
    public function bootstrap(PluginApplicationInterface $app): void
    {
        Configure::load('RestTester.app_vite');
    }
}
