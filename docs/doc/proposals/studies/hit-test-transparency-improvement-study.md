# 判定透過（クリックスルー / Alpha ヒットテスト）改善案検討書

> ステータス: Step 1〜4 実装済み・Step 5 基盤実装済み（Windows WebView2 / Android 実機検証待ち）

## 1. 背景と目的

デスクトップマスコットおよび Android オーバーレイにおいて、キャラクターやバルーンの**透明領域へのポインタ操作を背後のウィンドウ・デスクトップへ確実に透過させること（判定透過 / クリックスルー）**は、常駐利用の快適さを左右する中核要件です。

[キャラクター操作領域・ジェスチャー統合仕様書](../../developer/window-and-shell/character-interaction-area-coupling-spec.md) では「Alpha = 0 の透明領域への操作はすべて裏のウィンドウやデスクトップへ透過する」と定義されていますが、現行実装には **OS ウィンドウ層への透過未接続・パフォーマンス負荷・二重実装による座標ズレ・バルーン未対応・Android 制約** といった構造的な課題が残っています。

本検討書では、現行コードベースの実態および先行ベースウェア（特に [areka の謎技術](https://claude.ai/artifact/YYcF5gz8877H8GfT1UUP3L) で公開された実機検証済みの Windows クリックスルー設計）の知見を踏まえ、段階的かつ実装可能な改善案を整理します。

---

## 2. 現状実装と課題一覧

### 2.1 現状の実装マッピング

| 対象 | 現行の仕組み | 実装箇所 | 現状の限界 |
| :--- | :--- | :--- | :--- |
| キャラウィンドウ（デスクトップ） | Tauri `.transparent(true)` + DOM イベント内 `isTransparentPixel()` で `return` | [character.ts](../../../../ui/ts/surface/character.ts) / [handlers.rs](../../../../src-tauri/src/commands/window/character_window/visibility/handlers.rs) | OS 側クリックスルー未実装のため、透明領域のクリック・ホイールが WebView2 に吸われて背後ウィンドウへ届かない |
| ドラッグ・汎用透過判定 | `isPixelTransparent()` による 1x1 Canvas `getImageData` | [transparency.ts](../../../../ui/ts/surface/interaction/transparency.ts) / [drag-handler.ts](../../../../ui/ts/surface/interaction/drag-handler.ts) | `character.ts` と二重実装で `alignY` 既定値が異なる（`"bottom"` vs `"center"`） |
| バルーンウィンドウ（デスクトップ） | `.transparent(true)` + `dataset.useInputAlpha` に属性設定のみ | [theme.ts](../../../../ui/ts/ghost/balloon-window/theme.ts) / [show.rs](../../../../src-tauri/src/commands/window/balloon_window/show/handlers/show.rs) | ピクセル単位の判定透過自体が未実装で、`use_input_alpha` が入力判定へ接続されていない |
| Android オーバーレイ | `FLAG_NOT_TOUCHABLE` のウィンドウ全体 ON/OFF 切替 | [NanaiForegroundService.kt](../../../../src-tauri/gen/android/app/src/main/java/com/nanai_android_mascot/mascot/NanaiForegroundService.kt) | ウィンドウ全体の一括切替のみで、透明余白や統合表示モードのキャラ間余白がタッチを吸う |

### 2.2 具体的な課題の詳細

1. **OS レベルのクリックスルー未実装（「透明な壁」問題）**
   - 現行のデスクトップ版は、透明ピクセル上でマウスイベントを受け取ったあとに JS 側で早期 `return` しているだけです。
   - Tauri の `set_ignore_cursor_events` や Win32 拡張スタイル（`WS_EX_TRANSPARENT` + `WS_EX_LAYERED`）制御を行っていないため、透明部分をクリックしても背後のアプリ・ブラウザ・デスクトップアイコンを操作できません。
2. **毎回の 1x1 Canvas 生成と GPU リードバックによる高負荷**
   - `isTransparentPixel`（[character.ts](../../../../ui/ts/surface/character.ts)）および `isPixelTransparent`（[transparency.ts](../../../../ui/ts/surface/interaction/transparency.ts)）の双方で、判定ごとに `document.createElement("canvas")` と `ctx.getImageData(0, 0, 1, 1)` を実行しています。
   - `character.ts` では `mousemove` イベントごとにこの処理が走るため、カーソル移動中の CPU 負荷・GC 圧迫・フレームドロップの原因になります。
3. **二重実装と縦揃え（`alignY`）の食い違い**
   - `character.ts` の `isTransparentPixel` は `resolveContainedImageRect(..., "bottom")` を指定していますが、`transparency.ts` の `isPixelTransparent` および `drag-handler.ts` は `alignY` 未指定（既定 `"center"`）です。
   - ウィンドウ矩形と画像アスペクト比が一致しない場合、参照する関数によって透過判定座標が縦方向にズレます。
4. **判定閾値と半透明ピクセル・`use_input_alpha` の未整備**
   - 現行は `alpha === 0` 固定のため、アンチエイリアス縁・薄い影・半透明エフェクト（alpha = 1〜127 程度）でも不透明扱いになり、見た目上ほぼ透明な領域が入力を吸います。
   - バルーンの `descript.txt` プロパティ `use_input_alpha` は CSS カスタムプロパティ・`dataset` まで展開済みですが、実際のヒットテスト制御に接続されていません。
5. **カーソル静止中の絵の変化（アニメーション）への追従不足**
   - マウスイベント駆動のみの設計では、カーソルを動かさずに静止した状態でキャラが手を振る・着替える・サーフェスを切り替えるなどして当たり形状が変わったとき、透過/不透過状態が更新されません。
6. **Android オーバーレイの余白タッチ吸収と Android 12+ 制約**
   - Android OS では任意ピクセル形状のネイティブクリックスルー API が存在しないため、透明余白が大きいウィンドウや [Android 全キャラ単一ウインドウ統合表示](../../nam-spec/android-unified-overlay.md) のキャラ間余白が背後アプリの操作を阻害します。
   - また、Android 12（API 31）以降の Untrusted Touch 対策により、`FLAG_NOT_TOUCHABLE` 有効時はウィンドウ透明度 `params.alpha <= 0.8f` の制約を受けます。

---

## 3. 先行事例（areka 方式）から得られた重要な技術知見

[areka の謎技術](https://claude.ai/artifact/YYcF5gz8877H8GfT1UUP3L)（`ekicyou/areka` コミット `d16eee65` の実装・試作レポート）では、Windows の GPU 合成（Composition）系透過ウィンドウで `SetWindowRgn` も `UpdateLayeredWindow` も使わずに完全な別プロセス素通しを実現するための要点が実証されています。本プロジェクト（Tauri v2 / WebView2）でも極めて示唆が大きいため、中核知見を以下に整理します。

1. **「見た目の層」と「当たりの層」の完全分離**
   - 見た目は GPU 合成（areka は DirectComposition + Direct2D、本プロジェクトは WebView2 透過合成）に任せ、当たり判定は HWND の拡張スタイル `WS_EX_TRANSPARENT` の **1 ビットを付け外しするだけ**で制御する。
   - 従来の `SetWindowRgn` はアニメーション（瞬き・手振り）のたびにリージョンを切り抜き直すコストが大きく、`UpdateLayeredWindow` は描画更新のたびにフレーム全体（数百 KB〜MB）を GPU から CPU へ転送する負担が大きい。1 ビット切替方式はこれらを回避できる。
2. **隠し味: `WS_EX_LAYERED` を「旗としてだけ立てる」必須要件**
   - Composition 描画を行う透過ウィンドウでは、`WS_EX_TRANSPARENT` を付け外しするだけでは別プロセスへの素通しが効かずクリックを吸ってしまう現象が実機で確認されている。
   - `UpdateLayeredWindow` も `SetLayeredWindowAttributes` も呼ばず、**`WS_EX_LAYERED` を拡張スタイルフラグとして立てておくだけ**で、GPU 合成の描画を消さずに `WS_EX_TRANSPARENT` による別プロセスへの素通しが機能する。
   - また、枠なしウィンドウ（`WS_POPUP`、Tauri の `decorations(false)`）にすることで描画原点と当たり座標のズレを防ぐ。
3. **なぜ `WM_NCHITTEST`（`HTTRANSPARENT`）だけでは不十分か**
   - Win32 の仕様上、`WM_NCHITTEST` に `HTTRANSPARENT` を返してもクリックが譲られるのは **同一スレッドの別ウィンドウ（自アプリ内の他キャラやバルーン）まで**であり、背後の別プロセス（エクスプローラー、ブラウザ等）へは届かない。
   - したがって、**別プロセスへの貫通は `WS_EX_TRANSPARENT` + `WS_EX_LAYERED` の動的切替が担い**、`WM_NCHITTEST` は（必要に応じ）同一スレッド内のウィンドウ間譲り渡しの補助として位置づける必要がある。
4. **「見張り役（カーソル監視）」と「画面更新（VSync / 世代更新）」の二重起床（Dual Wakeup）**
   - カーソル監視（areka は約 12ms 間隔で動いたときだけ起床）だけでなく、**絵が更新されたタイミング（サーフェス切替 / アニメーションフレーム更新 / 世代番号インクリメント）でも再判定する**ことで、カーソル静止中に手やパーツが動いて来た／去った場合にも即座に透過状態が切り替わる。
   - 同じ座標・同じ世代ならキャッシュを返し、**望む状態が変化したときだけ**スタイル切替（`SetWindowLongPtrW`）を実行する。
   - ドラッグ中はいかなる瞬間も透過へ切り替えず（ロック）、カーソルが一瞬絵から外れてもキャラを落とさない。
5. **半透明ピクセルの閾値設計**
   - areka では `alpha >= 128`（50% 以上）を当たりとし、薄い扇子や半透明エフェクトを素通しさせている。

### 本プロジェクト（Tauri v2 / WebView2）への適用上の差異

- areka は自前 Direct2D 描画面からカーソル直下の 1 画素（4 バイト）を GPU リードバックするパスを持つが、本プロジェクトは WebView2 を描画に用いるため、WebView2 内部テクスチャを直接 1 画素リードバックするより、**サーフェス／バルーン更新時に構築した 1-bit Alpha マスク（＋世代番号）を Rust 側 `HitTestState` で O(1) 参照する方式**が GPU 転送 0 バイト・最小レイテンシで適合する。
- Tauri v2 の `window.set_ignore_cursor_events(bool)` が内部（`tao`）で `WS_EX_LAYERED` と `WS_EX_TRANSPARENT` を両方正しく操作しているか、あるいは `WS_EX_LAYERED` が落ちないかを実装前にソース／実機で確認し、不足があれば `windows-sys` で `WS_EX_LAYERED` のコンパニオン付与を明示的に行う。

---

## 4. 改善案の全体アーキテクチャ

リスクと効果のバランスを取り、以下の 4 フェーズで段階的に改善する構成を提案します。

```mermaid
flowchart LR
    P1["Phase 1: JS判定統一とAlphaマスクキャッシュ"] --> P2["Phase 2: デスクトップWS_EX_TRANSPARENT+LAYERED二重起床制御"]
    P2 --> P3["Phase 3: バルーン・合成レイヤー・クロップ連携"]
    P3 --> P4["Phase 4: Android余白最適化とタッチ透過UX改善"]
```

---

## 5. Phase 1: フロントエンド判定の一元化と 1-bit Alpha マスクキャッシュ

OS 側の改修に先立ち、既存の JS/TS 判定のバグ・負荷・二重実装を解消します。

### 5.1 共通モジュールへの統合と `alignY` ズレの解消

- `character.ts` の `isTransparentPixel` と `transparency.ts` の `isPixelTransparent` を単一の共通モジュール（例: `ui/ts/surface/interaction/alpha-hit-mask.ts`）へ統合します。
- `resolveContainedImageRect` に渡す `alignY` を呼び出し元のハードコードに委ねず、`getComputedStyle(img).objectPosition`（未取得時は明示オプション、既定 `"bottom"`）から一貫して解決することで、座標ズレを構造的に防ぎます。

### 5.2 1-bit ビットパック Alpha マスクの事前生成とキャッシュ

- サーフェス画像・バルーン背景画像のロード完了または合成完了時に **1 回だけ** オフスクリーン Canvas で `ImageData` を読み取り、各ピクセルが不透明か否かを 1 bit に圧縮した `Uint8Array`（サイズ: `Math.ceil(width * height / 8)` バイト）と単調増加の **世代番号（`generation`）** を構築します。
  - 例: `500 x 800` ピクセルのサーフェスでも、1-bit マスクなら約 **50 KB** に収まります。
- キャッシュは `src`（または合成キャッシュキー）と閾値をキーとする小規模 LRU（例: 上限 32〜64 エントリ）で管理し、サーフェス切替やアニメーションループ時の再生成を防ぎます。
- ポインタ判定時は `mask[idx >> 3] & (1 << (idx & 7))` の O(1) ビット参照のみとし、`mousemove` 中の Canvas 生成と GPU リードバックを完全に排除します。
- 併せて `character.ts` 内の `computeCharacterBounds()`（デバッグ用当たり判定オーバーレイ表示時のバウンディングボックス算出）も同じマスク（または事前計算済みの `opaqueBounds`）を再利用し、フルサイズ `getImageData` の重複走査を廃止します。

### 5.3 透過判定閾値（Alpha Threshold）の設計

- 既定値と設定オプションを整理します。
  - **SSP 互換モード**: `alpha > 0`（完全透明のみ透過）
  - **半透明素通しモード（areka 準拠）**: `alpha >= 128`（アンチエイリアス縁や薄い影・オーラを透過）
  - **カスタム閾値**: `1〜255` の任意閾値（例: アンチエイリアスのみ除外する `alpha >= 16` 等）
- ウィンドウ全体の半透明表示設定（全体 opacity）と、サーフェス画像本来のアルファ透過判定は分離して扱います（全体半透明にしてもキャラ本体は掴めるようにする）。

---

## 6. Phase 2: デスクトップ版 OS レベルの真のクリックスルー実装（areka 方式の Tauri/WebView2 適応）

デスクトップ版（主対象 Windows、将来的に macOS / Linux も考慮）で「透明領域の操作が別プロセスの背後ウィンドウへ確実に貫通する」状態を実現するため、実装方式を比較し推奨アーキテクチャを定めます。

### 6.1 実装方式の比較

| 方式 | 概要 | 長所 | 短所 / 制約 | 判定 |
| :--- | :--- | :--- | :--- | :--- |
| **案 A（本命・areka 方式適応）: `WS_EX_LAYERED` 併用 + `WS_EX_TRANSPARENT` 1-bit 動的切替（二重起床）** | 見た目は WebView2 透過合成に任せ、Rust 側で「カーソル移動（約 12ms 監視）」と「サーフェス/フレーム世代更新」の二重起床によりキャッシュ済み Alpha マスクを判定し、差分時のみ `WS_EX_TRANSPARENT`（+ `WS_EX_LAYERED` 旗）を切り替える | 別プロセスへ確実に素通し / アニメーション高頻度でもリージョン再構築や全画面転送不要 / ドラッグ中ロックや UI 矩形合成が容易 / macOS・Linux でも `set_ignore_cursor_events` へ共通化可能 | カーソル監視周期（約 12〜16ms）による極小遅延（ただし座標変化・世代変化時のみ処理し実用上ほぼ不可視） | **第 1 推奨（本命）** |
| **案 B: Win32 `ExtCreateRegion` + `SetWindowRgn`** | 不透明ピクセルからスキャンライン RLE で水平矩形列を生成し OS ウィンドウリージョンとして適用 | 静止画状態では遅延 0・アイドル CPU 0% | 瞬き・手振り等の SERIKO アニメーションのたびにリージョン切り抜き直しが発生 / WebView2 + DWM 透過環境での描画崩れ・子 HWND 制約の検証リスクが高い | 予備（高頻度アニメ不向き） |
| **案 C: `UpdateLayeredWindow`** | α 付きフレームを毎回 CPU 側バッファ経由で OS へ渡す | OS がネイティブに α 透過判定を実施 | 描画更新のたびにフレーム全体（数百 KB〜MB）を GPU→CPU 転送する必要があり、WebView2 構成とも相性が悪い | 不採用 |
| **案 D: `WM_NCHITTEST` (`HTTRANSPARENT`) 単独** | サブクラス化して `WM_NCHITTEST` に `HTTRANSPARENT` を返す | リージョン再構築が不要 | **Win32 仕様上、同一スレッド内のウィンドウにしか譲られず別プロセスへ届かない** / WebView2 子 HWND が入力を直接受ける制約もある | 単独不採用（同一スレッド補助用途のみ） |

### 6.2 本命方式（案 A: areka 方式適応）の具体的な設計

```mermaid
flowchart TD
    S["サーフェス/バルーン更新・スケール変更"] --> M["Alpha 1-bit マスク + generation + opaqueBounds 生成"]
    M --> SYNC["Rust HitTestState へ同期（IPC）"]
    SYNC --> W2["起床トリガ 2: 世代更新 (generation 変化)"]
    CUR["見張り役スレッド/タイマー (約12ms・移動時のみ通知)"] --> W1["起床トリガ 1: カーソル座標変化 (GetCursorPos)"]
    W1 --> EVAL{"同一座標 かつ 同一世代?"}
    W2 --> EVAL
    EVAL -- "Yes" --> SKIP["キャッシュ維持・何もしない"]
    EVAL -- "No" --> LOCK{"ドラッグ中 / メニュー表示中 / 長押し中?"}
    LOCK -- "Yes" --> SOLID["want_click_through = false に固定"]
    LOCK -- "No" --> HIT["物理->論理変換後、Alphaマスク U UI保護矩形をO(1)判定"]
    HIT --> DIFF{"前回状態と変化あり?"}
    SOLID --> DIFF
    DIFF -- "No" --> SKIP
    DIFF -- "Yes" --> APPLY["WS_EX_LAYERED 維持の上で WS_EX_TRANSPARENT 1-bit を切替"]
```

#### コア設計ポイント

1. **Rust 側 `HitTestState` のデータ構造**
   - ウィンドウラベルごとに以下を保持します。
     - `generation: u64`: サーフェス／アニメーション／UI 矩形の更新ごとにインクリメント。
     - `mask: Vec<u8>` + `mask_width: u32`, `mask_height: u32`: 1-bit ビットパック Alpha マスク。
     - `contained_rect`: ウィンドウ論理座標系における画像描画矩形（`alignY` 解決済み）。
     - `protected_rects: Vec<LogicalRect>`: 常に不透明扱いとする UI 保護矩形（ドラッグ中の `#coord-popup`、バルーンのテキスト・選択肢・スクロール矢印など）。
     - `lock_opaque: bool`: ドラッグ中・長押し中・テキスト選択中・メニュー展開中は `true` とし、強制的に不透明（クリックスルー無効）へロック。
     - `last_cursor: Option<(i32, i32)>`, `last_generation: u64`, `current_click_through: bool`: 差分検出と無駄な Win32 API 呼び出し抑止用。
   - 可能であれば、Rust 側で PNA/PNG を処理する経路（[image.rs](../../../../src-tauri/src/commands/shell/balloon/image.rs) 等）から直接 1-bit マスクを生成し、IPC 転送自体をさらに削減します。
2. **Windows 拡張スタイルの確実な適用（`WS_EX_LAYERED` コンパニオン）**
   - ウィンドウ生成時または初回透過適用時に、`WS_EX_LAYERED` をフラグとして確実に立てます（`UpdateLayeredWindow` / `SetLayeredWindowAttributes` は呼ばない）。
   - Tauri v2 の `set_ignore_cursor_events` が `WS_EX_LAYERED` を外してしまう・あるいは立てない挙動がある場合は、Windows 向けヘルパー（例: `src-tauri/src/commands/window/click_through.rs`）で `windows-sys` の `GetWindowLongPtrW` / `SetWindowLongPtrW(GWL_EXSTYLE)` を直接扱い、`WS_EX_LAYERED` を保持したまま `WS_EX_TRANSPARENT` ビットのみをトグルします。
   - **重要確認事項**: WebView2（`transparent(true)` + `decorations(false)`）に `WS_EX_LAYERED` フラグのみを立てた状態で描画・半透明合成・タスクバーサムネイル（[taskbar_preview.rs](../../../../src-tauri/src/commands/window/taskbar_preview.rs)）が崩れないことを最初に最小 PoC で実機確認します。
3. **二重起床（見張り役 + 世代更新）と低負荷化**
   - **見張り役（カーソル監視）**: 12〜16ms 間隔で `GetCursorPos` を読み取り、前回物理座標と同一なら即スキップ。さらに全対象ウィンドウの拡張バウンディングボックスから大きく離れている間はポーリング間隔を自動減速（例: 60〜100ms）し、アイドル時 CPU 負荷をほぼ 0 に保ちます。
   - **世代更新起床**: サーフェス切替・SERIKO フレーム変化・スケール変更・UI 矩形変更が通知されたタイミングで、カーソルが静止していても直ちに再評価を 1 回走らせます。
4. **HiDPI（`scale_factor`）整合**
   - [AGENTS.md](../../../../AGENTS.md) の原則に従い、`GetCursorPos` の物理座標とウィンドウの `outer_position` 物理座標の差分を `scale_factor()` で論理座標へ換算したうえで、`contained_rect` および `mask_width / mask_height` へ写像します。
   - マルチモニター間移動（`WM_DPICHANGED`）時は最新の `scale_factor()` とウィンドウ矩形を即時参照します。
5. **同一スレッド複数ウィンドウの重なり制御**
   - キャラ 0 とキャラ 1、あるいはキャラとバルーンが重なっている場合、手前ウィンドウの透明部分では `WS_EX_TRANSPARENT` により背面ウィンドウ（同一プロセス・別プロセス問わず）へ貫通します。
   - 複数ウィンドウを同一ループで一括評価する際、Z オーダー（前面優先）と各ウィンドウの `lock_opaque` 状態を独立管理することで、手前キャラの余白越しの背面キャラ／バルーン操作も自然に行えます。

---

## 7. Phase 3: バルーン・合成レイヤー・ウィンドウクロップとの連携

### 7.1 バルーンウィンドウの判定透過と `use_input_alpha` 接続

- [theme.ts](../../../../ui/ts/ghost/balloon-window/theme.ts) で設定済みの `balloonBox.dataset.useInputAlpha` を実際のヒットテストへ接続します。
- 判定ルール:
  - `use_input_alpha = 0`（既定）: バルーン背景画像ベースの不透明領域、または従来の矩形全体を受付対象とする（SSP 互換挙動に合わせて確認）。
  - `use_input_alpha = 1`: バルーン背景画像（PNA アルファ合成後）の Alpha マスクを参照し、透明領域は背後ウィンドウへ透過させる。
  - **UI 保護領域（Union）**: `use_input_alpha = 1` 時であっても、テキスト領域・選択肢リンク（`\q`）・インライン画像・スクロール矢印・ドラッグ中の `#coord-popup` の DOM バウンディング矩形を `protected_rects` として和集合合成し、常にクリック可能に保つ。

### 7.2 SERIKO アニメーション・着せ替え（Dressup）の合成マスク対応

- 単一 `<img>` ではなく、合成後の最終表示バッファ（コンポジタ出力）またはアクティブな合成レイヤー群から Alpha マスクを生成します。
- 目パチ・口パクのようにシルエット（不透明ビットパターン）が変わらないアニメーションでは、マスクのハッシュ（例: FNV-1a / xxHash 等）を比較し、同一であれば `generation` 更新と Rust 側への再同期をスキップします。

### 7.3 `surfaces.txt` の `collision` と透過判定の優先ルール明文化

- 基本ルール（SSP 準拠）: OS 側で透過（クリックスルー）されるピクセルにはイベント自体が届かないため、**「不透明ピクセル（または保護領域）内であること」を前提に `surfaces.txt` の `collision` 判定を行う**。
- 例外として、透明ピクセル上に意図的に定義された `collision` を有効化したい特殊ゴースト向けの互換オプションが必要になった場合は、`collision` 矩形を `protected_rects` へ和集合合成するモードで拡張できる構造にします。

### 7.4 透明余白のウィンドウクロップ最適化との連動

- [ウインドウ表示・インタラクション改善進捗まとめ](../../developer/window-and-shell/window-display-and-interaction-status-summary.md) の残課題「透明余白枠のサイジング調整」と連動し、サーフェス切替時に極端な透明余白をトリミングした表示領域・オフセットを管理できれば、OS ウィンドウ外接矩形自体が小さくなり、カーソル監視範囲・マスクメモリ消費量ともに削減できます（ただし基準座標・足元アンカー位置がズレないようオフセット補正が必須）。

---

## 8. Phase 4: Android オーバーレイにおける判定透過の改善

Android の `WindowManager` オーバーレイには Windows のような `WS_EX_TRANSPARENT` + グローバルカーソル監視や任意ビットマップ単位のクリックスルー API が存在しないため、プラットフォームの制約に即した現実的な改善を行います。

1. **不透明バウンディングボックスへのタイトフィット**
   - Phase 1 で算出する `opaqueBounds`（サーフェスの不透明領域の外接矩形）を利用し、`resize_overlay_window` で確保するオーバーレイウィンドウ幅・高さを透明余白込みのキャンバスサイズではなく、実際のキャラ表示領域に近づけることで、透明余白が背後アプリのタッチを奪う面積を最小化します。
2. **個別モードと統合表示モードの使い分け明確化**
   - 複数キャラ表示時、[Android 全キャラ単一ウインドウ統合表示](../../nam-spec/android-unified-overlay.md) は 1 枚の大きな矩形ウィンドウになるためキャラ間の隙間がタッチを吸収します。
   - タッチ透過性を重視する場合は「個別ウィンドウモード」を推奨とし、統合モードではキャラ間隔（現行 8px）と上下余白を最小化するオプションを検討します。
3. **タッチ透過モードの復帰 UX 改善**
   - 現行の通知シェード内「タッチ透過 / 操作を有効化」トグルに加え、以下を検討します。
     - 一定時間だけ背後アプリを操作できる「一時透過モード（例: 10 秒後に自動復帰）」。
     - タッチ透過 ON 時のみ画面端に小さく表示する復帰用ミニハンドル（任意設定）。
   - なお、Android 実機での `NanaiForegroundService.kt` 動作および Android 12+ の `alpha <= 0.8f` 挙動は実機検証を必須とします。

---

## 9. 優先度と実装ロードマップ案

| 段階 | 主な作業内容 | 期待効果 | 難易度 / リスク |
| :--- | :--- | :--- | :--- |
| **Step 1** | `isTransparentPixel` / `isPixelTransparent` 統合、`alignY` 統一、1-bit Alpha マスクキャッシュ + `generation` 導入 | `mousemove` 時の GPU リードバック撤廃、座標ズレ解消、CPU 負荷大幅低減 | 低（フロントエンド完結・単体テスト容易） |
| **Step 2** | Windows 最小 PoC: WebView2 透過ウィンドウで `WS_EX_LAYERED` 旗 + `WS_EX_TRANSPARENT` 1-bit 切替の描画・別プロセス貫通・タスクバーサムネイル影響を実機確認 | 本命方式の前提リスクを早期検証 | 低〜中（実機確認が鍵） |
| **Step 3** | Rust `HitTestState` + 二重起床（見張り役 12ms + 世代更新）+ ドラッグ中ロック + 状態差分時のみ切替をキャラウィンドウへ本実装 | Windows 等デスクトップ環境で透明領域のクリック・ホイールが背後別プロセスへ完全貫通、アニメ中も静止カーソルへ追従 | 中（HiDPI 座標換算とドラッグ境界の丁寧な検証が必要） |
| **Step 4** | バルーンの `use_input_alpha` 接続、SERIKO 合成マスクハッシュ省略、UI 保護矩形（選択肢・矢印・`#coord-popup`）の和集合合成 | 変則形状バルーンやアニメーション付きシェルでも誤吸収・誤透過なし | 中（DOM 矩形と画像座標の同期） |
| **Step 5** | Android オーバーレイの不透明領域タイトフィットと一時透過 UX 改善 | Android での誤タッチ面積削減・操作復帰の利便性向上 | 中（実機検証必須） |

---

## 10. 検証計画・受け入れ基準

### 自動テスト（フロントエンド / Rust）

- **Alpha マスク生成・参照テスト**: 透明（alpha = 0）・半透明（alpha = 1〜127 / 128〜254）・不透明（alpha = 255）の各ピクセルと閾値指定に対する判定一致、および `alignY = "bottom"` / `"center"` の座標換算テスト。
- **キャッシュ・世代動作テスト**: 同一画像への連続 `mousemove` 相当呼び出しで `getImageData` が初回 1 回しか呼ばれないこと、外形不変のアニメフレームでマスクハッシュが一致し再同期がスキップされること。
- **バルーン保護領域テスト**: `use_input_alpha = 1` で背景透明領域かつ選択肢リンク矩形内の座標が不透明扱いになること。
- **Rust ユニットテスト（`cargo check --tests`）**: 1-bit ビットマスク座標デコード、HiDPI 物理→論理変換、二重起床の同一座標・同一世代スキップ、`lock_opaque` 時の遷移抑止ロジックのテスト。

### 手動・実機検証（Windows / Android）

- **別プロセス背後貫通確認（Windows）**: キャラおよびバルーンの透明余白上で左クリック・右クリック・ダブルクリック・ホイールスクロールを行い、背後のメモ帳・ブラウザ・エクスプローラー（別プロセス）が正常に反応すること。
- **同一プロセス重なり貫通確認（Windows）**: キャラ 0 の透明余白越しに背面のキャラ 1 やバルーンをクリック・ドラッグできること。
- **カーソル静止中のアニメ追従確認**: カーソルを動かさずキャラの手振り・サーフェス変化領域に置いたまま、絵が重なった瞬間に当たり、去った瞬間に素通しへ切り替わること。
- **不透明領域・ドラッグ中の操作保証**: キャラ本体上のドラッグ移動・長押しメニュー・右クリックメニュー・撫で（`OnMouseMove`）・ホイール操作が途切れず、高速ドラッグでカーソルが一時的に外れてもキャラを落とさないこと。
- **HiDPI / マルチモニター / DWM 確認**: 100% / 125% / 150% / 200% スケーリング環境、モニター間ドラッグ直後、およびタスクバープレビュー（[taskbar_preview.rs](../../../../src-tauri/src/commands/window/taskbar_preview.rs)）に描画崩れや境界ズレがないこと。
- **負荷確認**: キャラ上でカーソルを連続移動した際のフレーム落ち解消、およびアイドル時の CPU 使用率が許容範囲（目安 0.5% 未満）であること。
- **Android 実機確認**: オーバーレイ表示中の透明余白削減効果と、Android 12+ での `FLAG_NOT_TOUCHABLE` 切替・復帰動作を確認すること。

---

## 11. 参考資料・関連仕様・実装ファイル

- 外部技術参考: [areka の謎技術（WS_EX_LAYERED + WS_EX_TRANSPARENT 二重起床解説）](https://claude.ai/artifact/YYcF5gz8877H8GfT1UUP3L)
- 外部技術参考: [最近のベースウェア事情（Tatakinov 氏）](https://gist.github.com/Tatakinov/a2017f4853d382586cec41134febcc21)
- 操作領域・優先度仕様: [character-interaction-area-coupling-spec.md](../../developer/window-and-shell/character-interaction-area-coupling-spec.md)
- ウインドウ表示課題まとめ: [window-display-and-interaction-status-summary.md](../../developer/window-and-shell/window-display-and-interaction-status-summary.md)
- シェルマウス・SHIORI 連携検討: [shell-mouse-shiori-integration-study.md](./shell-mouse-shiori-integration-study.md)
- SSP サーフェスアルファ透過規格: [サーフェスアルファ透過・描画規格 (`seriko.use_self_alpha`)](../../ssp-spec/implicit-specs/ssp-master-compatibility-spec/サーフェスアルファ透過・描画規格-`seriko.use-self-alpha`.md)
- Android 統合オーバーレイ仕様: [android-unified-overlay.md](../../nam-spec/android-unified-overlay.md)
- フロントエンド判定実装: [character.ts](../../../../ui/ts/surface/character.ts), [transparency.ts](../../../../ui/ts/surface/interaction/transparency.ts), [collision.ts](../../../../ui/ts/core/events/mouse/collision.ts), [drag-handler.ts](../../../../ui/ts/surface/interaction/drag-handler.ts), [theme.ts](../../../../ui/ts/ghost/balloon-window/theme.ts)
- ネイティブウィンドウ制御: [handlers.rs](../../../../src-tauri/src/commands/window/character_window/visibility/handlers.rs), [show.rs](../../../../src-tauri/src/commands/window/balloon_window/show/handlers/show.rs), [taskbar_preview.rs](../../../../src-tauri/src/commands/window/taskbar_preview.rs), [NanaiForegroundService.kt](../../../../src-tauri/gen/android/app/src/main/java/com/nanai_android_mascot/mascot/NanaiForegroundService.kt)
