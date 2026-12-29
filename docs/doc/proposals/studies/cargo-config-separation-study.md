# 個人ユースとオープンな Cargo 設定（`.cargo/config.toml`）分離検討書

- **ステータス**: 採用・実装済み（案 C-1、Issue #394）
- **位置づけ**: 開発者体験（DX）・ビルド再現性・CI 整合性の改善検討
- **対象範囲**: `.cargo/config.toml`、`.gitignore`、`scripts/run-cargo-with-env.mjs`、CI ワークフロー（`.github/workflows/ci.yml` / `.github/workflows/release.yml`）
- **関連文書**:
  - [QUIC / HTTP/3 対応検討書](./quic-http3-support-study.md)
  - [開発トラブルシューティング](../../developer/release-and-ops/dev-troubleshooting.md)
  - [Issue 顕在化リスク緩和計画](../../developer/process/issue-risk-mitigation-plan.md)

---

## 1. 検討の目的・前提条件と結論（サマリー）

本ドキュメントは、本リポジトリにおける Cargo ビルド設定（`.cargo/config.toml`）について、**リポジトリ利用者全員に共有すべき「オープンな設定」**と**開発者個別のマシン・ツールチェーンに依存する「個人ユースの設定」**をどのように分離・運用すべきかを整理・検討するためのものである。

### 1.1 前提条件

1. **QUIC（HTTP/3）は本プロジェクトで必須（ただしランタイム／実装の差し替えは許容）**:
   - QUIC 自体をデフォルト無効化して回避する選択肢は採らない。
   - 現行の `reqwest`（`http3` feature）を使う限り `--cfg reqwest_unstable` は全利用者・全ビルド経路で必須のオープン設定となる。
   - 一方で、QUIC 実装・ランタイム自体は `reqwest` に固定する必要はなく、将来的に別ランタイム／クライアント実装への差し替え（または `reqwest` 側の安定化）によって `--cfg reqwest_unstable` 依存そのものを解消する選択肢は残る。
2. **個人設定を `~/.cargo/config.toml` や親ディレクトリへ逃がす運用は不可（バグ誘発のため不採用）**:
   - `sccache`、`mold-link.exe` / `clang` + `mold`、`-Zshare-generics=y`、`[unstable] codegen-backend` といった環境依存・nightly 専用設定をユーザーホーム（`~/.cargo/config.toml`）や親ディレクトリの `.cargo/config.toml` へ移すと、他プロジェクト・stable ツールチェーン・`cargo install`・Android クロスビルド等へ副作用が波及して不具合を起こす。
   - さらに上位階層に `[target.*].rustflags` があると、プロジェクト側の `[build].rustflags`（`--cfg reqwest_unstable`）が丸ごと上書きされて消えるバグも誘発する。
   - よって、**個人ユース設定も「このリポジトリの中」にスコープを閉じ込める**ことが必須条件となる。
3. **クローン直後に素の `cargo` コマンドが通ることを重視**:
   - `.cargo/config.toml` を `.gitignore` のまま維持してテンプレートだけ配る方式（案 B）は、初期コピーを忘れると素の `cargo build` が通らず、外部利用者・CI との整合性の面で扱いにくい。

### 1.2 結論（サマリー）

**案 C-1（Cargo の `include` 機能によるリポジトリ内ファイル分離）を第一推奨とする。**

- Cargo の `include`（`optional = true`）は **Rust 1.93.0 で安定化済み**であり、nightly 不要で CI の `stable` 環境でもそのまま利用できる。
- ただし Cargo の `include` には**「親ファイル（`.cargo/config.toml`）本体の記述が `include` 先を上書きする」**という仕様があるため、**`.cargo/config.toml` は `include` 配列だけの薄いエントリーポイント**とし、`config.open.toml`（Git 管理）→ `config.local.toml`（`.gitignore` 対象・`optional = true`）の順に読み込む 3 ファイル構成を採る。
- これにより、クローン直後・CI では `config.open.toml` のみで確実にビルドでき、開発者個人の高速化設定は `config.local.toml` で安全に上書きしつつリポジトリ内へ完全に閉じ込められる（既存の `.gitignore` にある `*.local.toml` / `config.local.toml` ルールとも自然に一致する）。

---

## 2. 現状の棚卸し

### 2.1 `.cargo/config.toml` に含まれていた設定の分類

コミット `f9c83c536`（`Rm user build option`）で Git 管理対象から外され `.gitignore` に追加されたローカル `.cargo/config.toml` には、性質の異なる設定が混在している。

