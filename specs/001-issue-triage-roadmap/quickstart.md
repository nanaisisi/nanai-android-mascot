# Quickstart Validation Guide: Open Issue Triage & Execution Roadmap

**Feature**: `001-issue-triage-roadmap` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

本ガイドは、実行済み候補 7 件のクローズ前検証、Wave 1〜3 の受け入れ検証、およびプロジェクト憲法に基づく品質ゲートを一貫手順で確認するための実行リファレンスである。

## 1. Prerequisites

- リポジトリルート（`nanai-android-mascot`）で実行すること
- GitHub CLI (`gh`) が認証済みであること（Issue 照会・更新時）
- Node.js / npm / Rust stable / `wasm-pack` が利用可能であること

## 2. Project Quality Gates (Baseline & Post-Change)

仕様・コード変更後は以下の品質ゲートを順次実行し、すべて合格することを確認する。

```powershell
# 1. 仕様書リンク・登録・テーブル整合チェック（docs/ 変更時必須）
npm run verify:spec

# 2. Rust テストコンパイル検証 & フォーマット検証（Windows 環境ガードレール）
cargo check --tests --manifest-path src-tauri/Cargo.toml
cargo fmt --check --manifest-path src-tauri/Cargo.toml

# 3. Rust 構造品質ゲート（クレート境界・循環・結合度チェック）
npm run lint:rust

# 4. TypeScript / CSS フォーマット & 型チェック & フロントテスト
npx @biomejs/biome check ui tests
npm run typecheck
npm test
```

## 3. Done Candidates Verification Walkthrough (7 Issues)

クローズ判断前に各 Issue の自動テストと手動確認を実施する（詳細は [issue-triage-workflow.md](contracts/issue-triage-workflow.md) 参照）。

| Issue | 自動検証コマンド例 | 手動・実機確認シナリオ | クローズ可否基準 |
| :---- | :----------------- | :--------------------- | :--------------- |
| `#248` | `npx vitest run tests/surface/surface-collision-detection.test.ts` | 実ゴーストで当たり判定クリック・ダブルクリック・ホイール操作を実施 | SHIORI イベントが正しく発火し応答が返る |
| `#285` | `npx vitest run tests/ui/modal/modal-dialog/inputs-hardening.test.ts` | テキスト/パスワード/スライダー等の入力ボックスで IME 入力・キャンセル操作を実施 | 正常確定・キャンセル通知が破綻しない |
| `#296` | `npx vitest run tests/ui/modal/calendar-modal.test.ts` | カレンダーウィンドウを開き月切替・予定操作・ウィンドウ移動を実施 | 表示崩れ・操作不能がない |
| `#321` | `npm run android:build`（ビルド確認） | **Android 実機リリースビルド**でオーバーレイ起動・描画・タッチ操作を実施 | **実機検証完了後のみ**クローズ可 |
| `#322` | `npx vitest run tests/ui/menu/bind-menu.test.ts` | 着せ替え付きゴーストで `mustselect` パーツ切替とメニュー同期を実施 | 必須パーツが消失せず状態が同期される |
| `#325` | `cargo check --tests --manifest-path src-tauri/Cargo.toml` | PNA 付きおよびクロマキー透過シェルを表示（マーカー透過分は `#315` で対応） | 本体・バルーン背景に透過抜けや縁崩れがない |
| `#326` | `npx vitest run tests/balloon/balloon-events.test.ts tests/balloon/balloon-window/gesture.test.ts` | トーク中・待機中にバルーンを閉じ、クリック/ドラッグ操作を実施 | `OnBalloonClose` / `OnBalloonBreak` が適切に通知され残存表示がない |

## 4. Wave 1-3 Acceptance Validation Scenarios

各 Wave の Issue 実装完了時、[wave-feature-contracts.md](contracts/wave-feature-contracts.md) および [data-model.md](data-model.md) に沿って以下を検証する。

### Wave 1 (Windows First)

1. **`#315` マーカー & クロマキー**: `npx vitest run tests/ghost/shiori-marker.test.ts` に加え、不透明背景（クロマキー前提）および `.pna` 付きマーカー画像を含むバルーンで背景矩形が透過されることを確認する。
2. **`#327` サイドバーアスペクト比**: 項目数の多い/少ないコンテキストメニューおよび HiDPI 環境（100% / 150%）でサイドバー画像が縦横に引き伸ばされないことを確認する。
3. **`#328` シェル間メニュー切替（表示前の背景サイズ確定）**: メニュー背景画像サイズが異なる複数シェル間を切り替えてメニューを開き、表示開始後に背景画像のサイズ切り替えやレイアウトのガタつきが発生しないこと（表示開始時点で最新シェルの背景・サイズで描画されること）を確認する。
4. **`#317` 終了イベント待機**: 終了トークを返すゴーストでメニュー終了を実行し、トーク完了後に終了すること、および応答なしゴーストでタイムアウト後に安全終了することを確認する。
5. **`#316` ユーティリティウィンドウ改善**: 設定・情報等の補助ウィンドウでデザイン統一、`rAF` コアレスによる滑らかな移動、`work_area()` 基準の初期配置を確認する。

