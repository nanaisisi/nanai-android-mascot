# Windows タスクバー表示・プレビュー仕様書

本ドキュメントは、Nanai Android Mascot の Windows デスクトップ環境におけるタスクバー表示・サムネイルプレビュー（Aero Peek）・ピン留め・最小化連携の仕様を定義します（関連: `#270` Save Taskbar App）。ジャンプリスト（「タスク」領域の Explorer / Calendar）については [ssp-windows-taskbar-jumplist-spec.md](./ssp-windows-taskbar-jumplist-spec.md) を参照してください。

---

## 1. ウィンドウ別のタスクバー表示ポリシー (`skip_taskbar`)

Windows タスクバー上に複数キャラクターや補助ウィンドウが乱立してプレビューやピン留め先が分裂するのを防ぐため、代表ウィンドウのみをタスクバーへ表示します。

| ウィンドウ種別 | ラベル | `skip_taskbar` | タイトル / 役割 |
| :--- | :--- | :--- | :--- |
| メインキャラクター (`scope 0`) | `subchar_window_0` | `false`（表示） | `Nanai Android Mascot - Main Character`（アプリの代表ウィンドウ） |
| サブキャラクター (`scope >= 1`) | `subchar_window_1` 等 | `true`（非表示） | 相方・追加キャラクターウィンドウ（タスクバーへ個別表示しない） |
| バルーン | `balloon_window_*` | `true`（非表示） | 発話バルーンウィンドウ |
| メニュー / サブメニュー | `menu_window` / `submenu_window` | `true`（非表示） | コンテキストメニューおよび階層サブメニュー |
| ローディングバナー / オーケストレーター | `loading_banner` / `main` | `true`（非表示） | 起動バナーおよび裏方制御ウィンドウ |

- **KIOSK モード例外**: `/o kiosk` 指定時はトレイ・タスクバーともに非表示とします（[起動オプション仕様.md](../../ssp-spec/external-specs/startup-options/起動オプション仕様.md)）。

---

## 2. プリロード経路とオンデマンド経路の一貫性

キャラクターウィンドウの生成は、起動時の先行プリロード経路と表示時のオンデマンド経路の 2 通りがあります。両経路で `skip_taskbar` とタイトルの不整合が起きないよう、以下を不変条件とします。

1. `scope_id == 0` の場合のみ `skip_taskbar(false)` とし、`scope_id != 0` はすべて `skip_taskbar(true)` とする。
2. 既存ウィンドウを再利用して再表示する際も `set_skip_taskbar(scope_id != 0)` を適用し、生成経路による差異を排除する。
3. `scope_id == 0` のタイトルは両経路とも `Nanai Android Mascot - Main Character` に統一する。

---

## 3. タスクバープレビュー・ピン留め・最小化連携

1. **SSP の連結プレビュー挙動に関する整理（事実と推測）**:
   - **確認されている事実**: [disp.md](../../../ukadoc-ssp/config/disp.md) に「タスクバーにキャラクターウインドウを表示」設定が存在する。実機観測上、タスクバーホバー時の連結プレビューでは 3 キャラクター目（`scope 2`）が非表示状態でもその分のスペースが確保される一方、4 キャラクター目（`scope 3`）以降は表示されないケースがある（詳細な内部仕様は公式ドキュメントに未記載）。
   - **推測される内部メカニズム**:
     - SSP は `ghost/master/descript.txt` のキャラクター定義（`kero.name`・`char<N>.*` 等）およびセッション中の表示・キャッシュ状態からキャラクター枠数を把握していると推測される（そのため `descript.txt` の定義次第では 5 キャラクター目等もプレビュー対象になり得る）。
     - 定義済み・キャッシュ済みのキャラクター枠は、非表示状態になっても連結プレビュー上の配置領域（スペース）として保持されると推測される。
2. **Nanai における連結プレビュー設計方針（`#270`）**:
   - **対象スコープ範囲**: `descript.txt` 解析値である `GhostManifest::num_characters()`（`AppState.num_characters`）と、実行中に `\p[N]` で動的に出現した最大スコープ `max_seen_scope + 1` のうち大きい方をプレビュー対象範囲（`0..preview_scope_count`）とする。
   - **非表示キャラクターの扱い**: `0..preview_scope_count` 内のキャラクターが非表示（`\s[-1]` や `hide` 状態）であっても、連結プレビュー上の配置領域（バウンディングボックス）は定義済みスコープ分として確保する。
   - **DWM カスタムサムネイル合成**: タスクバー上の代表ウィンドウ `subchar_window_0` に対し、Windows DWM カスタムサムネイル（`DWMWA_FORCE_ICONIC_REPRESENTATION` / `DwmSetIconicThumbnail` / `DwmSetIconicLivePreviewBitmap`）を用いて対象スコープ群を相対座標で 1 枚に合成したプレビューを提供する（現状は未実装であり、`#270` の本実装対象とする）。
3. **タスクバーピン留め / AppUserModelID**:
   - `SetCurrentProcessExplicitAppUserModelID("com.nanai-android-mascot.app")` によりプロセスとタスクバーアイコンを紐付ける。
   - ピン留めや「Save Taskbar App」相当のタスクバー常駐操作は、単一代表ウィンドウ（`subchar_window_0`）およびインストーラー登録ショートカットを基準に機能する。
4. **最小化・復元連携**:
   - `subchar_window_0` が最小化された際、`events.rs` のウィンドウイベントハンドラが連動して他の `subchar_window_*` および `balloon_window_*` を非表示（`hide`）にする。
   - トレイアイコンクリックまたはアプリ最小化コマンド（`minimize_app`）による最小化／復元時は `AppState.is_minimized` で状態を一元管理する。

---

## 4. 関連ドキュメント・実装箇所

- **関連仕様**:
  - [ssp-windows-taskbar-jumplist-spec.md](./ssp-windows-taskbar-jumplist-spec.md)
  - [実装詳細仕様.md](../../nam-spec/ui/submenu-window-spec/実装詳細仕様.md)
  - [window-design.md](../design-ui/window-design.md)
- **実装箇所**:
  - プリロード生成: [preload.rs](../../../../src-tauri/src/commands/window/balloon_window/preload.rs)
  - オンデマンド表示・再利用: [handlers.rs](../../../../src-tauri/src/commands/window/character_window/visibility/handlers.rs)
  - 最小化イベント連携: [events.rs](../../../../src-tauri/src/events.rs)
  - AppUserModelID 設定: [jumplist.rs](../../../../src-tauri/src/jumplist.rs)
