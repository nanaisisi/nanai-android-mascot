> **AI 関与について**: このドキュメントは Antigravity の支援により作成されました。本ドキュメントは本リポジトリ内の各 Rust クレートを crates.io へ公開すべきか否か（公開の要不要）をクレート単位で詳細に評価するものであり、最終採用を決定するものではありません。

# crates.io 公開の要不要 詳細評価書

> **ステータス**: 検討中  
> **対象スコープ**: `crates/` 配下の全 8 クレート（ワークスペース内 6 クレート + 独立 2 クレート）の crates.io 公開必要性・リスク・推奨判定。

関連ドキュメント:

- [crates-io.md](../../publishing/crates-io.md) - crates.io 公開運用ガイド
- [v0.3.0-crates-publish-plan.md](../../developer/roadmap/v0.3.0-crates-publish-plan.md) - `v0.3.0` crates.io 初回公開・`nam-ukagaka-*` 移行計画
- [nam-alias-reassessment-study.md](./nam-alias-reassessment-study.md) - `nam` エイリアス・プレフィックス再検討書
- [external-crate-sharing-study.md](../sensitive/external-crate-sharing-study.md) - 他ベースウェアとの共通化・外部クレート化検討

---

## 1. 評価軸

各クレートの公開要不要は、以下の 5 軸で評価する。

1. **外部再利用性**: 他 Rust 製ベースウェア・ゴースト開発ツール・関連プロジェクトでそのまま使えるか。
2. **依存の軽さ・独立性**: 依存クレートが少なく、Tauri / WebView / 特定 OS / アプリ固有状態に縛られないか。
3. **API 安定度・保守コスト**: 公開後に SemVer 破壊的変更や issue 対応を継続負担する価値があるか。
4. **crates.io 上の代替有無**: 既存の汎用クレートで代替できる領域か、伺か固有の空白領域か。
5. **誤公開・契約固定リスク**: 内部実装の都合で大きく変わりやすい層ではないか。

---

## 2. 全 8 クレートの規模・依存・判定サマリー

2026-12 時点の `crates/*/src/**/*.rs` 集計および各 `Cargo.toml` に基づく一覧。

| 現行クレート名 | 統一後候補名 | ファイル数 / 行数 | 主な依存 | 公開判定 | 優先度 |
| :-- | :-- | :-- | :-- | :-- | :-- |
| `nam-vfs` | `nam-ukagaka-vfs` | 35 / 3,111 | `encoding_rs`, `entype` | 公開推奨（先行） | 高 |
| `nam-surface` | `nam-ukagaka-surface` | 59 / 5,956 | `serde` | 公開推奨（先行） | 高 |
| `nam-shiori-host` | `nam-ukagaka-shiori-host` | 4 / 818 | `libloading`, `shiori4_abi` | 条件付き公開（ツール） | 中 |
| `nam-shiori-vm` | `nam-ukagaka-shiori-vm` | 2 / 398 | features（`static-*`, `win-dll`） | 条件付き公開（境界整理後） | 中 |
| `tauri-plugin-android-overlay` | `tauri-plugin-android-overlay` | 5 / 553 | `tauri`, `serde`, `thiserror` | 別途検討（別枠） | 低〜中 |
| `nam-engine` | `nam-ukagaka-engine` | 216 / 19,099 | 内部 3 クレート, `rust-i18n`, `jiff` 等 | 非公開推奨（`publish = false`） | なし |
| `nam-wasm` | `nam-ukagaka-wasm` | 72 / 8,112 | `wasm-bindgen`, `tsify`, `jiff` | 非公開推奨（`publish = false`） | なし |
| `nam-mcp-bridge` | `nam-ukagaka-mcp-bridge` | 1 / 163 | 外部依存なし | 非公開推奨（`publish = false`） | なし |

---

## 3. クレート別 詳細評価

### 3.1 `nam-vfs`（候補: `nam-ukagaka-vfs`）— 公開推奨（先行）

- **規模・構成**: 35 ファイル / 3,111 行。依存は `encoding_rs` と `entype` のみ。
- **公開するメリット**:
  - 伺か固有の文字コード判別・パス解決・仮想ファイルシステムは他ベースウェアやゴースト検査ツールで再利用価値が高い。
  - 内部クレート依存がゼロで、最も低リスクに初回公開できる。
- **リスク・注意点**:
  - 依存する `entype` の crates.io 解決・ライセンス互換性・保守状況を公開前に確認する必要がある。
  - `NamVfsInterface` のようなアプリ寄り名称が公開 API に残っていないか確認が望ましい。
- **判定**: **初回公開対象として推奨**。

### 3.2 `nam-surface`（候補: `nam-ukagaka-surface`）— 公開推奨（先行）

- **規模・構成**: 59 ファイル / 5,956 行。依存は `serde` のみ（`serde_json` は dev-dependency）。
- **公開するメリット**:
  - `surfaces.txt` パーサー・SERIKO・コリジョン・合成ロジックは、ベースウェア開発で最も実装コストが重複しやすい中核領域。
  - crates.io に同等のホスト側クレートが存在しない。
  - 依存が `serde` のみで極めて軽量、WASM / Native / ツール問わず流用可能。
- **リスク・注意点**:
  - 公開 API 表面積が比較的広いため、本当に外部へ見せるモジュールと `pub(crate)` に閉じるべき内部実装を初回公開前に整理すると保守が楽になる。
- **判定**: **初回公開対象として推奨**。

### 3.3 `nam-shiori-host`（候補: `nam-ukagaka-shiori-host`）— 条件付き公開

- **規模・構成**: 4 ファイル / 818 行。独立 `[workspace]`。依存は `libloading` と `shiori4_abi`。
- **公開するメリット**:
  - 32bit/64bit/ARM64 の外部プロセス SHIORI DLL ホストは、Windows 向けベースウェアで実用的需要がある。
  - 規模が小さくコード監査・保守コストが低い。
