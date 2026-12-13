// Reads non-empty, non-comment patterns from .dockerignore.
import { readFileSync } from 'node:fs';

export function readDockerignore() {
    return readFileSync('.dockerignore', 'utf8')
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('#'));
}
