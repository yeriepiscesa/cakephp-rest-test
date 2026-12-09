<?php
declare(strict_types=1);

namespace RestTester\Controller\Admin;

use Authorization\Exception\MissingIdentityException;
use BusinessUsers\Authorization\PlatformUserAuthorization;
use Cake\Controller\Controller;
use Cake\Core\Configure;
use Cake\Core\Plugin;
use Cake\I18n\I18n;
use Cake\Routing\Router;
use CakeDC\Users\Middleware\UnauthorizedHandler\DefaultRedirectHandler;
use Psr\Http\Message\ResponseInterface;

final class TesterController extends Controller
{
    /** Render only the enabled superadmin surface using the host session. */
    public function index(): ?ResponseInterface
    {
        $request = $this->getRequest();
        $identity = $request->getAttribute('identity');
        if ($identity === null) {
            return (new DefaultRedirectHandler())->handle(new MissingIdentityException(), $request, [
                'url' => ['plugin' => 'CakeDC/Users', 'prefix' => false,
                    'controller' => 'Users', 'action' => 'login'],
            ]);
        }
        $user = $identity->getOriginalData();
        $enabled = (bool)Configure::read('RestTester.enabled', Configure::read('debug'));
        if (!$enabled || !PlatformUserAuthorization::isSuperAdmin($user)) {
            return $this->getResponse()->withStatus(403)->withHeader('Cache-Control', 'private, no-store');
        }
        $this->setResponse($this->getResponse()->withHeader('Cache-Control', 'private, no-store'));
        $this->viewBuilder()->setClassName('Cake\\View\\View')->setTheme(null)
            ->setLayout('RestTester.tester')->addHelper('CakeVite.Vite');
        $this->set('bootstrap', [
            'csrfToken' => $request->getAttribute('csrfToken'),
            'identity' => [
                'id' => $identity->getIdentifier(),
                'displayName' => (string)($user['username'] ?? $user['email'] ?? ''),
            ],
            'appName' => Configure::read('RestTester.appName'),
            'locale' => I18n::getLocale(),
            'enabled' => $enabled,
            'debugKitRequestUrl' => Configure::read('debug') && Plugin::isLoaded('DebugKit')
                ? Router::url(['plugin' => 'DebugKit', 'prefix' => false,
                    'controller' => 'Requests', 'action' => 'view', '__request_id__'])
                : null,
            'urls' => [
                'admin' => Router::url(['plugin' => false, 'prefix' => 'Admin',
                    'controller' => 'Dashboard', 'action' => 'index']),
                'logout' => Router::url(['plugin' => 'CakeDC/Users', 'prefix' => false,
                    'controller' => 'Users', 'action' => 'logout']),
            ],
        ]);

        return null;
    }
}
