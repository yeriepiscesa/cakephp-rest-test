import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const installer = fileURLToPath(new URL('../bin/rest-test-assets.mjs', import.meta.url));
test('prepare stages a complete workspace and rejects traversal', () => {
    const host = mkdtempSync(path.join(tmpdir(), 'rest-test-'));
    try {
        mkdirSync(path.join(host, 'config'));
        writeFileSync(path.join(host, 'config/paths.php'), '<?php');
        const run = () => spawnSync(process.execPath, [installer, 'prepare'], { cwd: host, encoding: 'utf8' });
        assert.equal(run().status, 0);
        const work = path.join(host, 'resources/cakephp-rest-test');
        for (const file of ['package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.js', 'resources/js/app.tsx']) {
            assert.ok(existsSync(path.join(work, file)), file);
        }
        assert.equal(JSON.parse(readFileSync(path.join(work, 'package.json'))).name, 'cakephp-rest-test');
        assert.equal(run().status, 0);
        writeFileSync(path.join(host, 'config/rest_test_assets.json'), JSON.stringify({ workDirectory: 'resources/../outside' }));
        assert.equal(run().status, 1);
        assert.ok(!existsSync(path.join(host, 'outside')));
    } finally {
        rmSync(host, { recursive: true, force: true });
    }
});

test('update refreshes plugin assets and installs only when dependencies changed', () => {
    const host = mkdtempSync(path.join(tmpdir(), 'rest-test-'));
    try {
        mkdirSync(path.join(host, 'config'));
        writeFileSync(path.join(host, 'config/paths.php'), '<?php');
        const binDir = path.join(host, 'fake-bin');
        mkdirSync(binDir);
        const log = path.join(host, 'npm.log');
        writeFileSync(path.join(binDir, 'npm'), `#!/usr/bin/env node
const { appendFileSync, mkdirSync } = require('node:fs');
appendFileSync(process.env.NPM_LOG, process.argv.slice(2).join(' ') + '\\n');
if (process.argv[2] === 'ci') mkdirSync('node_modules', { recursive: true });
`);
        chmodSync(path.join(binDir, 'npm'), 0o755);
        const env = { ...process.env, PATH: `${binDir}${path.delimiter}${process.env.PATH}`, NPM_LOG: log };
        const run = (command) => spawnSync(process.execPath, [installer, command], { cwd: host, encoding: 'utf8', env });
        const work = path.join(host, 'resources/cakephp-rest-test');

        assert.equal(run('update').status, 0);
        assert.ok(existsSync(path.join(work, 'resources/js/app.tsx')));
        assert.equal(readFileSync(log, 'utf8'), 'ci\nrun build\n');

        writeFileSync(log, '');
        assert.equal(run('update').status, 0);
        assert.equal(readFileSync(log, 'utf8'), 'run build\n');

        writeFileSync(log, '');
        writeFileSync(path.join(work, 'package-lock.json'), '{"changed":true}\n');
        assert.equal(run('update').status, 0);
        assert.equal(readFileSync(log, 'utf8'), 'ci\nrun build\n');

        writeFileSync(path.join(host, 'config/rest_test_assets.json'), JSON.stringify({ workDirectory: 'resources/../outside' }));
        assert.equal(run('update').status, 1);
        assert.ok(!existsSync(path.join(host, 'outside')));
    } finally {
        rmSync(host, { recursive: true, force: true });
    }
});
