import assert from 'node:assert/strict';
import {cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {compareThemeFiles} from './verify-theme-zip.mjs';

const FONT = Buffer.from([0x77, 0x4f, 0x46, 0x32, 0xff, 0xfe, 0x80]);

function createTheme(t) {
    const root = mkdtempSync(path.join(os.tmpdir(), 'verify-theme-zip-'));
    t.after(() => rmSync(root, {recursive: true, force: true}));

    const themeDir = path.join(root, 'theme');
    mkdirSync(path.join(themeDir, 'assets/fonts'), {recursive: true});
    writeFileSync(path.join(themeDir, 'package.json'), '{"name":"example"}');
    writeFileSync(path.join(themeDir, 'post.hbs'), '{{content}}');
    writeFileSync(path.join(themeDir, 'assets/fonts/a.woff2'), FONT);

    const extractedDir = path.join(root, 'extracted');
    cpSync(themeDir, extractedDir, {recursive: true});

    return {themeDir, extractedDir};
}

test('中身が同じなら、壊れたファイルも足りないファイルもない', (t) => {
    assert.deepEqual(compareThemeFiles(createTheme(t)), {broken: [], missing: []});
});

test('UTF-8 の文字列として読み書きされたフォントを、壊れたファイルとして返す', (t) => {
    const theme = createTheme(t);
    writeFileSync(path.join(theme.extractedDir, 'assets/fonts/a.woff2'), FONT.toString('utf8'));

    assert.deepEqual(compareThemeFiles(theme).broken, ['assets/fonts/a.woff2']);
});

test('zip に入っていないテンプレートとアセットを返す', (t) => {
    const theme = createTheme(t);
    rmSync(path.join(theme.extractedDir, 'post.hbs'));
    rmSync(path.join(theme.extractedDir, 'assets'), {recursive: true});

    assert.deepEqual(compareThemeFiles(theme).missing, ['post.hbs', 'assets/fonts/a.woff2']);
});

test('ドットで始まるファイルは、zip になくてもよい', (t) => {
    const theme = createTheme(t);
    writeFileSync(path.join(theme.themeDir, 'assets/.DS_Store'), '');

    assert.deepEqual(compareThemeFiles(theme).missing, []);
});
