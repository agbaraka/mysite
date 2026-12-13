// Regression tests for #32: particles.js is replaced with a zero-dependency
// canvas hero animation that respects prefers-reduced-motion, scales down on
// small screens, pauses when hidden/off-screen, and has no dead config.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { readDist } from './dist.mjs';

let html;
let bundle;
let pkg;

before(() => {
    html = readDist('index.html');
    const src = html.match(/<script type="module"[^>]*src="([^"]+)"/)?.[1];
    assert.ok(src && existsSync(`dist${src}`), `built module script missing from dist/: ${src}`);
    bundle = readFileSync(`dist${src}`, 'utf8');
    pkg = JSON.parse(readFileSync('package.json', 'utf8'));
});

function runBundle({
    width = 1280,
    height = 300,
    devicePixelRatio = 1,
    reducedMotion = false,
    coarsePointer = false,
} = {}) {
    const appended = [];
    const canvases = [];
    const motionListeners = [];
    const docListeners = new Map();
    const rafQueue = new Map();
    let nextRafId = 1;
    let rafCalls = 0;
    let cancelRafCalls = 0;
    let intersectionCallback = null;

    function createCanvas() {
        const stats = { arcs: 0, strokes: 0, clears: 0, removed: false, setTransformArgs: null };
        const canvas = {
            style: {},
            width: 0,
            height: 0,
            stats,
            getBoundingClientRect: () => ({ left: 0, top: 0, width, height }),
            getContext() {
                return {
                    lineWidth: 1,
                    fillStyle: '',
                    strokeStyle: '',
                    setTransform(...args) {
                        stats.setTransformArgs = args;
                    },
                    clearRect() {
                        stats.clears++;
                    },
                    beginPath() {},
                    arc() {
                        stats.arcs++;
                    },
                    fill() {},
                    moveTo() {},
                    lineTo() {},
                    stroke() {
                        stats.strokes++;
                    },
                };
            },
            remove() {
                stats.removed = true;
                const idx = appended.indexOf(canvas);
                if (idx !== -1) appended.splice(idx, 1);
            },
        };
        canvases.push(canvas);
        return canvas;
    }

    const parentListeners = new Map();
    const parentElement = {
        addEventListener(type, fn) {
            if (!parentListeners.has(type)) parentListeners.set(type, new Set());
            parentListeners.get(type).add(fn);
        },
        removeEventListener(type, fn) {
            parentListeners.get(type)?.delete(fn);
        },
    };

    const container = {
        clientWidth: width,
        clientHeight: height,
        offsetWidth: width,
        offsetHeight: height,
        parentElement,
        appendChild(el) {
            appended.push(el);
            return el;
        },
    };

    const context = {
        console,
        Math,
        devicePixelRatio,
        document: {
            hidden: false,
            getElementById(id) {
                return id === 'hero-particles' ? container : null;
            },
            createElement(tag) {
                if (tag === 'link') return { relList: { supports: () => true } };
                if (tag === 'canvas') return createCanvas();
                return {};
            },
            addEventListener(type, fn) {
                if (!docListeners.has(type)) docListeners.set(type, new Set());
                docListeners.get(type).add(fn);
            },
            removeEventListener(type, fn) {
                docListeners.get(type)?.delete(fn);
            },
        },
        matchMedia(query) {
            if (query === '(prefers-reduced-motion: reduce)') {
                return {
                    matches: reducedMotion,
                    addEventListener(type, fn) {
                        if (type === 'change') motionListeners.push(fn);
                    },
                };
            }
            if (query === '(pointer: coarse)') {
                return { matches: coarsePointer };
            }
            return { matches: false };
        },
        IntersectionObserver: class {
            constructor(cb) {
                intersectionCallback = cb;
            }
            observe() {}
            disconnect() {}
        },
        ResizeObserver: class {
            observe() {}
            disconnect() {}
        },
        MutationObserver: class {
            observe() {}
        },
        addEventListener() {},
        removeEventListener() {},
        requestAnimationFrame(cb) {
            rafCalls++;
            const id = nextRafId++;
            rafQueue.set(id, cb);
            return id;
        },
        cancelAnimationFrame(id) {
            cancelRafCalls++;
            rafQueue.delete(id);
        },
    };
    context.window = context;

    vm.runInNewContext(`"use strict";\n${bundle}`, context);

    return {
        appended,
        canvases,
        stepFrame(timestamp = 16) {
            const entries = [...rafQueue.entries()];
            rafQueue.clear();
            for (const [, cb] of entries) cb(timestamp);
        },
        setReducedMotion(matches) {
            for (const fn of motionListeners) fn({ matches });
        },
        setIntersecting(isIntersecting) {
            intersectionCallback?.([{ isIntersecting }]);
        },
        setHidden(hidden) {
            context.document.hidden = hidden;
            for (const fn of docListeners.get('visibilitychange') ?? []) fn();
        },
        get rafCalls() {
            return rafCalls;
        },
        get cancelRafCalls() {
            return cancelRafCalls;
        },
        get pendingRafCount() {
            return rafQueue.size;
        },
    };
}

