# SSP との仕様差異・`nam` 独自仕様一覧

本ドキュメントは、本家 SSP（[ukadoc-ssp](../../ukadoc-ssp/INDEX.md)）と仕様・挙動が異なる `nam` 固有の項目のみをまとめた一覧です。

---

## 1. CLI ヘルプ表示とヘルプモード切替（`--help-mode` / `--help` / `/?`）

- **SSP の仕様**: `ssp.exe` は `--help` や `/?` を指定して起動すると、引数の有無にかかわらず Web ブラウザで SSP 公式ヘルプページを開く。
- **`nam` の設計仕様（目標）**:
  - **デフォルト（`--help-mode ssp`）**: 本家 SSP と同一に振る舞い、`--help` / `-h` / `/?` は引数の有無にかかわらず Web ブラウザでヘルプページ（既定 `ukadoc-ssp`、`NAM_HELP_BASE_URL` で上書き可）を開く。
  - **サブ（`--help-mode standard`）**: `--help-mode standard`（または `--help-mode` / 環境変数 `NAM_HELP_MODE=standard`）で切り替え、一般的な CLI ツール同様にオプション一覧（よく使う → ジャンルごと → その他）や組み込みトピックを標準出力へ表示して即終了する。
- **現実装の暫定状態**: `--help-mode` 切替は未実装であり、現行バイナリは引数なし `--help` / `-h` / `/?` で常に標準出力へ CLI ヘルプを表示する（Phase 0 でデフォルト `ssp` 厳密互換＋`--help-mode standard` 切替へ移行予定）。
- **関連仕様**: [起動オプション仕様](../ssp-spec/external-specs/startup-options/起動オプション仕様.md) / [CLI設計とSSPモード対応仕様](../ssp-spec/external-specs/startup-options/CLI設計とSSPモード対応仕様.md)
