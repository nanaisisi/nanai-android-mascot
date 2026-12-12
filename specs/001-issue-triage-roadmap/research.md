# Phase 0 Research: Open Issue Triage & Execution Roadmap

**Feature**: `001-issue-triage-roadmap` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

## 1. Triage Classification & GitHub Operations Strategy

### Decision
OPEN 状態の全 27 件を 3 区分（実行済み検証候補 7 件 / 実行予定 9 件 / 長期待機 11 件）へ整理し、実行済み候補の受け入れ確認→クローズ整理を先行したうえで、Wave 1（Windows 先行 UI/描画改善 5 件）→ Wave 2（規格対応 1 件）→ Wave 3（Android 固有体験 3 件）の順に実行する。

### Rationale
- 直近コミット履歴から `#248`, `#285`, `#296`, `#321`, `#322`, `#325`, `#326` の 7 件は主要実装と自動テスト（または修正コミット）が存在しており、バックログのノイズを先に払うことで残り 9 件へ集中できる。
- オーナー方針により、`#315` はマーカー画像のクロマキー透過改善を追加要件として Wave 1 へ編入、`#244` は観察処分として長期待機へ移動、`#308`・`#284` は「動けばよい（ベストエフォート）」として長期待機へ維持する。
- Android 固有項目（`#321` 実機確認、`#295`, `#319`, `#324`）は Constitution Principle II に基づき Windows 先行完了後に段階展開し、実機未検証状態を明示分離する。

### Alternatives Considered
- **全 27 件を単一ロードマップで逐次処理する案**: 外部審査・証明書調達が必要な配布/署名系 7 件や永続エピックに引きずられて進捗が不透明になるため却下。
- **実装済み 7 件を未確認のまま即時クローズする案**: `#321`（Android リリースビルド実機未確認）や `#248`（実ゴースト応答確認）で取りこぼしが出る恐れがあるため、5 分以内で回せる手動確認チェックリスト経由でのクローズ方式を採用。

---

## 2. Wave 1 Technical Research (Windows-First UI, Marker & Lifecycle)

### 2.1 `#315` Fix marker from shiori（追加: マーカー画像のクロマキー透過改善）

- **Decision**: 既存の SHIORI `Marker` ヘッダー反映・テキストマーカー描画（`ui/ts/ghost/balloon-marker-dom.ts`、`ui/ts/core/actions/balloon-descript/assets.ts`）を維持しつつ、バルーンマーカー画像（`sstpmarker` / `onlinemarker` 等のビットマップ/PNG アセット）に対して、シェル・バルーン本体と一貫したクロマキー（左上ピクセル色または明示透過色＋ PNA フォールバック）透過処理を適用する。
- **Rationale**: `#325` の PNA・クロマキー修正（`crates/nam-surface/src/compositor/blend/chromakey.rs`, `pna.rs`, `ui/ts/surface/interaction/transparency.ts`）は本体サーフェス・バルーン中心であり、マーカー画像への透過適用漏れがあると背景矩形が残る。既存透過ロジックを再利用することで挙動の不統一とメモリ二重保持を回避できる。
- **Alternatives Considered**: CSS `mix-blend-mode` による疑似透過は背景色や半透明バルーン上で色味が破綻するため却下。

### 2.2 `#327` Improve menu sidebar aspect ratio

- **Decision**: サイドバー画像（`menu.sidebar.bitmap.filename` 等）の描画時に、コンテナ高さに合わせた引き伸ばしによる歪みを防ぎ、元画像のアスペクト比を維持（`object-fit` / 比率算出に基づく幅またはトリミング・位置合わせ規定を `docs/doc/ssp-spec/external-specs/menu-bitmap/` および `docs/doc/nam-spec/ui/shell-menu-pictures-spec/` で明文化）して `ui/css/context-menu.css` と `ui/ts/ui/menu/submenu-theme.ts` へ反映する。
- **Rationale**: SSP 互換メニューのサイドバー画像は縦長・横長・タイル想定などシェルごとに比率が異なるため、仕様書で配置・切抜きルールを確定してから CSS/レイアウトへ落とす必要がある。
- **Alternatives Considered**: 固定ピクセル幅への強制リサイズは縦横比崩れの根本原因そのものであるため却下。

