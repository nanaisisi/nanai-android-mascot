# 設計ドキュメント目次 (`doc/design/`)

`docs/doc/design/` 配下の UI 設計・キャッシュ/非同期設計・計画仕様・調査記録のディレクトリ目次です。テーマ別の横断目次は [topics/index.md](../topics/index.md) を参照してください。

---

## 1. UI・ウィンドウ設計 (`ui/`)

| 文書 | 区分 | 概要 |
| :--- | :--- | :--- |
| [window-design.md](./ui/window-design.md) | 設計仕様 | ウィンドウ設計（Windows 検証 / Android Single Container） |
| [ui-and-menu-spec.md](./ui/ui-and-menu-spec.md) | 設計仕様 | 標準 UI および拡張メニュー仕様書 |
| [mockup-and-android-spec.md](./ui/mockup-and-android-spec.md) | 設計仕様 | UI/UX & モックアップ仕様書（PC / モバイル画面設計） |
| [css-sizing-spec.md](./ui/css-sizing-spec.md) | 設計仕様 | CSS サイジング仕様 |
| [license-display-study.md](./ui/license-display-study.md) | 検討案（未決定） | ライセンス表示モーダル・配布/CI 統合方針の検討 |

---

## 2. キャッシュ・非同期・パフォーマンス (`cache-and-async/`)

| 文書 | 区分 | 概要 |
| :--- | :--- | :--- |
| [ghost-loading-and-animation-policy.md](./cache-and-async/ghost-loading-and-animation-policy.md) | 設計方針 | ゴースト読み込み・バナー・サーフィス描画の負荷対策コンセプト |
| [performance-and-ipc-stabilization.md](./cache-and-async/performance-and-ipc-stabilization.md) | 設計仕様 | パフォーマンス・IPC 安定化方針 |
| [web-wasm-rust-integration-spec.md](./cache-and-async/web-wasm-rust-integration-spec.md) | 設計仕様 | Web / WASM / Rust 統合仕様 |
| [android-arm-multiruntime-and-cache-architecture.md](./cache-and-async/android-arm-multiruntime-and-cache-architecture.md) | 設計仕様 | Android ARM マルチランタイム・キャッシュ設計 |
| [android-cache-and-async-architecture.md](./cache-and-async/android-cache-and-async-architecture.md) | 設計仕様 | Android キャッシュ・非同期アーキテクチャ |
| [android-system-and-crate-cleanup-plan.md](./cache-and-async/android-system-and-crate-cleanup-plan.md) | 整理計画 | Android システムおよびクレート整理計画 |
| [cache-async-implementation-roadmap.md](./cache-and-async/cache-async-implementation-roadmap.md) | 計画記録 | キャッシュ・非同期実装ロードマップ |

> 要慎重検討の `cache-system-reassessment.md` は [sensitive/index.md](../sensitive/index.md) へ分離しました。

---

## 3. 計画・仕様保証 (`planning/`)

| 文書 | 区分 | 概要 |
| :--- | :--- | :--- |
| [spec-implementation-and-assurance-plan.md](./planning/spec-implementation-and-assurance-plan.md) | 計画仕様 | 仕様実装・動作保証 通貫計画（保証レベル L0〜L4・Phase A〜F） |
| [loading-state-plan.md](./planning/loading-state-plan.md) | 計画仕様 | ローディング状態表示計画 |

> 過去の統合仕様・旧ロードマップ・調査記録は [archive/index.md](../archive/index.md) へ退避しました。
