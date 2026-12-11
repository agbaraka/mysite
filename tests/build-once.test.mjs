// `pnpm test` builds dist/ once, then every test file reads it. This guard
// keeps it that way: per-file `pnpm build` calls forced serial execution
// (--test-concurrency=1) and rebuilt the whole site for every test file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'));

test('pnpm test builds dist/ once before running the tests', () => {
    assert.match(
        scripts.test,
        /^pnpm build && node --test\b/,
        'the test script should build once, then run node --test',
    );
    assert.doesNotMatch(
        scripts.test,
        /--test-concurrency|--concurrency/,
        'tests only read dist/, so they should not need serial execution',
    );
});

test('no test file builds dist/ itself', () => {
    const buildCall = /execSync\(\s*['"]pnpm build/;
    const builders = readdirSync('tests')
        .filter((file) => file.endsWith('.test.mjs'))
        .filter((file) => buildCall.test(readFileSync(`tests/${file}`, 'utf8')));
    assert.deepEqual(builders, [], 'remove per-file builds; pnpm test builds once');
});
