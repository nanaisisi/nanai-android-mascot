# ビルド設定リファレンス (Build Configuration)

本文書では、Nanai Android Mascot におけるフロントエンド（Vite / TypeScript / WASM）およびバックエンド（Tauri v2 / Rust）のビルド設定、ビルド時定数・Feature フラグ、検証コマンドについてまとめます。

## 関連設定ファイル

| 領域                 | ファイル                                                 | 主な役割                                                           |
| :------------------- | :------------------------------------------------------- | :----------------------------------------------------------------- |
| フロントエンドビルド | [vite.config.ts](../../../../vite.config.ts)             | Vite 開発サーバー、マルチエントリバンドル、ビルド時定数 (`define`) |
| npm スクリプト       | [package.json](../../../../package.json)                 | WASM ビルド、開発サーバー起動、型チェック、テスト、Lint            |
| グローバル型定義     | [global.d.ts](../../../../ui/ts/global.d.ts)             | `__TARGET_PLATFORM__` や `__CACHELESS_MENU__` 等の宣言             |
| TypeScript 設定      | [tsconfig.json](../../../../tsconfig.json)               | 型チェック対象 (`ui/**/*.ts`, `tests/**/*.ts`)                     |
| Cargo ワークスペース | [Cargo.toml](../../../../Cargo.toml)                     | Rust クレート群のワークスペース定義・共通依存                      |
| Tauri Rust クレート  | [src-tauri/Cargo.toml](../../../../src-tauri/Cargo.toml) | アプリ本体クレート設定・Cargo features (`cacheless-menu` 等)       |
| Tauri アプリ設定     | [tauri.conf.json](../../../../src-tauri/tauri.conf.json) | `beforeDevCommand` / `beforeBuildCommand` / バンドルリソース定義   |
| Tauri 最小配布設定   | [tauri.minimal.conf.json](../../../../src-tauri/tauri.minimal.conf.json) | ninix スタイル最小配布版向けの `--config` オーバーレイ定義         |

---

## フロントエンドビルド設定 (`vite.config.ts`)

### 基本・開発サーバー設定

- **ルート / 出力先**: `root: "ui"`、`base: "./"`、`build.outDir: "../dist"`（`emptyOutDir: true`）。
- **開発サーバー**:
  - ポート `1420`（`strictPort: true`）。[tauri.conf.json](../../../../src-tauri/tauri.conf.json) の `devUrl` (`http://localhost:1420`) と一致させます。
  - `TAURI_DEV_HOST` が設定されている場合は `ws` プロトコル・ポート `1421` で HMR を有効化します。
  - `server.watch.ignored` で `**/src-tauri/**` を監視除外しています。
- **ビルドターゲット・最適化**:
  - `build.target`: Windows は `chrome105`、Android / その他は `safari13`。
  - `build.minify`: `TAURI_ENV_DEBUG` が未設定（リリースビルド）のとき有効。
  - `build.sourcemap`: `TAURI_ENV_DEBUG` が設定されているとき有効。
- **マルチウィンドウ用エントリポイント (`build.rollupOptions.input`)**:
  - `main`: `ui/index.html`
  - `menu`: `ui/menu-iframe.html`
  - `submenu`: `ui/submenu-iframe.html`
  - `character`: `ui/character.html`
  - `balloon`: `ui/balloon.html`
  - `loadingBanner`: `ui/loading-banner.html`
  - `testMenu`: `ui/test-menu.html`
  - `desktopFeatures`: `ui/windows/desktop-features.html`
  - `multiWindow`: `ui/windows/multi-window.html`

### 環境変数とビルド時定数 (`define`)

`envPrefix` として `VITE_` と `TAURI_ENV_*` が公開されています。`define` で注入されるコンパイル時定数は以下のとおりです。

| 定数名                | 決定条件                                                            | 既定値（環境変数未指定時）                     | 主な用途                                       |
| :-------------------- | :------------------------------------------------------------------ | :--------------------------------------------- | :--------------------------------------------- |
| `__TARGET_PLATFORM__` | `TAURI_ENV_PLATFORM`                                                | Win32 なら `"windows"`、それ以外は `"android"` | ターゲットプラットフォーム判定                 |
| `__IS_WINDOWS__`      | `__TARGET_PLATFORM__ === "windows"`                                 | OS に応じた真偽値                              | Windows 固有処理の分岐                         |
| `__IS_ANDROID__`      | `TAURI_ENV_PLATFORM === "android"`                                  | `false`                                        | Android 固有処理の分岐                         |
| `__CACHELESS_MENU__`  | `NANAI_CACHELESS_MENU === "1"` または `VITE_CACHELESS_MENU === "1"` | `false`                                        | メニュー画像キャッシュのバイパス（詳細は後述） |

### 主要 npm スクリプト (`package.json`)

| スクリプト                   | コマンド内容                                                                                   | 用途                                          |
| :--------------------------- | :--------------------------------------------------------------------------------------------- | :-------------------------------------------- |
| `npm run dev`                | `npm run build:wasm && vite`                                                                   | WASM (dev) ビルド後に Vite 開発サーバーを起動 |
| `npm run build:wasm`         | `wasm-pack build crates/nam-wasm --target web --out-dir ../../ui/ts/core/wasm/pkg --dev`       | `nam-wasm` WASM パッケージの dev ビルド       |
| `npm run build:wasm:release` | `wasm-pack build crates/nam-wasm --target web --out-dir ../../ui/ts/core/wasm/pkg --release`   | `nam-wasm` WASM パッケージの release ビルド   |
| `npm run build`              | `npm run build:wasm:release && vite build`                                                     | 本番用 WASM + Vite フロントエンドビルド       |
| `npm run typecheck`          | `tsc --noEmit -p tsconfig.json`                                                                | TypeScript 型チェック                         |
| `npm test`                   | `npm run build:wasm && vitest run`                                                             | WASM ビルド後に全 Vitest テストを実行         |

