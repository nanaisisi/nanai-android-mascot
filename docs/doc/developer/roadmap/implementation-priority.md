# 実装の優先度（Implementation Priority）

本文書では、[implementation-roadmap.md](./implementation-roadmap.md)・[v0.3.0-release-plan.md](./v0.3.0-release-plan.md)・[deferred-implementation-plan.md](./deferred-implementation-plan.md)・[spec-implementation-and-assurance-plan.md](../planning/spec-implementation-and-assurance-plan.md) を横断し、現在の開発フェーズ（Phase 4 実機 QA〜`v0.3.0` リリース、および長期トラック）における実装優先度を **P0〜P3** で整理します。

---

## 1. 優先度ティア一覧

| 優先度 | 位置づけ | 主な対象 |
| :--- | :--- | :--- |
| **P0** | 最優先（リリースブロッカー・品質ゲート） | Phase 4 実機 QA（実装済み 31 件の確認）、静的検証・テストゲート、リリース準備 |
| **P1** | 高優先（`v0.3.0` コア互換・UX 修正・設計判断） | 未実装 19 件のうち設計方針決定、表示・プラットフォーム不具合修正、Android 基本体験、規格基盤 |
| **P2** | 中優先（性能・非同期・CI・動作保証引き上げ） | GPU / 非同期改善、CI での `.nar` 生成、既実装の未配線修正（L1→L3 引き上げ） |
| **P3** | 長期・継続 / 将来検討 | Phase 6 規格対応・高負荷ゴースト最適化・多言語拡充、Phase 5 ストア・署名、別枠センシティブ領域 |

---

## 2. P0: 最優先（リリースブロッカー・実機 QA・品質ゲート）

Phase 1〜3 は完了しているため、直近のボトルネックは **実装済み機能の動作保証（Phase 4 QA）と `v0.3.0` 出荷準備** です。

1. **実装済み 31 件の Windows / Android 実機確認（Phase 4 QA）**
   - 破壊的変更・永続化・OS 連携が絡む項目を優先検証する（詳細は [v0.3.0-release-plan.md](./v0.3.0-release-plan.md) を参照）：
     - **Windows**: NSIS 導入、`tauri-plugin-updater` 実更新（`#363`）、Scoop 更新時の `userData` 永続化（`#362`）、ポータブルモード、タスクバー連結プレビュー、`.nar` 関連付け、`#352`（`alignmenttodesktop` / `osuwari` / 軸ロック）
     - **Android**: Release APK（R8 難読化）でのオーバーレイ表示確認（`#321` は修正済みとしてクローズ済み・`#380` で総合 QA）、`NanaiForegroundService`、SD カード移動、SAF 経由 `.nar` 取り込み
2. **静的検証・テストゲートの通過**
   - `npm run verify:spec`
   - `cargo check --tests --manifest-path src-tauri/Cargo.toml` / `cargo fmt --check --manifest-path src-tauri/Cargo.toml` / `npm run lint:rust`
   - `npx @biomejs/biome check` / `npx vitest run`
3. **リリース準備**
   - `Cargo.toml` / `tauri.conf.json` の `version` 更新、`RELEASE_HIGHLIGHTS.md` 整備、実装済み Issue（31 件）のクローズ

---

## 3. P1: 高優先（`v0.3.0` 未実装 19 件のうちコア互換・UX 修正・設計判断）

新機能追加よりも、**既存 UX の不具合修正・規格互換の土台・設計上の意思決定** を先に進めます。

| 優先順 | 対象 | 理由 |
| :--- | :--- | :--- |
| **1** | `#308` Consider any shiori（各種 SHIORI エンジンの対応検討）、`#353` プラグイン機能の削除／再設計判断、`#361` `v0.3.0` 計画確定 | SHIORI 対応方針と設計方針を先に決めないと不要な実装・保守負債が増えるため |
| **2** | `#328` メインキャラ・n キャラ・カレンダー間の縦幅差に伴うメニュー切替改善、`#365` `#[cfg(windows)]` の Linux / macOS 向け整理・改善 | ユーザー体感の不具合と Windows 依存条件分岐による非 Windows 制限を解消するため |
| **3** | `#295` / `#319` / `#324` Android 常駐通知・オーバーレイ連続性・背景音声制御 | Android 版の基本体験（復帰導線・音声競合防止）に直結するため |
| **4** | `#311` `metainfo-standard` 対応、`#345` 代替 SAORI、`#350` / `#351` / `#346` ファイル判定・SVG 対応 | ゴースト／バルーン互換性とアセット読み込みの安全性・表現力を底上げするため |
| **5** | `#364` SSP 追随の実験的・詳細設定（`config/advanced.md`）、`#355` 独自性・非コピー改善 | SSP 本体設定の追随とオリジナリティ確保を進めるため |

---

## 4. P2: 中優先（性能・非同期・CI・動作保証レベル引き上げ）

機能が増えてきた後に効いてくる基盤改善と、見かけ上の「実装済」を実動作保証（L3/L4）へ引き上げる作業です。

1. **性能・非同期・操作性（`v0.3.0` 残タスク）**
   - `#356` GPU アクセラレーション改善、`#357` 非同期処理改善、`#336` pono-droid 風マルチタップ対応
2. **CI・配布自動化**
   - `#349` CI での `.nar` ファイル生成、ライセンス生成物の CI 鮮度検証
3. **既実装機能の配線漏れ解消（[spec-implementation-and-assurance-plan.md](../planning/spec-implementation-and-assurance-plan.md) Phase A〜C）**
   - Write-only に留まっている `--balloon-*` CSS 変数等の消費側接続
   - 基準ゴースト（`assets/ghost/mock_nanai`）を用いた実 DOM / Canvas / IPC 通貫テスト（L3）構築

---

## 5. P3: 長期・継続 / 将来検討（`v0.3.0` 以降）

スコープが大きく継続投資が必要なトラックです。`v0.3.0` の完了を待ってから段階的に進めます。

1. **Phase 6: 規格対応・高負荷互換・多言語化（長期トラック）**
   - `#244`（3 人目以降の複数シェル）、`#250`（規格サポート破損箇所）、`#284`（多様なゴースト／SHIORI 安定化）
   - カレンダー専用ウィンドウ強化、高負荷ゴースト（`CLDSP2+` / `ssp_doom`）向け最適化、多言語ロケール拡充
2. **Phase 5: 署名・アプリストア対応**
   - Windows 商用/OSS 署名、Android Keystore 本番運用、Microsoft Store / Google Play / F-Droid / winget
3. **別枠センシティブ領域（要 PoC・段階導入）**
   - キャッシュシステム統合、TS/WASM/Rust 境界整理、外部クレート化、Android オーバーレイ完全ネイティブ化（詳細は [deferred-implementation-plan.md](./deferred-implementation-plan.md) を参照）
4. **将来検討する非規格の基本動作（環境変化・堅牢性）**
   - マルチモニタ構成変更・解像度変更時の画面外ウィンドウ位置救出、クラッシュ後の自動リカバリ・状態復元など、利用環境の広がりに応じて必要となるベースウェア基本機能

---

## 6. 推奨の着手順

1. **P0 の品質ゲート（静的検証・テスト）と主要 QA（Windows / Android）を通す**。
2. **P1 の `#361`（スコープ確定）と `#353`（プラグイン方針）を決め**、`v0.3.0` に含める項目と `v0.3.1+` へ回す項目を切り分ける。
3. **`v0.3.0` 対象に絞った P1 タスクを消化 → リリース** し、その後に P2（性能・非同期・L3 保証）と P3（長期規格対応）へ移行する。
