# NAS 内部設計仕様目次 (`doc/nas-spec/`)

`docs/doc/nas-spec/` 配下の Nanai Android Mascot 内部仕様（`nas-spec`）のディレクトリ目次です。各サブ仕様はディレクトリ単位の `index.md` に分割されています。テーマ別の横断目次は [topics/index.md](../topics/index.md) を参照してください。

---

## 1. ゴースト・サーフェス (`ghost/`)

| 仕様 | 概要 |
| :--- | :--- |
| [standard-ghost-spec](./ghost/standard-ghost-spec/index.md) | 公式サンプルキャラクター仕様（`mock_nanai`） |
| [surface-and-subchar-spec](./ghost/surface-and-subchar-spec/index.md) | 表情差分・サーフェス描画およびサブキャラクター（`\1`）対応仕様 |
| [surfaces-and-collision-spec](./ghost/surfaces-and-collision-spec/index.md) | `surfaces.txt` アニメーション合成・当たり判定仕様 |
| [ghost-import-and-asset-separation-spec](./ghost/ghost-import-and-asset-separation-spec/index.md) | `.nar` 取り込みおよびアセット分離仕様 |
| [ghost-compatibility-gap-and-roadmap](./ghost/ghost-compatibility-gap-and-roadmap/index.md) | 伺かゴースト互換性ギャップ分析・ロードマップ仕様 |

---

## 2. SHIORI・さくらスクリプト (`shiori-script/`)

| 仕様 | 概要 |
| :--- | :--- |
| [shiori-integration](./shiori-script/shiori-integration/index.md) | SHIORI 組み込み統合技術仕様 |
| [plugin-and-shiori-fallback-spec](./shiori-script/plugin-and-shiori-fallback-spec/index.md) | プラグイン・SHIORI・SAORI 読み込みおよびフォールバック階層仕様 |
| [sakura-script-and-balloon-spec](./shiori-script/sakura-script-and-balloon-spec/index.md) | さくらスクリプトパーサー・バルーン文字送り仕様 |

---

## 3. UI・メニュー・描画合成 (`ui/`)

| 仕様 | 概要 |
| :--- | :--- |
| [context-menu-spec](./ui/context-menu-spec/index.md) | コンテキストメニュー・フライアウト展開仕様 |
| [submenu-window-spec](./ui/submenu-window-spec/index.md) | サブメニューウィンドウ仕様 |
| [shell-menu-pictures-spec](./ui/shell-menu-pictures-spec/index.md) | シェルメニュー画像および起動ステータスバナー仕様 |
| [shell-thumbnail-spec](./ui/shell-thumbnail-spec/index.md) | シェルサムネイル仕様 |
| [composition-plan-integration-spec](./ui/composition-plan-integration-spec/index.md) | サーフェス合成計画統合仕様 |

---

## 4. プラットフォーム・VFS・WASM (`platform/`)

| 仕様 | 概要 |
| :--- | :--- |
| [encoding-and-vfs-spec](./platform/encoding-and-vfs-spec/index.md) | 文字コード変換 (Shift_JIS ↔ UTF-8) および仮想ファイルシステム (VFS) 仕様 |
| [android-overlay-and-service-spec](./platform/android-overlay-and-service-spec/index.md) | Android システムオーバーレイおよび ForegroundService 常駐生存仕様 |
| [wasm-and-plugin-extensibility](./platform/wasm-and-plugin-extensibility/index.md) | WASM 化指針および JavaScript 拡張システム仕様 |

---

## 5. 互換実装計画 (`compatibility-implementation-plan/`)

| 仕様 | 概要 |
| :--- | :--- |
| [compatibility-implementation-plan](./compatibility-implementation-plan/index.md) | 互換実装計画仕様 |
