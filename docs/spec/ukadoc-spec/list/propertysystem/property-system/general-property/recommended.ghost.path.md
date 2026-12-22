# recommended.ghost.path

- **規格**: [recommended.ghost.path.md](https://ukatech.shillest.net/ukadoc-spec/list_propertysystem.html#recommended.ghost.path) (ukadoc-spec/list/propertysystem/property-system/general-property/recommended.ghost.path.md)
- **検索語**: recommended.ghost.path
- **対応状況**: ✅ 実装済

## 突合結果

実装コードおよびテストに「recommended.ghost.path」の参照を確認。

## 実装箇所

- `crates/nam-wasm/src/balloon/balloon_descript.rs:35` `let rec_path = get_prop("recommended.ghost.path")`
- `ui/ts/core/actions/balloon-descript/assets.ts:36` `* [推奨の意味] [recommended.ghost,ゴースト名] [recommended.ghost.path,パス] の検証関数 (WASM駆動)`
- `ui/ts/ui/compliance/balloon-probes.ts:106` `"recommended.ghost.path": "ghost/emily",`
- `tests/balloon/balloon-descript/recommended-ghost.test.ts:3` `* @brief UKADOC recommended.ghost / recommended.ghost.path 検証用単体テスト`
- `ui/ts/core/actions/balloon-descript/assets.ts:63` `const recPath = props["recommended.ghost.path"];`
- `tests/balloon/balloon-descript/recommended-ghost.test.ts:13` `describe("recommended.ghost and recommended.ghost.path UKADOC verification", () `
