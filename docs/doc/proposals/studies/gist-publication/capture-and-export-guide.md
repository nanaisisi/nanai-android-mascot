# 画像撮影・Mermaid 書き出し手順ガイド (`capture-and-export-guide`)

* **対象企画**: 伺か・伺的 [第2会場] Advent Calendar 2026（公開日まで非公開）
* **記事タイトル**: `Webview型Android向けのベースウェアをGoogle Geminiと作っている話。`
* **目的**: 壁紙を変更せず、個人情報を映さずに、Android 実機 / AVD・Windows デスクトップ・CLI・Mermaid 構成図の各画像を再現性よく取得・書き出しするための手順をまとめます。

> 関連資料: [全体構成](./article-structure.md) / [実公開用アウトライン](./article-outline-focused.md) / [管理体制](./gist-management-policy.md) / [構成図ソース](./architecture-diagrams.md)

---

## 1. Android 実機 / エミュレータ（AVD）の撮影手順

対象台帳: [01-android-overlay-captures.md](./images/01-android-overlay-captures.md)

### 1.1 撮影前の準備（壁紙を変えない手順）
1. キャラクターには原則として公式組み込みゴースト `mock_nanai` を選択する。
2. ホーム画面（壁紙）ではなく、ブラウザ（本リポジトリの GitHub ページ / UKADOC / `about:blank` 白紙ページ）または空のメモ帳・電卓・設定アプリの無害な画面を全面表示する。
3. その上にシステムオーバーレイを表示する。
4. ステータスバーの通知アイコン等を消したい場合は、以下のいずれかを行う。
   * Android 開発者向けオプションの「システム UI デモモード」を ON にする。
   * または撮影後に画面最上部のステータスバー領域だけ軽くトリミングする。
5. アプリ前景 UI・設定画面・単一ウィンドウ統合などの説明用ショットは、初期状態の Android エミュレータ（AVD）を使うと通知や個人環境の映り込みを完全に防げる。

### 1.2 静止画の取得（`adb` 推奨）
USB デバッグ接続した実機、または起動中の AVD に対して PowerShell から直接取得すると、端末側のシャッター UI や操作バーが映り込まず、そのまま本リポジトリ外（`.gitignore` 対象の `local/` 等）へ保存できます。

```powershell
adb exec-out screencap -p > local\img-and-01.png
```

### 1.3 短尺動画の取得（ドラッグ移動・長押しメニュー・透過動作）
3〜5 秒だけ画面録画して PC へ取り出し、必要に応じて軽量 WebP アニメーションまたは GIF（目安 2〜5 MB 以内）へ変換します。

```powershell
adb shell screenrecord --time-limit 5 /sdcard/demo.mp4
adb pull /sdcard/demo.mp4 local\img-and-03.mp4
adb shell rm /sdcard/demo.mp4
```

---

## 2. Windows デスクトップの撮影手順

対象台帳: [02-windows-desktop-captures.md](./images/02-windows-desktop-captures.md) / [03-custom-ui-and-tools-captures.md](./images/03-custom-ui-and-tools-captures.md)

### 2.1 撮影前の準備（壁紙を変えない手順）
1. キャラクターには原則として `mock_nanai` を使用する。
2. ブラウザ（本リポジトリの README / UKADOC / `about:blank`）または空のメモ帳を **最大化して背景に敷く**。
3. ウィンドウタイトルやタスクバーに個人名・他アプリアイコンが映る場合は、撮影範囲を絞るか撮影後にクロップ・マスクする。

### 2.2 静止画の取得（対象別の使い分け）
* **通常 UI（コマンドパレット・設定画面・開発者パレット・準拠テストランナー）**:
  * `Win + Shift + S`（Snipping Tool の範囲選択）で必要なウィンドウ領域だけ切り取る。
* **フォーカス喪失で消える要素（ドラッグ中の `#coord-popup`・右クリックメニュー・DWM タスクバープレビュー）**:
  * `Win + Shift + S` を押すとフォーカスが外れてポップアップやメニューが消えるため、以下のいずれかを使用する。
  * **方法 A（推奨）**: Snipping Tool を起動し、「遅延（3 秒 / 5 秒）」を設定してから撮影開始 → 待機時間中にドラッグやホバー状態を作って撮影する。
  * **方法 B**: `Win + PrintScreen` で全画面を一発保存し、後から必要な範囲だけクロップする。

### 2.3 短尺録画（ドラッグスナップ・追従挙動）
* `Win + Shift + R`（Windows 標準 Snipping Tool の範囲録画）で 3〜5 秒だけ録画し、MP4 から軽量 WebP または GIF へ変換する（あるいは ScreenToGif 等で直接 GIF / WebP 書き出し）。

---

## 3. CLI ヘルプ画面の撮影手順（パス・ユーザー名非露出）

対象台帳: [03-custom-ui-and-tools-captures.md](./images/03-custom-ui-and-tools-captures.md)（`IMG-UI-04`）

PowerShell のプロンプトに含まれるユーザー名やローカル絶対パスが映らないよう、撮影前にプロンプトを一時簡略化してから実行します。

```powershell
function prompt { "> " }; Clear-Host
.\target\release\nanai-android-mascot.exe --help
```

出力されたターミナルウィンドウのテキスト領域だけを `Win + Shift + S` で切り取って保存します。

---

## 4. Mermaid 構成図・グラフの書き出し手順

対象ソース: [architecture-diagrams.md](./architecture-diagrams.md)（`DIAG-01`〜`DIAG-09`）  
対象台帳: [04-architecture-and-diagram-exports.md](./images/04-architecture-and-diagram-exports.md) / [05-history-and-metrics-visuals.md](./images/05-history-and-metrics-visuals.md)

### 4.1 基本方針（GitHub Gist ネイティブ描画）
* GitHub Gist は Markdown 内の ```` ```mermaid ```` コードブロックを直接レンダリングするため、**Gist 記事本文では原則として Mermaid ソースをそのまま埋め込む**のが最も保守性が高い。

### 4.2 SVG / PNG 画像として書き出す場合（転載・モバイル表示保険）
* **方法 A（ブラウザ・最速）**: https://mermaid.live/ に [architecture-diagrams.md](./architecture-diagrams.md) の該当コードブロックを貼り付け、SVG または PNG でエクスポートする。
* **方法 B（CLI・一括生成向け）**: `.mmd` ファイルへ切り出し、`mermaid-cli` で書き出す（出力先は本リポジトリ外の `local/` 等にする）。

```powershell
npx -y @mermaid-js/mermaid-cli -i local\diag-01.mmd -o local\img-diag-01.svg
npx -y @mermaid-js/mermaid-cli -i local\diag-01.mmd -o local\img-diag-01.png -w 1600 -b white
```

---

## 5. 保存・命名・本リポジトリ外配置のチェックリスト

1. **リポジトリ混入防止**: 撮影した PNG / WebP / GIF / MP4 は **本リポジトリ（`nanai-android-mascot`）へコミットせず**、一時保存は `.gitignore` 対象の `local/` へ置く。
2. **ファイル命名**: 台帳 ID と版数を対応させる（例: `img-and-01-v022.webp`, `img-win-01-v022.gif`）。
3. **サイズ目安**: 静止画は長辺 1280〜1600px・500KB 目安、アニメーション（WebP/GIF）は 3〜5 秒・2〜5MB 以内。
4. **最終配置と台帳更新**: Gist 側リポジトリまたは本リポジトリ外の保管先へ配置し、各画像種別ファイル（`images/01`〜`05`）の配置先列とステータス列を更新する。
