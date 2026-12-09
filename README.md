# RestTester

RestTester is a standalone REST request composer and response inspector for
CakePHP 5.4. It requires PHP 8.4 or later, CakeDC Users 16, BusinessUsers and
CakeVite. The browser stores request history and saved cases locally.

## Host installation

In this lab, initialize the RestTester submodule and regenerate the host
Composer autoloader from the project root.

```sh
git submodule update --init plugins/RestTester
ddev exec composer dump-autoload --no-scripts
```

Other hosts can install `yeriepiscesa/cakephp-rest-test` through Composer with
the checkout configured as a path repository and the BusinessUsers dependency
resolvable. Load `RestTester` after `CakeVite` and `BusinessUsers` in
`config/plugins.php`. Build the assets before opening the page.

## Access and host session

`GET /admin/rest-tester` is available to BusinessUsers global superadmins
when enabled. Anonymous visitors follow the host login with a return URL.
Signed-in users without global superadmin access receive HTTP 403. The lab's
`config/permissions.php` passes only the tester action through to its
controller so the controller can enforce this gate before a generic
authorization redirect.

The feature follows the host's `debug` setting by default. Set
`'RestTester' => ['enabled' => false]` in host configuration to disable it
in debug. In production it is disabled by default and requires an explicit
`enabled` value of `true`.

The current host identity appears as a read-only label. The browser sends
probes to root-relative, same-origin URLs with the current session cookies
and the host's bootstrap token in `X-CSRF-Token`. Set `RestTester.appName`
in host configuration to include `X-AppName`. GET and DELETE send no body.
The host still applies its own API authorization to each probe.

History and saved cases use localStorage keyed to the host identity and share
the same redaction rules as the JSON export. Redaction covers recognized secret
fields and patterns in headers, query values and JSON bodies. Opaque bodies
are omitted from the library. The live inspector and its copy controls expose
the original request and response.

The host locale flow controls the English (`en_US`) and Indonesian
(`id_ID`) UI. Missing translations fall back to the English source strings.
In debug mode with DebugKit loaded, the tester can link to the latest probe's
existing DebugKit request record when the response provides a valid request ID.
The host controls access to that record.

## Assets

Run from the host root with Node 20.19+ or 22.12+.

```sh
node plugins/RestTester/bin/rest-test-assets.mjs update
```

For an installation under `vendor/`, use
`vendor/yeriepiscesa/cakephp-rest-test/bin/rest-test-assets.mjs`.
Run `update` after plugin asset changes. It copies the package, lockfile,
TypeScript/Vite configuration and resources into `resources/cakephp-rest-test/`.
It runs `npm ci` when `node_modules` is missing or a package manifest or lockfile
changed, then builds the production manifest at
`webroot/cakephp-rest-test/.vite/manifest.json`.
`prepare`, `install`, `build`, and `dev` remain available. `dev` starts the dev
server and still requires an earlier `update` or `install`. Ignore both generated
host directories. Keep source files in the plugin checkout because the asset
commands replace staged resources and build output.

```sh
node plugins/RestTester/bin/rest-test-assets.mjs dev
```

Optionally copy `config/rest_test_assets.json` into the host config directory.
Default dev origin is `http://localhost:3001` with strict port checking,
independent of Uikit 3000. Work/build paths must remain under resources/webroot.
CakeVite uses key `rest-test` and entry `resources/js/app.tsx`. The standalone
layout renders its own script and CSS tags. UIkit comes from RestTester's npm
build. Reload the browser after editing JSX in dev mode.

## Verification in this lab

```sh
ddev exec vendor/bin/phpunit -c plugins/RestTester/phpunit.xml.dist
node --test plugins/RestTester/tests/*.test.mjs
ddev exec composer cs-check plugins/RestTester/src plugins/RestTester/config plugins/RestTester/templates plugins/RestTester/tests config/permissions.php
ddev exec vendor/bin/phpstan analyse -c phpstan.neon --no-progress plugins/RestTester/src plugins/RestTester/config plugins/RestTester/templates plugins/RestTester/tests config/permissions.php
```

Run the asset update before the suites. PHPStan uses the host's level 8
configuration. The HTTP tests require the dedicated local MariaDB schema
`rest_tester_r02_disposable` to exist and be accessible to the configured test
user. They alias the test connection to the default, verify the schema name
and use session identities without creating users. The plugin test bootstrap
loads host configuration without running the host Migrator.
