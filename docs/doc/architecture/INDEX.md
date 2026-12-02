# Rust / WASM 大部分移行計画：目次とドキュメント構造

本フォルダ内の設計ドキュメントは、「**概案** ➔ **各論 (1〜5)** ➔ **総論**」の明確な論理構造で構成されています。

---

## 1. 概案（概要・背景・検討アジェンダ）

- **[rust-migration-overview.md](./rust-migration-overview.md)**：概案
  - プロジェクトの現状、課題、移行がもたらす価値、および各論のアジェンダ。

---

## 2. 各論（個別の技術テーマ深掘り）

- **[rust-migration-api-extensibility.md](./rust-migration-api-extensibility.md)**：各論1
  - API活用と拡張性・改変性の統合設計（`web-sys`、IPC統合、モジュールクレート分離）。
- **[rust-migration-memory.md](./rust-migration-memory.md)**：各論2
  - WASMにおけるメモリ管理とゼロコピー（Zero-Copy）戦略（ポインタ共有、WebWorker解体）。
- **[rust-migration-ecs.md](./rust-migration-ecs.md)**：各論3
  - Bevy-ECS にインスパイアされたデータ指向エンジン（Arekaモデル）。
- **[rust-boundary-responsibilities.md](./rust-boundary-responsibilities.md)**：各論4
  - Web側 (TS) ⇔ WASM (Rust) ⇔ アプリ側 (Native Rust) の3層境界と明確な役割分担。
- **[rust-wasm-tradeoffs.md](./rust-wasm-tradeoffs.md)**：各論5/6
  - WASM 採用における課題・制約（`shrink` 不在）と Native Rust オフロード比較。
- **[rust-paradigms-design.md](./rust-paradigms-design.md)**：各論7
  - 関数型 (FP) とオブジェクト指向 (OOP) の活用と関与設計（層ごとのパラダイム適正）。
- **[asset-caching-strategy.md](./asset-caching-strategy.md)**：各論8
  - アセットプリロード & 三層キャッシュ保持戦略（キャラクター系常時保持・バルーン動的ロード・メニュー一括初期ロード）。
- **[wasm-module-architecture.md](./wasm-module-architecture.md)**：各論9
  - WASM バインディングのモジュール分割構造（`ui/ts/core/wasm/`）と統合ファサード設計。

---

## 3. 総論（総合結果・最終結論・ロードマップ）

- **[rust-migration-summary.md](./rust-migration-summary.md)**：総論
  - 各論（1〜5）の検討結果の統合、ハイブリッドアーキテクチャの最終決定、および段階的移行ロードマップ。

---

## 4. SHIORI 実行基盤・互換設計

- **[shiori-runtime-and-dynamic-module-policy.md](./shiori-runtime-and-dynamic-module-policy.md)**
  - SHIORI 実行環境および動的モジュール配信・ロード方針（WebView 主導・`wasmi` 削減・DFM・サイドローディング）。
- **[shiori-support-design.md](./shiori-support-design.md)**
  - 単一ゴースト・複数キャラクター前提での SHIORI 対応検討・実行アーキテクチャ設計（`.so` 分離、`ssu` SAORI シム、段階ロードマップ）。

---

## 5. ネイティブ化検討案（破壊的変更オプション・ドラフト）

- **[native-architecture-study.md](./native-architecture-study.md)**
  - Windows / Android 横断でのネイティブ化アーキテクチャ検討案（直近の局所対応と全面的な破壊的変更オプションの分離整理）。
- **[external-crate-sharing-study.md](./external-crate-sharing-study.md)**
  - 他ベースウェア等との共通化検討（既存外部クレートの利用方針、外部クレート化・重複整理案、段階的移行ステップ）。
- **[ts-to-wasm-migration-plan.md](./ts-to-wasm-migration-plan.md)** *(要慎重検討)*
  - TypeScript から WASM (Rust) への網羅的移行ロードマップ（フェーズ 1〜3 完了記録と残タスク）。
