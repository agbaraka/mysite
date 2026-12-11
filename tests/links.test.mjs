// Checks that the social links in the built dist/index.html match the URLs in
// data.yml (catches empty or mistyped template bindings).
// `pnpm test` builds dist/ once before any test runs.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from 'js-yaml';

let html;
const { resource } = load(readFileSync('data.yml', 'utf8'));

before(() => {
    html = readFileSync('dist/index.html', 'utf8');
});

test('built page has no empty href attributes', () => {
    assert.equal(html.match(/href=""/g)?.length ?? 0, 0);
});

for (const key of ['github', 'twitter', 'linkedin']) {
    test(`links to resource.${key} from data.yml`, () => {
        assert.ok(html.includes(`href="${resource[key]}"`), `missing href="${resource[key]}"`);
    });
}
