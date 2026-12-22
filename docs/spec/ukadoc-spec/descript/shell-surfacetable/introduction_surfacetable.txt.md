# surfacetable.txt

- **規格**: [introduction_surfacetable.txt.md](https://ukatech.shillest.net/ukadoc-spec/descript_shell_surfacetable.html#introduction_surfacetable.txt) (ukadoc-spec/descript/shell-surfacetable/introduction_surfacetable.txt.md)
- **検索語**: surfacetable.txt
- **対応状況**: ⚠️ 一部対応

## 突合結果

`crates/ui/src/resources/surfacetable/parser.rs` にて `surfacetable.txt`（`//` コメント、インデント、`group` ブロック、各種ヘッダ・ID 定義）を解析し、`Shell::load` から読み込まれる。

## 実装箇所

- `crates/ui/src/resources/manifest/shell_manifest.rs:48` `/// `surfacetable.txt` パース結果（任意）`
- `src-tauri/src/commands/shell/mod.rs:3` `//! ukadoc-spec のシェル定義（descript.txt / surfaces.txt / surfacetable.txt）`
- `ui/ts/surface/shell-manifest.ts:636` `* `surfacetable.txt` から `__disabled` グループを除外した表示用グループ一覧を返す`
- `ui/ts/ui/modal/modal-settings-handlers.ts:1098` `'<div style="color: #666;">surfacetable.txt のグループ定義がありません。上のID直接指定からテストできます。</di`
- `crates/ui/src/resources/shell/core.rs:18` `/// `surfacetable.txt`（任意・サーフィスグループ一覧）`
- `ui/ts/surface/shell-manifest.ts:646` `* `surfacetable.txt` の `__parts` 指定（パーツ用サーフィス）か判定する`
