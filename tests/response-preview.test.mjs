import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(new URL('../../../resources/cakephp-rest-test/package.json', import.meta.url));
const ts = require('typescript');
const source = await readFile(new URL('../resources/js/response-preview.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { HTML_EXCERPT_LENGTH, htmlPreviewDocument, responseFormat } = await import(
    `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`
);

test('response formats use the declared media type', () => {
    assert.equal(responseFormat('Text/HTML; charset=UTF-8'), 'html');
    assert.equal(responseFormat('application/xhtml+xml'), 'html');
    assert.equal(responseFormat('application/problem+json; charset=utf-8'), 'json');
    assert.equal(responseFormat(''), 'json');
    assert.equal(responseFormat('text/plain'), 'text');
});

test('HTML preview puts its resource policy first and bounds the document body', () => {
    const excerpt = 'x'.repeat(HTML_EXCERPT_LENGTH);
    const document = htmlPreviewDocument(`${excerpt}tail beyond the excerpt`);
    assert.match(document, /^<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none';/);
    assert.ok(document.endsWith(excerpt));
    assert.ok(!document.includes('tail beyond the excerpt'));
});
