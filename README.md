# RestTester

Standalone CakePHP 5.4 REST tester skeleton; PHP >=8.4, CakeDC Users 16,
BusinessUsers and CakeVite are required. This repository owns its assets and
uses the host session. No database tables or migrations.

The R01 route `GET /admin/rest-tester` (name `restTester`) returns 403 for all
callers until R02 adds the superadmin gate and standalone layout. No admin
layout, second login, proxy, or API token is provided.

## Host installation

Install with Composer using a local path repository for this checkout and
resolvable BusinessUsers/CrudConnect packages. In this lab, explicit PSR-4
mappings and path repositories follow the existing local-plugin convention;
run `ddev exec composer dump-autoload --no-scripts` after changing mappings.
Load `RestTester` after `CakeVite` and `BusinessUsers` in `config/plugins.php`.
The plugin adds only `CakeVite.configs.rest-test`.

## Assets

Run from the host root (Node 20.19+ or 22.12+):

```sh
node plugins/RestTester/bin/rest-test-assets.mjs prepare
node plugins/RestTester/bin/rest-test-assets.mjs install
node plugins/RestTester/bin/rest-test-assets.mjs build
node plugins/RestTester/bin/rest-test-assets.mjs dev
```

For Composer installations replace `plugins/RestTester` with
`vendor/yeriepiscesa/cakephp-rest-test`. `prepare` copies the package, lockfile,
TypeScript/Vite configuration and resources into `resources/cakephp-rest-test/`.
`install` prepares and runs `npm ci`; build/dev prepare and require installed
node_modules. Edit plugin resources, then rerun prepare/build/dev to refresh
staging. Production output: `webroot/cakephp-rest-test/.vite/manifest.json`.
Ignore both generated host directories. These commands replace staged resources
and build output; never store source files there.

Optionally copy `config/rest_test_assets.json` into the host config directory.
Default dev origin is `http://localhost:3001` with strict port checking,
independent of Uikit 3000. Work/build paths must remain under resources/webroot.
CakeVite uses key `rest-test` and entry `resources/js/app.tsx`. R02 will render
its script and CSS tags; no React refresh plugin/preamble is needed by this
minimal Vite JSX build (reload the browser after edits).

Gettext domain `rest_tester` has `en_US` and `id_ID` catalogs; reuse the host
locale middleware. React translations and visible UI belong to later phases.

## Verification in this lab

```sh
ddev exec vendor/bin/phpunit -c plugins/RestTester/phpunit.xml.dist
node --test plugins/RestTester/tests/assets.test.mjs
ddev exec vendor/bin/phpstan analyse -c phpstan.neon plugins/RestTester/src plugins/RestTester/config plugins/RestTester/tests
```

The test bootstrap loads host configuration without the host Migrator or test
DB aliases. Skeleton tests are database-free. No plugin PHPStan configuration
exists; use the host level 8 configuration. Host-backed HTTP authorization and
responsive/keyboard checks start in R02.