### Wave 2 (Standard Spec)

6. **`#311` `metainfo-standard`**: 正常なメタ情報を持つゴーストで情報表示に補完反映されること、および不正ファイル時にクラッシュせず `descript.txt` へフォールバックすることを確認する。

### Wave 3 (Android Parity — 実機検証必須)

7. **`#295` 通知・トレイ再利用・メニューボタン置き換え**: Android 実機で既存トレイ画像資産が常駐通知アイコンと既存のアプリ内メニュー起動ボタン（置き換え後）の両方に反映され、ゴースト切替時も追従することを確認する。
8. **`#319` インアプリ⇔オーバーレイ連続性**: Android 実機でモード切替を行い、位置・サーフェス・着せ替え・バルーン状態が連続保持されることを確認する。
9. **`#324` バックグラウンド音声**: Android 実機でオーバーレイ／バックグラウンド稼働中の音声再生、他アプリ割り込み時の停止・復帰、設定 OFF 時のミュートを確認する。

## 5. GitHub Issue Sync Check

トリアージ結果が全 27 件と一致していることを随時確認するコマンド:

```powershell
gh issue list --state open --limit 100 --json number,title,labels
```

## 6. Verification Log (2026-12-06)

- **Phase 1 Baseline**:
  - `gh issue list --state open`: 27 件確認（`spec.md` と完全一致）
  - `npm run verify:spec`: PASS（List Files: 265, Corrupted Table Rows: 0, Broken `.md` Links: 0, Unlisted Leaf Specs: 0, Missing Impl Paths: 0）
  - `npm run typecheck`: PASS
  - `cargo check --tests --manifest-path src-tauri/Cargo.toml`: PASS
- **US1 Automated Suites (`T008`–`T013`)**:
  - `tests/surface/surface-collision-detection.test.ts` (`#248`): 11/11 passed
  - `tests/ui/modal/modal-dialog/inputs-hardening.test.ts` (`#285`): 11/11 passed
  - `tests/ui/modal/calendar-modal.test.ts` (`#296`): 4/4 passed
  - `tests/ui/menu/bind-menu.test.ts` (`#322`): 2/2 passed
  - `tests/balloon/balloon-events.test.ts` + `tests/balloon/balloon-window/gesture.test.ts` (`#326`): 3/3 + 5/5 passed
  - Total: **6 test files passed, 36/36 tests passed**
- **Android Guard (`T014`)**:
  - `#321` は Android 実機リリースビルドでの確認完了まで `android_device_pending` として OPEN 維持。
- **Wave 1〜3 Implementation & Final Quality Gates (`T005`–`T007`, `T016`–`T043`)**:
  - Wave 1 (`#315` Rust `image.rs`/`surface_image.rs` + `assets.ts` クロマキー統一・Emily 実機確認 OK、`#327` サイドバー比率、`#328` 表示前プリロード、`#317` `OnClose` 待機・強制終了、`#316` `work_area()` 配置・`rAF` ドラッグ移動): **実装・Vitest 18/18 PASS**
  - Wave 2 (`#311` `metainfo.json` 非破壊オーバーレイ・不正時フォールバック・ゴースト情報ライセンス表示・Rust 単体テスト): **実装・`cargo check --tests` PASS**
  - Wave 3 (`#295` トレイ画像再利用・既存アプリ内メニューボタン置換、`#319` 連続性スナップショット IPC、`#324` バックグラウンド音声ポリシー): **Rust / TS / Kotlin プラグインコマンド実装済み（Android 実機での通知ビットマップ・AudioManager・オーバーレイ切替は実機未検証）**
  - Final Gates: `npx @biomejs/biome check` PASS / `npm run typecheck` PASS / `cargo check --tests` PASS / `cargo fmt --check` PASS / `npm run lint:coupling` Grade A (Critical 0 / High 0 / Cycles 0) PASS / `npm run verify:spec` PASS（テーブル破損 0 / リンク切れ 0 / 未登録仕様 0）
  - GitHub Issue クローズ・ラベル整理: オーナー判断により `v0.3.0` リリース確認まで OPEN 維持。
