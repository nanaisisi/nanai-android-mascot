# SSP との仕様差異・`nam` 独自仕様一覧

本ドキュメントは、本家 SSP（[ukadoc-ssp](../../ukadoc-ssp/INDEX.md)）と仕様・挙動が異なる `nam` 固有の項目のみをまとめた一覧です。

---

## 1. CLI ヘルプ表示（`--help` / `-h` / `/?`）

- **SSP の仕様**: `ssp.exe` は `--help` や `/?` を指定して起動すると、引数の有無にかかわらず Web ブラウザで SSP 公式ヘルプページを開く。
- **`nam` の仕様**:
  - `nam` は引数なしの `--help` / `-h` / `/?` が指定された場合、ブラウザを開かずに `nam` 自身の CLI オプション一覧を標準出力へ表示して即終了する。
  - `nam` は `--help <対象>` / `/? <対象>` で対象が指定された場合、組み込み CLI トピックの説明を標準出力へ出すか、明示 URL または `NAM_HELP_BASE_URL`（既定は `ukadoc-ssp`）配下の URL をブラウザで開く。
- **関連仕様**: [起動オプション仕様](../ssp-spec/external-specs/startup-options/起動オプション仕様.md)

---

## 2. サードパーティ LICENSE 表示機能

- **SSP の仕様**: SSP 本体のメニューには、アプリ自身の依存 OSS ライブラリ一覧を検索・閲覧する専用モーダル機能はない。
- **`nam` の仕様**: `nam` は右クリックメニューの `license` アクションからアプリ内モーダル（`license-modal-content`）を開き、`third-party-licenses.json` をもとに依存パッケージのライセンス本文をカテゴリ絞り込み・検索付きで表示する独自機能を持つ。
- **現状の課題**: `nam` 内では `third-party-licenses.json` を使うモーダル表示のほかに、静的 HTML（`ui/assets/LICENSE-3RD-PARTY.html`）や同梱ファイル（`THIRD-PARTY-NOTICES.md`）も併存しており、実装状態が整理されていない。
- **関連箇所**: `ui/ts/core/actions/menu-action-system.ts`, `ui/ts/ui/modal-license.ts`, `ui/ts/templates/license-template.ts`, `scripts/generate-licenses.mjs`, `src-tauri/tauri.conf.json`
