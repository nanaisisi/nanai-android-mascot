# Advent Calendar 2026 記事と修正コミット・Issue 対照表

本文書は、伺か・伺的 [第2会場] Advent Calendar 2026 公開記事「Webview型Android向けのベースウェアをGoogle Geminiと作っている話。」（[Gist](https://gist.github.com/nanaisisi/cb6c8340557f21c7e72bbd612082dab2)）で挙げられている当時の不具合・未実装・課題・所感と、その後の修正コミットおよび GitHub Issue の対応状況を対照記録したものです。

- **対象記事**: [伺か・伺的 [第2会場] Advent Calendar 2026 — Webview型Android向けのベースウェアをGoogle Geminiと作っている話。](https://gist.github.com/nanaisisi/cb6c8340557f21c7e72bbd612082dab2)
- **記事時点の基準**: リリース済み `v0.2.2`（2026-12-05）および `v0.3.0` 向け開発版（2026-12-06〜12-07 頃のスクリーンショット・実装率 44.37% = 1,116 / 2,515 項目）
- **対照基準時点**: 2026-12-19（`v0.2.2..HEAD`、仕様監査ベースライン 1,127 / 2,566 項目 = 43.92%）
- **関連ロードマップ**: [v0.3.0-release-plan.md](../../../developer/roadmap/v0.3.0-release-plan.md) / [open-issues.md](../../research/open-issues.md)

---

## 1. 記事記載の不具合・課題と修正コミット・Issue 対照表（記事本文の登場順）

| 記事セクション | 項目 | 記事内の記載（要点） | 関連コミット（`v0.2.2..HEAD`） | 関連 Issue | 現状ステータス（2026-12-19 時点） |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **ソフトウェアとその開発について** | 規格実装率・実装順 | 44.37%（1,116 / 2,515、本当に動く実装か怪しい）。`descript` より `manual` 先行が良かったかも | `744309e7b`（仕様目次）, `6ef6eac25` / `0f2e0f3c4`（実装優先度・規格優先度）, `b550bd9cd`（最新規格追随・全 2,566 項目）, `c73bde368` / `3cacb3906`（案 C 計画） | `#348`, `#369`, `#372`〜`#375`, `#383`, `#250` | **監査基盤整備済み・配線解消進行中**（`#372` `manual` 残 17 件・`#373`〜`#375` UI 配線・`#383` L2→L3/L4 を追跡中） |
| **ソフトウェアとその開発について** | 各種 UI・タスクバープレビュー等 | バルーン・シェル・メニュー・タスクバープレビュー・トレイ・Android 画面／オーバーレイ等は「実装済み。ただし不良」 | `e0903931e` (`Fix taskbar preview`), `566164246` (`Fix taskbar preview size and preview to hide shell`), `7057c2877` (`Fix menu sidebar`), `08a0544d4` (`Fix PNA and chroma-key`), `a8607a0ba` (`Fix 4 shell`) | `#270` (済), `#244`, `#325`, `#327`, `#328` | **大半は実装済み・確認待ち**（`#328` メインキャラ・n キャラ・カレンダー間の縦幅差に伴うメニュー切替は未実装） |
| **ソフトウェアとその開発について** | 動作の遅さ・WebView 負荷 | 「動作は遅いというか。」（後半の WebView 追記でも実行コスト・複雑化に言及） | `8cadf773f`（リファクタリング＆並行性ガイドライン）, `4a46c0f9e`（非同期検討）, `0d04ce492`（GPU 検討書） | `#356`, `#357`, `#368` | **設計・検討整備済み・本体実装未着手**（`v0.3.0` Track E。SIMD / SIMT・階層型ハイブリッド多コア前提で検討） |
| **ソフトウェアとその開発について** | マウス操作判定 | 「ダブルクリックは実装済み(v0.2.2)。他の判定は開発版で実装できてきました(予定v0.3.0)」 | `667afaaa9`〜`30863f455`（各種マウスイベント）, `71ae0a837`〜`7a0e3e26b`（ホイール互換）, `53ed47a16`（判定透過）, `205323944`（カーソル）, `9fa1cd11a`（ヒットボックス）, `16336c992` | `#248`, `#342`, `#370`, `#336` | **デスクトップは実装済み・確認待ち**（`#370` 一部残件確認、Android マルチタップ `#336` は未完了） |
| **実際の画像** | メニュー・設定のパクリ感 | 「自分でもメニュー項目がパクリすぎる気がしている」「設定ウインドウ。なおめちゃくちゃパクリ」 | `0d04ce492`（[copy-to-originality-study.md](../copy-to-originality-study.md) 作成） | `#355` | **検討書作成済み・未実装**（`v0.3.0` Track C にて文言調整予定） |
| **実際の画像** | 設定ウィンドウ移動 | 「あと動かせないので今後修正(予定v0.3.0)」 | `7de5d9318` (`Improve utility window movability, design, and version display`) | `#316`, `#332` | **実装済み・確認待ち**（ユーティリティウィンドウのドラッグ移動・デザイン・バージョン表示を実装済み） |
| **実際の画像** | 弱い標準ゴースト | 「標準ゴーストが弱いので」「弱い標準ゴースト。画面ノイズなので、このソフト、スクショに弱そう。」 | `fd1a9cf87` / `9c98e1368`（既定画像ファイル整備）, `063a80cec`（デフォルトゴーストメニュー配色）, `d4c2f993d`（`UserDataRoot` 初回シード分離） | `#330`, `#337` | **一部実装済み・未完了**（`#330` は確認待ち。`#337` は初回シード分離のみで外部ユーザーゴーストリポジトリ分離が不足） |
| **実際の画像（Android アプリ画面）** | 初回起動（「はじめてのひとへ」） | 「はじめてのひとへって表示されるんだ。いつも表示されないけど(当方バグ)。」 | `32fa24753` (`Fix ghost network update, OnGhostChanging wait, and ghost save state keep`), `d13e1d607` (`Fix ghost save`), `bbc621ca8` | `#333`, `#380` | **実装済み・確認待ち**（初回起動フラグ・ゴースト設定の `profile.toml` 永続化・終了時フラッシュを修正済み） |
| **実際の画像（Android オーバーレイ）** | SHIORI 由来マーカー | 「マーカーは修正したはずですが、修正しないと。」（もともとできていなかった SHIORI 経由のマーカー読み込みを修正したが、Android オーバーレイ側へ反映できていなかった） | `d1988dba7` (`Fix balloon marker from shiori`), `2f066640a`, `1098d33bb` | `#315`, `#380` | **要 Android 反映修正・再現確認**（SHIORI 経由のマーカー読み込み自体は修正済みだが、Android オーバーレイ WebView 側への反映・Windows との一致が未検証） |
| **実際の画像（Android オーバーレイ）** | バルーン内改行 | 「改行も怪しい。」 | `2f066640a` (`feat(balloon): ... line break and font size`), `1098d33bb` (`Fix balloon`) | `#339`, `#338`, `#380` | **実装済み・Android 確認待ち**（`balloon-window.css` / `mascot.css` に反映済み。Android オーバーレイ実機確認が必要。なお `1098d33bb` で `#338` の選択肢ホバー CSS が一部戻っている点も要注意） |
| **本ベースウェアの非SSP特徴** | SVG 対応 | 「SVG対応（要再検討）」（後半の追記でも SVG 表現に言及） | `448fa7185` (`Improve svg to web doc`), `0d04ce492`（[svg-easing-rfc-study.md](../svg-easing-rfc-study.md)） | `#350`, `#346`, `#347` | **静止画 SVG は動作中・拡張未実装**（Qwen-SVG 等の内容ベース種別識別 `#350`・音声入り SVG `#346`・イージング RFC `#347` で追跡中） |
| **本ベースウェアの非SSP特徴** | JS プラグイン拡張 | 「JavaScript プラグイン拡張（やめようかな）」 | `c5648005c`〜`7273d6e63`（WASM プラグイン計画整理） | `#353` | **方針判断待ち**（`v0.3.0` Track A で存廃・整理範囲を確定予定） |
| **本ベースウェアの非SSP特徴** | SHIORI / SAORI 代替 | 「SHIORI / SAORI / プラグインの代替(静的、動的（未実装、旧バージョン互換、so, wasm）)」 | `42326007b`（64bit DLL プロキシ）, `cb4aa78f9` / `d63ce9388` / `aafb3b3d6`（Areka 風ヘルパー・アーキ別分離）, `8b870813a`（内蔵・互換 SAORI 基盤）, `9f17b2bee`（Pasta SHIORI） | `#334`, `#335`, `#308`, `#345` | **主要基盤実装済み・残件あり**（64bit プロキシ・Pasta・SAORI コアは実装済み。他 SHIORI 動的 `.so` / WASM・SAORI 実接続は継続） |
| **本ベースウェアの非SSP特徴** | CLI ヘルプ標準挙動 | 「CLI ヘルプ表示のSSP式でない一般的なヘルプ標準挙動（コマンド操作での易化）」 | `c73bde368` / `3cacb3906`（[CLI設計とSSPモード対応仕様.md](../../../ssp-spec/external-specs/startup-options/CLI設計とSSPモード対応仕様.md)） | `#387` | **現行は標準 CLI 挙動・切替仕様検討中**（`--help-mode` 切替・グルーピング・未接続 SSP 起動オプション結線を `#387` で管理） |
| **インストール方法（・マルチドライブ）** | 配布・署名・マルチドライブ | 「一応windowsでもマルチドライブ対応しているはず」、Windows 未署名、Scoop 独自バケット、ポータブル ZIP / インストーラー△、各ストア未対応 | `d4c2f993d` (`Fix install and updater`: Scoop 判定・`UserDataRoot`・`data_root.txt`・自己更新データ維持), `0809b5372`（Windows aarch64 CI）, `56a7a394d` / `f1363ba17`（リリースノート自動化） | `#362`, `#363`, `#378`, `#299`〜`#306`, `#381` | **データ維持・Scoop 更新は実装済み・確認待ち**（署名 `#305`/`#306`・各ストア配布 `#299`〜`#304` は長期トラック） |
| **ここ数年ぐらいの話** | 開発手法（spec-kit / cc-sdd） | 「ekicyouさん ... を見て、Githubだからspec-kitを導入しました。cc-sddの方が良いか。」 | `1af8edd69` (`Add doc tool Add skills`: `cc-sdd` / `.kiro/`・`AGENTS.md` 導入), `51988c35a` (`.agents/skills/` を `.gitignore` 除外) | `#340`, `#344` (済) | **導入済み・運用整理待ち**（`spec-kit` と `cc-sdd` の併存整理と実運用方針を確認待ち） |

---

## 2. 特に注意すべき Windows / Android 挙動差（記事由来の残課題）

記事内の Android エミュレーター実画面確認で顕在化した以下の 3 点は、デスクトップ（Windows）側の修正コミットだけでは完了と判断できず、**Android 実機・エミュレーター（特にオーバーレイ WebView）での再検証** が完了条件となります（`#380` 連携）。

1. **SHIORI 由来マーカー表示（`#315`）**:
   - もともとできていなかった SHIORI 経由のマーカー読み込みをコミット `d1988dba7`（2026-12-06）等で修正したものの、記事時点の Android オーバーレイ（エミュレーター）側ではその修正が反映できていなかった。
   - 独立バルーンウィンドウ（`ui/ts/ghost/balloon-window.ts` / `ui/css/balloon-window.css`）と Android インアプリ／オーバーレイ（`ui/ts/ghost/sakura-script.ts` / `ui/css/mascot.css` / `NanaiForegroundService.kt`）間の経路差を突き合わせて Android 側にも確実に反映させる必要がある。
2. **バルーン内改行表示（`#339` / `#315` 関連）**:
   - `2f066640a` および `1098d33bb` でバルーンの折り返し・フォントサイズ調整を入れているが、Android オーバーレイ WebView での改行崩れ有無を再確認する必要がある。
3. **初回起動トーク（「はじめてのひとへ」/ `OnFirstBoot`）の表示条件（`#333`）**:
   - `32fa24753`・`d13e1d607` で初回起動フラグとプロファイル保存の整合を修正済みだが、Android 環境（新規導入・再起動・オーバーレイ復帰）で `OnFirstBoot` が欠落・再発火しないかを確認する必要がある。

---

## 3. 関連ドキュメント

- [article-structure.md](./article-structure.md)
- [article-outline-focused.md](./article-outline-focused.md)
- [architecture-diagrams.md](./architecture-diagrams.md)
- [gist-management-policy.md](./gist-management-policy.md)
- [v0.3.0-release-plan.md](../../../developer/roadmap/v0.3.0-release-plan.md)
- [version-commit-history.md](../../../developer/release-and-ops/version-commit-history.md)
