// Guards the Caddyfile-based Docker serving setup and CI Docker build check
// (issue #41).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from 'js-yaml';
import { readDockerignore } from './dockerignore.mjs';

const caddyfile = readFileSync('Caddyfile', 'utf8');
const dockerfile = readFileSync('Dockerfile', 'utf8');
const dockerignore = readDockerignore();
const ci = load(readFileSync('.github/workflows/ci.yml', 'utf8'));

test('Caddyfile configures compression, asset caching, and security headers', () => {
    for (const directive of [
        'encode zstd gzip',
        'header /assets/* Cache-Control "public, max-age=31536000, immutable"',
        'X-Content-Type-Options nosniff',
        'Referrer-Policy strict-origin-when-cross-origin',
        '-Server',
        'file_server',
    ]) {
        assert.ok(caddyfile.includes(directive), `missing directive: ${directive}`);
    }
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

test('CI workflow builds the Docker image without pushing using GHA cache', () => {
    const steps = ci.jobs.ci.steps;
    const buildStep = steps.find((step) => step.uses?.startsWith('docker/build-push-action@'));
    assert.ok(buildStep, 'missing docker/build-push-action step in .github/workflows/ci.yml');
    assert.equal(buildStep.with.push, false);
    assert.equal(buildStep.with['cache-from'], 'type=gha');
    assert.match(buildStep.with['cache-to'] ?? '', /^type=gha\b/);
});