- **リスク・注意点**:
  - バイナリ前提の設計（`src-tauri` との stdio IPC プロトコル）のため、ライブラリではなくツールとして外部利用者がそのまま使えるか、あるいはプロトコル仕様を安定公開できるかが鍵。
  - 依存する `shiori4_abi` の crates.io 解決・ライセンスを確認する必要がある。
- **判定**: **条件付き公開**（stdio プロトコル文書化と `shiori4_abi` 確認後、第 2 弾または `v0.3.0` 同梱判断）。

### 3.4 `nam-shiori-vm`（候補: `nam-ukagaka-shiori-vm`）— 条件付き公開

- **規模・構成**: 2 ファイル / 398 行。`crate-type = ["cdylib", "rlib"]`。features に `static-satori` / `static-yaya` / `static-kawari` / `win-dll`。
- **公開するメリット**:
  - SHIORI ランタイム抽象化自体は他ベースウェアと共有価値がある。
- **リスク・注意点**:
  - `cdylib` と `rlib` の混在、静的リンク feature（C/C++ ビルド前提）や Windows DLL ロード境界が利用側環境によって複雑になりやすい。
  - 現状 398 行と小さく、単体クレートとして公開するほど API が成熟しているか再確認が必要。
- **判定**: **条件付き公開**（`rlib` 公開境界・feature 動作・docs.rs ビルド可否を整理してから公開）。

### 3.5 `tauri-plugin-android-overlay` — 別途検討（別枠）

- **規模・構成**: 5 ファイル / 553 行。依存は `tauri`, `serde`, `thiserror`。`links = "tauri-plugin-android-overlay"`。
- **公開するメリット**:
  - 伺かに限らず Tauri v2 で Android システムオーバーレイを扱いたい他アプリ開発者にも需要がある。
- **リスク・注意点**:
  - 公開する場合は npm 側ゲストパッケージや Kotlin 側 Android プロジェクト連携手順、サンプル、実機検証体制が別途必要になる。
  - `nam-ukagaka-*` の文脈とは完全に別プロダクトであり、一緒に公開判断するとスコープが膨らむ。
- **判定**: **別枠で継続検討**（`v0.3.0` の `nam-ukagaka-*` 公開スコープからは切り離す）。

### 3.6 `nam-engine`（候補: `nam-ukagaka-engine`）— 非公開推奨

- **規模・構成**: 216 ファイル / 19,099 行。`nam-surface` / `nam-shiori-vm` / `nam-vfs` に加え `rust-i18n` / `sys-locale` / `encoding_rs` / `jiff` / `base64` / `md-5` に依存。
- **公開しない理由**:
  - リポジトリ最大の統合層であり、アプリ固有のオーケストレーション・状態管理・仕様調整が集中している。
  - 公開すると内部リファクタリングのたびに SemVer 破壊や API 維持コストが発生し、開発速度が大きく落ちる。
  - 外部ユーザーが本当に欲しい機能は、低依存の下位クレート（`vfs` / `surface` 等）や将来切り出す純粋パーサー層（`descript` / `sakura-script` / `sstp` 等）にある。
- **判定**: **非公開（`publish = false` 推奨）**。

### 3.7 `nam-wasm`（候補: `nam-ukagaka-wasm`）— 非公開推奨

- **規模・構成**: 72 ファイル / 8,112 行。`wasm-bindgen` / `serde-wasm-bindgen` / `tsify` / `jiff`（`js` feature）に依存。
- **公開しない理由**:
  - 本アプリの WebView / TypeScript フロントエンド専用の WASM ラッパー層であり、`wasm-pack` 出力（`pkg/`）をリポジトリ内で直接利用する前提。
  - Rust クレートとして crates.io に公開しても、他 Rust プロジェクトからの利用価値がほぼない。
- **判定**: **非公開（`publish = false` 推奨）**。

### 3.8 `nam-mcp-bridge`（候補: `nam-ukagaka-mcp-bridge`）— 非公開推奨

- **規模・構成**: 1 ファイル / 163 行。独立 `[workspace]`。外部依存なし。
- **公開しない理由**:
  - 本アプリの MCP サーバーと接続するための専用 stdio-to-TCP ブリッジで、単体での汎用価値が薄い。
  - リリース ZIP 同梱バイナリとして配布するだけで十分。
- **判定**: **非公開（`publish = false` 推奨）**。

---

## 4. 非公開クレートに対する代替利用手段

`nam-engine` 等を公開しなくても、将来もし外部プロジェクトや検証用リポジトリから参照したくなった場合は以下で代替できる。

- **Git 依存**（`git = "https://github.com/nanaisisi/nanai-android-mascot", tag = "v0.3.0"`）
- **必要な純粋モジュールだけを新規低依存クレートとして切り出す**（[external-crate-sharing-study.md](../sensitive/external-crate-sharing-study.md) の方針: `descript` / `sakura-script` / `shiori`・`sstp` プロトコル等）

---

## 5. `v0.3.0` 公開スコープの推奨まとめ

- **第 1 弾（`v0.3.0` 初回公開）**: `nam-ukagaka-vfs`, `nam-ukagaka-surface`（低依存・高再利用性・リスク最小）
- **第 2 弾（境界・文書整理後）**: `nam-ukagaka-shiori-host`, `nam-ukagaka-shiori-vm`（stdio 仕様 / feature 境界確定後）
- **非公開固定（`publish = false`）**: `nam-ukagaka-engine`, `nam-ukagaka-wasm`, `nam-ukagaka-mcp-bridge`
- **別トラック**: `tauri-plugin-android-overlay`（Tauri プラグインとして個別評価）
