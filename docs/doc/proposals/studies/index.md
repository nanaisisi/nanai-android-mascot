# 通常検討書目次 (`doc/proposals/studies/`)

`docs/doc/proposals/studies/` 配下の未決定の検討書一覧です。

| 文書                                                                                                     | 概要                                                                    |
| :------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------- |
| [windows-install-and-data-directory-study.md](./windows-install-and-data-directory-study.md)             | Windows 配置先・`UserDataRoot` 分離・マルチドライブ・`install.ps1` 検討 |
| [binary-and-directory-naming-study.md](./binary-and-directory-naming-study.md)                           | 実行ファイル名・ディレクトリ名・CLI エイリアスの命名方針検討            |
| [nam-alias-reassessment-study.md](./nam-alias-reassessment-study.md)                                     | crates.io 公開を中心とした `nam` プレフィックス・クレート命名方針の再検討 |
| [crates-publish-necessity-study.md](./crates-publish-necessity-study.md)                                 | 全 8 クレート別の crates.io 公開要不要・リスク・推奨判定の詳細評価       |
| [ssp-config-compatibility-and-portability-study.md](./ssp-config-compatibility-and-portability-study.md) | SSP 設定互換性・相互移植性・拡張子統一の検討                            |
| [license-display-study.md](./license-display-study.md)                                                   | ライセンス表示モーダル・配布/CI 統合方針の検討                          |
| [tauri-plugin-migration-study.md](./tauri-plugin-migration-study.md)                                     | Tauri v2 全公式プラグイン 31 種および自作プラグイン化の移行検討         |
| [calendar-enhancement-study.md](./calendar-enhancement-study.md)                                         | カレンダー専用ウィンドウ化・スキン・機能強化方針の検討                  |
| [high-load-ghost-optimization-study.md](./high-load-ghost-optimization-study.md)                         | `CLDSP2+` / `ssp_doom` 目標の高負荷ゴースト最適化・SSP 学習方針の検討   |
| [shell-mouse-shiori-integration-study.md](./shell-mouse-shiori-integration-study.md)                     | シェルマウス操作と SHIORI 応答・状態連携強化方針の検討                  |
| [hit-test-transparency-improvement-study.md](./hit-test-transparency-improvement-study.md)               | 判定透過（クリックスルー / Alpha ヒットテスト）の段階的改善案の検討     |
| [quic-http3-support-study.md](./quic-http3-support-study.md)                                             | SSP 最新バージョン追随を見据えた QUIC / HTTP/3 対応の適用可否・段階的導入検討 |
| [cargo-config-separation-study.md](./cargo-config-separation-study.md)                                   | 個人ユースとオープンな Cargo 設定（`.cargo/config.toml`）分離・運用方針の検討   |
| [async-runtime-compio-study.md](./async-runtime-compio-study.md)                                         | `tokio` 標準下における `compio` 導入可否・非同期ランタイム方針の検討            |
| [compio-desktop-adoption-plan.md](./compio-desktop-adoption-plan.md)                                     | 非 Android（デスクトップ）限定で `compio` を段階的・積極的に導入するアーキテクチャ案 |
| [gpu-acceleration-study.md](./gpu-acceleration-study.md)                                                 | サーフィス合成・描画における GPU アクセラレーション導入方針の検討               |
| [copy-to-originality-study.md](./copy-to-originality-study.md)                                           | SSP 丸パクリ感のある項目名を無理なく少し変えて独自性を出す検討           |
| [3d-shell-support-plan.md](./3d-shell-support-plan.md)                                                   | 既存ベースウェア・デスクトップマスコットを参考にした 3D シェル（VRM 等）対応計画 |
| [external-mascot-compat-plan.md](./external-mascot-compat-plan.md)                                       | 既存デスクトップマスコット等への互換システム提供計画（外部リポジトリ前提）     |
| [svg-easing-rfc-study.md](./svg-easing-rfc-study.md)                                                     | SVG Easing RFC 対応方針・WebView 互換性の検討（`#347`）                       |
| [alignment-support-study.md](./alignment-support-study.md)                                               | Windows 向け整列（Alignment）機能および縦モニター対応検討（`#352`）           |
| [wasm-plan/index.md](./wasm-plan/index.md)                                                               | SSP 向け WASM ローダープラグイン構想・互換プラン（どこまでできるか・規格比較） |
| [bad-apple-ghost-plan.md](./bad-apple-ghost-plan.md)                                                   | `nanai-ghost` 外部化としての Bad Apple!! ゴースト実装・SSP 運用計画            |
| [v0.3-vs-v0.4-scope-study.md](./v0.3-vs-v0.4-scope-study.md)                                           | `v0.3.0` と `v0.4.0` 以降の実装範囲（UI 未リンク部分・規格対応）の検討         |
| [v0.3-plan-c-detailed-scope-study.md](./v0.3-plan-c-detailed-scope-study.md)                             | 案 C（`v0.3.0` 一括収録案）の定量マトリクス・Wave 別詳細範囲検討               |
| [gist-publication/advent-calendar-2026-commit-reconciliation.md](./gist-publication/advent-calendar-2026-commit-reconciliation.md) | Advent Calendar 2026 公開記事（Gist）の課題・所感と修正コミット・Issue の対照表 |
