# crates.io 公開運用ガイド (Crates Publishing Guide)

本文書は、本リポジトリ内の Rust クレート群（`nam-ukagaka-*`）を crates.io へ公開・保守するための運用手順、必須メタデータ基準、公開順序、および注意点を定義します。

関連ドキュメント:

- クレートのバージョン管理方針: [crate-versioning.md](../developer/release-and-ops/crate-versioning.md)
- `v0.3.0` 公開・移行計画: [v0.3.0-crates-publish-plan.md](../developer/roadmap/v0.3.0-crates-publish-plan.md)
- 公開要不要の詳細評価: [crates-publish-necessity-study.md](../proposals/studies/crates-publish-necessity-study.md)
- 命名・プレフィックス再検討: [nam-alias-reassessment-study.md](../proposals/studies/nam-alias-reassessment-study.md)
- 他ベースウェアとの共通化検討: [external-crate-sharing-study.md](../proposals/sensitive/external-crate-sharing-study.md)

---

## 1. 公開方針と対象クレート

- **命名規約**: 非公開クレートも含めて `nam-ukagaka-*` へ統一する（個人名 `nanai` は公開名・エイリアスに採用しない。`nam-*` 単独は Namada 系クレート群と混同されやすいため避ける）。
- **誤公開防止**: アプリ固有クレートは `publish = false` を明示し、`cargo publish --workspace` 等の誤実行を防ぐ。
- **バージョニング**: 各クレートは [crate-versioning.md](../developer/release-and-ops/crate-versioning.md) に従い独立 SemVer で管理する。

| クレート（統一後） | 公開区分 | 公開順 | 備考 |
| :-- | :-- | :-- | :-- |
| `nam-ukagaka-vfs` | 公開対象（先行） | 1 | 内部クレート依存なし。`entype` の crates.io 解決を確認済みであること |
| `nam-ukagaka-surface` | 公開対象（先行） | 1 | 内部クレート依存なし。`serde` のみ依存 |
| `nam-ukagaka-shiori-vm` | 公開対象（境界整理後） | 2 | feature 境界（`static-*` / `win-dll`）と公開 API を事前確認 |
| `nam-ukagaka-shiori-host` | 公開対象（ツール） | 2 | 独立 `[workspace]`。`shiori4_abi` の公開互換・ライセンスを確認 |
| `nam-ukagaka-engine` | 非公開（`publish = false`） | 対象外 | アプリ統合層 |
| `nam-ukagaka-wasm` | 非公開（`publish = false`） | 対象外 | アプリ向け WASM バインディング |
| `nam-ukagaka-mcp-bridge` | 非公開（`publish = false`） | 対象外 | アプリ専用 stdio-to-TCP ブリッジ |
| `tauri-plugin-android-overlay` | 別途検討 | 対象外 | Tauri プラグイン規約（`tauri-plugin-*`）に従い個別判断 |

---

## 2. `Cargo.toml` 公開メタデータ基準

公開対象クレートには、以下のメタデータをすべて設定する。

| 項目 | 基準 | 備考 |
| :-- | :-- | :-- |
| `name` | `nam-ukagaka-<role>` | crates.io 上でグローバル一意。初回公開前に空き確認を行う |
| `version` | SemVer 2.0.0 | 原則 `0.y.z` 独立管理（[crate-versioning.md](../developer/release-and-ops/crate-versioning.md) 準拠） |
| `edition` | `"2024"`（ワークスペース継承） | 独立クレートも `edition = "2024"` に統一 |
| `license` | `"MIT OR Apache-2.0"` | ワークスペース方針と統一 |
| `repository` | `repository.workspace = true` | 独立クレートは同じ URL を明示 |
| `description` | 英語 1 行で役割を明記 | 略称 `NAM` の意味が分かるよう `for Nanai Android Mascot` 等の製品名表記を含めてよい |
| `keywords` | 最大 5 個（例: `ukagaka`, `shiori`, `ghost`） | 検索性確保のためドメイン語を含める |
| `categories` | crates.io 標準カテゴリから最大 5 個 | 例: `filesystem`, `encoding`, `parser-implementations` |
| `readme` | `"README.md"` | クレート配下に配置する（ルート README 流用によるリンク切れを防ぐ） |
| `rust-version` | CI で検証済みの安定版 MSRV | 推測値を記載せず、`edition = "2024"` 要件（1.85+）以上で実測する |
| `include` / `exclude` | 必要に応じて指定 | テスト用大容量アセットや作業ファイルの同梱を防ぐ |

