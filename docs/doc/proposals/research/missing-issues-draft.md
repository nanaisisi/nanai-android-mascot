# 未起票 Issue 作成ドラフト（v0.3.0 案 C / v0.4.0 以降）

> **起票済み**: 2026-12-19 に GitHub 上へ **`#372`〜`#384`**（全 13 件）として起票完了済み。

[open-issues.md](./open-issues.md) の既存 OPEN Issue（61 件）と各計画書（[v0.3.0-release-plan.md](../../developer/roadmap/v0.3.0-release-plan.md)、[v0.3-plan-c-detailed-scope-study.md](../studies/v0.3-plan-c-detailed-scope-study.md)、[v0.3.0-crates-publish-plan.md](../../developer/roadmap/v0.3.0-crates-publish-plan.md)）を突合して抽出した、**新規起票 13 件** のテンプレートおよび記録です。

---

## 1. 一覧サマリー

| # | GitHub Issue | タイトル | 想定バージョン | ラベル案 | 関連計画・参照 |
| :-- | :-- | :-- | :-- | :-- | :-- |
| 1 | `#372` | `Resolve ukadoc-spec/manual partial items (17)` | `v0.3.0` | `enhancement` | [v0.3-plan-c-detailed-scope-study.md](../studies/v0.3-plan-c-detailed-scope-study.md) |
| 2 | `#373` | `Wire ukadoc-spec/descript partial items to UI (178)` | `v0.3.0` | `enhancement`, `frontend` | [v0.3-plan-c-detailed-scope-study.md](../studies/v0.3-plan-c-detailed-scope-study.md) |
| 3 | `#374` | `Wire ukadoc-spec/list partial items & resolve 1 unconfirmed (580)` | `v0.3.0` | `enhancement`, `frontend` | [v0.3-plan-c-detailed-scope-study.md](../studies/v0.3-plan-c-detailed-scope-study.md) |
| 4 | `#375` | `Wire remaining partial spec items (dev/spec/ssp config/howto)` | `v0.3.0` | `enhancement` | [v0.3-plan-c-detailed-scope-study.md](../studies/v0.3-plan-c-detailed-scope-study.md) |
| 5 | `#376` | `Rename nam-* crates to nam-ukagaka-* and mark private crates publish = false` | `v0.3.0` | `rust` | [v0.3.0-crates-publish-plan.md](../../developer/roadmap/v0.3.0-crates-publish-plan.md) |
| 6 | `#377` | `Prepare and publish initial crates to crates.io (vfs/surface/shiori-*)` | `v0.3.0` | `rust` | [v0.3.0-crates-publish-plan.md](../../developer/roadmap/v0.3.0-crates-publish-plan.md) |
| 7 | `#378` | `Remove legacy nanai CLI alias from installers and Scoop manifest` | `v0.3.0` | `enhancement` | [v0.3.0-crates-publish-plan.md](../../developer/roadmap/v0.3.0-crates-publish-plan.md) |
| 8 | `#379` | `Decide & automate license notices freshness check in CI` | `v0.3.0` | `documentation` | [license-display-study.md](../studies/license-display-study.md) |
| 9 | `#380` | `v0.3.0 Android device QA` | `v0.3.0` | `os android` | [v0.3.0-release-plan.md](../../developer/roadmap/v0.3.0-release-plan.md) |
| 10 | `#381` | `v0.3.0 Windows release QA` | `v0.3.0` | `os windows 11` | [v0.3.0-release-plan.md](../../developer/roadmap/v0.3.0-release-plan.md) |
| 11 | `#382` | `Implement or mark unsupported 9 new system.* properties` | `v0.3.0` | `enhancement` | `docs/spec/ukadoc-spec/list/propertysystem/property-system/` |
| 12 | `#383` | `Raise spec test traceability & assurance levels (L2 -> L3/L4)` | `v0.4.0` | `enhancement` | [v0.3.0-spec-compliance-tasks.md](../../developer/roadmap/v0.3.0-spec-compliance-tasks.md) |
| 13 | `#384` | `Implement ukadoc-ssp/functions unimplemented items (139)` | `v0.4.0` | `enhancement` | [v0.3-plan-c-detailed-scope-study.md](../studies/v0.3-plan-c-detailed-scope-study.md) |

---

## 2. Issue 本文ドラフト

### #D1: `Resolve ukadoc-spec/manual partial items (17)`

- **概要**: `ukadoc-spec/manual`（全 86 件: 実装済 69 / 一部対応 17 / 未実装 0）の一部対応 17 件を解消し、ディレクトリ構成・VFS・文字コード互換を完了する。
- **完了条件**:
  - 一部対応 17 件すべてについて動作反映または意図的仕様差分の明記が完了
  - `npm run verify:spec` が終了コード 0 で通過

### #D2: `Wire ukadoc-spec/descript partial items to UI (178)`

- **概要**: `ukadoc-spec/descript` の一部対応 178 件について、`balloon` / `shell` / `surfaces` / `ghost` の Write-only 解消（未消費 `--balloon-*` CSS 変数等の描画・位置・サイズ実反映）を行う。
- **完了条件**:
  - 配線のみで解決する項目を UI へ実接続
  - 新規設計が必要な項目は `v0.4.0` 送り（`L0` 相当）として切り分け

### #D3: `Wire ukadoc-spec/list partial items & resolve 1 unconfirmed (580)`

