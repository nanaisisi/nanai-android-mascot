> **AI 関与について**: このドキュメントは Antigravity の支援により作成されました。本ドキュメントは NAM（Nanai Android Mascot）における `nam` プレフィックス／エイリアスを、**crates.io 公開を見据えたクレート命名戦略**を主軸に再検討するものであり、採用・実装を決定するものではありません。

# `nam` エイリアス・プレフィックス再検討書（crates.io 公開中心）

> **ステータス**: 検討中（`v0.3.0` 公開ターゲットで調整中）  
> **対象スコープ**: `crates/nam-*` 群の crates.io 公開時のクレート名・プレフィックス方針、公開対象と非公開対象の線引き、および付随する CLI エイリアス（`nam` / `nanai`）の整理。

関連ドキュメント:

- [external-crate-sharing-study.md](../sensitive/external-crate-sharing-study.md) - 他ベースウェアとの共通化・外部クレート化検討
- [binary-and-directory-naming-study.md](./binary-and-directory-naming-study.md) - 実行ファイル名・ディレクトリ名・CLI エイリアス 命名検討書（`v0.2.0` 適用済み）
- [v0.3.0-release-plan.md](../../developer/roadmap/v0.3.0-release-plan.md) - v0.3.0 リリース計画
- [installation.md](../../user/installation.md) - インストールガイド（ユーザー向け）

---

## 1. 前提と再検討の契機

1. **`nanai` は公開エイリアス・クレート名候補から除外する**
   - `nanai` は作者個人名に由来するため、crates.io 公開クレート名および CLI エイリアスの代替候補として採用しない。
2. **主眼は crates.io 公開における `nam` プレフィックスの妥当性**
   - [external-crate-sharing-study.md](../sensitive/external-crate-sharing-study.md) のとおり、crates.io には SHIORI（ゴースト側）向けクレート（`pasta_shiori` 等）はあるが、**ベースウェア（ホスト側）の汎用クレートはほぼ不在**である。
   - 本リポジトリの `crates/nam-*` を他ベースウェア・ツールへ公開する場合、crates.io の**フラットな名前空間**（組織スコープなし）で「`nam-*` のまま出すべきか」「より汎用的な名前に改めるか」「公開・非公開を切り分けるか」を判断する必要がある。
3. **3 文字略称 `nam` の識別性リスク**
   - `nam` は 3 文字と短く、crates.io や CLI の文脈では「何のドメインか（伺か / ベースウェアか）」が名前だけでは伝わりにくい。
   - 一方で、すでにワークスペース全体に `nam-` プレフィックスが定着しており、内部依存の改名コストもある。

---

## 2. crates.io 上の既存 `nam` / 関連クレート調査結果

2026-12 時点の crates.io 検索結果に基づく、他の `nam` 系クレートおよび伺か関連クレートの状況は次のとおり。

### 2.1 他の `nam` / `nam-*` プレフィックス利用状況

| 分野・エコシステム | 確認されたクレート例 | 本プロジェクトへの示唆 |
| :-- | :-- | :-- |
| Namada（ブロックチェーン） | `nam-blst`, `nam-indexmap`, `nam-num-traits`, `nam-reddsa`, `nam-bls12_381`, `nam-wasmer-compiler-llvm` | `nam-` プレフィックスはすでに多数の既存フォーク群に占有・定着している |
| Neural Amp Modeler（音響） | `nam-rs` | 3 文字略称 `nam` は他分野の有名プロジェクトとも重複する |
| 類似名（別用途） | `names`, `named`, `nami` | crates.io 検索時に `nam` で絞り込むと無関係なクレートが多数混ざる |
| 本プロジェクト候補名 | `nam-vfs`, `nam-surface`, `nam-engine`, `nam-shiori`, `nam-wasm` | 完全一致する公開クレートは未確認だが、将来的な混同リスクは残る |

### 2.2 伺か（Ukagaka）関連の既存クレート

- `#ukagaka` / `#shiori` / `#ghost` キーワードで `pasta_shiori`, `pasta_dsl`, `pasta_lua`, `pasta`, `emo`, `shiori_hglobal` などが公開済みである。
- `ukagaka-` プレフィックスを持つ既存クレートは今回の検索では確認されなかった。

**調査からの結論**: `nam-` は Namada 系クレート群によって crates.io 上で既に強く使われているため、**外部公開向けクレートに `nam-*` をそのまま使うと検索性・識別性の両面で不利**になりやすい。

---

## 3. 現行クレート一覧と crates.io 公開適性

現在の [Cargo.toml](../../../../Cargo.toml) および `crates/*/Cargo.toml` の構成を以下に示す。

