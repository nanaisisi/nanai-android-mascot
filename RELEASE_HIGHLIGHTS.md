本リリース（暫定 `v0.4.0`）は、`v0.3.0` 以降に `dev` ブランチへ完了済みの変更——**Android `arm64-v8a` 実機での起動クラッシュ修正（`__clear_cache`）、同梱ゴースト `mock_nanai` の外部リポジトリ分離（`#337`）、SSP 2.9.53〜2.9.54 互換・ゴースト専用バルーン・D&D アーカイブ展開／`.nar` 生成（`#395`, `#396`, `#397`, `#399`）**——を早期に試用できる形へまとめた暫定リリースです。

当初マイルストーンで予定していた未着手・進行中の残件（クレート公開整備・UI 未接続仕様の配線解消・残存 QA 項目等）は **`v0.5.0` 以降へ繰り越し** とします。

#### Android 起動修正・クロスビルド改善
- **Android `arm64-v8a` 起動クラッシュ修正（`UnsatisfiedLinkError: __clear_cache`）**: `src-tauri/build.rs` で Android ターゲット時にコンパイラの `--print-libgcc-file-name` から NDK の `libclang_rt.builtins-<arch>-android.a` を解決して静的リンクするよう修正しました（`pasta_shiori` 経由の LuaJIT ARM64 コード生成が参照する `__clear_cache` を解決し、実機リリース APK での冷起動成功を確認済み）。
- **Windows ホストからの Android クロスビルド安定化 & Gradle 9.9.4 更新**: `embed-resource 3.0.12` 起因の `pasta.lib: unknown file type` に対する Windows 専用 RC 回避ラッパー（`scripts/android-noop-rc.{cmd,mjs}`）を `scripts/run-cargo-with-env.mjs` へ追加し、Android Gradle Wrapper を最新安定版 `9.9.4`（SHA-256 検証付き）へ更新しました。あわせて CI / Release の `gradle/actions/setup-gradle@v6` へ `cache-provider: basic` を設定しました。
- **Android 実機 QA ヘルパーの改善**: `scripts/qa-android.mjs` の `APP_ID` 誤記（`com.nanai_android_mascot.mascot`）を修正し、全ユーザー完全削除（`--uninstall`）・クリーン再インストール（`--clean-install`）・残留パッケージ検知を追加しました。

#### 同梱ゴーストの外部化・サーフェス互換修正
- **標準同梱ゴースト `mock_nanai` の外部リポジトリ分離（`#337`）**: `assets/ghost/mock_nanai/` の本体リポジトリ直接管理を撤去し、`assets/ghost/bundled-ghosts.json` と `scripts/fetch-bundled-ghost.mjs`（`.narignore` フィルタ適用・Windows 配布時の SHA-256 検証付き `satori.dll` 取得・Android 向け `--skip-shiori`・オフライン向け `--local-repo` 対応）により `nanaisisi/nanai-ghost` からビルド・CI 時に取得・同梱する構成へ移行しました。
- **`surfaces.txt` 範囲ブロックのマージ修正**: `nam-surface` で `surface0-6` の後に個別 `surface0` ブロックが続く際に既存定義（当たり判定等）がクリアされていた挙動を、UKADOC `version,1` 準拠のマージ動作へ修正しました。

#### SSP 2.9.53〜2.9.54 互換・バルーン・アーカイブ機能
- **ゴースト専用バルーン対応（`#399` / SSP 2.9.54）**: ゴースト配下の専用バルーン解決、エクスプローラーのバルーンタブおよび専用バルーン UI・移動ガードを実装しました。
- **バルーン文字送り・早送り制御と SSP 2.9.53〜2.9.54 互換更新（`#395`, `#397`）**: バルーンのテキスト表示ペース・メッセージ速度・早送り操作を改善し、フォント切替・`balloonalign`/`lock`・`balloon.num`・SSTP strict 等の互換項目を反映しました。
- **ドラッグ＆ドロップでのアーカイブ展開・`.nar` 作成（`#396`）**: `.nar` / `.zip` / `.cab` の D&D 展開とフォルダからの `.nar` 作成を UI へ結線しました。

#### リリース監査・ドキュメント整備
- **リリースノート監査出力の修正**: `scripts/generate-release-notes.mjs` で `cargo-audit` 警告・`cargo-deny` 結果・仕様準拠率を正確に表示するよう修正しました。
- **上流課題調査・外部ナレッジ連携の整備**: Android クロスビルド上流課題調査（`docs/doc/proposals/research/android-cross-build-upstream-issues.md`）および外部伺かナレッジベースへのリンクを整備し、孤立 `.gitmodules` を整理しました。

#### 実機検証・今後のマイルストーン（`v0.5.0` への繰り越し）
- **Android 実機検証状況**: 本リリースの `arm64-v8a` リリース APK については実機端末でのクリーンインストール・冷起動（クラッシュなし）を確認済みですが、全機能の総合実機 QA（`#380`）は継続中です。
- **残存マイルストーンの繰り越し**: 当初計画していた未着手・進行中の項目は **`v0.5.0` 以降へ繰り越し** とします。