| 区分 | 主な設定項目 | 影響・課題 |
| :--- | :--- | :--- |
| **オープン（プロジェクト必須）** | `rustflags = ["--cfg", "reqwest_unstable"]` | 現行 `reqwest` の `http3`（QUIC）に必要。欠落するとクローン直後の `cargo check` / `cargo build` が失敗する |
| **個人ユース（ビルド高速化・外部ツール依存）** | `rustc-wrapper = "sccache"`、`linker = "mold-link.exe"`、`linker = "clang"` + `-fuse-ld=mold` | `sccache` / `mold` / `clang` 未導入環境では即ビルドエラーになる。また `sccache` は Android クロスビルド等で干渉するため、グローバル配置できない |
| **個人ユース（nightly 専用・実験的フラグ）** | `[unstable] codegen-backend = true`、`[profile.*] codegen-backend = "llvm"`、`-Zshare-generics=y` | stable ツールチェーン環境ではエラーになる。なお Windows の `rustflags` に `"-C", "-Zshare-generics=y"` と記載されている箇所は引数並びの潜在的な誤りも含む |
| **設定ファイル種別の誤配置** | `[toolchain] channel = "nightly"` | `rust-toolchain.toml` 用の記法であり、`.cargo/config.toml` 内では Cargo に無視される |

### 2.2 現在の回避策（設定の分散状況）

`.cargo/config.toml` を Git 管理外にした結果、現在は複数箇所で個別にフラグを補完している。

- **CI / リリースワークフロー**（[.github/workflows/ci.yml](../../../../.github/workflows/ci.yml) / [.github/workflows/release.yml](../../../../.github/workflows/release.yml)）:
  - 環境変数 `RUSTFLAGS: "--cfg reqwest_unstable"` および `CARGO_BUILD_RUSTFLAGS: "--cfg reqwest_unstable"` を設定しつつ、各ジョブで `rm -f .cargo/config.toml .cargo/config` を実行している（ローカル設定混入の過去名残）。
- **npm ラッパースクリプト**（[scripts/run-cargo-with-env.mjs](../../../../scripts/run-cargo-with-env.mjs)）:
  - `RUSTFLAGS` へ `--cfg reqwest_unstable` を自動付与し、あわせて `CARGO_UNSTABLE_CODEGEN_BACKEND="true"`・`CARGO_PROFILE_DEV_CODEGEN_BACKEND="llvm"` および `--clear-wrapper` 指定時の `RUSTC_WRAPPER=""` を設定している。

---

## 3. Cargo 設定マージ・`include` の仕様と注意点

オープン設定と個人設定を同じリポジトリ内で共存させる際、Cargo 特有の以下の仕様を押さえる必要がある。

1. **`include` の優先順位（左→右、かつ親ファイルが最優先）**:
   - Cargo 1.93.0 以降で安定化された `include` は配列を左から右へ読み込み、**後ろのファイルが前のファイルを上書き**する。
   - さらに、`include` を書いた**親ファイル本体（`.cargo/config.toml`）の設定がすべての `include` 先より優先**される。
   - したがって、`.cargo/config.toml` 本体にオープン設定を直書きして `config.local.toml` を `include` すると、個人設定でオープン設定を上書きできない。これを避けるため、`.cargo/config.toml` には `include` 配列のみを書き、`config.open.toml` → `config.local.toml` の順で並べる必要がある。
2. **`[target.<triple>].rustflags` が `[build].rustflags` を丸ごと上書きする**:
   - `config.open.toml` に `[build] rustflags = ["--cfg", "reqwest_unstable"]` を置いても、`config.local.toml` 側で `[target.x86_64-pc-windows-msvc] rustflags = [...]` を定義すると、`[build].rustflags` は完全に無視される。
   - 対策として、`config.local.toml` で `[target.*].rustflags` を書く場合は `"--cfg", "reqwest_unstable"` を併記する（または `[target.*]` には `linker = "..."` のみ書き、共通フラグは `[build].rustflags` へ寄せて配列連結させる）。
3. **環境変数 `RUSTFLAGS` はすべての `config.toml` 内 `rustflags` を無効化する**:
   - `cargo llvm-cov` や外部ツールが `RUSTFLAGS` を上書きすると、設定ファイル側の `--cfg reqwest_unstable` が消えてビルドに失敗する（[dev-troubleshooting.md](../../developer/release-and-ops/dev-troubleshooting.md) 参照）。

---

## 4. 運用案の比較検討