### 2.3 `#328` Improve menu change between shell

- **Decision**: シェル切替時およびメニュー表示要求時（`ui/ts/ui/menu/context-menu.ts`, `context-menu-sync.ts`, `submenu-theme.ts`, `submenu-renderer.ts`, `src-tauri/src/commands/window/menu_window.rs`）に、新シェルのメニュー背景画像（`menu.background.*` / `menu.foreground.*` / `menu.sidebar.*`）のプリロード・自然サイズ確定・ウィンドウサイズ計算を**表示開始（ウィンドウ可視化）の前**に完了させる。あわせて、シェル切替時に旧シェルの背景画像・サイズキャッシュを原子的に差し替え、`sync_revision` で古い同期イベントを破棄する。
- **Rationale**: 現状ではメニューの表示開始後に背景画像の読み込みとサイズ切り替えが走るため、表示直後に背景サイズ・レイアウトがガクッと切り替わる視覚的チラつきが生じる。シェル切替完了時または可視化前の事前解決（プリロード＋キャッシュ）へ移すことで、表示開始時点から正しい背景とサイズで描画できる。
- **Alternatives Considered**: メニュー開閉のたびにウィンドウを破棄・再生成する案は起動遅延が増えるため却下。表示開始後に CSS トランジションで誤魔化す案は初期フレームの不整合自体を解消できないため却下。

### 2.4 `#317` Add menu finish after wait for ghost finish event

- **Decision**: メニューの「終了」実行時（`ui/ts/core/actions/menu-action-system.ts`, `ui/ts/core/app/lifecycle.ts`）、即座にプロセス終了せず `OnClose`（または終了系 SHIORI イベント）を発行し、返却された終了トーク（さくらスクリプトの `\-` 終了タグまたは再生完了）を待機してから安全にアプリを終了する。応答なし・ハング防止のため上限タイムアウトと強制終了フォールバックを設ける。
- **Rationale**: 伺かゴーストは `OnClose` で別れの台詞やセーブデータ保存を行うことが標準仕様であり、即終了はデータ破損と SSP 互換性低下を招く。タイムアウト付き待機ステートマシンにすることで「確実に終了できる安全性」と「ゴースト終了演出」を両立できる。
- **Alternatives Considered**: 固定 `setTimeout` で一律待機する案は、短い挨拶では冗長になり長い挨拶や保存処理では途中で途切れるため却下。

### 2.5 `#316` Improve util window design and move

- **Decision**: ユーティリティウィンドウ（設定・情報・開発ツール等の補助モーダル／ウィンドウ: `ui/css/menu-modal.css`, `ui/ts/ui/modal/`, `src-tauri/src/commands/window/`）の視覚デザイン（ヘッダー・余白・操作ボタンの一貫性）を整理し、ドラッグ移動処理には Constitution Principle III・IV に従い `requestAnimationFrame` コアレスと `monitor.work_area()` / HiDPI 換算を適用する。
- **Rationale**: ドラッグ時の過剰 IPC 送信やワークスペース外への迷子を防ぎつつ、既存テーマ・多言語 UI（`ja` / `en`）と調和した操作性を確保できる。
- **Alternatives Considered**: OS 標準タイトルバーへ完全依存する案はカスタムテーマやモバイル/オーバーレイ整合と衝突するため、既存のタイトルバーレス構成を維持しつつ移動ハンドルと境界処理を改善する。

---

## 3. Wave 2 Technical Research (Standard Specification Support)

### 3.1 `#311` Support metainfo-standard

- **Decision**: `ukatech/metainfo-standard`（`metainfo.json` / 関連メタ情報規格）の仕様を `docs/doc/nam-spec/ghost/standard-ghost-spec/` へ反映した上で、`crates/nam-vfs` / `crates/nam-engine` で読み取り・フォールバック（既存の `descript.txt` を破壊せず補完）を実装し、ゴースト情報モーダルへ表示する。
- **Rationale**: 既存の `descript.txt` ベース互換を維持しつつ、モダンなメタ情報フォーマットを優先または補完参照することで作者・ライセンス・URL・バージョン情報の正確性が向上する。
- **Alternatives Considered**: `descript.txt` の解析結果を全面置換する案は既存ゴースト資産の大半と非互換になるため却下（補完マージ方式を採用）。

