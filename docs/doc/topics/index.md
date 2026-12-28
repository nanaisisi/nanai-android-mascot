# テーマ別トピック目次 (Topics Index)

本文書は、`docs/doc/` 配下に散在する仕様書・開発ガイド・検討書を **テーマ別および位置づけ（現行実装の記録・暫定仕様 / 通常検討書 / 要慎重検討の論調を含む検討案 / アーカイブ）** に整理した総合目次です。全体の入口は [docs/README.md](../../README.md) を参照してください。

---

## 1. 開発ロードマップ・計画管理

| 文書                                                                                                  | 区分                  | 概要                                                                               |
| :---------------------------------------------------------------------------------------------------- | :-------------------- | :--------------------------------------------------------------------------------- |
| [implementation-roadmap.md](../developer/roadmap/implementation-roadmap.md)                           | 現行計画              | Phase 1〜6 の全体開発ロードマップ                                                  |
| [v0.3.0-release-plan.md](../developer/roadmap/v0.3.0-release-plan.md)                                 | 現行計画 (v0.3.0)     | v0.3.0 リリース計画・進捗チェックリスト（Issue リスク対応 4 Wave 統合）            |
| [implementation-priority.md](../developer/roadmap/implementation-priority.md)                         | 現行計画 (優先度)     | P0〜P3 の実装優先度およびリスク対応ティア整理                                      |
| [issue-exposed-risks.md](../developer/process/issue-exposed-risks.md)                                 | リスク棚卸し          | Open Issue から露呈したプロジェクトリスク一覧（R1〜R8）                            |
| [issue-risk-mitigation-plan.md](../developer/process/issue-risk-mitigation-plan.md)                   | リスク対応計画        | R1〜R8 リスク対応案（Wave 0〜3・完了条件・意思決定ポイント）                       |
| [documentation-reclassification-plan.md](../developer/roadmap/documentation-reclassification-plan.md) | 現行計画 (Phase 1)    | ドキュメント再分類・トピック整理の作業計画                                         |
| [near-term-implementation-plan.md](../developer/roadmap/near-term-implementation-plan.md)             | 現行計画 (Phase 2)    | 当面の細かい実装手順（`#283`, `#282`, `#270` 等）                                  |
| [deferred-implementation-plan.md](../developer/roadmap/deferred-implementation-plan.md)               | 現行計画 (Phase 3〜6) | 後回し・長期・センシティブ課題の段階計画（`#251`, `#284`, `#250`, `#248`, `#244`） |

---

## 2. 配布・更新・インストール・設定

| 文書                                                                                                            | 区分             | 概要                                                                    |
| :-------------------------------------------------------------------------------------------------------------- | :--------------- | :---------------------------------------------------------------------- |
| [installation.md](../user/installation.md)                                                                      | ユーザー向け     | Windows / Android のインストール手順・ソースビルド                      |
| [app-updater.md](../developer/release-and-ops/app-updater.md)                                                   | 確定仕様         | `tauri-plugin-updater` による本体自動アップデーター・署名・分類         |
| [code-continuity-and-upgrade-policy.md](../developer/release-and-ops/code-continuity-and-upgrade-policy.md)     | 確定方針         | アップデート時の後方互換性・データ移行・コード継続性方針                |
| [distribution-strategy.md](../developer/release-and-ops/distribution-strategy.md)                               | 確定方針         | 配布形態（ストア vs 直接配布）、形式×経路、アセット保護方針             |
| [packaging-and-release.md](../developer/release-and-ops/packaging-and-release.md)                               | 確定仕様         | Windows / Android のパッケージングおよび `release.yml` 公開フロー       |
| [toml-configuration.md](../developer/release-and-ops/toml-configuration.md)                                     | 確定仕様         | `config.initial.toml` / `config.local.toml` の構造と永続化棲み分け      |
| [windows-install-and-data-directory-study.md](../proposals/studies/windows-install-and-data-directory-study.md) | 検討案（未決定） | Windows 配置先・`UserDataRoot` 分離・マルチドライブ・`install.ps1` 検討 |

---

## 3. ウィンドウ・スナップ・Android オーバーレイ