| 案 | オープン側（Git 管理） | 個人側（Git 管理外） | 長所 | 短所 / リスク | 評価 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **案 C-1: `include` によるリポジトリ内 3 ファイル分離** | `.cargo/config.toml`（`include` のみ）＋ `.cargo/config.open.toml` | `.cargo/config.local.toml`（`optional = true`、`*.local.toml` で自動無視） | Rust 1.93.0+ 安定版で動作。クローン直後・CI でも素の `cargo build` が通り、個人設定はリポジトリ内へ完全に閉じ込められ、オープン設定を上書き可能 | `config.local.toml` で `[target.*].rustflags` を使う場合は `--cfg reqwest_unstable` の併記が必要。`rust-analyzer` 等での動作確認を初回に行う | **第一推奨** |
| **案 C-2: オープン `.cargo/config.toml`＋`--config` / ラッパー注入** | `.cargo/config.toml` に必須設定のみコミット | `.cargo/config.local.toml` を置き、個人実行時のみ `--config` / ラッパーで適用 | `include` 非対応の古い Cargo でも確実に動き、他プロジェクトへ波及しない | 個人の通常 `cargo` 実行ごとに `--config` 指定や IDE 設定同期が必要で手間が大きい | **代替案** |
| **案 B: `.cargo/config.toml` は `.gitignore` 維持＋`.example` 公開** | `.cargo/config.toml` は非管理のまま、`.cargo/config.toml.example` をコミット | テンプレートをコピーして `.cargo/config.toml` を作成 | 設定ファイルが 1 枚のため `rustflags` の上書き関係が単純 | クローン直後の素の `cargo build` が通らず、外部利用者・CI との一貫性が微妙 | **消極的候補（微妙）** |
| **案 A: 個人設定を `~/.cargo/config.toml` / 親ディレクトリへ逃がす** | `.cargo/config.toml` に必須設定のみコミット | `~/.cargo/config.toml` や親フォルダへ `sccache` / `mold` / nightly 設定を配置 | Cargo の標準階層探索のみで済む | 他プロジェクト・`cargo install`・stable 環境・Android クロスビルドを壊し、上位 `[target.*].rustflags` で `--cfg reqwest_unstable` も消える | **不採用（バグ誘発）** |
| **案 D: QUIC（`http3`）をデフォルト無効化** | `Cargo.toml` から `http3` を外す | 個人設定の自由度が上がる | `rustflags` 衝突が消える | **前提条件違反**: QUIC は本プロジェクトで必須（ただし実装・ランタイム変更による `--cfg reqwest_unstable` 解消は別軸として有効） | **不採用（前提違反）** |

---

## 5. 案 C-1 の具体的な構成イメージ

### 5.1 ファイル配置

- `.cargo/config.toml`（**Git 管理**・エントリーポイント専用）
- `.cargo/config.open.toml`（**Git 管理**・全環境・stable で安全に動作するプロジェクト必須設定のみ）
- `.cargo/config.local.toml`（**Git 管理外**・既存の `.gitignore` の `*.local.toml` / `config.local.toml` で無視）
- `.cargo/config.local.example.toml`（**Git 管理・任意**・`sccache` / `mold` / nightly 高速化の参考テンプレート。エディタの TOML 構文強調が効くよう `.toml` 拡張子とし、そのままコピーして使える形式で配置）

### 5.2 各ファイルの内容イメージ

`.cargo/config.toml`（Git 管理）:

```toml
include = [
    { path = "config.open.toml" },
    { path = "config.local.toml", optional = true },
]
```

`.cargo/config.open.toml`（Git 管理）:

```toml
# Project-wide portable defaults (must work on stable Rust without extra tools).
[build]
rustflags = ["--cfg", "reqwest_unstable"]
```

`.cargo/config.local.toml`（個人専用・Git 管理外）:

```toml
# Local developer overrides (ignored by Git).
# Note: If you define [target.<triple>].rustflags here, Cargo ignores [build].rustflags,
# so include "--cfg", "reqwest_unstable" in the target rustflags as well.

[build]
rustc-wrapper = "sccache"

[target.x86_64-pc-windows-msvc]
linker = "mold-link.exe"
```

### 5.3 将来的な改善軸（QUIC ランタイム／クライアント実装の変更）

QUIC 自体は必須要件として維持しつつ、将来的に `reqwest` の `http3`（`--cfg reqwest_unstable` 必須）から、不安定フラグ不要な別ランタイム／別 HTTP クライアント実装へ切り替える（あるいは `reqwest` 側で `http3` が安定化される）場合は、`.cargo/config.open.toml` から `rustflags` を撤去できる。その段階になれば、`config.local.toml` 側で `[target.*].rustflags` を書く際の `--cfg reqwest_unstable` 併記ルールも不要になり、案 C-1 の運用はさらに単純化される。

