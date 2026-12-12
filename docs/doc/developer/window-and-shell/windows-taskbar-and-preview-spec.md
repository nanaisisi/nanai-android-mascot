# Windows タスクバー表示・プレビュー仕様書

> **ステータス: 暫定仕様** — 現行の `skip_taskbar` ポリシーおよび `#270`（Save Taskbar App）に向けた連結プレビュー設計方針を定めます。

本ドキュメントは、Nanai Android Mascot の Windows デスクトップ環境におけるタスクバー表示・サムネイルプレビュー（Aero Peek）・ピン留め・最小化連携の仕様を定義します（関連: `#270` Save Taskbar App）。ジャンプリスト（「タスク」領域の Explorer / Calendar）については [ssp-windows-taskbar-jumplist-spec.md](./ssp-windows-taskbar-jumplist-spec.md) を参照してください。

---

## 1. ウィンドウ別のタスクバー表示ポリシー (`skip_taskbar`)

Windows タスクバー上に複数キャラクターや補助ウィンドウが乱立してプレビューやピン留め先が分裂するのを防ぐため、代表ウィンドウのみをタスクバーへ表示します。

| ウィンドウ種別                          | ラベル                                                                 | `skip_taskbar`              | タイトル / 役割                                                                                                            |
| :-------------------------------------- | :--------------------------------------------------------------------- | :-------------------------- | :------------------------------------------------------------------------------------------------------------------------- |
| メインキャラクター (`scope 0`)          | `subchar_window_0`                                                     | `false`（表示）             | `Nanai Android Mascot - Main Character`（アプリの代表ウィンドウ）                                                          |
| サブキャラクター (`scope >= 1`)         | `subchar_window_1` 等                                                  | `true`（非表示）            | 相方・追加キャラクターウィンドウ（タスクバーへ個別表示しない）                                                             |
| バルーン                                | `balloon_window_*`                                                     | `true`（非表示）            | 発話バルーンウィンドウ                                                                                                     |
| メニュー / サブメニュー                 | `menu_window` / `submenu_window`                                       | `true`（非表示）            | コンテキストメニューおよび階層サブメニュー                                                                                 |
| カレンダー                              | `main`（今後専用ウィンドウ化・強化予定）                               | `true`（非表示）            | シェル・バルーン・メニュー系に次ぐ常駐デスクトップウィジェット（今後スキン・機能強化方針）                                 |
| ツールパレット系                        | `main`（開発者用パレット / コマンドパレット等）                        | `true`（非表示）            | キャラ操作に付随する一時的なツールパレット・ポップアップ UI                                                                |
| ローディングバナー                      | `loading_banner`                                                       | `true`（非表示）            | 起動バナー                                                                                                                 |
| オーケストレーター（待機時）            | `main`                                                                 | `true`（非表示）            | 裏方制御ウィンドウ（非表示待機中）                                                                                         |
| 独立ダイアログ / ビューワー系（表示時） | `main`（設定・エクスプローラー・バックログ・各種ビューワー・ヘルプ等） | `false`（別ウィンドウ表示） | キャラクター連結プレビュー（`subchar_window_0`）とは別の独立ウィンドウとしてタスクバーに表示（非表示化時は `true` へ戻す） |

- **共用ウィンドウ (`main`) の切り替え注記**: 現行実装では独立ダイアログ・ビューワー系（設定・エクスプローラー・バックログ・各種ビューワー等）と、カレンダー・ツールパレット系（開発者用パレット・コマンドパレット）が同一の `main` ウィンドウ（`show_modal_window`）を共用しているため、実装時は表示種別に応じて `set_skip_taskbar` を切り替える（カレンダーは専用ウィンドウ化、パレット系は別枠分離を検討する）。
- **KIOSK モード例外**: `/o kiosk` 指定時はトレイ・タスクバーともに非表示とします（[起動オプション仕様.md](../../ssp-spec/external-specs/startup-options/起動オプション仕様.md)）。

### カレンダーの位置づけと強化方針

> [!IMPORTANT]
> **カレンダーは単なるツールパレットやモーダルではなく、シェル（キャラクター）・バルーン・メニュー系に次ぐ独立した常駐デスクトップ表現として強化する方針です。**

- **タスクバー上の扱い**: シェル・バルーン・メニューと同様に常駐デスクトップ要素として位置づけ、OS タスクバーには表示しない（`skip_taskbar: true`）。
- **今後の拡張方針**: 現行の `main` 共用モーダルから専用ウィンドウ（または常駐ウィジェット層）へ分離し、カレンダースキン・プラグイン連携・常駐配置を含めてシェル／メニュー系に次ぐ主要機能として段階的に強化する。

---

## 2. プリロード経路とオンデマンド経路の一貫性

キャラクターウィンドウの生成は、起動時の先行プリロード経路と表示時のオンデマンド経路の 2 通りがあります。両経路で `skip_taskbar` とタイトルの不整合が起きないよう、以下を不変条件とします。

1. `scope_id == 0` の場合のみ `skip_taskbar(false)` とし、`scope_id != 0` はすべて `skip_taskbar(true)` とする。
2. 既存ウィンドウを再利用して再表示する際も `set_skip_taskbar(scope_id != 0)` を適用し、生成経路による差異を排除する。
3. `scope_id == 0` のタイトルは両経路とも `Nanai Android Mascot - Main Character` に統一する。

---

## 3. タスクバープレビュー・ピン留め・最小化連携

