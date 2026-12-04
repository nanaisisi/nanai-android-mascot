> **[要慎重検討・未決定の検討案]** 本ドキュメントには、一部に Android OS 制約（BAL 等）や画面遷移変更に関わる論調が含まれます。通常の段階的改善と切り分け、実装着手前に方針合意や実機検証を行う前提で参照してください（位置づけ: [deferred-implementation-plan.md](../../developer/roadmap/deferred-implementation-plan.md)）。

# Android オーバーレイからアプリ画面へ戻る導線の検討書

> **ステータス**: 検討案（現状のアプリ実装への変更なし）

## 1. 背景と課題

現在、Android のオーバーレイ表示（`NanaiForegroundService` による `TYPE_APPLICATION_OVERLAY` ウィンドウ群）へ移行した後、**オーバーレイ上の UI からアプリ本体画面（`MainActivity`）へ直接戻る手段が存在しない**。

その結果、ユーザーがアプリ画面へ戻るには以下のような **Android OS 側の UI 操作**に依存している。

- 通知シェードを引き下げて常駐通知（「Nanai Android Mascot が常駐中」）本体、または「管理画面」アクションをタップする
- OS のタスク切替（最近使ったアプリ一覧）から本アプリを選び直す
- ホーム画面からアプリアイコンを再度タップする

### 現状コードでの挙動整理

| 操作・経路                                     | 現在の実装箇所                                                                                                              | 現在の挙動                                                                                                         | 課題                                                        |
| :--------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------- |
| アプリ画面 → オーバーレイ                      | `src-tauri/gen/android/app/src/main/java/com/nanai_android_mascot/mascot/MainActivity.kt` (`setupForegroundService`, `onStop`) | オーバーレイ有効化時に `moveTaskToBack(true)` でアプリ画面を退避。ホーム移動時も `onStop()` でオーバーレイ自動表示 | 意図通りに常駐移行できる                                    |
| オーバーレイ → アプリ画面（通知）              | `src-tauri/gen/android/app/src/main/java/com/nanai_android_mascot/mascot/NanaiForegroundService.kt` (`buildNotification`)      | 通知タップ／「管理画面」アクションで `MainActivity` を `ACTION_SHOW` 起動                                          | OS の通知シェード操作が必須。通知オフや全画面アプリ中は遠い |
| コンテキストメニュー「アイコン化 (I)」         | `ui/ts/core/actions/menu-action-dispatcher.ts` → `src-tauri/src/invoke/android_overlay_ipc.rs` → `hideOverlayFromNative()`  | オーバーレイを非表示にするのみ                                                                                     | `MainActivity` は開かず、復帰は通知頼みになる               |
| コンテキストメニュー「終了」                   | `src-tauri/src/commands/window/lifecycle.rs` → `stopAndExitFromNative()`                                                    | サービス停止＋`MainActivity` 終了                                                                                  | アプリ画面へ戻る用途には使えない                            |
| 「本体設定」「開発パレット」等のモーダル系項目 | `src-tauri/src/commands/window/lifecycle.rs` (`show_modal_window`)                                                          | `#[cfg(desktop)]` のみ実装されており Android では no-op                                                            | オーバーレイ上から設定・開発機能へ遷移できない              |
| コンテキストメニュー構成                       | `ui/menu-iframe.html`                                                                                                       | SSP 標準メニュー準拠（アプリ画面復帰項目なし）                                                                     | オーバーレイ内から復帰を明示できない                        |

---

## 2. Android プラットフォーム上の制約・前提条件

設計にあたって考慮すべき Android 特有の制約は以下の通り。

1. **バックグラウンドからの Activity 起動制限 (BAL: Background Activity Launch)**
   - Android 10 (API 29) 以降、通常は `Service` から直接 `startActivity()` を呼ぶと OS によりブロックされる。
   - ただし本アプリは `SYSTEM_ALERT_WINDOW`（`Settings.canDrawOverlays(this) == true`）権限を持ち、かつフォアグラウンドでオーバーレイを描画しているため、Android の公式例外により `NanaiForegroundService` から `MainActivity` を前面起動できる。
   - 一方で **Android 14+ や一部 OEM ROM（HyperOS / MIUI / ColorOS 等）** では追加のポップアップ起動権限や制限がかかる場合があるため、`startActivity()` 失敗時でもクラッシュさせず、既存の常駐通知（「管理画面」アクション）を非常口として維持する必要がある。
2. **タッチ透過モード（`isClickThrough == true`）中はオーバーレイを触れない**
   - タッチ透過中はキャラクターもメニューもタップ不能になるため、**オーバーレイ内 UI だけに復帰手段を集約することはできない**。通知アクションや Quick Settings タイル等の OS 側非常口は必須のまま残す必要がある。
