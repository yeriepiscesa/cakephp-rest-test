<?php
declare(strict_types=1);

namespace RestTester\Test\TestCase;

use App\Application;
use Authentication\Identity;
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

    public function testControllerDeniesNonSuperadmin(): void
    {
        foreach (['admin', 'owner', 'user'] as $role) {
            $request = new ServerRequest(['url' => '/admin/rest-tester']);
            $identity = new Identity(['id' => 'test', 'role' => $role]);
            $controller = new TesterController($request->withAttribute('identity', $identity));
            $response = $controller->index();
            $this->assertNotNull($response);
            $this->assertSame(403, $response->getStatusCode());
        }
    }
}
