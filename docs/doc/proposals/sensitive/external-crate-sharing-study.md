> **[要慎重検討・未決定の検討案]** 本ドキュメントには、一部にワークスペース分割や公開 ABI 変更に関わる論調が含まれます。通常の段階的改善と切り分け、実装着手前に方針合意や検証を行う前提で参照してください（位置づけ: [deferred-implementation-plan.md](../../developer/roadmap/deferred-implementation-plan.md)）。

# 他ベースウェアとの共通化・外部クレート化検討

## 概要

本ドキュメントでは、他ベースウェア（デスクトップ / Web / 他プラットフォーム向け Rust 製ベースウェア）や伺か関連ツールとのコード共通化に向け、**既存外部クレートの利用方針** と **本リポジトリ内コードの外部クレート化・境界整理方針** を整理する。

## 結論

1. **既存外部クレートの利用**: crates.io には `pasta_shiori` や `emo` など **SHIORI（ゴースト側）** を実装するためのクレートは存在するが、**ベースウェア（ホスト側）の仕様を扱う汎用クレートは実質存在しない**。汎用的な領域（文字コード変換、ZIP、画像処理、動的ライブラリロード、非同期ランタイム等）は引き続き標準的な外部クレートを活用し、伺か固有の仕様は本リポジトリから独立クレートとして外部化する方針を採る。
2. **コードの外部化**: すでに [nanai-vfs](../../../../crates/nanai-vfs/Cargo.toml) と [nanai-surface](../../../../crates/nanai-surface/Cargo.toml) が低依存で切り出されている一方、[nanai-core](../../../../crates/nanai-core/Cargo.toml)・[crates/ui](../../../../crates/ui/Cargo.toml)・[src-tauri](../../../../src-tauri/Cargo.toml) の間で同種機能の重複・分散が残っている。重複統合とランタイム依存（WASM / Tauri / OS API）の分離を行うことで、他ベースウェアでもそのまま再利用できる外部クレート群を構築できる。

## 1. 外部クレートの利用状況と方針

### 伺かエコシステム向けクレート（crates.io）

- `pasta_shiori` / `pasta_dsl` / `emo` などのクレートが存在するが、いずれもゴースト側（SHIORI DLL）の実装向けであり、ベースウェア側の共通部品としては直接利用できない（SHIORI/3.0 の相互運用・結合テスト対象としては有用）。

### 汎用クレート（[Cargo.toml](../../../../Cargo.toml)）

すでに採用済みの汎用クレートを継続利用しつつ、外部化クレート側へはランタイム・プラットフォーム依存を持ち込まない設計とする。

| 区分                         | 主なクレート                                         | 外部化クレートでの扱い                                                  |
| :--------------------------- | :--------------------------------------------------- | :---------------------------------------------------------------------- |
| 文字コード・エンコーディング | `encoding_rs`                                        | コア層（VFS / プロトコル）での利用を許可                                |
| シリアライズ・時刻           | `serde`, `serde_json`, `toml`, `jiff`                | `serde` は最小限で許可（`jiff` 等は用途に応じて feature 制御）          |
| アーカイブ・画像・走査       | `zip`, `image`, `walkdir`                            | コンポジタ / インストーラ等の上位クレートまたはホスト側で利用           |
| FFI・動的ロード              | `libloading`, `libc`, `windows-sys`                  | OS 依存ホストクレートに限定し、純粋パーサー層から分離                   |
| アプリ・非同期・WASM 基盤    | `tauri`, `tokio`, `reqwest`, `wasm-bindgen`, `tsify` | ホスト統合層（`src-tauri`）および WASM ラッパー層（`nanai-core`）に限定 |

## 2. コードの外部化：クレート分割・整理案

現在のワークスペース構成をベースに、汎用性が高く他ベースウェア等と共有可能な領域を以下のクレート単位で整理する。

