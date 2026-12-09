<?php
declare(strict_types=1);

namespace RestTester\Test\TestCase;

use Cake\Core\Configure;
use Cake\Database\Connection;
use Cake\Datasource\ConnectionManager;
use Cake\TestSuite\IntegrationTestTrait;
use Cake\TestSuite\TestCase;

final class PageTest extends TestCase
{
    use IntegrationTestTrait;

    public function setUp(): void
    {
        parent::setUp();
        $config = ConnectionManager::getConfig('test');
        $config['database'] = 'rest_tester_r02_disposable';
        $config['url'] = null;
        ConnectionManager::drop('test');
        ConnectionManager::setConfig('test', $config);
        ConnectionManager::alias('test', 'default');
        $connection = ConnectionManager::get('test');
        assert($connection instanceof Connection);
        $this->assertSame('rest_tester_r02_disposable', $connection->execute('SELECT DATABASE()')->fetchColumn(0));
        $this->configRequest(['environment' => ['HTTP_HOST' => 'localhost']]);
    }

    public function testAnonymousUsesHostLogin(): void
    {
        $this->get('/admin/rest-tester');
        $this->assertResponseCode(302);
        $this->assertRedirectContains('redirect=%2Fadmin%2Frest-tester');
        $this->assertResponseNotContains('rest-tester-bootstrap');
    }

    public function testTenantAdminAndOwnerAreForbidden(): void
    {
        foreach (['admin', 'owner', 'user'] as $role) {
            $this->session(['Auth' => ['id' => '00000000-0000-0000-0000-000000000002', 'role' => $role]]);
            $this->get('/admin/rest-tester');
            $this->assertResponseCode(403);
            $this->assertResponseNotContains('rest-tester-bootstrap');
        }
    }

    public function testSuperadminGetsStandaloneBootstrap(): void
    {
        $this->session(['Auth' => [
            'id' => '00000000-0000-0000-0000-000000000001', 'role' => 'superadmin',
            'username' => '</script><script>alert(1)</script>', 'password' => 'never-export-this',
        ]]);
        $this->get('/admin/rest-tester');
        $this->assertResponseOk();
        $this->assertResponseContains('rest-tester-bootstrap');
        $this->assertResponseContains('csrfToken');
        $this->assertResponseContains('<html lang="en-US">');
        $this->assertResponseContains('<title>RESTful API Tester</title>');
        $this->assertResponseContains('/cakephp-rest-test/assets/app-');
        $this->assertResponseNotContains('never-export-this');
        $this->assertResponseNotContains('<script>alert(1)</script>');
        $this->assertResponseNotContains('uikit-admin');
        $this->assertResponseNotContains('id="sidebar"');
    }

    public function testIndonesianHostLocaleIsUsed(): void
    {
        $this->session([
            'Auth' => ['id' => 'test', 'role' => 'superadmin'],
            'App' => ['locale' => 'id_ID'],
        ]);
        $this->get('/admin/rest-tester');
        $this->assertResponseOk();
        $this->assertResponseContains('<html lang="id-ID">');
        $this->assertResponseContains('<title>Penguji API REST</title>');
        $this->assertResponseContains('Penguji API REST memerlukan JavaScript.');
    }

    public function testDisabledSuperadminIsForbidden(): void
    {
        Configure::write('RestTester.enabled', false);
        $this->session(['Auth' => ['id' => 'test', 'role' => 'superadmin']]);
        $this->get('/admin/rest-tester');
        $this->assertResponseCode(403);
    }

    public function testSuperadminGetsExistingJsonWithSession(): void
    {
        $this->session(['Auth' => [
            'id' => '00000000-0000-0000-0000-000000000001',
            'role' => 'superadmin',
            'is_superuser' => true,
        ]]);
        $this->get('/api/business-users/v1/roles/enums.json');
        $this->assertResponseOk();
        $this->assertContentType('application/json');
        $this->assertResponseContains('business_roles');
        $this->assertResponseContains('user_roles');
    }

    public function testExplicitEnableAndDevelopmentTags(): void
    {
        Configure::write('App.fullBaseUrl', 'http://localhost');
        Configure::write('debug', false);
        Configure::write('RestTester.enabled', true);
        Configure::write('ViteHelper.mode', 'development');
        $this->session(['Auth' => ['id' => 'test', 'role' => 'superadmin']]);
        $this->get('/admin/rest-tester');
        $this->assertResponseOk();
        $this->assertResponseContains('http://localhost:3001/');
        $this->assertResponseContains('resources/js/app.tsx');
        $this->assertResponseContains('@vite/client');
        $this->assertResponseContains('"debugKitRequestUrl":null');
    }
}
