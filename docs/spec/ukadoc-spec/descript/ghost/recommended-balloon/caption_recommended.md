# 標準と推奨の使い分け

- **規格**: [caption_recommended.md](https://ukatech.shillest.net/ukadoc-spec/descript/ghost/recommended-balloon/) (ukadoc-spec/descript/ghost/recommended-balloon/caption_recommended.md)
- **検索語**: 標準と推奨の使い分け
- **対応状況**: ✅ 対応済

## 突合結果

`src-tauri/src/ghost/scan/directory.rs` および `ui/js/ghost/ghost.js` において、`recommended.balloon`（推奨）と `balloon`（標準/旧互換）およびそれぞれのパス指定 (`recommended.balloon.path`, `default.balloon.path`) の優先度（推奨最優先、標準フォールバック）を考慮した判別・切り替えロジックが実装されている。

## 実装箇所

- `src-tauri/src/common/models.rs:46` `/// [標準と推奨の使い分け], [recommended.balloon.path,パス]:`
- `ui/js/ghost/ghost.js:188` `// [balloon,バルーン名], [recommended.balloon,バルーン名], [標準と推奨の使い分け], [recommended.ball`

## 優先順位の実装

esolve_balloon_name（src-tauri/src/ghost/scan/directory/manifest/parser.rs）が ecommended.balloon > ecommended.balloon.path > alloon > default.balloon.path の順でバルーン名を解決する（パス指定は末尾ディレクトリ名）。`balloon` / `recommended.balloon` には UUID も指定でき、`get_balloon_policy`（`src-tauri/src/commands/shell/ghost.rs`）がインストール済みバルーンの `uuid` と照合してディレクトリ名へ解決する。シェル切り替え時は「ゴーストの推奨 ＞ シェルの標準 ＞ ゴーストの標準」で決定し（`resolve_balloon_for_shell`）、シェルで切り替えた履歴（セッション内メモリ）があればそれを優先する。ゴーストが推奨バルーンを指定している場合、他バルーンへ手動で切り替える際（バルーン一覧・メニュー）に確認ダイアログを出す（`ui/ts/core/actions/balloon-recommend-guard.ts`）。履歴は永続化しない。Android オーバーレイ IPC（`src-tauri/src/invoke/android_overlay_ipc.rs`）にも `get_balloon_policy` を中継している（実機未検証）。
