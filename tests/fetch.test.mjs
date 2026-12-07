import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';

// Use the documented host asset install; no second dependency installation.
const require = createRequire(new URL('../../../resources/cakephp-rest-test/package.json', import.meta.url));
const ts = require('typescript');
const source = await readFile(new URL('../resources/js/bootstrap.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
globalThis.document = { getElementById: () => ({ textContent: JSON.stringify({ csrfToken: 'token', appName: 'lab' }) }) };
const { hostFetch } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

test('host fetch keeps cookies and bootstrap headers and rejects external URLs', async () => {
    globalThis.fetch = async (path, options) => ({ path, options });
    const { options } = await hostFetch('/api/example', { credentials: 'omit', mode: 'cors', method: 'POST' });
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.mode, 'same-origin');
    assert.equal(options.headers.get('X-CSRF-Token'), 'token');
    assert.equal(options.headers.get('X-AppName'), 'lab');
    for (const path of ['https://example.com', '//example.com', '/\\example.com', 'javascript:alert(1)', '/\n/example.com']) {
        assert.throws(() => hostFetch(path));
    }
});