---

## 6. 導入確認状況

- [x] 案 C-1 の 3 ファイル構成（`.cargo/config.toml` → `.cargo/config.open.toml` + `.cargo/config.local.toml`）および `.cargo/config.local.example.toml` を追加し、`.gitignore` から `.cargo/config.toml` を除外した（`*.local.toml` により `.cargo/config.local.toml` が無視され、`.example.toml` は Git 管理対象となることを確認）
- [x] HTTP/3 通信を `quinn` + `h3` + `h3-quinn` 直接利用へ移行し、`--cfg reqwest_unstable` 依存を解消した（`.cargo/config.open.toml` の `rustflags` 定義自体が不要になった）
- [x] [.github/workflows/ci.yml](../../../../.github/workflows/ci.yml) / [.github/workflows/release.yml](../../../../.github/workflows/release.yml) の `rm -f .cargo/config.toml` と `RUSTFLAGS` 上書きを撤去した（`cargo-deny` ジョブは Cargo `include` 対応版を使うよう `taiki-e/install-action` 経由へ切替済み）
- [x] [scripts/run-cargo-with-env.mjs](../../../../scripts/run-cargo-with-env.mjs) が stable 環境へ `CARGO_UNSTABLE_CODEGEN_BACKEND` を無条件注入しないよう整理し、[dev-troubleshooting.md](../../developer/release-and-ops/dev-troubleshooting.md) の記述を整合させた
- [x] `cargo tauri android build` 実機経路（Windows ホスト → `aarch64-linux-android` リリース APK）での `include` 解決およびビルド完走を確認した

### 6.1 運用フィードバック：Android クロスビルド回避策と設定配置境界

実機向け Android ビルド（Windows ホストおよび Linux CI）の検証を通じて、`.cargo/config.open.toml` に置くべき設定と、ラッパー／CI 側へ閉じるべき設定の境界について以下の重要な知見が得られた。

1. **ホスト OS 固有のツール回避変数は `.cargo/config.open.toml` に置かない**:
   - `pasta_shiori 0.7.5` がビルド依存する `embed-resource 3.0.12` は、Windows MSVC ホストで `TARGET` を確認せず `rc.exe` を実行して COFF 形式の `pasta.lib` を生成し、Android の `ld.lld` へ渡して `unknown file type` で失敗する不具合を持つ。
   - 回避策として Android ターゲット別環境変数（`RC_aarch64_linux_android` 等）へ空 UNIX アーカイブ（`!<arch>\n`）を出力するラッパー（[android-noop-rc.cmd](../../../../scripts/android-noop-rc.cmd) / [android-noop-rc.mjs](../../../../scripts/android-noop-rc.mjs)）を指定する方式を採用したが、この `RC_*` を `.cargo/config.open.toml` の `[env]` に書くと、Linux ホスト側の `embed-resource`（`non_windows.rs`）が `RC_*` の存在を優先解釈して非 Windows ターゲットでもコンパイラ起動を試みてしまい CI を破壊する。
   - したがって、ホスト OS 依存の回避変数（Windows ホスト向け `RC_*`、`TARGET_STRIP`、`GNUMAKEFLAGS` 経由の `TARGET_AR`、`HOST_CC`、`HOST_SYS`/`HOST_MSYS`、`TARGET_TESTUNWIND`）は `.cargo/config.open.toml` へ置かず、[scripts/run-cargo-with-env.mjs](../../../../scripts/run-cargo-with-env.mjs) の `process.platform === "win32" && isAndroidCmd` 分岐に完全に閉じ込める運用を原則とする。
2. **Linux CI 側の `TARGET_AR` 注入は `.cargo/config.local.toml` の一時生成を活用する**:
   - `cargo tauri android build`（`cargo-mobile2`）が `TARGET_AR=<ndk>/llvm-ar`（フラグなし）を注入して `luajit-src` の `Makefile` と衝突する問題については、Linux CI（[.github/workflows/ci.yml](../../../../.github/workflows/ci.yml) / [.github/workflows/release.yml](../../../../.github/workflows/release.yml)）上で一時的な `.cargo/config.local.toml`（`[env] TARGET_AR = { value = ".../llvm-ar", force = true }`）を生成する構成が、案 C-1 の 3 ファイル分離（`optional = true`）と衝突せず有効に機能することを確認した。