3. **メニューのスクロール禁止制約（直近の設計方針）**
   - メインコンテキストメニューはスクロール禁止としているため、無闇にメインメニュー直下の項目数を増やすと小画面端末での高さ余裕が減る。追加項目は最小限（またはサブメニュー配置）に抑える必要がある。
4. **「一時的にアプリ画面を開く」と「オーバーレイを終了して戻る」の違い**
   - `MainActivity.onResume()` は現在 `setOverlayVisible(false)` でオーバーレイを隠し、`onStop()` は `isOverlayServiceEnabled == true` なら `setOverlayVisible(true)` で自動復帰する構造になっている。
   - したがって復帰アクションには次の 2 モードが考えられる。
     - **一時復帰モード（管理画面を開く）**: `isOverlayServiceEnabled` は `true` のまま `MainActivity` を前面化。設定変更後にホームへ戻ると自動でオーバーレイが再開する。
     - **完全解除モード（オーバーレイを終了して戻る）**: `setupForegroundService(false)` 相当でサービスを停止し、`MainActivity` を前面化する。

---

## 3. 復帰導線の検討案と比較

### 案 A: コンテキストメニューにオーバーレイ専用の復帰項目を追加

オーバーレイ表示中（`body.is-android-overlay` または `?overlay=1`）にのみ表示される項目を追加する。配置先は次の 2 パターン。

- **案 A-1（メインメニュー直下）**: 「アイコン化」付近に `アプリ画面を開く` を 1 行追加（オーバーレイ専用クラスでデスクトップ／アプリ画面内では非表示）。
- **案 A-2（サブメニュー内）**: 「機能(F)」または「設定(O)」サブメニューの先頭に `アプリ画面を開く` を追加。

### 案 B: モーダルが必要なメニュー項目選択時に自動でアプリ画面へ遷移

オーバーレイ上から「本体設定」「開発パレット」「スクリプトログ」「ゴーストインストール」などアプリ画面側 UI が必要な項目を選んだ際、自動的に `MainActivity` を前面化して該当パネルを開く（`show_modal_window` の Android 実装＋対象パネル指定）。

### 案 C: オーバーレイ上の常設ミニボタン／専用ジェスチャー

キャラ周辺に小さな復帰ボタンを常時表示する、あるいは 2 本指タップ・特定スワイプ等でアプリ画面を開く。

### 案 D: Android クイック設定タイル（`TileService`）＋通知導線強化

Android のクイック設定パネルに「Nanai オーバーレイ切替 / アプリ画面を開く」タイルを追加する。

### 案 E: オーバーレイ時の「アイコン化 (I)」の役割見直し

オーバーレイ表示中は「アイコン化（最小化）」してもタスクバーが存在せず、通知から戻すしかなくなる。オーバーレイ時のみ「アイコン化」を「アプリ画面へ戻る」へ差し替える、または「一時非表示（通知へ格納）」と明確に区別する。

### 比較表

| 案                               | 操作の手軽さ              | マスコット表示への影響     | SSP メニュー準拠性                | タッチ透過中の利用 | 実装コスト | 総合評価                  |
| :------------------------------- | :------------------------ | :------------------------- | :-------------------------------- | :----------------- | :--------- | :------------------------ |
| 案 A-1（メインメニュー直下）     | 高い（長押し→1タップ）    | なし                       | 1行のみ増える（オーバーレイ限定） | 不可               | 低         | **本命（最速）**          |
| 案 A-2（設定/機能サブメニュー）  | 中（長押し→サブ→1タップ） | なし                       | 高い（メイン高さ不変）            | 不可               | 低         | **本命（保守的）**        |
| 案 B（モーダル系から自動遷移）   | 非常に高い（意識不要）    | なし                       | 高い（既存項目の延長）            | 不可               | 中         | **案 A との併用推奨**     |
| 案 C（常設ボタン／ジェスチャー） | 高い                      | 見た目・他アプリ操作を阻害 | ジェスチャー競合の懸念            | 不可               | 中         | 非推奨                    |
| 案 D（Quick Settings タイル）    | 中（OSパネル操作）        | なし                       | 影響なし                          | **可能**           | 中         | 補助・非常口として有効    |
| 案 E（「アイコン化」置換・整理） | 高い                      | なし                       | オーバーレイ時の意味が自然になる  | 不可               | 低         | 案 A と併せて検討価値あり |

---

## 4. 推奨アプローチと段階的ロードマップ

**「案 A（メニューからの明示復帰）＋ 案 B（設定・開発機能からの自動復帰）を主導線とし、通知／案 D をタッチ透過時の非常口とする」**構成を推奨する。

