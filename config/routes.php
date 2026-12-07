<?php
declare(strict_types=1);

use Cake\Routing\RouteBuilder;

return static function (RouteBuilder $routes): void {
    $routes->plugin('RestTester', ['path' => '/admin/rest-tester'], function (RouteBuilder $routes): void {
        $routes->connect(
            '/',
            ['prefix' => 'Admin', 'controller' => 'Tester', 'action' => 'index'],
            ['_name' => 'restTester'],
        )->setMethods(['GET']);
    });
};