| 外部化候補                                                 | 対象機能                                                                                 | 現状の所在                                                                                                                                                                                                            | 外部化に向けた整理ポイント                                                                                                    |
| :--------------------------------------------------------- | :--------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------- |
| **1. VFS・文字コード（現 `nanai-vfs`）**                   | `VirtualFileSystem`、`OverlayVfs`、文字コード自動判別、パスサニタイズ                    | [nanai-vfs](../../../../crates/nanai-vfs/Cargo.toml) / [vfs_core.rs](../../../../crates/ui/src/vfs/vfs_core.rs)                                                                                                       | 依存が `encoding_rs` のみで最も外部化しやすい。再エクスポート構造を維持したまま独立クレート化可能。                           |
| **2. サーフェス / SERIKO（現 `nanai-surface`）**           | `surfaces.txt` パーサー、SERIKO、コリジョン、RGBA コンポジタ                             | [nanai-surface](../../../../crates/nanai-surface/Cargo.toml) / [nanai-core](../../../../crates/nanai-core/src/surface/surfaces_parser/mod.rs) / [crates/ui](../../../../crates/ui/src/surfaces/surfaces_core_core.rs) | 依存が `serde` のみでクリーン。`nanai-core` 側の重複パーサー等を `nanai-surface` へ一本化する。                               |
| **3. 定義ファイルパーサー群（新規候補）**                  | `descript.txt`、`install.txt`、`updates2.dau`、`surfacetable.txt`、各種マニフェスト      | [nanai-core](../../../../crates/nanai-core/src/lib.rs) / [crates/ui](../../../../crates/ui/src/lib.rs)                                                                                                                | `serde` のみ依存の純粋テキストパーサーとデータ型へ統合し、ゴースト開発支援ツール等とも共有可能にする。                        |
| **4. さくらスクリプト（新規候補）**                        | トークナイザ、AST、再生状態機械                                                          | [nanai-core](../../../../crates/nanai-core/src/lib.rs) / [crates/ui](../../../../crates/ui/src/lib.rs)                                                                                                                | DOM や Android View 等の描画実装に依存しない構文解析とタイミング状態遷移のみを切り出す。                                      |
| **5. SHIORI / SSTP / FMO プロトコル（新規候補）**          | `SHIORI/3.0`・`SSTP/1.x` メッセージのパース/構築、FMO バッファ生成/解析                  | [nanai-core](../../../../crates/nanai-core/src/lib.rs) / [crates/ui](../../../../crates/ui/src/lib.rs) / `src-tauri/src/sstp/`                                                                                        | 文字列・バイト列プロトコル（純粋 Rust）と、Windows 共有メモリ/Mutex・TCP ソケット等の OS 依存トランスポートを分離する。       |
| **6. SHIORI ホスト実行基盤（現 `nanai-shiori-vm` + FFI）** | DLL 動的ロード、静的リンク（YAYA/SATORI/KAWARI）、WASM ゲスト/ホスト、`HGLOBAL` ラッパー | [dynamic_loader.rs](../../../../crates/nanai-shiori-vm/src/dynamic_loader.rs) / [interface.rs](../../../../src-tauri/src/shiori/ffi/interface.rs)                                                                     | ベースウェア間で実装コストが最も重複しやすい領域。`nanai-shiori-vm` と `src-tauri/src/shiori/` の抽象化を統一して外部化する。 |

## 3. 外部化を進める上での現状の課題

1. **`nanai-core` / `crates/ui` / `src-tauri` 間の重複実装**
   - [nanai-core/Cargo.toml](../../../../crates/nanai-core/Cargo.toml) は `nanai-surface` や `nanai-vfs` に依存せず自前モジュールを保持しているため、仕様修正が二重化しやすい。まず純粋クレート側へ実装を集約し、`nanai-core` と `crates/ui` から参照させる必要がある。
2. **WASM バインディングと純粋ロジックの混在**
   - [nanai-core/src/lib.rs](../../../../crates/nanai-core/src/lib.rs) には純粋ロジックと `#[no_mangle] pub extern "C" fn wasm_...` および `wasm-bindgen` 依存が同居している。Native Rust 製ベースウェアが不要な依存を避けられるよう、「純粋クレート」を薄い「WASM ラッパー（`nanai-core`）」と「ホスト統合（`src-tauri`）」が参照する構成へ分離するのが望ましい。
3. **プロジェクト固有の型名・ファサード名の整理**
   - `Nanai_surfaceInterface` や `Nanai_vfsInterface` のような固有プレフィックス付き型名は、外部クレート化時に汎用的なトレイト・エラー型へ整理する（固有ファサードは利用側アダプタ層へ移動）。