test('dist/index.html has no cdnjs scripts and marks hero particles decorative', () => {
    assert.doesNotMatch(html, /cdnjs/i);
    assert.doesNotMatch(html, /particles-js/);
    assert.match(html, /<div\b[^>]*id="hero-particles"[^>]*aria-hidden="true"/);
});

test('particles.js dependency and dead config are removed', () => {
    assert.equal(pkg.dependencies?.['particles.js'], undefined, 'particles.js should not be in dependencies');
    assert.equal(pkg.devDependencies?.['particles.js'], undefined, 'particles.js should not be in devDependencies');
    assert.doesNotMatch(bundle, /particlesJS|deepExtend|config_demo|img\/github\.svg/);
});

test('built bundle initializes and renders particles in strict mode', () => {
    const env = runBundle({ width: 1280, height: 300 });

    assert.equal(env.appended.length, 1, 'should append one canvas');
    assert.equal(env.pendingRafCount, 1, 'should schedule animation frame');

    env.stepFrame(16);
    assert.ok(env.canvases[0].stats.arcs >= 20, 'should draw desktop particles');
    assert.ok(env.canvases[0].stats.clears === 1, 'should clear canvas each frame');
    assert.equal(env.pendingRafCount, 1, 'should schedule next frame');
});

test('skips canvas and animation when prefers-reduced-motion: reduce is set', () => {
    const env = runBundle({ reducedMotion: true });

    assert.equal(env.appended.length, 0, 'should not create canvas under reduced motion');
    assert.equal(env.rafCalls, 0, 'should not schedule animation frames under reduced motion');
});

test('stops and restarts cleanly when prefers-reduced-motion changes dynamically', () => {
    const env = runBundle({ reducedMotion: false });
    assert.equal(env.appended.length, 1);
    assert.equal(env.pendingRafCount, 1);

    env.setReducedMotion(true);
    assert.equal(env.appended.length, 0, 'canvas should be removed when reduced motion turns on');
    assert.equal(env.pendingRafCount, 0, 'animation loop should stop when reduced motion turns on');
    assert.ok(env.cancelRafCalls >= 1, 'should cancel pending animation frame');

    env.setReducedMotion(false);
    assert.equal(env.appended.length, 1, 'canvas should be re-created when reduced motion turns off');
    assert.equal(env.pendingRafCount, 1, 'animation loop should resume when reduced motion turns off');
});

test('uses fewer particles on small screens and caps devicePixelRatio at 2', () => {
    const desktop = runBundle({ width: 1280, height: 300, devicePixelRatio: 1 });
    desktop.stepFrame(16);

    const mobile = runBundle({ width: 390, height: 350, devicePixelRatio: 3, coarsePointer: true });
    mobile.stepFrame(16);

    assert.ok(
        mobile.canvases[0].stats.arcs < desktop.canvases[0].stats.arcs,
        `expected fewer particles on mobile (${mobile.canvases[0].stats.arcs}) than desktop (${desktop.canvases[0].stats.arcs})`,
    );
    assert.ok(mobile.canvases[0].stats.arcs <= 24, 'mobile particle count should stay capped');
    assert.equal(mobile.canvases[0].width, 390 * 2, 'canvas backing store should cap DPR at 2');
    assert.equal(mobile.canvases[0].height, 350 * 2, 'canvas backing store should cap DPR at 2');
});

test('pauses animation when hero scrolls off-screen or tab is hidden', () => {
    const env = runBundle();
    assert.equal(env.pendingRafCount, 1);

    env.setIntersecting(false);
    assert.equal(env.pendingRafCount, 0, 'should pause when hero leaves viewport');

    env.setIntersecting(true);
    assert.equal(env.pendingRafCount, 1, 'should resume when hero re-enters viewport');

    env.setHidden(true);
    assert.equal(env.pendingRafCount, 0, 'should pause when document becomes hidden');

    env.setHidden(false);
    assert.equal(env.pendingRafCount, 1, 'should resume when document becomes visible');
});
