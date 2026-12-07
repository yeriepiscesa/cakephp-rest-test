# RestTester

Standalone CakePHP 5.4 REST tester skeleton; PHP >=8.4, CakeDC Users 16,
BusinessUsers and CakeVite are required. This repository owns its assets and
uses the host session. No database tables or migrations.

`GET /admin/rest-tester` uses the host session. Anonymous callers follow the
existing login with a return URL; authenticated non-superadmins receive 403.
BusinessUsers global superadmins can open the standalone React shell when
`RestTester.enabled` is true (defaults to debug). An explicit false disables it
in debug; production requires explicit true. There is no admin sidebar. The
page composer sends browser `fetch` probes through `hostFetch`: relative URLs
only, session cookies, and the bootstrap CSRF header. GET and DELETE send no
body. The host must route this action to its controller before generic
authorization redirects; this lab has a narrowly scoped bypass in
`config/permissions.php`, with the controller enforcing the complete gate.

Bootstrap exports only identity ID/display name, CSRF, locale, enable state,
host URLs and optional `RestTester.appName` for `X-AppName`. It never exports the
session or full user entity. `resources/js/bootstrap.ts` owns `hostFetch`.
`resources/js/request.ts` merges the probe URL, headers, and JSON body.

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
node plugins/RestTester/bin/rest-test-assets.mjs update
```

For Composer installations replace `plugins/RestTester` with
`vendor/yeriepiscesa/cakephp-rest-test`. After plugin asset changes, `update` is
the only command to run. It copies the package, lockfile, TypeScript/Vite
configuration and resources into `resources/cakephp-rest-test/`, runs `npm ci`
when `node_modules` is missing or `package.json` / `package-lock.json` changed,
then builds. Production output: `webroot/cakephp-rest-test/.vite/manifest.json`.
`prepare`, `install`, `build`, and `dev` remain available. `dev` starts the dev
server and still requires an earlier `update` or `install`. Ignore both generated
host directories. These commands replace staged resources and build output;
never store source files there.

Optionally copy `config/rest_test_assets.json` into the host config directory.
Default dev origin is `http://localhost:3001` with strict port checking,
independent of Uikit 3000. Work/build paths must remain under resources/webroot.
CakeVite uses key `rest-test` and entry `resources/js/app.tsx`. The standalone layout renders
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
exists; use the host level 8 configuration. HTTP tests use the dedicated local MariaDB schema
`rest_tester_r02_disposable`, which must exist and be accessible to the configured
test user. Tests verify its name, alias only test to default, run no migrations,
and use session identities without creating users. The bootstrap remains free
of the host Migrator. Run fetch and composer checks after installing host assets with
`node --test plugins/RestTester/tests/fetch.test.mjs plugins/RestTester/tests/composer.test.mjs`.