| クレート名 | 配置・種別 | 現状の主な依存 | 公開適性 | 備考 |
| :-- | :-- | :-- | :-- | :-- |
| `nam-vfs` | workspace member | `encoding_rs`, `entype` | 高（最優先） | 依存最小で純粋ロジック寄り。文字コード・VFS 層 |
| `nam-surface` | workspace member | `serde` | 高（最優先） | 依存最小で汎用性が高い。`surfaces.txt` / SERIKO |
| `nam-shiori-vm` | workspace member | `cdylib`, `rlib` / features で静的リンク切替 | 中 | 静的リンク・DLL ロード・feature 境界の整理が前提 |
| `nam-engine` | workspace member | `nam-surface`, `nam-shiori-vm`, `nam-vfs`, `rust-i18n`, `jiff` 等 | 中〜低 | 上位統合層。公開するなら純粋コアとアプリ統合層の分離検討が必要 |
| `nam-shiori-host` | 独立 `[workspace]` | `libloading`, `shiori4_abi` | 中（バイナリ/ツール） | 外部プロセス SHIORI ホスト。`edition = "2021"` |
| `nam-mcp-bridge` | 独立 `[workspace]` | 外部依存なし | 低（アプリ専用） | stdio-to-TCP ブリッジ。原則非公開（`publish = false` 候補） |
| `nam-wasm` | workspace member | `wasm-bindgen`, `tsify`, `serde-wasm-bindgen`, `jiff` | 低（内部ビルド向け） | 本アプリ向け WASM バインディング。`description` / `repository` は設定済み |
| `tauri-plugin-android-overlay` | workspace member | `tauri`, `serde`, `thiserror` | 別途検討 | `nam` プレフィックス非使用。Tauri プラグイン規約に沿う |

---

## 4. crates.io 公開に向けた命名戦略の比較

| 案 | 公開クレート名の例 | 長所 | 短所 | 移行・保守コスト |
| :-- | :-- | :-- | :-- | :-- |
| 案 1: `nam-*` をそのまま公開 | `nam-vfs`, `nam-surface`, `nam-shiori-vm` | 既存リポジトリ構造・Cargo.toml と完全一致。改名不要 | 略称 `nam` が外部利用者に伝わりにくい。他分野の `nam-*` クレートと紛れる | 低 |
| 案 2: 汎用ドメイン名へ改名 | `ukagaka-vfs`, `ukagaka-surface` 等 | 用途が一目で分かり、他 Rust 製ベースウェアから採用されやすい | crates.io 上での名前重複確認・既存名取得可否の調査が必須。エコシステム全体を代表する印象を与えすぎる懸念 | 高（内部 import 含め改名） |
| 案 3: `nam-ukagaka-*` を採用（有力候補） | `nam-ukagaka-vfs`, `nam-ukagaka-surface`, `nam-ukagaka-shiori-vm` | `nanai` を出さず、`nam` 由来と伺かドメインの両方を明示できる。Namada 系とも区別でき、「公式/唯一実装」感も避けられる | 名前がやや長い（`nam_ukagaka_shiori_vm` 等）。前方一致検索では `ukagaka` 先頭よりやや不利 | 中（公開対象を改名） |
| 案 4: `ukagaka-nam-*` を採用 | `ukagaka-nam-vfs`, `ukagaka-nam-surface`, `ukagaka-nam-shiori-vm` | `ukagaka` 前方一致で一覧・補完にまとまりやすく、案 3 と同じく Namada 系・公式感の両方を回避できる | 名前がやや長い。プロジェクト先頭の `nam-*` 慣例とは語順が逆になる | 中（公開対象を改名） |
| 案 5: ハイブリッド（公開のみ改名、内部は `nam-*` 非公開） | 公開: `nam-ukagaka-*` または `ukagaka-*`、非公開: `nam-engine`, `nam-wasm`, `nam-mcp-bridge` | 再利用価値の高い低依存クレートだけ分かりやすい名前で公開でき、アプリ固有層を無理に出さずに済む | 公開層と内部層で命名規則が分かれるため境界ルールが必要 | 中（公開対象のみ整理） |

---

## 5. `nam-ukagaka-*` 案の詳細検討

crates.io 検索では、`nam-ukagaka` / `ukagaka-nam` のいずれも既存クレートは確認されなかった。

### 5.1 評価

- **良い点**:
  - `nam-` 単独では避けられない Namada 系（`nam-blst` 等）や `nam-rs`（音響）との混同を防げる。
  - `ukagaka-*` 単独のように「伺かエコシステム公式・唯一の標準ライブラリ」という誤解を与えにくい。
  - 作者個人名 `nanai` を含めず、既存プロジェクト略称 `NAM` との連続性を維持できる。
