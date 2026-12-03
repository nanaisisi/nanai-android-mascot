# 仕様準拠・監査記録目次 (`doc/compliance/`)

`docs/doc/compliance/` 配下は、検証スクリプト（`npm run verify:spec`・`list-audit.ts`）が参照する UKADOC / SSP 仕様準拠記録・監査データ領域です。ルート直下にはファイルを置かず、対象領域別のサブディレクトリへ整理しています。

---

## サブディレクトリ一覧

| ディレクトリ           | 役割・対象範囲                                                                                    | 目次                                                           |
| :--------------------- | :------------------------------------------------------------------------------------------------ | :------------------------------------------------------------- |
| `protocols/`           | SHIORI / SHIORI3 / さくらスクリプト / SSTP / FMO / SAORI / PLUGIN / Headline / DLL / Web 準拠記録 | [protocols/index.md](./protocols/index.md)                     |
| `surface-balloon-vfs/` | `surfaces.txt` / バルーン / オーナードローメニュー画像 / VFS / 単語辞書の準拠記録                 | [surface-balloon-vfs/index.md](./surface-balloon-vfs/index.md) |
| `ssp-platform/`        | プラットフォーム固有挙動、SSP 標準仕様・メニュー・ヘルプ・Windows 互換性拡張の準拠記録            | [ssp-platform/index.md](./ssp-platform/index.md)               |
| `ukadoc-audit/`        | UKADOC 各セクション別の詳細突合・ディレクトリ索引・監査レコード                                   | [ukadoc-audit/index.md](./ukadoc-audit/index.md)               |
| `ukadoc-spec/`         | `dev/`・`memo/` カテゴリの個別突合記録                                                            | [ukadoc-spec/index.md](./ukadoc-spec/index.md)                 |
