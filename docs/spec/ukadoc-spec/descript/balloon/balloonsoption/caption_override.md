# 個別指定による上書き

- **規格**: [caption_override.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#caption_override) (ukadoc-spec/descript/balloon/balloonsoption/caption_override.md)
- **検索語**: 個別指定による上書き
- **対応状況**: ⚠️ 一部対応

## 突合結果

`src-tauri/src/commands/shell/balloon/manifest.rs` の `balloon_manifest` / `resolve_balloon_option_candidates` / `merge_balloon_option_files` にて、バルーンの `descript.txt` を基底とし、`balloons*s.txt` / `balloonk*s.txt` / `balloonp*def*s.txt` / `balloonc*s.txt` の項目単位上書きを実装済み。なお、`descript.txt` のみ有効な全体項目（`dpi` 等）の除外や `windowposition.x`（`center`/`top`/`bottom`）・`*.filename` 非引き継ぎ・`balloonc5.png` 固有規定などの細部ルールは一部未対応。

## 実装箇所

- `src-tauri/src/commands/shell/balloon/manifest.rs:25` `merge_balloon_option_files(&dir, s_id, surf_id, b_id, input_box, &mut map);`
- `src-tauri/src/commands/shell/balloon/manifest.rs:29` `pub fn resolve_balloon_option_candidates(`
