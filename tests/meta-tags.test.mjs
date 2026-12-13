// Regression tests for #37: the page needs search and social metadata, with
// the wording driven by the `site` section in data.yml.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from 'js-yaml';
import { readDist } from './dist.mjs';

let html;
const { site } = load(readFileSync('data.yml', 'utf8'));

before(() => {
    html = readDist('index.html');
});

// Handlebars escapes characters such as `=` and `'` for attribute safety;
// decode them before comparing against the raw values in data.yml.
const decodeEntities = (text) =>
    text
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
        .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>');

const metaContent = (attr, key) => {
    const tag = html.match(new RegExp(`<meta\\b[^>]*\\b${attr}="${key}"[^>]*>`))?.[0];
    assert.ok(tag, `missing <meta ${attr}="${key}">`);
    const content = tag.match(/\bcontent="([^"]*)"/)?.[1];
    assert.ok(content, `<meta ${attr}="${key}"> has no content`);
    return decodeEntities(content);
};

test('data.yml defines the site metadata', () => {
    assert.ok(site, 'missing site section in data.yml');
    for (const key of ['url', 'title', 'description', 'image']) {
        assert.equal(typeof site[key], 'string', `site.${key} must be a string`);
        assert.ok(site[key].trim().length > 0, `site.${key} must not be empty`);
    }
    assert.equal(site.url, 'https://albertshirima.com/');
    assert.match(site.image, /^https:\/\//, 'preview image must be an absolute HTTPS URL');
});

test('page has a meta description from data.yml', () => {
    assert.equal(metaContent('name', 'description'), site.description);
});

test('page has a canonical URL from data.yml', () => {
    const canonical = html.match(/<link\b[^>]*rel="canonical"[^>]*>/)?.[0];
    assert.ok(canonical, 'missing <link rel="canonical">');
    assert.match(canonical, /\bhref="https:\/\/albertshirima\.com\/"/);
});

test('Open Graph tags match data.yml', () => {
    assert.equal(metaContent('property', 'og:title'), site.title);
    assert.equal(metaContent('property', 'og:description'), site.description);
    assert.equal(metaContent('property', 'og:image'), site.image);
    assert.equal(metaContent('property', 'og:url'), site.url);
});

test('Twitter card uses the site metadata', () => {
    assert.equal(metaContent('name', 'twitter:card'), 'summary');
    assert.equal(metaContent('name', 'twitter:title'), site.title);
    assert.equal(metaContent('name', 'twitter:description'), site.description);
    assert.equal(metaContent('name', 'twitter:image'), site.image);
});

test('page title comes from data.yml', () => {
    assert.match(html, new RegExp(`<title>${site.title}</title>`));
});