1. **SSP の連結プレビュー挙動に関する整理（事実と推測）**:
   - **確認されている事実**:
     - [disp.md](../../../ukadoc-ssp/config/disp.md) に「タスクバーにキャラクターウインドウを表示」設定が存在する。
     - 実例として `emily4` では、[ghost/master/descript.txt](../../../../assets/ghost/emily4/ghost/master/descript.txt) に `sakura.name`・`kero.name`・`char2.name`（および `char2.seriko.defaultsurface,200`）の 3 キャラクター分が定義されている一方、[shell/master/descript.txt](../../../../assets/ghost/emily4/shell/master/descript.txt) には `char3.seriko.alignmenttodesktop`・`char4.seriko.alignmenttodesktop` まで記述がある。
     - 実機観測上、タスクバーホバー時の連結プレビューでは 3 キャラクター目（`scope 2`）がまだ一度も表示されたことがない（未出現・未表示）状態でもその分のスペースが確保される一方、4 キャラクター目（`scope 3`）以降は表示されない（詳細な内部仕様は公式ドキュメントに未記載）。
   - **推測される内部メカニズム（`descript.txt` と DWM ライブサムネイル）**:
     - **キャラクター枠数の決定元**: `shell/master/descript.txt` 側の `char3.*` / `char4.*` はシェル配置属性として扱われ、ゴーストのキャラクター定義数としては `ghost/master/descript.txt` 側の `sakura` / `kero` / `char<N>.name`（`emily4` では `scope 0..2` の 3 枠）やセッション中の出現履歴が参照されていると推測される。そのため、`ghost/master/descript.txt` に `char4.name` 等まで定義されているゴーストであれば 5 キャラクター目もプレビュー対象になり得る。
     - **未表示キャラクター分のスペース確保理由**: タスクバーのライブサムネイルを OS 標準のウィンドウキャプチャに任せる場合、まだ表示されたことがない（ウィンドウ未生成または未表示の）領域や別々のトップレベルウィンドウが 1 枚に連結されることはない。したがって SSP は、DWM カスタムサムネイル API（`DWMWA_FORCE_ICONIC_REPRESENTATION` / `DwmSetIconicThumbnail` / `DwmSetIconicLivePreviewBitmap`）等で、認識している全キャラクター枠（`0..N`）の配置矩形から全体のバウンディングボックスを算出し、表示中のキャラクターのみをそこへ合成描画していると推測される。結果として、まだ表示されたことがない `scope 2` 枠もバウンディングボックスに含まれるため「ただ未表示なだけで 3 キャラクター目分のスペースが空いた連結プレビュー」になると説明できる。
2. **Nanai における連結プレビュー設計方針（`#270`）**:
   - **対象スコープ範囲**: `descript.txt` 解析値である `GhostManifest::num_characters()`（`AppState.num_characters`）と、実行中に `\p[N]` で動的に出現した最大スコープ `max_seen_scope + 1` のうち大きい方をプレビュー対象範囲（`0..preview_scope_count`）とする。
   - **未表示（未出現）キャラクターの扱い**: `0..preview_scope_count` 内のキャラクターがまだ一度も表示されたことがない（ウィンドウ未生成・未表示）状態であっても、連結プレビュー上の配置領域（バウンディングボックス）は定義済みスコープ分として確保する。
   - **DWM カスタムサムネイル合成**: タスクバー上の代表ウィンドウ `subchar_window_0` に対し、Windows DWM カスタムサムネイル（`DWMWA_FORCE_ICONIC_REPRESENTATION` / `DwmSetIconicThumbnail` / `DwmSetIconicLivePreviewBitmap`）を用いて対象スコープ群を相対座標で 1 枚に合成したプレビューを提供する（[taskbar_preview.rs](../../../../src-tauri/src/commands/window/taskbar_preview.rs) に実装済み）。
3. **タスクバーピン留め / AppUserModelID**:
   - `SetCurrentProcessExplicitAppUserModelID("com.nanai-android-mascot.mascot")` によりプロセスとタスクバーアイコンを紐付ける。
   - ピン留めや「Save Taskbar App」相当のタスクバー常駐操作は、単一代表ウィンドウ（`subchar_window_0`）およびインストーラー登録ショートカットを基準に機能する。
4. **最小化・復元連携**:
   - `subchar_window_0` が最小化された際、`events.rs` のウィンドウイベントハンドラが連動して他の `subchar_window_*` および `balloon_window_*` を非表示（`hide`）にする。
   - トレイアイコンクリックまたはアプリ最小化コマンド（`minimize_app`）による最小化／復元時は `AppState.is_minimized` で状態を一元管理する。
5. **終了イベント連携（タスクバー `×` / `Alt+F4` / ネイティブ終了）**:
   - タスクバープレビューの `×` ボタン・タスクバー右クリックの「ウィンドウを閉じる」・`Alt+F4` 等で `subchar_window_*` または `balloon_window_*` に `CloseRequested` が届いた場合、即座にウィンドウを破棄せず `prevent_close()` で抑止し、オーケストレーター (`main`) へ終了要求（`reason: "user"`）を転送して SHIORI `OnClose` シーケンスを実行する。
   - `main` ウィンドウが独立ダイアログ・ビューワー（設定・エクスプローラー等）として表示中に `CloseRequested` を受けた場合は、アプリ全体を終了せず `prevent_close()` の上でモーダルを非表示化（`skip_taskbar(true)` 復帰）する。非表示待機中の `main` へ `CloseRequested` が届いた場合や OS 由来の `ExitRequested`（終了コードなし）では `OnClose`（`reason: "system"`）経路へ委譲する。
   - 終了処理待機中に再度終了要求を受けた場合は、フロントエンドの強制終了フォールバックへ再送すると同時に、応答不能時でも安全終了できるガードを発動する。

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
  - タスクバー連結プレビュー: [taskbar_preview.rs](../../../../src-tauri/src/commands/window/taskbar_preview.rs)
  - AppUserModelID 設定: [jumplist.rs](../../../../src-tauri/src/jumplist.rs)