- **概要**: `ukadoc-spec/list` の一部対応 580 件のうち `Core/Backend Only` 分から順に UI 接続し、未確認 1 件の状態を確定する。
- **作業分割目安**:
  - さくらスクリプト・バルーン・スコープ制御の消費側接続
  - SHIORI イベント（`OnBoot` / `OnClose` / `OnMouse*` / `OnChoiceSelect` 等）の発火・応答反映
  - `shiori-event-ex` / `shiori-resource` / `propertysystem` の既存実装分 UI 接続
  - 未確認 1 件の判定確定

### #D4: `Wire remaining partial spec items (dev/spec/ssp config/howto)`

- **概要**: `ukadoc-spec/dev`（18 件）・`ukadoc-spec/spec`（38 件）・`ukadoc-ssp/config`（13 件）・`ukadoc-ssp/howto`（28 件）・`ukadoc-ssp/functions`（5 件）・`ukadoc-spec/memo`（1 件）の一部対応を整理・配線する。
- **完了条件**:
  - 配線のみで通るものを接続、設計変更が必要なものを `v0.4.0` へ仕分け
  - `npm run verify:spec` 通過

### #D5: `Rename nam-* crates to nam-ukagaka-* and mark private crates publish = false`

- **概要**: ルート `Cargo.toml`、`crates/nam-*`、`src-tauri/Cargo.toml`、Rust ソース、CI 定義のクレート名を `nam-ukagaka-*` へ統一し、非公開クレート（`engine` / `wasm` / `mcp-bridge`）へ `publish = false` を明示する。
- **完了条件**:
  - `cargo check --tests --manifest-path src-tauri/Cargo.toml`、`cargo fmt --check`、`npm run lint:rust` 通過
  - 独立クレート（`nam-ukagaka-shiori-host`, `nam-ukagaka-mcp-bridge`）の `cargo check` 通過

### #D6: `Prepare and publish initial crates to crates.io (vfs/surface/shiori-*)`

- **概要**: `v0.3.0-crates-publish-plan.md` に従い、公開対象クレートの初回 crates.io 公開を完了する。
- **完了条件**:
  - バージョン方針（独立 `0.1.0` vs 同期 `0.3.0`）と初回公開対象（`vfs` / `surface` / `shiori-vm` / `shiori-host`）を確定
  - `entype` / `shiori4_abi` の公開互換・`README.md`・`rust-version`（MSRV）・`include`/`exclude` を整備
  - 依存順に `cargo publish --dry-run` → 公開 → docs.rs ビルド成功を確認

### #D7: `Remove legacy nanai CLI alias from installers and Scoop manifest`

- **概要**: `src-tauri/windows/hooks.nsh` および Scoop マニフェストから旧 `nanai` CLI エイリアスを削除・整理する。
- **完了条件**: 関連スクリプト・ドキュメント整合およびビルド確認完了

### #D8: `Decide & automate license notices freshness check in CI`

- **概要**: `license-display-study.md` に基づき、ライセンス生成物（`THIRD-PARTY-NOTICES.md` 等）の CI 鮮度検証の取り込み要否を決定し、採用する場合は CI へ組み込む。

### #D9: `v0.3.0 Android device QA`

- **概要**: `v0.3.0` 公開前の Android 実機総合動作確認。
- **確認対象**: オーバーレイ表示・権限・`NanaiForegroundService`・常駐通知・音声制御・Release R8 難読化・SD カード移動・SAF `.nar` 取り込み。

### #D10: `v0.3.0 Windows release QA`

- **概要**: `v0.3.0` 公開前の Windows 実機総合動作確認。
- **確認対象**: NSIS インストーラー・Scoop 更新・署名付き自己更新（`tauri-plugin-updater`）・別ドライブ移行（`EXDEV` 回避）・ポータブルモード（`.portable` / `userData/`）。

### #D11: `Implement or mark unsupported 9 new system.* properties`

- **概要**: 追加済みの `ukadoc-spec/list/propertysystem/property-system/system.*` 9 件について、OS 依存性も踏まえ実装またはプラットフォーム非対応注記を整備する。
- **対象**: `system.holiday`, `system.monitor.index-ID-.wallpaper`, `system.monitor.power`, `system.platform`, `system.recyclebin`, `system.screensaver.state`, `system.session.state`, `system.tablet.mode`, `system.wallpaper`

### #D12: `Raise spec test traceability & assurance levels (L2 -> L3/L4)`

- **概要**: `#250` からテスト・保証レベル向上を切り出し、テスト紐付け（現在 963 / 2,566 = 37.53%）および保証レベル（`L3=5`, `L4=0`）を段階的に引き上げる。

### #D13: `Implement ukadoc-ssp/functions unimplemented items (139)`

- **概要**: 案 C から `v0.4.0` 以降へ分離した `ukadoc-ssp/functions` の未実装 139 件を、需要・互換インパクト順に消化する受け皿 Issue。

---

## 3. 一括起票用コマンド例（ローカル `gh` 認証後）

```powershell
# 例: D1 を作成する場合
gh issue create --title "Resolve ukadoc-spec/manual partial items (17)" --body "ukadoc-spec/manual の一部対応 17 件を解消し、VFS / 文字コード / ディレクトリ互換を完了する。詳細: docs/doc/proposals/studies/v0.3-plan-c-detailed-scope-study.md"
```
