import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const require = createRequire(new URL('../../../resources/cakephp-rest-test/package.json', import.meta.url));
const { buildSync } = require('esbuild');
const { outputFiles: [bundle] } = buildSync({
    stdin: {
        contents: ['storage', 'assertions', 'attachments', 'i18n'].map((name) => `export * from './${name}';`).join('\n'),
        resolveDir: fileURLToPath(new URL('../resources/js', import.meta.url)),
    },
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
});
const { addHistory, BODY_LIMIT, emptyLibrary, evaluateAssertions, HISTORY_LIMIT, mergeAttachments, mergeCases,
    mergeHistory, parseLibrary, recordHistory, serializeLibrary, translate } =
    await import(`data:text/javascript;base64,${Buffer.from(bundle.contents).toString('base64')}`);

const draft = {
    method: 'POST', url: '/example', headers: [], query: [], payload: '{}', assertions: [], attachments: [],
};
const probe = {
    id: 1, method: 'POST', url: '/example', headers: [], requestBody: '{}',
    status: 200, contentType: 'application/json', body: '{}', durationMs: 50, size: 2, at: '2026-12-09T00:00:00Z',
};
const user = { id: 'user-1', displayName: 'Example user' };

test('assertions compare HTTP status and own JSON values including null, arrays and objects', () => {
    const body = '{"items":[{"id":1,"data":{"b":null,"a":false}}]}';
    const assertions = [
        { type: 'statusEquals', expected: '200', path: '' },
        { type: 'jsonPathExists', path: '$.items[0].data.b', expected: '' },
        { type: 'jsonPathEquals', path: 'items[0].data', expected: '{"a":false,"b":null}' },
        { type: 'jsonPathEquals', path: '$.items[0].id', expected: '"1"' },
        { type: 'jsonPathExists', path: '$.items[0].constructor', expected: '' },
        { type: 'jsonPathExists', path: '$.items[*]', expected: '' },
        { type: 'jsonPathEquals', path: '$.items[0].id', expected: 'invalid JSON' },
    ];
    assert.deepEqual(evaluateAssertions(assertions, 200, body).map(({ passed }) => passed),
        [true, true, true, false, false, false, false]);
    assert.equal(evaluateAssertions([assertions[1]], 200, 'text')[0].passed, false);
});

test('attachment groups append enabled files and demand re-selection before sending', async () => {
    const file = new File(['hello'], 'hello.txt', { type: 'text/plain' });
    const item = { file, name: file.name, description: 'hello', enabled: true, needsReselect: false };
    const encoded = 'data:text/plain;base64,aGVsbG8=';
    const groups = [{ name: 'documents', files: [item, { ...item, file: undefined, enabled: false }] }];
    const body = await mergeAttachments('{"documents":[{"name":"existing"}],"ready":true}', groups, async () => encoded);
    assert.deepEqual(JSON.parse(body), {
        ready: true, documents: [{ name: 'existing' }, { name: 'hello.txt', description: 'hello', file: encoded }],
    });
    await assert.rejects(mergeAttachments('[]', groups), /JSON object/);
    await assert.rejects(mergeAttachments('{"documents":"existing"}', groups), /requires an array/);
    await assert.rejects(mergeAttachments('{}', [...groups, ...groups]), /unique name/);
    await assert.rejects(mergeAttachments('{}', [{ name: 'documents', files: [{ ...item, file: undefined }] }]),
        /Select a file/);
});

