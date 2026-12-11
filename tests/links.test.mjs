// Checks that the social links in the built dist/index.html match the URLs in
// data.yml (catches empty or mistyped template bindings).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from 'js-yaml';
import { readDist } from './dist.mjs';

let html;
const { resource } = load(readFileSync('data.yml', 'utf8'));

before(() => {
    html = readDist('index.html');
});

test('built page has no empty href attributes', () => {
    assert.equal(html.match(/href=""/g)?.length ?? 0, 0);
});

for (const key of ['github', 'twitter', 'linkedin']) {
    test(`links to resource.${key} from data.yml`, () => {
        assert.ok(html.includes(`href="${resource[key]}"`), `missing href="${resource[key]}"`);
    });
}