---

## Rust / Tauri ビルド設定

### Cargo ワークスペース (`Cargo.toml`)

ワークスペースメンバーは以下の 7 クレートで構成されています（各クレートのバージョン管理方針・更新手順は [crate-versioning.md](./crate-versioning.md) を参照）。

- `src-tauri`: Tauri デスクトップ / Android アプリ本体
- `crates/nam-engine`: ネイティブ側ベースウェア処理エンジン本体
- `crates/nam-wasm`: フロントエンド向け WASM ロジック（`wasm-pack` 対応）
- `crates/nam-surface`: サーフィス合成・描画処理
- `crates/nam-shiori-vm`: SHIORI 実行 VM
- `crates/nam-vfs`: 仮想ファイルシステム（アーカイブ・パス解決）
- `crates/tauri-plugin-android-overlay`: Android オーバーレイ用 Tauri プラグイン

### Tauri 設定 (`src-tauri/tauri.conf.json`)

- `build.beforeDevCommand`: `npm run dev`
- `build.beforeBuildCommand`: `npm run build`
- `build.devUrl`: `http://localhost:1420`
- `build.frontendDist`: `../dist`
- `app.withGlobalTauri`: `true`
- `bundle.resources`: `assets/ghost/mock_nanai`、`assets/balloon/nam`、`assets/balloon/nam_vertical`、`assets/calendar/skin/default` およびライセンス文書を同梱。
- 最小配布版（ninix スタイル）をビルドする場合は `--config src-tauri/tauri.minimal.conf.json` を指定する（既定ゴースト・バルーンのみ除外し、フロントエンド組み込みの標準メニュー画像 `ui/assets/menu_*.svg`・カレンダースキン・ライセンス文書は保持）。

```bash
cargo tauri build --config src-tauri/tauri.minimal.conf.json
```

### Cargo Features (`src-tauri/Cargo.toml`)

| Feature 名       | 既定 | 効果                                                                                                                                                                                      |
| :--------------- | :--- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cacheless-menu` | 無効 | デスクトップ版 [menu_window.rs](../../../../src-tauri/src/commands/window/menu_window.rs) において、メイン／サブメニュー別のウィンドウ幅キャッシュを無効化し、常に初期幅 (`220.0`) で開く |

---

## メニューキャッシュレスビルド (`__CACHELESS_MENU__` / `cacheless-menu`)

メニューキャッシュ（画像キャッシュおよびウィンドウ幅キャッシュ）の有無による挙動や体感差を検証するためのビルド分岐です。

### 動作の違い

- **フロントエンド ([asset-cache.ts](../../../../ui/ts/core/asset-cache.ts))**:
  - `__CACHELESS_MENU__` が `true` の場合、`"menu"` / `"menu-main"` / `"menu-sub"` カテゴリの `preload` は `Map` に保存・参照せず、`Image` ロードとデコードのみ行います。`has()` は `false`、`get()` は `null` を返します。
  - `"character"` および `"balloon"` キャッシュには影響しません。
  - テストやランタイム比較向けに `assetCache.setMenuCacheless(true | false | null)` も用意されています。
- **バックエンド ([menu_window.rs](../../../../src-tauri/src/commands/window/menu_window.rs))**:
  - `cacheless-menu` feature が有効な場合、Scope ごとの論理幅キャッシュ（`LAST_MAIN_MENU_WIDTH_BITS` / `LAST_SUB_MENU_WIDTH_BITS`）を保存・参照しません。

### ビルド・起動コマンド例

#### PowerShell (Windows)

```powershell
$env:NANAI_CACHELESS_MENU="1"
cargo tauri dev -- --features cacheless-menu
```

本番ビルドする場合:

```powershell
$env:NANAI_CACHELESS_MENU="1"
cargo tauri build -- --features cacheless-menu
```

#### bash / zsh

```bash
NANAI_CACHELESS_MENU=1 cargo tauri dev -- --features cacheless-menu
```

#### Nushell

```nu
with-env { NANAI_CACHELESS_MENU: "1" } { cargo tauri dev -- --features cacheless-menu }
```

本番ビルドする場合:

```nu
with-env { NANAI_CACHELESS_MENU: "1" } { cargo tauri build -- --features cacheless-menu }
```

---

## 検証・品質ゲートコマンド

変更内容に応じて以下のコマンドで検証します。

| 対象                  | コマンド                                                   | 備考                                         |
| :-------------------- | :--------------------------------------------------------- | :------------------------------------------- |
| TypeScript 型チェック | `npm run typecheck`                                        | `tsc --noEmit -p tsconfig.json`              |
| Biome Lint / Format   | `npx @biomejs/biome check <対象ファイル>`                  | TS / CSS の整形・Lint 確認                   |
| UI 単体テスト         | `npx vitest run`                                           | WASM 未ビルド時は `npm test` を使用          |
| Rust コンパイル検証   | `cargo check --tests --manifest-path src-tauri/Cargo.toml` | `--features cacheless-menu` 付きでも確認可能 |
| Rust フォーマット     | `cargo fmt --check --manifest-path src-tauri/Cargo.toml`   | フォーマット差分確認                         |
| Rust 構造リンター     | `npm run lint:rust`                                        | `deslop-please` / `cargo-coupling` の実行    |
| 仕様書整合性チェック  | `npm run verify:spec`                                      | `docs/` 更新時のリンク・一覧整合性検証       |
| GitHub Actions Lint   | `actionlint`                                               | `.github/workflows/*.yml` の構文・式・Shell 検証 |
