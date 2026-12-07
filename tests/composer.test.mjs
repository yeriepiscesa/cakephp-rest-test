import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(new URL('../../../resources/cakephp-rest-test/package.json', import.meta.url));
const ts = require('typescript');

async function load(relative) {
    const source = await readFile(new URL(relative, import.meta.url), 'utf8');
    const compiled = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.ESNext },
    }).outputText;

    return import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
}

globalThis.document = {
    getElementById: () => ({ textContent: JSON.stringify({ csrfToken: 'csrf-token', appName: 'lab' }) }),
};
const { hostFetch } = await load('../resources/js/bootstrap.ts');
const { prepareProbe, idempotencyKey } = await load('../resources/js/request.ts');
const endpoint = '/api/business-users/v1/roles/enums.json';

test('query rows merge into a relative URL and disabled rows are omitted', () => {
    const prepared = prepareProbe({
        method: 'GET',
        url: `${endpoint}?existing=1#fragment`,
        query: [
            { name: 'page', value: '2', enabled: true },
            { name: 'skip', value: 'no', enabled: false },
            { name: ' ', value: 'blank', enabled: true },
        ],
        headers: [],
        payload: '',
    });
    assert.equal(prepared.path, `${endpoint}?existing=1&page=2`);
    assert.equal(prepared.init.body, undefined);
});

test('header rows collapse duplicate idempotency keys to the last enabled value', () => {
    const prepared = prepareProbe({
        method: 'POST',
        url: endpoint,
        query: [],
        headers: [
            { name: 'X-Trace', value: 'first', enabled: true },
            { name: 'X-Trace', value: 'second', enabled: true },
            { name: 'X-Skip', value: 'hidden', enabled: false },
            { name: 'Idempotency-Key', value: 'old', enabled: true },
            { name: 'idempotency-key', value: 'new', enabled: true },
        ],
        payload: '{"ok":true}',
    });
    const headers = prepared.init.headers;
    assert.equal(headers.get('X-Trace'), 'second');
    assert.equal(headers.get('X-Skip'), null);
    assert.equal(headers.get('Idempotency-Key'), 'new');
    assert.equal([...headers.keys()].filter((name) => name.toLowerCase() === 'idempotency-key').length, 1);
    assert.equal(headers.get('Content-Type'), 'application/json');
    assert.equal(prepared.init.body, '{"ok":true}');
});

test('generated idempotency keys are unique', () => {
    const keys = new Set(Array.from({ length: 20 }, () => idempotencyKey()));
    assert.equal(keys.size, 20);
    for (const key of keys) assert.match(key, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
});

test('GET and DELETE omit bodies and invalid JSON is not fetched', async () => {
    let calls = 0;
    globalThis.fetch = async () => {
        calls += 1;
        return new Response('{}', { status: 200 });
    };
    for (const method of ['GET', 'DELETE']) {
        const prepared = prepareProbe({
            method, url: endpoint, query: [], headers: [], payload: '{',
        });
        assert.equal(prepared.init.body, undefined);
        await hostFetch(prepared.path, prepared.init);
    }
    assert.equal(calls, 2);
    assert.throws(() => prepareProbe({
        method: 'POST', url: endpoint, query: [], headers: [], payload: '{',
    }), /valid JSON/);
    assert.equal(calls, 2);
});

test('fetch uses same-origin credentials and mutations send the CSRF header', async () => {
    const seen = [];
    globalThis.fetch = async (path, options) => {
        seen.push({ path, options });
        return new Response(JSON.stringify({ status: 'success', business_roles: [] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        });
    };
    const prepared = prepareProbe({ method: 'GET', url: endpoint, query: [], headers: [], payload: '' });
    const response = await hostFetch(prepared.path, prepared.init);
    assert.equal(response.status, 200);
    assert.equal(await response.json().then((body) => body.status), 'success');
    assert.equal(seen[0].options.credentials, 'same-origin');
    assert.equal(seen[0].options.headers.get('Cookie'), null);
    assert.equal(seen[0].path, endpoint);
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
        const mutation = prepareProbe({
            method, url: endpoint, query: [], headers: [], payload: '{"ok":true}',
        });
        await hostFetch(mutation.path, mutation.init);
    }
    for (const call of seen.slice(1)) assert.equal(call.options.headers.get('X-CSRF-Token'), 'csrf-token');
});

test('absolute and protocol-relative URLs are not fetched', () => {
    let calls = 0;
    globalThis.fetch = async () => {
        calls += 1;
        return new Response('');
    };
    for (const url of ['https://example.com/api', 'http://example.com', '//example.com/api', 'javascript:alert(1)']) {
        assert.throws(() => prepareProbe({ method: 'GET', url, query: [], headers: [], payload: '' }));
        assert.throws(() => hostFetch(url));
    }
    assert.equal(calls, 0);
});
