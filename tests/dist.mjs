// Reads the built site from dist/. `pnpm test` builds dist/ once before the
// test files run; when running a test file directly, run `pnpm build` first.
import { existsSync, readFileSync, readdirSync } from 'node:fs';

function distPath(path) {
    const file = `dist/${path}`;
    if (!existsSync(file)) {
        throw new Error(`${file} not found: run \`pnpm build\` first (\`pnpm test\` does this for you)`);
    }
    return file;
}

export function readDist(path) {
    return readFileSync(distPath(path), 'utf8');
}

export function readDistCss() {
    return readdirSync(distPath('assets'))
        .filter((f) => f.endsWith('.css'))
        .map((f) => readDist(`assets/${f}`))
        .join('\n');
}
