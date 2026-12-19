# SSP 起動オプション仕様 (`nam` 互換実装)

- **規格**: [SSP 起動オプション一覧 (`functions/option.md`)](../../../../ukadoc-ssp/functions/option.md)
- **関連ドキュメント**: [`docs/spec/ukadoc-ssp/functions/option.md`](../../../../spec/ukadoc-ssp/functions/option.md)
- **検索語**: `StartupOptions` / `--option` / `--help-mode` / `NAM_HELP_MODE` / `--offline-dump` / `--offline-tool` / `--self-update` / `initial_install.nar` / `nam` / `help_heading`
- **対応状況**: 🚧 一部対応済（パーサーおよび pre-GUI モードは実装済み。`--help-mode` 切替・一部 SSP モードのランタイム接続・`--self-update` 系は計画中）

## 仕様構成

- **[起動オプション仕様](./起動オプション仕様.md)**: `nam`（`nam.exe`）における起動オプション構文、`--option`、一般オプション、`--help-mode`、オフラインサーフェスダンプ、オフラインツール、本体更新（`--self-update`）、`initial_install.nar` の仕様および実装箇所
- **[CLI設計とSSPモード対応仕様](./CLI設計とSSPモード対応仕様.md)**: `--help-mode`（既定 `ssp` 厳密互換／サブ `standard` 標準 CLI ヘルプ）、フラット階層・ヘルプ出力順（よく使う → ジャンルごと → その他）の設計原則、SSP モードの実装ギャップ監査、および段階的対応計画
