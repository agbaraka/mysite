// Guards the Caddyfile-based Docker serving setup and CI Docker build check
// (issue #41).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from 'js-yaml';

const caddyfile = readFileSync('Caddyfile', 'utf8');
const dockerfile = readFileSync('Dockerfile', 'utf8');
const dockerignore = readFileSync('.dockerignore', 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
const ci = load(readFileSync('.github/workflows/ci.yml', 'utf8'));

test('Caddyfile enables zstd/gzip compression, asset caching, and security headers', () => {
    assert.match(caddyfile, /^:80\s*\{/m);
    assert.match(caddyfile, /^\s+root \* \/srv$/m);
    assert.match(caddyfile, /^\s+encode zstd gzip$/m);
    assert.match(
        caddyfile,
        /^\s+header \/assets\/\* Cache-Control "public, max-age=31536000, immutable"$/m,
    );
    assert.match(caddyfile, /^\s+X-Content-Type-Options nosniff$/m);
    assert.match(caddyfile, /^\s+Referrer-Policy strict-origin-when-cross-origin$/m);
    assert.match(caddyfile, /^\s+-Server$/m);
    assert.match(caddyfile, /^\s+file_server$/m);
});

test('Dockerfile copies, validates, and runs Caddy with the Caddyfile', () => {
    assert.match(dockerfile, /^COPY Caddyfile \/etc\/caddy\/Caddyfile$/m);
    assert.match(dockerfile, /^RUN caddy validate --config \/etc\/caddy\/Caddyfile\b/m);
    assert.match(dockerfile, /"caddy",\s*"run",\s*"--config",\s*"\/etc\/caddy\/Caddyfile"/);
    assert.doesNotMatch(dockerfile, /caddy.*file-server/);
});

test('.dockerignore keeps Caddyfile in the build context and excludes dist/', () => {
    assert.ok(!dockerignore.includes('Caddyfile'));
    assert.ok(dockerignore.includes('dist/'));
});

test('CI workflow builds the Docker image without pushing', () => {
    const steps = ci.jobs.ci.steps;
    const buildStep = steps.find((step) => step.uses?.startsWith('docker/build-push-action@'));
    assert.ok(buildStep, 'missing docker/build-push-action step in .github/workflows/ci.yml');
    assert.equal(buildStep.with.push, false);
    assert.equal(buildStep.with['cache-from'], 'type=gha');
});
