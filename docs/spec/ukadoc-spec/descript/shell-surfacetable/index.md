# Shell Surfacetable 設定 総合適合確認インデックス (Shell Surfacetable Configs Master Index)

- **言及規格の元ドキュメント・権利者・ライセンス**:
  - **ukadoc-spec/descript/shell-surfacetable**: [ukatech/ukadoc-spec](https://ukatech.shillest.net/ukadoc-spec/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)
- **管理・検証規定**: [厳密コード検証システム規定 (Strict Code Verification Protocol)](../../../../doc/developer/strict-code-verification-system.md)

本ドキュメントは、サーフェステーブル設定（`surfacetable.txt`）に関するすべての規格仕様項目と、Nanai Android Mascot のソースコード実装を 1 対 1 で整合・管理するためのマスタインデックスである。

---

## 1. サブカテゴリ一覧・対応状況

| カテゴリ / 規格ファイル                                        | 概要・対象領域                                     |     対応状況     | 関連実装コード                                                                                                          |
| :------------------------------------------------------------- | :------------------------------------------------- | :--------------: | :---------------------------------------------------------------------------------------------------------------------- |
| **[surfacetable.txt 概要](introduction_surfacetable.txt.md)**  | `surfacetable.txt` 概要・記述仕様                  |    ✅ 対応済     | `crates/nam-engine/src/resources/surfacetable/`, `ui/ts/surface/shell-manifest.ts`                                              |
| **[surfacetable.txt 仕様項目一覧](surfacetable-txt/index.md)** | バージョン、オプション、グループ、スコープ、ID定義 | ✅ 対応済 (100%) | `crates/nam-engine/src/resources/surfacetable/`, `ui/ts/surface/shell-manifest.ts`, `ui/ts/ui/modal/modal-settings-handlers.ts` |