## 4. 段階的な移行ステップ

1. **Step 1（低依存クレートの重複解消）**: すでに依存が最小限である `nanai-vfs` と `nanai-surface` を基準に、`nanai-core` や `crates/ui` 側の重複実装を統合する。
2. **Step 2（純粋プロトコル・パーサーの切り出し）**: 分散している `descript` / `sakura-script` / `shiori` / `sstp` / `fmo` を純粋クレートとして切り出し、`nanai-core`（WASM）および `src-tauri` の双方から参照させる。
3. **Step 3（SHIORI ホスト層の統一と公開準備）**: `nanai-shiori-vm` と `src-tauri/src/shiori/` の実行抽象を整理し、外部リポジトリ／crates.io 公開を前提としたクレート名・ライセンス・feature フラグを整える。

## 5. C / C++・C ABI 連携および `areka` 等の動向を踏まえた方針

`areka` をはじめとした他 Rust 製ベースウェアはまだ発展途上であり、今後エコシステム側の状況が変わる可能性がある。そのため、C / C++ との関わり方は「取り込む側」と「提供する側」に分けて整理する。

### 5.1 既存の C / C++ ライブラリを取り込む側（利用）

- **ベースウェア向け汎用 C/C++ ライブラリは実質不在**: `csaori` のような SAORI 開発（プラグイン側）ライブラリは存在するが、`surfaces.txt`・SERIKO・SSTP・FMO 等をベースウェア向けに統合提供する C/C++ ライブラリ（`libukagaka` 的な基盤）はない。
- **汎用処理への C ライブラリ導入は避ける**: `zlib` / `libpng` / `iconv` 等を C で取り込むと Android（NDK）や WASM へのクロスコンパイルが複雑化するため、引き続き `encoding_rs`・`zip`・`image` などの純粋 Rust クレートを採用する。
- **SHIORI / SAORI / MAKOTO の FFI 境界のみ C ABI を維持**: YAYA・里々・華和梨・各種 SAORI 等の既存資産が C/C++ で実装されているため、`load` / `request` / `unload` および `HGLOBAL` の実行境界は C ABI 前提で扱う。

### 5.2 `uka_regexp` の扱い

- **`uka_regexp` の位置づけ**: YAYA や里々（SATORI）等の SHIORI エンジン内部で採用されている C++ 製軽量正規表現エンジン（PCRE2 ライク構文）。本リポジトリでは [src-tauri/build.rs](../../../../src-tauri/build.rs) にて Android 向け YAYA 静的ビルドの一部として `uka_regexp/uka_regexp.cpp` を組み込んでいる。
- **ベースウェア側の汎用正規表現としては採用しない**: ベースウェア本体の Rust ロジック（パーサーやプロトコル処理）で正規表現が必要な場合は、クロスビルドや安全性に優れた Rust クレート（`regex` 等）または手書きパーサーを用いる。
- **SHIORI ビルド基盤を外部化する場合の扱い**: 将来、Android 等向けに YAYA / 里々の静的ビルド基盤（`*-sys` クレート等）を他ベースウェアと共通化する場合でも、`uka_regexp` は **SHIORI エンジン側が内包する C++ 依存の一部** としてそのままビルドに含めるのが自然であり、単体で Rust バインディング化するメリットは薄い。

### 5.3 Rust コアを C ABI で外部化する側（提供）

- C/C++ 製ベースウェア・関連ツール、Android（Kotlin/JNI）、Swift、Python 等とも共通化する場合は、**純粋 Rust クレートの上に薄い C ABI クレート（`staticlib` / `cdylib` + `cbindgen` による `.h` 生成）を被せる**構成を採る。
- [nanai-core/src/lib.rs](../../../../crates/nanai-core/src/lib.rs) にある既存の `#[unsafe(no_mangle)] pub extern "C" fn wasm_...` は WASM 線形メモリ前提の規約（`u64` パック返却等）になっているため、Native C/C++・JNI 向け C ABI 層とは明確に分離する。
- 現時点では `areka` 等の動向を見据えつつ、まずは純粋 Rust クレートとしての境界整理を優先し、C ABI 層は他言語からの利用需要が明確になった段階で追加する。