- **注意点**:
  - **識別子の長さ**: `nam-ukagaka-vfs`（15文字）、`nam-ukagaka-surface`（19文字）、`nam-ukagaka-shiori-vm`（21文字）、`nam-ukagaka-shiori-host`（23文字）。Rust の `use` 文では `nam_ukagaka_surface::...` のように長くなる。
  - **利用側の回避策**: Rust の `Cargo.toml` にはパッケージリネーム（例: `surface = { package = "nam-ukagaka-surface", version = "0.1" }`）があるため、長さ自体は利用側で短縮可能。
  - **語順の選択**: `nam-ukagaka-*`（プロジェクト主語）と `ukagaka-nam-*`（ドメイン主語）は本質的な長所・短所がほぼ同じで、**crates.io の前方一致・補完での見つけやすさを取るなら `ukagaka-nam-*`、既存 `nam-*` からの連続性を取るなら `nam-ukagaka-*`** が目安になる。
  - **ワークスペース内名との整合**: 非公開クレートも含めて全 `nam-*` を一括で `nam-ukagaka-*` へ統一する方が、公開層と内部層で命名規則が割れず、ディレクトリ構成・依存宣言・ドキュメントの一貫性を保ちやすい（`publish = false` 自体は誤公開防止のため併用）。

### 5.2 適用イメージ（全クレート統一案）

| 現行クレート名 | `nam-ukagaka-*` 統一後の名前案 | 公開区分 |
| :-- | :-- | :-- |
| `nam-vfs` | `nam-ukagaka-vfs` | 先行公開候補 |
| `nam-surface` | `nam-ukagaka-surface` | 先行公開候補 |
| `nam-shiori-vm` | `nam-ukagaka-shiori-vm` | 境界整理後の公開候補 |
| `nam-shiori-host` | `nam-ukagaka-shiori-host` | ツール公開候補（`license`/`edition` 整備後） |
| `nam-engine` | `nam-ukagaka-engine` | 非公開（`publish = false` 推奨） |
| `nam-wasm` | `nam-ukagaka-wasm` | 非公開（`publish = false` 推奨） |
| `nam-mcp-bridge` | `nam-ukagaka-mcp-bridge` | 非公開（`publish = false` 推奨） |

---

## 6. `nam` というプレフィックスの具体的な検討論点

1. **エコシステムでの検索性・意味の明確さ**
   - `ukagaka` のようにドメイン名が入っていると crates.io 検索で発見されやすい。
   - `nam-*` を維持する場合でも、`description` / `keywords = ["ukagaka", "ghost", "shiori", ...]` / `readme` を整えることで検索性は一定補える。
2. **`nam` と `nanai` の分離（個人名の非露出）**
   - クレート公開時の `description`・`Cargo.toml` には作者個人名を前面に出さず、`nam-*`（または採用する別プレフィックス）を「プロジェクト／ライブラリ名」として独立させる。
   - 公開する `Cargo.toml` の `repository` URL や `authors` の扱いも、公開方針に合わせて確認する。
3. **公開しないクレートの明示**
   - `nam-engine` / `nam-wasm` / `nam-mcp-bridge` のように本アプリ固有の実装を強く含むクレートには `publish = false` を明示し、誤公開（`cargo publish --workspace` 等）を防ぐ。
4. **メタデータと MSRV / Edition の整合（基本整合済み）**
   - ワークスペース内クレートおよび独立クレート（`nam-shiori-host` / `nam-mcp-bridge`）について、`edition = "2024"`・`license = "MIT OR Apache-2.0"`・`repository`・`description`・`keywords`・`categories` の基本メタデータを整合済み。
   - `nam-shiori-host/src/ffi.rs` は `edition = "2024"` 対応として `unsafe extern` および `to_hglobal` 内の `unsafe` ブロックへ更新し、コンパイル確認済み。
   - 未実施項目として、各クレートの `README.md` 作成（`readme` 指定）と、CI で実測した上での `rust-version`（MSRV）確定が残っている。
5. **依存クレートの公開状況**
   - `nam-vfs` は `entype`、`nam-shiori-host` は `shiori4_abi` に依存している。これらが crates.io 上で解決可能か（バージョン制約・ライセンス互換性・メンテナンス状況）を公開前に確認する。

---

## 7. 付随論点: CLI エイリアス（`nam` / `nanai`）の整理

crates.io とは別レイヤーだが、整合のため最小限の方針を記す。