---

## 3. 公開前チェックリスト

1. **クレート境界・依存の確認**
   - 公開対象クレートに `path` のみの依存や未公開クレート依存がないこと（ワークスペース内部依存は `version` 併記必須）。
   - `git = "..."` 依存が含まれていないこと（crates.io では公開不可）。
   - `cargo deny check licenses bans sources` でライセンス互換性・禁止依存を確認すること。
2. **フォーマット・静的検査・ビルド検証**
   - `cargo check --tests --manifest-path src-tauri/Cargo.toml`
   - `cargo fmt --all -- --check`
   - `npm run lint:rust`
   - 独立クレート公開時は対象マニフェスト単位で `cargo check` を実行する。
3. **パッケージ内容の確認（`dry-run`）**
   - `cargo package --list -p <crate-name>` で同梱ファイル一覧を確認し、不要ファイルや機密・個人情報が混入していないことを確認する。
   - `cargo publish --dry-run -p <crate-name>` が警告・エラーなしで通ることを確認する。
4. **docs.rs 向け確認**
   - 必要に応じて `cargo doc --no-deps -p <crate-name>` を実行し、ドキュメント生成エラーや壊れたリンクがないことを確認する。
   - 特定 OS 固有 API や optional feature に依存するクレートは、`[package.metadata.docs.rs]` の設定要否を確認する。

---

## 4. 公開手順

### 4.1 認証準備

- ローカルで手動公開する場合は `cargo login` で crates.io API トークンを設定する（トークンには必要最小限のスコープと有効期限を設定する）。
- 継続運用する場合は、長期トークン管理を避けるため **crates.io Trusted Publishing（GitHub Actions OIDC）** の利用を優先検討する。

### 4.2 初回公開（依存順）

内部クレート間に依存関係がある場合、**下位クレートが crates.io インデックスへ反映されてから**上位クレートを公開する。

1. `nam-ukagaka-vfs` / `nam-ukagaka-surface`（依存なし）
   - `cargo publish --dry-run -p nam-ukagaka-vfs`
   - `cargo publish -p nam-ukagaka-vfs`
   - `cargo publish --dry-run -p nam-ukagaka-surface`
   - `cargo publish -p nam-ukagaka-surface`
2. 独立クレート（該当する場合）
   - `cargo publish --dry-run --manifest-path crates/nam-ukagaka-shiori-host/Cargo.toml`
   - `cargo publish --manifest-path crates/nam-ukagaka-shiori-host/Cargo.toml`
3. 上位クレート（公開対象に含める場合）
   - `nam-ukagaka-shiori-vm` 等を同様に `--dry-run` 確認後に公開する。

### 4.3 公開後の確認

- crates.io の各パッケージページで `description` / `license` / `keywords` / `repository` / `README` が意図通り表示されることを確認する。
- docs.rs のビルドステータスを確認し、失敗していればログを確認して修正パッチ（`0.y.z+1`）で対応する。
- 公開時のバージョンに対応する Git タグ／リリースノート記録を残す。

---

## 5. 注意事項・運用ルール

- **クレート名と公開バージョンは削除不可**: crates.io に一度公開した名前・バージョンは完全削除できない（問題発生時は `cargo yank` で新規利用を止めるのみ）。そのため初回公開前の名前確定と `--dry-run` 確認を必須とする。
- **非公開クレートの誤公開防止**: `nam-ukagaka-engine` / `nam-ukagaka-wasm` / `nam-ukagaka-mcp-bridge` は必ず `publish = false` を維持する。
- **個人情報の非露出**: 公開クレートの `README.md`、サンプルコード、同梱ファイルにローカル絶対パスを含めない（製品名 `Nanai Android Mascot` の記載は可。単独の `nanai` エイリアス／クレート名は使わない）。
- **ライセンスファイル整合**: `MIT OR Apache-2.0` を宣言するクレートには、配布パッケージ内にライセンス文（`LICENSE-MIT` / `LICENSE-APACHE` 等）が含まれていることを `cargo package --list` で確認する。
