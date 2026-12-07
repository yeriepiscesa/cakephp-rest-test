import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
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
