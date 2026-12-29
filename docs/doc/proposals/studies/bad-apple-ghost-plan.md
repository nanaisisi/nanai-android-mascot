# Bad Apple!! ゴースト連携・ベンチマーク計画（制作は `nanai-ghost` へ移行）

> **移行メモ**: ゴースト本体の設計・変換スクリプト作成・SSP 運用確認・`.nar` 生成などの実制作は外部リポジトリ **`nanai-ghost`**（`docs/bad-apple-ghost-plan.md`）へ移行しました。本書では `nanai-android-mascot` 側の諸計画との整合、受け入れ境界、ベンチマーク計測観点のみを管理します。

## 1. 目的と位置づけ

本計画は、`#337`（`Decup default ghost to user ghost repo`）により標準ゴーストを外部化した **`nanai-ghost` リポジトリ** 側で制作・SSP 運用される **「Bad Apple!!」ゴースト（`.nar`）** を、`nanai-android-mascot` 側の統合検証・高負荷ベンチマーク対象として受け入れるための方針を整理したものです。

### 諸計画との整合

| 関連計画・仕様 | 本リポジトリ側での位置づけ・整合 | 参照先 |
| :--- | :--- | :--- |
| v0.3.0 リリース計画（`#337`, `#349`, `#331`, `#356`, `#357`） | `#337`（デフォルトゴースト分離）および `#349`（本体同梱向け CI `.nar` 生成）における同梱対象と非同梱対象（Bad Apple!!）の境界明確化、および `#356`/`#357`（描画/非同期改善）の検証対象 | [v0.3.0-release-plan.md](../../developer/roadmap/v0.3.0-release-plan.md) |
| 全体実装ロードマップ | Phase 4（Windows / Android 実機 QA）および Phase 6（規格対応）における実データ負荷テスト対象 | [implementation-roadmap.md](../../developer/roadmap/implementation-roadmap.md) |
| 高負荷ゴースト最適化 | `CLDSP2+` / `ssp_doom` と並ぶ連続サーフェス更新・音声同期の定量ベンチマーク | [high-load-ghost-optimization-study.md](./high-load-ghost-optimization-study.md) |
| 外部クレート化検討 | 外部化対象の `nanai-surface`・さくらスクリプト・SHIORI VM の相互運用検証 | [external-crate-sharing-study.md](../sensitive/external-crate-sharing-study.md) |
| WASM プラグイン構想 | 将来的な WASM ベース拡張・ローダー検証時の比較対象（標準 SHIORI との対比） | [wasm-plan/index.md](./wasm-plan/index.md) |
| 読み込み・負荷対策方針 | 大量サーフェス定義・画像キャッシュ・フレームコアレス挙動の実証 | [ghost-loading-and-animation-policy.md](../../developer/design-cache-and-async/ghost-loading-and-animation-policy.md) |
| ローカル試験環境仕様 | `local/` を用いた外部 `.nar` の取り込み・比較検証ルール | [local-reference-and-test-spec](../../nam-spec/platform/local-reference-and-test-spec/index.md) |

---

## 2. リポジトリ間の責務分担と境界

| 領域 | `nanai-android-mascot`（本リポジトリ） | `nanai-ghost`（制作側リポジトリ） |
| :--- | :--- | :--- |
| **ゴースト制作・SSP 運用** | 対象外（アセット・変換スクリプト・専用辞書を持たない） | 変換パイプライン構築、YAYA 辞書、`surfaces.txt`、SSP 実動作確認、`.nar` 生成 |
| **本体同梱境界（`#337` / `#349`）** | [bundled-ghosts.json](../../../../assets/ghost/bundled-ghosts.json) と [fetch-bundled-ghost.mjs](../../../../scripts/fetch-bundled-ghost.mjs) により、同梱対象（`mock_nanai` のみ、`.narignore` 除外適用・Windows は SHA-256 検証付き `satori.dll` 取得・Android は `--skip-shiori`）だけを CI / [release.yml](../../../../.github/workflows/release.yml) へ取り込む | 本体同梱対象（`mock_nanai`）と非同梱の外部ゴースト（Bad Apple!! / `simple2000` 等）を明確に分離して管理 |
| **ベンチマーク・互換検証** | `local/` へ `.nar` を導入し、SSP との FPS・メモリ・音声遅延・描画欠けを比較計測（外部 `mock_nanai` 最新版取り込み時に発覚した `surfaces.txt` 範囲ブロック `surface0-6` ＋個別 `surface0` のマージ不具合も `nam-surface` 側で解消済み） | 計測しやすい診断情報（消化フレーム数・音ズレ目安等）を標準さくらスクリプト／SHIORI 範囲で出力 |

---

## 3. `nanai-android-mascot` 側での受け入れ・計測観点

`nanai-ghost` 側で SSP 完走が確認された `.nar` を受け入れ、以下の観点でベースウェア側の検証・改善に活用します（計測指標は [high-load-ghost-optimization-study.md](./high-load-ghost-optimization-study.md) に準拠）。

1. **高頻度サーフェス更新と描画転送**:
   - 10〜15fps 相当の連続 `\s[...]` 切替時に、フレームコアレスや画像キャッシュが破綻せず描画追従できるか。
2. **音声再生・同期精度**:
   - `\![sound,play,...]` と `OnSoundStop`、経過時間ベースのフレームスキップ駆動が Windows / Android 双方で安定動作するか。
3. **非同期・メモリ安定性**:
   - 全編（約 219 秒）再生を通じてメモリリークや IPC キュー詰まりが発生しないか。
