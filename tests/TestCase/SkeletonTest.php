<?php
declare(strict_types=1);

namespace RestTester\Test\TestCase;

use App\Application;
use Cake\Core\Configure;
use Cake\Http\ServerRequest;
use Cake\TestSuite\TestCase;
use RestTester\Controller\Admin\TesterController;

final class SkeletonTest extends TestCase
{
    public function testHostLoadsPluginAndPreservesAssetConfigurations(): void
    {
        $app = new Application(CONFIG);
        $app->bootstrap();
        $app->pluginBootstrap();
        $this->assertTrue($app->getPlugins()->has('RestTester'));
        $this->assertNotNull(Configure::read('CakeVite.configs.uikit'));
        $this->assertNotNull(Configure::read('CakeVite.configs.menu_builder'));
        $this->assertSame('http://localhost:3001', Configure::read('CakeVite.configs.rest-test.devServer.url'));
    }

    public function testSkeletonDeniesAnonymousAndNonSuperadmin(): void
    {
        foreach ([null, ['role' => 'admin'], ['role' => 'user']] as $identity) {
            $request = new ServerRequest(['url' => '/admin/rest-tester']);
            $controller = new TesterController($request->withAttribute('identity', $identity));
            $this->assertSame(403, $controller->index()->getStatusCode());
        }
    }
}
