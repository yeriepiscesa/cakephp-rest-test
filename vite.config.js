import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const workDir = path.dirname(fileURLToPath(import.meta.url));
const hostRoot = process.env.REST_TEST_HOST_ROOT || path.resolve(workDir, '../..');
const outputDirectory = process.env.REST_TEST_OUTPUT_DIR || 'webroot/cakephp-rest-test';
const devServerUrl = new URL(process.env.REST_TEST_DEV_SERVER_URL || 'http://localhost:3001');

export default defineConfig({
    base: process.env.NODE_ENV === 'production' ? `/${outputDirectory.replace(/^webroot\//, '')}/` : '/',
    build: {
        manifest: true,
        outDir: path.resolve(hostRoot, outputDirectory),
        emptyOutDir: true,
        rollupOptions: { input: path.resolve(workDir, 'resources/js/app.tsx') },
    },
    server: {
        origin: devServerUrl.origin,
        host: '0.0.0.0',
        port: Number(devServerUrl.port || 3001),
        strictPort: true,
        cors: true,
        hmr: { host: devServerUrl.hostname },
    },
});
