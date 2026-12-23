// CI と Release が、ビルドしたテーマ zip をサイトへ配ってよいかを決めるために使う。
// gscan はフォントや画像の中身を見ないので、壊れたファイルや入れ忘れをここで止める。

import {execFileSync} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const REQUIRED_DIRS = ['assets', 'locales', 'partials'];

function listFiles(dir, base = dir) {
    return readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
        const fullPath = path.join(dir, entry.name);
        return entry.isDirectory() ? listFiles(fullPath, base) : [path.relative(base, fullPath)];
    });
}

function listRequiredFiles(themeDir) {
    const templates = readdirSync(themeDir).filter(name => name.endsWith('.hbs'));
    const assets = REQUIRED_DIRS
        .filter(dir => existsSync(path.join(themeDir, dir)))
        .flatMap(dir => listFiles(path.join(themeDir, dir), themeDir));

    // zip を作る glob はドットで始まるファイルを含めない
    return ['package.json', ...templates, ...assets].filter(file => !path.basename(file).startsWith('.'));
}

export function compareThemeFiles({themeDir, extractedDir}) {
    const zipped = listFiles(extractedDir);
    const zippedSet = new Set(zipped);

    return {
        broken: zipped.filter((file) => {
            const source = path.join(themeDir, file);
            return !existsSync(source) || !readFileSync(source).equals(readFileSync(path.join(extractedDir, file)));
        }),
        missing: listRequiredFiles(themeDir).filter(file => !zippedSet.has(file))
    };
}

export function verifyThemeZip({themeDir, zipPath}) {
    const extractedDir = mkdtempSync(path.join(os.tmpdir(), 'theme-zip-'));

    try {
        execFileSync('unzip', ['-q', zipPath, '-d', extractedDir]);
        return compareThemeFiles({themeDir, extractedDir});
    } finally {
        rmSync(extractedDir, {recursive: true, force: true});
    }
}

function main() {
    const themeDir = process.cwd();
    const {name} = JSON.parse(readFileSync(path.join(themeDir, 'package.json'), 'utf8'));
    const zipPath = path.join(themeDir, 'dist', `${name}.zip`);
    const {broken, missing} = verifyThemeZip({themeDir, zipPath});

    if (broken.length > 0) {
        throw new Error(`zip の中のファイルが元のファイルと違います:\n${broken.join('\n')}`);
    }
    if (missing.length > 0) {
        throw new Error(`zip に入っていないファイルがあります:\n${missing.join('\n')}`);
    }

    console.log(`dist/${name}.zip の中身は元のファイルと同じです`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        main();
    } catch (err) {
        console.error(err.message);
        process.exit(1);
    }
}