test('storage and version 1 exports redact nested secrets, data URLs, and session headers', () => {
    const file = new File(['hello'], 'hello.txt');
    const encoded = 'data:text/plain;base64,sample-file-chunk';
    const body = JSON.stringify({
        nested: [{ access_token: 'sample-nested-token', file: encoded, keep: 42 }],
        encoded: JSON.stringify({ password: 'sample-embedded-password' }),
        url: '/other?api_key=sample-embedded-key',
    });
    const input = {
        ...draft, url: '/example?PASSWORD=sample-url-password&keep=1#sample-fragment',
        query: [{ name: 'refresh-token', value: 'sample-query-token', enabled: true }],
        headers: [{ name: 'Authorization', value: 'sample-auth', enabled: true }],
        payload: body,
        attachments: [{ name: 'files', files: [{ file, name: 'hello.txt', description: 'hello', enabled: true }] }],
        assertions: [{ type: 'jsonPathEquals', path: '$.nested[0].access_token', expected: '"sample-expected"' }],
    };
    const live = {
        ...probe, body, requestBody: body, url: input.url,
        headers: [{ name: 'x-csrf-token', value: 'sample-csrf' }, { name: 'cookie', value: 'sample-cookie' }],
    };
    const history = [recordHistory(live, input, user)];
    const text = serializeLibrary({ version: 1, history, cases: [{ name: 'Example', draft: input }] });
    assert.doesNotMatch(text, /sample-|data:text/);
    assert.equal(live.body, body);
    assert.equal(live.requestBody, body);
    assert.equal(live.headers[0].value, 'sample-csrf');
    assert.equal(input.attachments[0].files[0].file, file);
    const stored = parseLibrary(text);
    assert.equal(stored.history[0].user.displayName, 'Example user');
    assert.equal(JSON.parse(stored.history[0].body).nested[0].keep, 42);
    assert.equal(JSON.parse(stored.history[0].requestBody).nested[0].file, '[redacted]');
    assert.deepEqual(stored.cases[0].draft.attachments[0].files[0], {
        name: 'hello.txt', description: 'hello', enabled: true, needsReselect: true,
    });
    assert.equal(stored.cases[0].draft.headers[0].enabled, false);
    assert.equal(serializeLibrary(stored), text);
});

test('body limits preserve bounded, sanitized history excerpts and omit opaque bodies', () => {
    const huge = JSON.stringify({ keep: true, cookie: 'hidden', oversized: 'x'.repeat(BODY_LIMIT * 2) });
    const request = { ...draft, payload: huge };
    const item = recordHistory({ ...probe, requestBody: huge, body: '<html>token=hidden</html>' }, request, user);
    assert.ok(item.requestBody.length <= BODY_LIMIT);
    assert.deepEqual(JSON.parse(item.requestBody), { excerpt: { keep: true, cookie: '[redacted]' }, truncated: true });
    assert.match(item.draft.payload, /storage limit/);
    assert.doesNotMatch(item.body, /hidden|html/);
});

test('history retains the newest 50 and imports deduplicate history IDs', () => {
    let history = [];
    const older = recordHistory(probe, draft, user);
    for (let index = 0; index < HISTORY_LIMIT + 1; index += 1) {
        history = addHistory(history, recordHistory({ ...probe, size: index }, draft, user));
    }
    assert.equal(history.length, 50);
    assert.equal(history[0].size, 50);
    assert.equal(history.at(-1).size, 1);
    const olderExport = { ...older, at: '2025-12-09T00:00:00Z' };
    assert.deepEqual(mergeHistory(history, [olderExport, ...history]), history);
    const incoming = parseLibrary(JSON.stringify({ ...emptyLibrary(), history: [...history, olderExport] }));
    assert.equal(incoming.history.length, 50);
});

test('import rejects unsupported versions and malformed or absolute requests', () => {
    assert.throws(() => parseLibrary('{"version":2,"cases":[],"history":[]}'), /version 1/);
    assert.throws(() => parseLibrary('{'), /valid JSON/);
    assert.throws(() => parseLibrary('{"version":1,"cases":[{}],"history":[]}'), /invalid cases/);
    const unsafe = { ...emptyLibrary(), cases: [{ name: 'Import', draft: { ...draft, url: '//example.test' } }] };
    assert.throws(() => parseLibrary(JSON.stringify(unsafe)), /same-origin/);
});

test('merge conflicts keep existing cases without confirmation and add nonconflicting cases', () => {
    const current = [{ name: 'Example', draft }];
    const incoming = parseLibrary(JSON.stringify({ ...emptyLibrary(), cases: [
        { name: ' Example ', draft: { ...draft, url: '/replacement' } },
        { name: 'New', draft },
    ] })).cases;
    assert.deepEqual(mergeCases(current, incoming, false), [...current, incoming[1]]);
    assert.deepEqual(mergeCases(current, incoming, true), incoming);
});

test('tester messages default to English and fall back to their source when missing', () => {
    assert.equal(translate('en-US', 'Save case'), 'Save case');
    assert.equal(translate('id-ID', 'Save case'), 'Simpan kasus');
    assert.equal(translate('id-ID', 'Page {current} of {total}', { current: 2, total: 3 }), 'Halaman 2 dari 3');
    assert.equal(translate('id-ID', 'Untranslated {name}', { name: 'example' }), 'Untranslated example');
});