- **`nanai` CLI エイリアス**（[hooks.nsh](../../../../src-tauri/windows/hooks.nsh) の `App Paths\nanai.exe`、Scoop `bin`）: 個人名であるため、公開配布物の既定エイリアスからは**廃止方向**で検討する。
- **`nam` CLI エイリアス**（`App Paths\nam.exe`、Scoop `bin`）: crates.io のクレート名と合わせて、リポジトリの短縮名として維持するか、`nanai-android-mascot` へ一本化するかを別途判断する。
- **補足**: 本検討書の主軸は crates.io 公開のクレート命名であるため、CLI エイリアスの変更実施はクレート名方針が決まった後にまとめて判断する。

---

## 8. `v0.3.0` での実施・バージョニング方針

アプリ本体（[Cargo.toml](../../../../src-tauri/Cargo.toml)・[tauri.conf.json](../../../../src-tauri/tauri.conf.json)）は現在 `0.2.2` であり、次期節目として [v0.3.0-release-plan.md](../../developer/roadmap/v0.3.0-release-plan.md) が策定されている。

### 8.1 公開・リネーム実施タイミング

- **`v0.3.0` を crates.io 初回公開ターゲットとする**方針で調整する。
- `v0.2.0` で `mainBinaryName` / `productName` / 展開先ディレクトリ名の変更を一括適用した前例に倣い、`nam-*` → `nam-ukagaka-*` の全クレート改名（および `nanai` CLI エイリアス整理）を `v0.3.0` の破壊的変更枠で完了させてから初回公開する。
- 初回公開前に改名とメタデータ整備（各クレート `README.md`・`rust-version` 検証・非公開クレートへの `publish = false`）を終えることで、crates.io 上での名前変更（非推奨化・再公開）を回避できる。

### 8.2 クレートバージョニング案（アプリ `0.3.0` との切り分け）

現在、`crates/nam-*` はすべて `0.1.0` である。

| 案 | 内容 | 長所 | 短所 |
| :-- | :-- | :-- | :-- |
| 案 A: 独立 SemVer（推奨候補） | アプリ本体は `0.3.0`、crates.io 初回公開クレートは `0.1.0` 起点で個別管理 | 変更がない低依存クレート（`vfs` / `surface` 等）を不要にバンプせず、API 互換性を素直に表せる | アプリ版本とクレート版本が一致しない |
| 案 B: アプリと同期（`0.3.0` 揃え） | ワークスペース内クレートも一律 `0.3.0` へ引き上げ | 「`v0.3.0` 時点のクレート」が一目で分かる | 変更なしのクレートまで毎回更新・再公開が必要になる |

> **補足**: `crates/nam-ukagaka-*` の公開・管理はアプリ本体リリース（`v0.3.0`）とライフサイクルが異なるため、基本は案 A（独立 SemVer）を採りつつ、リネーム作業そのものを `v0.3.0` マイルストーンで完了させる形が扱いやすい。

---

## 9. crates.io 公開前の確認チェックリスト

1. **公開対象クレートの確定**: まず低依存の `nam-vfs` と `nam-surface` を先行公開候補とするか決定する。
2. **プレフィックスの決定**: 案 1（`nam-*` 維持）〜 案 4（ハイブリッド）から選択し、必要に応じて crates.io 上の名前空き状況を確認する。
3. **非公開クレートの保護**: 公開しないクレートへ `publish = false` を設定する。
4. **`Cargo.toml` メタデータ整備**:
   - `description`、`repository`（または `repository.workspace = true`）、`license`、`readme`、`keywords`、`categories`、`documentation`
   - `nam-shiori-host` を公開対象にする場合は `license` / `edition` を揃える
5. **依存・ライセンス・パッケージ検証**:
   - `cargo publish --dry-run` 相当で同梱ファイル（不要なアセット・テストデータ混入の有無）を確認する。
   - `cargo-deny` や `license` の整合を確認する。
6. **公開単位とバージョニング方針**:
   - アプリ本体バージョンと切り離して独立 SemVer（`0.1.0` 起点）とするか、`workspace` 単位で同期するか決める。

---

## 10. 未決定・確認事項

1. **プレフィックス方針**: `nam-*` のまま公開するか（案 1）、`ukagaka-*` 等のドメイン名を採用するか（案 2 / 案 4）、別の固有プレフィックスを新たに決めるか（案 3）。
2. **先行公開の範囲**: `nam-vfs` / `nam-surface` の 2 クレートのみから始めるか、`nam-shiori-vm` / `nam-shiori-host` まで含めるか。
3. **個人名 `nanai` の扱い**: `hooks.nsh` / Scoop の `nanai` エイリアス廃止をどのリリースで行うか。
4. **公開先アカウント／Org 運用**: crates.io の公開名義・Trusted Publishing（GitHub Actions OIDC）の要否。