```mermaid
flowchart LR
    Overlay["オーバーレイ表示中"] -->|"キャラ長押し → メニュー"| Menu["コンテキストメニュー"]
    Menu -->|"アプリ画面を開く (案A)"| OpenApp["openAppScreenFromNative()"]
    Menu -->|"本体設定 / 開発パレット等 (案B)"| OpenPanel["openAppScreenFromNative(panel)"]
    Overlay -->|"タッチ透過中・非常口"| OS["常駐通知 / Quick Settings (案D)"]
    OS --> OpenApp
    OpenApp --> Main["MainActivity 前面表示 (onResume でオーバーレイ一時非表示)"]
    OpenPanel --> Main
    Main -->|"ホームへ戻る (onStop)"| Overlay
    Main -->|"アプリ画面でオーバーレイ OFF"| Stop["サービス停止・アプリ画面維持"]
```

### Phase 1: 明示的な復帰導線の追加（最小実装）

1. **メニュー項目の追加（案 A-1 または A-2）**
   - オーバーレイ（`?overlay=1`）でのみ表示される `アプリ画面を開く` アクション（例: `open-app-screen`）を追加。
   - 既存の `アイコン化 (I)` の扱いも整理する（オーバーレイでは「通知へ隠す」挙動であることを維持するか、アプリ画面復帰へ統合するか決定）。
2. **Rust / Android IPC 配線**
   - `src-tauri/src/invoke/android_overlay_ipc.rs`: `open_app_screen`（または `show_modal_window` の Android 対応）コマンドを処理し、JNI で `NanaiForegroundService.openAppScreenFromNative(stopOverlay: Boolean)` を呼び出す。
   - `NanaiForegroundService.kt`:
     - `hideMenuOverlay()` でメニュー・サブメニューを閉じる。
     - `Intent(this, MainActivity::class.java)` に `ACTION_SHOW` と `FLAG_ACTIVITY_NEW_TASK or FLAG_ACTIVITY_SINGLE_TOP or FLAG_ACTIVITY_CLEAR_TOP` を付与して `startActivity()` を実行。
     - `stopOverlay == true` の場合はサービス停止も行う。`false`（推奨デフォルト）の場合は `MainActivity.onResume()` がオーバーレイを一時非表示にし、再びホームへ戻った際に自動復帰する。
     - `startActivity()` が例外（OEM BAL 制限等）で失敗した場合はログ記録のうえ通知を更新してフォールバック。

### Phase 2: モーダル系アクションの自動アプリ画面遷移（案 B）

- オーバーレイから `settings-main`、`dev-palette`、`script-log`、`install-ghost` 等のアプリ画面モーダルを必要とするアクションが選ばれた場合、`openAppScreenFromNative(stopOverlay = false, openPanel = "...")` で `MainActivity` を起動。
- `MainActivity.handleServiceIntent()` から WebView 側へイベント（例: `overlay-open-panel`）を通知し、アプリ画面復帰直後に該当モーダルを自動展開する。

### Phase 3: タッチ透過・通知オフ時の非常口強化（案 D）

- `TileService` によるクイック設定タイル（「Nanai 管理画面」または「オーバーレイ ON/OFF」）を追加し、タッチ透過中でも確実に復帰できるようにする。

---

## 5. 実装前に決めておきたいポイント（要確認）

実装へ進む場合、次の 3 点の方針を決めると迷いなく着手できる。

1. **メニューの配置場所**
   - **A-1（メインメニュー直下・オーバーレイ専用 1 行）**: 1 タップで戻れる（メインメニュー高さが 1 行分増加）
   - **A-2（「機能(F)」または「設定(O)」サブメニュー先頭）**: メインメニューの行数・高さを変えずに SSP 標準構成を維持
   - **E（「アイコン化(I)」をオーバーレイ時のみ「アプリ画面を開く」に差し替え）**: 行数を増やさず 1 タップ復帰を実現
2. **「アプリ画面を開く」実行時のオーバーレイ状態**
   - **一時退避（推奨）**: アプリ画面表示中だけオーバーレイを隠し、ホームへ戻ればそのままオーバーレイ再開
   - **オーバーレイ停止**: アプリ画面に戻った時点でオーバーレイ常駐も OFF にする（再開時はアプリ画面から再度 ON）
   - **両方用意**: 例として「アプリ画面を開く（一時）」と「オーバーレイを終了して戻る」を分ける
3. **Phase 2（設定・開発パレット選択時の自動アプリ画面遷移）の同時実装要否**
   - まず Phase 1（明示復帰）だけ先に入れるか、Phase 2 までまとめて入れるか

---

## 6. 関連仕様

- [android-window-architecture.md](./android-window-architecture.md) - Android ウインドウアーキテクチャおよびオーバーレイ提供方式の検討・計画
- [android-native-overlay-study.md](./android-native-overlay-study.md) - Android オーバーレイ ネイティブ化案 検討書
- [custom-operation-system-study.md](./custom-operation-system-study.md) - NAM 独自操作システムおよびメニュー・サブメニュー拡張 検討書
