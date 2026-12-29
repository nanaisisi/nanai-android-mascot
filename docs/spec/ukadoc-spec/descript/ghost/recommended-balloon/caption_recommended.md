# 標準と推奨の使い分け

- **規格**: [caption_recommended.md](https://ukatech.shillest.net/ukadoc-spec/descript_ghost.html#recommended-balloon) (ukadoc-spec/descript/ghost/recommended-balloon/caption_recommended.md)
- **検索語**: 標準と推奨の使い分け
- **対応状況**: ✅ 対応済

## 突合結果

`src-tauri/src/ghost/scan/directory/manifest/parser.rs` および `ui/ts/ghost/ghost.ts` において、`recommended.balloon`（推奨）と `balloon`（標準/旧互換）およびそれぞれのパス指定 (`recommended.balloon.path`, `default.balloon.path`)、ならびに SSP 2.9.54 のゴースト専用バルーン優先・既定フォールバックの判別・切り替えロジックが実装されている。

## 実装箇所

- `src-tauri/src/common/models.rs` `recommended_balloon` / `default_balloon_path`
- `src-tauri/src/commands/shell/ghost.rs` `compute_balloon_policy` / `get_balloon_policy`
- `ui/ts/ghost/ghost.ts` `selectGhost` / `selectShell`

## 優先順位の実装

`resolve_balloon_name`（`src-tauri/src/ghost/scan/directory/manifest/parser.rs`）が `recommended.balloon` > `recommended.balloon.path` > `balloon` > `default.balloon.path` の順でバルーン名を解決する（パス指定は末尾ディレクトリ名）。`balloon` / `recommended.balloon` には UUID も指定でき、`get_balloon_policy` / `compute_balloon_policy`（`src-tauri/src/commands/shell/ghost.rs`）が対象ゴーストの専用バルーンを先頭に含む一覧（`scan_balloons_for_ghost_dir`）からフォルダ名・名前・`uuid` を照合してディレクトリ名へ解決する（同名・同フォルダ名衝突時は専用バルーン優先）。シェル切り替え時は SSP 2.9.54 準拠で「履歴 ＞ ゴーストの推奨 ＞ シェルの標準 ＞ ゴーストの標準 ＞ ゴーストの専用バルーンの先頭（名前順）」で決定し、シェルで切り替えた履歴（セッション内メモリ）があればそれを優先する。ゴーストが推奨バルーンを指定している場合、他バルーンへ手動で切り替える際（バルーン一覧・メニュー）に確認ダイアログを出す（`ui/ts/core/actions/balloon-recommend-guard.ts`）。履歴は永続化しない。Android オーバーレイ IPC（`src-tauri/src/invoke/android_overlay_ipc.rs`）にも `get_balloon_policy`・`scan_balloons`・`list_balloons` を中継している（実機未検証）。
