// Checks that the favicon referenced by index.html is actually emitted into
// dist/ (otherwise every page load logs a 404).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readDist } from './dist.mjs';

let html;

before(() => {
    html = readDist('index.html');
});

test('every <link rel="icon"> points at a file in dist/', () => {
    const hrefs = [...html.matchAll(/<link[^>]*rel="icon"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
    for (const href of hrefs) {
        assert.ok(existsSync(`dist${href}`), `icon ${href} is missing from dist/`);
    }
});
