<?php
declare(strict_types=1);

namespace RestTester\Controller\Admin;

use Cake\Controller\Controller;
use Cake\Http\Response;

final class TesterController extends Controller
{
    /**
     * Keep the skeleton closed until R02 installs the authenticated page.
     */
    public function index(): Response
    {
        return $this->getResponse()->withStatus(403);
    }
}