| 文書                                                                                                                             | 区分     | 概要                                                          |
| :------------------------------------------------------------------------------------------------------------------------------- | :------- | :------------------------------------------------------------ |
| [window-design.md](../developer/design-ui/window-design.md)                                                                      | 設計仕様 | Windows 検証・Android Single Container 設計                   |
| [window-snap/index.md](../ssp-spec/external-specs/window-snap/index.md)                                                          | 詳細仕様 | ウィンドウ・スナップ、ボーダーコリジョン、位置リセット仕様    |
| [window-and-ghost-preloading-architecture.md](../developer/window-and-shell/window-and-ghost-preloading-architecture.md)         | 確定仕様 | ウィンドウ・ゴースト先行キャッシュ設計                        |
| [android-overlay-and-service-spec/index.md](../nam-spec/platform/android-overlay-and-service-spec/index.md)                      | 確定仕様 | Android システムオーバーレイおよび ForegroundService 常駐仕様 |
| [android-unified-overlay.md](../nam-spec/android-unified-overlay.md)                                                             | 機能仕様 | Android 全キャラ単一ウインドウ統合表示（opt-in）              |
| [ssp-windows-taskbar-jumplist-spec.md](../developer/window-and-shell/ssp-windows-taskbar-jumplist-spec.md)                       | 確定仕様 | Windows タスクバー JumpList 仕様                              |
| [windows-taskbar-and-preview-spec.md](../developer/window-and-shell/windows-taskbar-and-preview-spec.md)                         | 暫定仕様 | Windows タスクバー表示・プレビュー仕様（`#270`）              |
| [system-tray-troubleshooting-and-architecture.md](../developer/window-and-shell/system-tray-troubleshooting-and-architecture.md) | 確定仕様 | システムトレイ構成・トラブルシューティング                    |

---

## 4. SHIORI・さくらスクリプト・サーフェス・VFS

| 文書                                                                                                                             | 区分     | 概要                                                    |
| :------------------------------------------------------------------------------------------------------------------------------- | :------- | :------------------------------------------------------ |
| [shiori-integration/index.md](../nam-spec/shiori-script/shiori-integration/index.md)                                             | 確定仕様 | SHIORI 組み込み統合技術仕様                             |
| [shiori-support-design.md](../developer/architecture/shiori-support-design.md)                                                   | 設計仕様 | SHIORI 対応検討・実行アーキテクチャ設計                 |
| [plugin-and-shiori-fallback-spec/index.md](../nam-spec/shiori-script/plugin-and-shiori-fallback-spec/index.md)                   | 確定仕様 | プラグイン・SHIORI・SAORI フォールバック階層仕様        |
| [sakura-script-and-balloon-spec/index.md](../nam-spec/shiori-script/sakura-script-and-balloon-spec/index.md)                     | 確定仕様 | さくらスクリプトパーサー・バルーン文字送り仕様          |
| [surfaces-and-collision-spec/index.md](../nam-spec/ghost/surfaces-and-collision-spec/index.md)                                   | 確定仕様 | `surfaces.txt` アニメーション合成・当たり判定仕様       |
| [surface-and-subchar-spec/index.md](../nam-spec/ghost/surface-and-subchar-spec/index.md)                                         | 確定仕様 | 表情差分・サブキャラクター（`\1`）対応仕様              |
| [encoding-and-vfs-spec/index.md](../nam-spec/platform/encoding-and-vfs-spec/index.md)                                            | 確定仕様 | Shift_JIS ↔ UTF-8 変換・仮想ファイルシステム (VFS) 仕様 |
| [standard-ghost-spec/index.md](../nam-spec/ghost/standard-ghost-spec/index.md)                                                   | 確定仕様 | 公式サンプルゴースト（`mock_nanai`）仕様                |
| [ghost-import-and-asset-separation-spec/index.md](../nam-spec/ghost/ghost-import-and-asset-separation-spec/index.md)             | 確定仕様 | `.nar` 取り込み・アセット分離仕様                       |
| [ghost-boot-and-switch-unified-lifecycle-spec.md](../developer/window-and-shell/ghost-boot-and-switch-unified-lifecycle-spec.md) | 確定仕様 | ゴースト起動・切り替え統合ライフサイクル仕様            |

---

## 5. UI・メニュー・バルーン・ライセンス

