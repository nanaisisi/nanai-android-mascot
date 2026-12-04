# カレンダー仕様・強化方針検討ドキュメント (Calendar Enhancement Study)

> **ステータス: 検討案（未決定）** — [implementation-roadmap.md](../../developer/roadmap/implementation-roadmap.md) Phase 6 における「カレンダー強化方針」の設計検討書です。

---

## 1. 位置づけと目的

カレンダーは単なる設定用モーダルや一時的なツールパレットではなく、**シェル（キャラクター）・バルーン・メニュー系に次ぐ独立した常駐デスクトップ表現** として位置づけ、段階的に機能・表現力を強化する方針とします。

本ドキュメントでは、現行のスケジュールダイアログ実装から専用常駐ウィンドウ・カレンダースキン・プラグイン連携へ拡張するための検討事項を整理します。

---

## 2. 現行実装の棚卸しと課題

| 領域                          | 現状の実装                                                                                                                                                        | 課題・未対応点                                                            |
| :---------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------ |
| **ウィンドウ管理**            | `main` ウィンドウ（`show_modal_window`）上の `calendar-modal-content` モーダルとして表示                                                                          | キャラクターやメニューと並行してデスクトップへ常駐表示できない            |
| **タスクバー扱い**            | `main` ウィンドウ共用（[windows-taskbar-and-preview-spec.md](../../developer/window-and-shell/windows-taskbar-and-preview-spec.md)）                              | 専用ウィンドウ化時に `skip_taskbar: true` を維持した独立制御が必要        |
| **データ・コマンド**          | [calendar.rs](../../../../src-tauri/src/commands/calendar.rs) で `schedules.json` の保存・取得・イベント発火を実施                                                | スケジュール通知の定期監視・SHIORI イベント連携・高度繰り返し設定が未拡充 |
| **スキン / プラグイン受け口** | [zip_inspector.rs](../../../../src-tauri/src/commands/install/archive/inspection/analyzer/zip_inspector.rs) で `calendar.skin` / `calendar.plugin` の展開先を解決 | 展開済みカレンダースキンのパース・描画や外部プラグイン実行が未接続        |

---

## 3. 強化方針と検討スコープ

### 3.1 専用ウィンドウ化と常駐配置 (`calendar_window`)

- `main` モーダルから `calendar_window` として独立させ、シェル・バルーン・メニュー系と同様に **OS タスクバーへは表示しない（`skip_taskbar: true`）** 常駐デスクトップウィンドウとする（[windows-taskbar-and-preview-spec.md](../../developer/window-and-shell/windows-taskbar-and-preview-spec.md)）。
- キャラクター・バルーンに準じた透明背景／枠なし描画、位置保存、モニター `work_area` 基準の初期配置・スナップ連携を検討する。
- 既存の `explorer` 等と並び、トレイメニュー・コンテキストメニュー・ジャンプリスト（[ssp-windows-taskbar-jumplist-spec.md](../../developer/window-and-shell/ssp-windows-taskbar-jumplist-spec.md)）からの起動・トグル導線を整理する。

### 3.2 カレンダースキン (`calendar.skin`) 対応

- `assets/calendar/skin`（および `UserDataRoot/calendar/skin`）配下のスキンパッケージを読み込み、`descript.txt` と画像アセットに基づくカスタム描画に対応する。
- スキン未設定・未対応時は標準カレンダー UI（ネイティブ DOM / テーマ追従）をフォールバックとして提供する。

### 3.3 スケジュール・SHIORI イベント・プラグイン (`calendar.plugin`) 連携

- [calendar.rs](../../../../src-tauri/src/commands/calendar.rs) の `schedules.json` を基盤とし、時刻到達時のデスクトップ通知・ゴースト発話トリガー（SHIORI 通知連携）を検討する。
- `\![open,calendar]` や `\![execute,schedule-add]` などのさくらスクリプト連携（`ukadoc-ssp/functions/calendar` 準拠）および `calendar.plugin` の呼び出し仕様を整理する。

### 3.4 Android 環境での扱い

- デスクトップの専用ウィンドウに対し、Android 環境ではオーバーレイ表示またはアプリ内専用ビュー／ウィジェット導線として一貫したカレンダー操作を提供する方法を検討する。

---

## 4. 段階的実装案（Phase 6）

| 段階       | 目標                                 | 主な作業                                                                         |
| :--------- | :----------------------------------- | :------------------------------------------------------------------------------- |
| **Step A** | 専用ウィンドウ分離・常駐基盤         | `calendar_window` のプリロード・表示/非表示・位置保存・`skip_taskbar: true` 対応 |
| **Step B** | カレンダースキン対応                 | `calendar.skin` の `descript.txt` パーサーとスキン描画レンダラー実装             |
| **Step C** | スケジュール・SHIORI・プラグイン連携 | 時刻アラーム発火、SHIORI イベント通知、`calendar.plugin` 実行連携                |

---

## 5. 関連ドキュメント

- [implementation-roadmap.md](../../developer/roadmap/implementation-roadmap.md)
- [deferred-implementation-plan.md](../../developer/roadmap/deferred-implementation-plan.md)
- [windows-taskbar-and-preview-spec.md](../../developer/window-and-shell/windows-taskbar-and-preview-spec.md)
- [ssp-windows-taskbar-jumplist-spec.md](../../developer/window-and-shell/ssp-windows-taskbar-jumplist-spec.md)
- [ベースウェア・プラグインの読込み・代替戦略.md](../../nam-spec/shiori-script/plugin-and-shiori-fallback-spec/ベースウェア・プラグインの読込み・代替戦略.md)
