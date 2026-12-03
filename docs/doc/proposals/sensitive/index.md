# 要慎重検討（センシティブ・未決定）文書目次 (`doc/proposals/sensitive/`)

破壊的変更・互換性切り捨て判断・ネイティブ/OS 境界刷新に関わる未決定の検討案です。通常の段階的改善（Phase 2）とは切り分け、着手前に方針合意・PoC 検証を行う前提で参照してください。

---

| 文書                                                                                 | 対象領域               | 概要                                                                               |
| :----------------------------------------------------------------------------------- | :--------------------- | :--------------------------------------------------------------------------------- |
| [cache-system-reassessment.md](./cache-system-reassessment.md)                       | キャッシュ統廃合       | 全キャッシュシステムの棚卸し・統合・廃止検討                                       |
| [native-architecture-study.md](./native-architecture-study.md)                       | ネイティブ化           | Windows / Android 横断でのネイティブ化アーキテクチャ検討案                         |
| [ts-to-wasm-migration-plan.md](./ts-to-wasm-migration-plan.md)                       | WASM 移行              | TypeScript → WASM (Rust) 網羅的移行ロードマップ                                    |
| [external-crate-sharing-study.md](./external-crate-sharing-study.md)                 | 外部クレート化         | 他ベースウェア等との共通化・ABI 分離検討                                           |
| [ssp-extension-triage.md](./ssp-extension-triage.md)                                 | SSP 拡張仕分け         | `ukadoc-ssp/functions` の取捨選択・実装方針                                        |
| [custom-operation-system-study.md](./custom-operation-system-study.md)               | 操作体系改変           | NAM 独自操作システムおよびメニュー拡張検討                                         |
| [android-window-architecture.md](./android-window-architecture.md)                   | Android 方式比較       | Android ウィンドウ／オーバーレイ提供方式の全 5 案比較                              |
| [android-native-overlay-study.md](./android-native-overlay-study.md)                 | ネイティブ View 化     | Android オーバーレイのネイティブ View 化案（案 3〜4）                              |
| [android-overlay-return-to-app-study.md](./android-overlay-return-to-app-study.md)   | OS 制約・復帰導線      | オーバーレイからアプリ画面へ戻る導線の検討（BAL 制約等）                           |
| [android-overlay-scaling-bounds-study.md](./android-overlay-scaling-bounds-study.md) | スケーリング・境界仕様 | Android オーバーレイ・アプリ画面間の拡大上限・境界クランプ・サイズ共有の未決定論点 |