---

## 4. Wave 3 Technical Research (Android Experience & Continuity)

### 4.1 `#295` Android tray image reuse, persistent notifications & in-app menu buttons

- **Decision**: すでにデスクトップ向けに整備されているトレイ画像資産（`src-tauri/src/tray/` およびゴーストのトレイアイコン定義）を Android でも無駄なく活用する共通アセット解決パスを用意し、(1) Android 常駐通知（Foreground Service Notification）のアイコン／ラージアイコン、(2) 既存のアプリ画面上メニュー起動ボタンの置き換え（現在の汎用的なメニュー起動ボタンをトレイ画像ベースのボタンへ刷新・フォールバック付き）の両方へ再利用する。Kotlin 側（`AndroidOverlayPlugin.kt`）の未実装範囲は実装完了までスタブ／実機未検証として明確に記録する。
- **Rationale**: Android にはシステムトレイが存在しないためトレイ画像資産が死蔵されがちだが、既存のアプリ内メニュー起動ボタンの置き換えと常駐通知に再利用することで、ゴーストごとの個性と操作導線を統一的に活かせる。
- **Alternatives Considered**: Android 専用に別アイコン資産を別途用意・管理する案は二重管理になり既存トレイ資産を活かせないため却下。新規ボタンを既存メニューボタンと並存させる案は画面が煩雑になるため置き換え方式を採用。

### 4.2 `#319` Continuity between in-app and overlay displays

- **Decision**: インアプリ表示と Android オーバーレイ表示間の切替時に引き継ぐべき最小状態スナップショット（現在のキャラクター座標比率、表示サーフェス ID、着せ替え状態、進行中バルーンテキスト/表示状態）を `src-tauri/src/invoke/android_overlay_ipc.rs` と `AndroidOverlayPlugin.kt` の契約として定義し、切替時の初期化・再ロードによる断絶を防ぐ。
- **Rationale**: 既存仕様 `docs/doc/nam-spec/android-unified-overlay.md` の方向性と整合し、ユーザーから見て同一マスコットがそのまま移動した体験を実現できる。

### 4.3 `#324` Android background sound

- **Decision**: Android のオーディオフォーカス（`AudioManager`）および Foreground Service ライフサイクルと連携したバックグラウンド音声再生のポリシー（ユーザー設定による ON/OFF、他アプリ通話・再生時のダッキング/一時停止、`onTrimMemory` 時のデコードキャッシュ解放）を `docs/doc/nam-spec/platform/android-overlay-and-service-spec/` へ仕様化した上で段階実装する。
- **Rationale**: 無制御なバックグラウンド再生は Android OS の制約で停止されたり、ユーザー体験を損ねたりするため、OS 標準のオーディオフォーカス制御が不可欠である。

---

## 5. Long-Term Deferral Governance (`#244`, `#308`, `#284`, `#250`, Signing & Distribution 7 Issues)

- **Decision**:
  - `#244`（観察処分）: 能動タスク化せず、3 体以上シェルでの明確な再発報告時に再開。
  - `#308`, `#284`（ベストエフォート）: 「動けばよい」方針とし、網羅調査は行わず実害のある具体不具合が出た際のみ子 Issue を起票。
  - `#250`（継続互換エピック）: 具体的な規格逸脱パターン報告時に子 Issue 化。
  - `#305`, `#306`, `#300`, `#302`, `#299`, `#301`, `#304`（署名・配布基盤）: 証明書・ストア方針・安定リリース条件が整うまで待機し、親 Issue（`#305`, `#300`）は配下チャネル完了までクローズしない。
- **Rationale**: 個人開発・Windows First 開発体制において、外部待ち項目と継続エピックを通常スプリントから隔離することが最も高い開発スループットを生む。