| 文書                                                                                     | 区分             | 概要                                       |
| :--------------------------------------------------------------------------------------- | :--------------- | :----------------------------------------- |
| [ui-and-menu-spec.md](../developer/design-ui/ui-and-menu-spec.md)                        | 設計仕様         | 標準 UI および拡張メニュー仕様             |
| [ssp-menu-exact-spec.md](../developer/balloon-and-menu/ssp-menu-exact-spec.md)           | 確定仕様         | SSP 互換メニュー構造仕様                   |
| [context-menu-spec/index.md](../nam-spec/ui/context-menu-spec/index.md)                  | 確定仕様         | コンテキストメニュー・フライアウト展開仕様 |
| [submenu-window-spec/index.md](../nam-spec/ui/submenu-window-spec/index.md)              | 確定仕様         | サブメニューウィンドウ仕様                 |
| [menu-bitmap/index.md](../ssp-spec/external-specs/menu-bitmap/index.md)                  | 詳細仕様         | オーナードローメニュー・背景画像仕様       |
| [explorer/index.md](../ssp-spec/external-specs/explorer/index.md)                        | 詳細仕様         | エクスプローラ機能仕様                     |
| [balloon-dpi-scaling-spec.md](../developer/balloon-and-menu/balloon-dpi-scaling-spec.md) | 確定仕様         | バルーン DPI スケーリング仕様              |
| [license-display-study.md](../proposals/studies/license-display-study.md)                | 検討案（未決定） | ライセンス表示モーダル・配布統合方針の検討 |
| [calendar-enhancement-study.md](../proposals/studies/calendar-enhancement-study.md)      | 検討案（未決定） | カレンダー専用ウィンドウ化・機能強化の検討 |

---

## 6. アーキテクチャ・ビルド・品質検証

| 文書                                                                                                         | 区分             | 概要                                                                |
| :----------------------------------------------------------------------------------------------------------- | :--------------- | :------------------------------------------------------------------ |
| [architecture.md](../developer/core/architecture.md)                                                         | 現行記録 / 設計  | システム全体アーキテクチャ（Frontend / Tauri / Rust）               |
| [doc/index.md](../index.md)                                                                                  | 全体目次         | `docs/doc/` 全体の領域別ルート目次                                  |
| [developer/index.md](../developer/index.md)                                                                  | ディレクトリ目次 | `doc/developer/` 開発ガイド・設計・計画・プロセス目次               |
| [developer/design-ui/index.md](../developer/design-ui/index.md)                                              | サブ目次         | UI・ウィンドウ設計 (`design-ui/`)                                   |
| [developer/design-cache-and-async/index.md](../developer/design-cache-and-async/index.md)                    | サブ目次         | キャッシュ・非同期・IPC 設計 (`design-cache-and-async/`)            |
| [developer/architecture/index.md](../developer/architecture/index.md)                                        | サブ目次         | SHIORI 等アーキテクチャ設計 (`architecture/`)                       |
| [nam-spec/index.md](../nam-spec/index.md)                                                                    | ディレクトリ目次 | `doc/nam-spec/` NAM 内部仕様目次                                    |
| [ssp-spec/index.md](../ssp-spec/index.md)                                                                    | ディレクトリ目次 | `doc/ssp-spec/` SSP 互換仕様目次                                    |
| [user/index.md](../user/index.md)                                                                            | ディレクトリ目次 | `doc/user/` ユーザー向けドキュメント目次                            |
| [proposals/index.md](../proposals/index.md)                                                                  | ディレクトリ目次 | `doc/proposals/` 検討中・未決定（通常検討 / 調査 / 要慎重検討）目次 |
| [archive/index.md](../archive/index.md)                                                                      | ディレクトリ目次 | `doc/archive/` 旧計画・履歴・旧移行記録目次                         |
| [compliance/index.md](../compliance/index.md)                                                                | ツール用データ   | `doc/compliance/` スクリプト参照用・仕様準拠監査データ              |
| [build-configuration.md](../developer/release-and-ops/build-configuration.md)                                | 確定仕様         | Vite / Cargo Features / ビルド・検証コマンドリファレンス            |
| [dev-troubleshooting.md](../developer/release-and-ops/dev-troubleshooting.md)                                | 開発リファレンス | 開発時の既知バグ・環境制約・リンター・IPC トラブル対処集            |
| [strict-code-verification-system.md](../developer/release-and-ops/strict-code-verification-system.md)        | 確定仕様         | リンター・検証ゲート運用仕様                                        |
| [code-continuity-and-upgrade-policy.md](../developer/release-and-ops/code-continuity-and-upgrade-policy.md)  | 現行方針 / 運用  | コードの継続性とアップデート互換性方針（データ・IPC・署名鍵保護）   |
| [dpi-patch-spec.md](../developer/specs/dpi-patch-spec.md)                                                    | 既知パッチ記録   | `Cargo.toml` の `dpi` パッチ仕様（`#251`）                          |
| [asset-caching-strategy.md](../archive/rust-migration/asset-caching-strategy.md)                             | 現行設計         | 三層アセットキャッシュ戦略                                          |
| [wasm-module-architecture.md](../archive/rust-migration/wasm-module-architecture.md)                         | 現行設計         | WASM モジュール構成                                                 |
| [spec-implementation-and-assurance-plan.md](../developer/planning/spec-implementation-and-assurance-plan.md) | 計画仕様         | 仕様実装・動作保証通貫計画（保証レベル L0〜L4）                     |

