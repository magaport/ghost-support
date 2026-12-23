# Unelash テーマ開発フロー

## Requirements

- **Node.js**: `.node-version` の版（Unleash 本体と同じ版に揃える）
- **パッケージマネージャ**: pnpm（版は `package.json` の `packageManager`）
- **ローカルの Ghost 環境**: 開発モード
  - 通常は `content/themes/<your-theme>` 配下にテーマを配置（またはシンボリックリンク）

---

## テーマの基本構成

```
/partials        # パーシャル（共通断片）
/assets          # CSS/JS/画像（生成物は /assets/built/）
/locales         # 多言語（必要に応じて）
*.hbs            # テンプレート（index.hbs, post.hbs など）
package.json     # テーマのメタ情報・カスタム設定
```

- Handlebars でテンプレート構築（例: `{{> "header"}}` でパーシャル読込）
- [公式の Theme API / Helpers 一覧](https://docs.ghost.org/themes/contexts)を随時参照

---

## 開発フロー（Development）

### 1) 依存インストール

```bash
pnpm install
```

### 2) 開発サーバ（アセット監視・ビルド）

```bash
pnpm dev
```

- `assets/css/`（あるいは `src/`）の変更を監視し、`assets/built/` へ自動ビルド
- Gulp / Rollup / esbuild などはプロジェクトの `package.json` に準拠

### 3) テーマの反映

- ローカル Ghost の `content/themes/<your-theme>` に配置（または symlink）
- Ghost 再起動後、管理画面 → **Design & branding** からテーマ選択

> 既存プロジェクトで `ghost/core/content/themes` 以下を直接置換する運用の場合は、環境更新時の衝突や追従コストに注意。標準の `content/themes` 配下運用が推奨です。

---

## 検証（Validation）

テーマの品質・互換性は **gscan** でチェックできます。

```bash
# ビルドして、ディレクトリを検証
pnpm test

# zip を検証
pnpm exec gscan -z dist/<theme-name>.zip
```

- エラー（Fatal）はアップロード時にもブロックされます
- 警告（Warning）は非推奨 API 等の早期検知に有効

PR では `.github/workflows/test.yml` が、ビルド、gscan、zip の中身と元のファイルの突き合わせを行う。
gscan はフォントや画像が壊れた zip も合格にするため、突き合わせを別に行っている。手元では次で確かめる。

```bash
pnpm zip
pnpm test:zip
```

---

## 翻訳（locales）

`locales-local/` があるテーマでは、ビルドがフォーク元の共通の翻訳と `locales-local/` をまとめて `locales/` に書き出す。
日本語は共通の翻訳にないので `locales-local/ja.json` に書く。`locales/` は直接編集しない。

`locales-local/` がないテーマでは、`locales/ja.json` を直接編集する。

---

## パッケージング & デプロイ

### 配布用 ZIP 作成

```bash
pnpm zip  # dist/<theme-name>.zip に出力（プロジェクトの script 前提）
```

### 反映方法

- **管理画面アップロード**: Settings → Design & branding → Change theme → **Upload theme** → **Activate**
- **Admin API**: `POST /ghost/api/admin/themes/upload`（CI/CD からの自動反映に最適）
  - マルチパートで `file=@dist/<theme-name>.zip` を送信

---

## Release とプレビュー反映（GitHub Actions）

`.github/workflows/theme-release.yml` が Release の作成とプレビューサイトへの反映を担う。

ワークフローから呼ぶスクリプト（`.github/scripts/`）のテストは次で実行する。

```bash
pnpm test:workflow
```

`.node-version` の Node が必要（`node --test` のグロブ指定は Node 21 以降でのみ動く）。

### テーマ名とタグの規則

ブランチ名 = `package.json` の `name` = Release タグの接頭辞、という規則で統一している。
`package.json` の `version` = Release タグの版（`<name>-v<X.Y.Z>` の `X.Y.Z`）も同じく揃える。Ghost 管理画面は `version` をテーマの版として表示するため、ずれると別の版が入っているように見える。
`name` はそのまま zip 名になる（`gulpfile.js` が `package.json` の `name` を zip 名にするため）。

このブランチの `name` は `unleash-source` なので、タグは `unleash-source-v<X.Y.Z>`、zip は `dist/unleash-source.zip` になる。

### Release を作る

先に `unleash-source` ブランチで `package.json` の `version` を Release の版に上げてコミットする。

```bash
git switch unleash-source
git pull
# package.json の "version" を 1.0.0 に書き換える
git commit -am "chore: unleash-source の version を 1.0.0 にする"
git push
```

次に Release を作る。GitHub の Releases で `Draft a new release` を開き、`Choose a tag` で `unleash-source-v1.0.0` を新規作成し、`Generate release notes` を押して `Publish release` する。
`Target` は既定でデフォルトブランチ（`main`）になっているため、`unleash-source` に変える。
publish した時点でタグが作られ、ワークフローがそのタグの指すコミットをビルドして `unleash-source.zip` を同じ Release に添付する。
Release の名前と本文は UI で作ったものがそのまま残る。

添付は zip 1ファイルだけで、Unleash 側の構築ワークフローはこれを `*.zip` で取得する。
publish から添付が終わるまでは asset がない状態になるため、Release の zip を使うのは Actions の完了後にする。

タグを直接 push しても Release はできる。この場合はワークフローが Release を作り、本文は自動生成される。

```bash
git tag unleash-source-v1.0.0
git push origin unleash-source-v1.0.0
```

先頭以外のコミットをリリースするときは、コミットを指定して打つ。

```bash
git tag unleash-source-v1.0.0 <commit>
git push origin unleash-source-v1.0.0
```

接頭辞と `name`、または版と `version` が一致しない場合はワークフローが失敗し、zip は添付されない。

ワークフローファイルはタグが指すコミットに含まれるものが使われるため、テーマを開発する各ブランチに同一内容で置いている。

### ワークフローが失敗したとき

`タグの接頭辞 "<prefix>" は package.json の name "<name>" と同じである必要があります` が出た場合は、別ブランチのコミットにタグを打っている。

`タグの版 "<X.Y.Z>" は package.json の version "<version>" と同じである必要があります` が出た場合は、`version` を上げる前のコミットにタグを打っている。
下の手順で Release とタグを消し、`version` を上げたコミットに打ち直す。

ビルドや添付で失敗したときは、原因を直してから run を再実行する。Release とタグはそのまま残る。

```bash
gh run list --repo magaport/ghost-support
gh run rerun <run-id> --repo magaport/ghost-support
```

タグを打つコミットを間違えたときは、Release とタグを消してから作り直す。

```bash
gh release delete <tag> --repo magaport/ghost-support --cleanup-tag --yes
```

### 既存サイトへ反映する

Release の `unleash-source.zip` を管理画面からアップロードする。
有効化中のテーマと同名の zip はその場で差し替わり、カスタムテーマ設定も保持されるため activate の切り替えは要らない。

### プレビューサイトへ反映する

Actions 画面で **Theme Release** を選び、ブランチを指定して手動実行する。
そのブランチをビルドしてプレビューサイトへ upload → activate する。Release は作らない。

Environment `preview` に Secrets `PREVIEW_URL` と `PREVIEW_ADMIN_API_KEY`（プレビューサイトのカスタム統合の Admin API キー）を登録する。
任意のブランチを手動実行できる以上、このジョブは Admin API キーを持つため、必要なら Environment の protection rules で承認や実行可能ブランチを制限する。

---

## カスタム設定（Theme Custom Settings）

`package.json` の `config` セクションで、テーマ独自の設定 UI を管理画面に表示できます。

- 例: カラースキーム、ロゴ画像、レイアウト切替、トグル／セレクト等
- 編集した値はテンプレート内で `@site` / `@custom` 経由で参照

雛形例：

```json
{
  "name": "your-theme",
  "config": {
    "posts_per_page": 25,
    "custom": {
      "brand_color": {
        "type": "color",
        "title": "Brand Color",
        "default": "#111827"
      },
      "show_featured": {
        "type": "boolean",
        "title": "Show Featured Section",
        "default": true
      }
    }
  }
}
```

テンプレート参照例：

```hbs
<style>
  :root { --brand: {{@custom.brand_color}}; }
</style>
{{#if @custom.show_featured}}
  {{> "featured"}}
{{/if}}
```

---

## EC連携のURL設定

EC の各サービス（mp-fms-js / mp-fms-cart / mp-base-api / mp-tkm / mp-medusa）の URL は、テーマが実行時のオリジンから決めます。
サイトごとの設定ファイルはなく、zip はどのサイトでもそのまま使えます。

| 値 | サービス | デプロイ先 | ローカル開発 |
| --- | --- | --- | --- |
| `MP_FMS_JS_URL` | mp-fms-js | `<origin>/fms-js` | `http://localhost:18081` |
| `MP_FMS_CART_URL` | mp-fms-cart | `<origin>/cart` | `http://localhost:18083` |
| `MP_BASE_API_URL` | mp-base-api | `<origin>`（`servicePath` 配下） | `http://localhost:18082` |
| `MP_TKM_URL` | mp-tkm | `<origin>/tkm` | `http://localhost:18080` |
| `MP_MEDUSA_URL` | mp-medusa | `<origin>`（`/store/` `/admin/` `/fms/` `/uploads/`） | `http://localhost:9000` |

デプロイ先では nginx が全サービスをサイトと同一オリジンの固定パスへ集約します（Unleash の `unleash/docker/nginx.snippets/ec-sns.locations.conf`）。

オリジンが `localhost` / `127.0.0.1` のときだけ、個別ポートの Vite dev サーバーへ直接つなぎます。
ポートは Unleash の `unleash/docker/compose.ec.dev.yml` の既定値と対応しているため、ポートを変えて起動した場合はテーマ側（`assets/js/ec-init.js`）も直す必要があります。

EC を使わないサイトでは `@custom.fms_api_key` が空のため、`partials/components/ec-init.hbs` は何も出力しません。

---

## ルーティング（routes.yaml）

- トップページ差替え／コレクション／チャンネルの定義を `routes.yaml` で管理
- 管理画面 → Labs（あるいは設定画面）からアップロード

例：

```yaml
routes:
  /: home

collections:
  /blog/:
    permalink: /blog/{slug}/
    template: index

taxonomies:
  tag: /tag/{slug}/
  author: /author/{slug}/
```

---

## Production 運用の指針

- サポート対象の **Node LTS** で Ghost を稼働
- 反映前に `gscan` を継続的に実行（CI で PR ごとに Gate）
- 反映は **管理画面アップロード** か **Admin API**（CI/CD）
- 破壊的変更（Helper の仕様変更等）がある Ghost へのアップグレード時は、先にステージングで検証

---

## 参考リンク（開発者向け）

- [テーマ構造 / Theme API / Helpers](https://docs.ghost.org/themes)
- [Ghost-CLI（ローカル／本番のセットアップ）](https://github.com/magaport/Unleash/blob/magaco-foods/docs/Unleash%E3%81%AE%E3%83%AD%E3%83%BC%E3%82%AB%E3%83%AB%E7%92%B0%E5%A2%83%E6%A7%8B%E7%AF%89%E6%89%8B%E9%A0%86.md)
- [ルーティング（`routes.yaml`）](https://docs.ghost.org/themes/routing)
- [gscan（テーマ検証）](https://docs.ghost.org/themes/gscan)

---

## ライセンス

- 公式テーマ（Casper 等）は **MIT License**。
- 自作テーマはプロジェクト要件に合わせ、`package.json` の `license` も整備。

---

## 補足ドキュメント

- **メールテンプレートのカスタマイズ方法**: `CustomizeMailTemplate.md`

---