---

## 7. 要慎重検討（一部に破壊的変更・互換判断の論調を含む検討案）

以下の文書には **既存挙動・互換性・ネイティブ/UI 境界に大きく踏み込む選択肢や論調** が含まれています（未決定）。通常の段階的改善と切り分け、着手前に方針合意・検証を行う前提で参照してください。

| 文書                                                                                                    | 区分                       | センシティブな理由                                                                   |
| :------------------------------------------------------------------------------------------------------ | :------------------------- | :----------------------------------------------------------------------------------- |
| [cache-system-reassessment.md](../proposals/sensitive/cache-system-reassessment.md)                     | センシティブ検討           | 描画・SHIORI 応答・メモリ・競合状態へ広範囲に影響                                    |
| [native-architecture-study.md](../proposals/sensitive/native-architecture-study.md)                     | センシティブ検討           | 脱 Tauri / ネイティブ UI 再構築を含む破壊的変更オプション整理                        |
| [ts-to-wasm-migration-plan.md](../proposals/sensitive/ts-to-wasm-migration-plan.md)                     | センシティブ検討           | TS / WASM / Rust 間のデータ契約・責務境界の大規模変更                                |
| [external-crate-sharing-study.md](../proposals/sensitive/external-crate-sharing-study.md)               | 大規模リファクタ検討       | 仕様変更なし（互換影響は軽微）だが作業量が膨大で、別リポジトリ化は開発運用負荷が高い |
| [ssp-extension-triage.md](../proposals/sensitive/ssp-extension-triage.md)                               | 仕様判断（センシティブ）   | SSP 独自拡張の実装・切り捨て判断と保守負債への影響                                   |
| [custom-operation-system-study.md](../proposals/sensitive/custom-operation-system-study.md)             | UI仕様改変（センシティブ） | UI 仕様・SSP メニュー互換の独自改変に関わるため慎重検討                              |
| [android-window-architecture.md](../proposals/sensitive/android-window-architecture.md)                 | センシティブ検討           | Android ウィンドウ／オーバーレイ方式の根本選択                                       |
| [android-native-overlay-study.md](../proposals/sensitive/android-native-overlay-study.md)               | センシティブ検討           | Android オーバーレイのネイティブ View 化・JNI スレッド安全性                         |
| [android-overlay-return-to-app-study.md](../proposals/sensitive/android-overlay-return-to-app-study.md) | センシティブ検討           | Android OS 制約（BAL 等）に関わるアプリ復帰導線                                      |

---

## 8. アーカイブ・履歴文書

過去の検討・履歴として保存している文書です。現在の実装優先度やタスクは [implementation-roadmap.md](../developer/roadmap/implementation-roadmap.md) を参照してください。

- [TODO.md](../archive/planning/TODO.md)
- [pending-issues-and-roadmap.md](../archive/planning/pending-issues-and-roadmap.md)
- [implementation_plan.artifact.md](../archive/planning/implementation_plan.artifact.md)
- [doc-history.md](../archive/planning/doc-history.md)
