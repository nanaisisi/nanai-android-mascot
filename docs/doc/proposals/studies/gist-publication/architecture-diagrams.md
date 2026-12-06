# Gist 記事で使用する構成図 (`architecture-diagrams`)

* **対象企画**: 伺か・伺的 [第2会場] Advent Calendar 2026（公開日まで非公開）
* **記事タイトル**: `Webview型Android向けのベースウェアをGoogle Geminiと作っている話。`

本ドキュメントは、上記記事本文へ埋め込む構成図の Mermaid ソース定義と、各図の狙い・配置先セクションをまとめたファイルです。GitHub Gist では Mermaid コードブロックが直接レンダリングされますが、他媒体転載やモバイル表示安定化のため書き出し画像を併用する場合は [04-architecture-and-diagram-exports.md](./images/04-architecture-and-diagram-exports.md) で管理します。

> 関連資料: [構成ファイル](./article-structure.md) / [管理体制](./gist-management-policy.md)

---

## DIAG-01: 全体構成図（WebView × Rust × OS 連携）

* **配置先**: `# ソフトウェアとその開発について` / `## 本ベースウェアの非SSP特徴（AIの翻案を改変）。`
* **狙い**: 通常画面（Windows / Android 前景）は Tauri 標準 IPC で直接 Rust 本体へ繋がり、Android オーバーレイ画面は常駐サービスを挟んで JNI / プラグインで本体と双方向連携する全体像を横向きでシンプルに示す。

```mermaid
flowchart LR
    subgraph WEB["画面 (HTML / TS + Rust WASM)"]
        APP_UI["通常画面 (Win / Android 前景 WebView)"]
        OV_UI["Android オーバーレイ WebView"]
    end

    SVC["Android 常駐サービス (オーバーレイ管理)"]
    HOST["本体 (Tauri 2 / Rust: コア・VFS・SHIORI)"]
    WIN["Windows 固有 (32bit DLL 隔離・シェル連携)"]

    APP_UI <-->|"Tauri IPC"| HOST
    OV_UI <--> SVC
    SVC <-->|"JNI / プラグイン"| HOST
    HOST <--> WIN
```

---

## DIAG-02: Windows 32bit SHIORI DLL の隔離実行イメージ

* **配置先**: `# ソフトウェアとその開発について`（補足・別記事枠）
* **狙い**: 64bit 本体から古い 32bit DLL を別プロセスで安全に動かしつつ、DLL が出す標準出力で通信が壊れないよう逃がす仕組みを簡潔に示す（他ベースウェアの実装を参考にしたものではなく、開発の流れで生まれた仕組み）。

```mermaid
sequenceDiagram
    participant App as "本体 (64bit Rust)"
    participant Host as "32bit ブリッジ (shiori-host32)"
    participant DLL as "SHIORI DLL (32bit)"

    App->>Host: "別プロセスとして起動"
    Note over Host: "通信用パイプを退避し、DLL の標準出力は NUL へ逃がす"
    App->>Host: "SHIORI/3.0 リクエスト送信"
    Host->>DLL: "request() 呼び出し"
    DLL-->>Host: "レスポンス返却"
    Host-->>App: "バイナリ通信で返却"
```

---

## DIAG-03: Android オーバーレイの通信ブリッジ

* **配置先**: `# ソフトウェアとその開発について`（補足・別記事枠）
* **狙い**: オーバーレイ WebView を抱える `NanaiForegroundService` が、JNI 経由で Rust 本体（コマンド実行・アセット供給）と直接通信し、本体からの制御・イベント配信がプラグイン経由で戻る双方向構造を示す。

```mermaid
sequenceDiagram
    participant Web as "オーバーレイ画面 (WebView)"
    participant Svc as "常駐サービス (NanaiForegroundService)"
    participant Rust as "本体 (Rust / Tauri 2)"
    participant Plg as "Android プラグイン"

    Web->>Svc: "アセット読込 / JSON コマンド要求"
    Svc->>Rust: "JNI 呼出 (nativeOverlayLoadAsset / Invoke)"
    Rust-->>Svc: "JNI 返却 (アセット / resolveOverlayIpc)"
    Svc-->>Web: "描画・コールバック反映"
    Rust->>Plg: "表示制御・イベント配信"
    Plg->>Svc: "OverlayHostBridge 経由で反映"
```

---

## DIAG-04: 開発の歩みと品質チェックの流れ

* **配置先**: `# ここ数年ぐらいの話`
* **狙い**: 初期の休止から 2026年10月の再開、自動チェックを挟んだリリースまでの流れをひと目で伝える。

```mermaid
flowchart LR
    P1["2025年春: 開始 (試作・休止)"] --> P2["2026年夏: 他 GUI を経験"]
    P2 --> P3["2026年10月: 再開 (ukadoc 連携・AI 開発)"]
    P3 --> G["自動チェック (Lint / テスト / 仕様監査)"]
    G --> R1["12/4-5: v0.1.0 - v0.2.2"]
    R1 --> R2["次期目標: v0.3.0"]
```

---

## DIAG-05: 月別コミット推移グラフ（`IMG-HIS-01` 対応）

* **配置先**: `# ここ数年ぐらいの話`（2.2 開発再開・AI ツール遍歴）
* **狙い**: 2025年春の初期試行・休止期と、`2026-10-24` 再開後の AI 高密度開発（10月 736 件・11月 1,639 件）の落差を一目で伝える（基準日: `2026-12-06`、`Author Date` 集計）。

```mermaid
xychart-beta
    title "Monthly Commit Count (Author Date, as of 2026-12-06)"
    x-axis ["25-04", "25-05", "25-06", "25-07", "25-11", "26-10", "26-11", "26-12*"]
    y-axis "Commits" 0 --> 1800
    bar [3, 14, 25, 17, 1, 736, 1639, 240]
```

---

## DIAG-06: `verify:spec` レイヤー到達数チャート（`IMG-HIS-02` 対応）

* **配置先**: `# ここ数年ぐらいの話`（2.2 仕様駆動化と品質ゲート）
* **狙い**: 仕様監査（全 2,515 項目、実装済み 1,116 項目 = 44.37%）の各レイヤー到達状況を定量的に示す（基準日: `2026-12-06`）。

```mermaid
xychart-beta
    title "Spec Layer Reachability (Total 2515 Items, as of 2026-12-06)"
    x-axis ["core", "backend", "ui_logic", "ui_view", "tests", "impl_total"]
    y-axis "Items" 0 --> 1300
    bar [964, 967, 1112, 557, 951, 1116]
```

---

## DIAG-07: 先達ベースウェア群からの設計発想・参照マップ（`IMG-HIS-03` 対応）

* **配置先**: `# ソフトウェアとその開発について` または `# ここ数年ぐらいの話`
* **狙い**: 実装そのものを広く参考にしたわけではない（例: `shiori-host32` は開発の流れで作成）が、「Web でできること」「モバイルでできること」の発想に加え、**非 Windows 環境での SHIORI 代替読込み**という核心アプローチを `ninixw` / `Ourin` といった先達ベースウェアから参照・着想している点を明示する。並行開発の `areka` や直接影響を受けていない周辺プロジェクトを含めた総合俯瞰は次項 `DIAG-08` に切り分ける。なお、本作は 1次開発期（2025年春〜夏）と 2次開発期（2026年10月〜）の期間差も大きく、各ベースウェアとの時期感・前後関係は概算であり実際とは異なる可能性がある。

```mermaid
flowchart LR
    SSP["仕様・挙動の基準
・SSP"]

    WEB["Web でできることの発想
・Ikagaka"]

    MOB["モバイルでできることの発想
・Androidの伺か
・Ukadroid"]

    SHIORI["非 Windows での SHIORI 代替読込み
(参照・発想)
・ninixw
・Ourin"]

    NAM["Nanai Android Mascot
(Tauri 2 / WebView / Rust)"]

    SSP -->|"基準"| NAM
    WEB -. "発想" .-> NAM
    MOB -. "発想" .-> NAM
    SHIORI -. "参照・発想" .-> NAM
```

---

## DIAG-08: 似た立ち位置の互換ベースウェア群の俯瞰図（先達込み・`IMG-HIS-04` 対応）

* **配置先**: `# ソフトウェアとその開発について` または `# ここ数年ぐらいの話`（`DIAG-07` と対比する総合俯瞰図）
* **狙い**: `DIAG-07` で挙げた先達も含め、開発当時に知らなかったベースウェアや、1次・2次開発期と割と同時期・並行して進められていたベースウェア（`areka` を含む）を「非 Windows / モバイル / Web 等へ広がる同系の互換ベースウェア群」として総合的に並列俯瞰する。本作は 1次開発期（2025年春〜夏）と 2次開発期（2026年10月〜）の違いも大きいため、時期感や先達・並行の前後関係は概算であり、実際の公開・開発時期とは異なる可能性があることを明記する。

```mermaid
flowchart TB
    subgraph SAME["非 Windows / モバイル / Web 向けの同系互換ベースウェア群（先達・並行・未認知込み）"]
        direction LR
        MOB_O["モバイル (Android / iOS)
・Androidの伺か
・Ukadroid
・Nanidroid (当時知らなかった)
・まめフラスコ (当時知らなかった)
・pono-droid (割と同時期)"]

        WEB_O["Web
・Ikagaka
・Engawa (割と並行)"]

        OS_O["Linux / macOS / 独自 GUI 等
・ninixw
・Ourin
・ninix-kagari (リメイク割と並行)
・Utatane (割と並行)
・areka (並行)"]

        NAM_O["本作 (Windows / Android)
・Nanai Android Mascot
(Tauri 2 / WebView / Rust)"]
    end

    NOTE["注: 本作は 1次開発期 (2025年春-夏) と 2次開発期 (2026年10月-) の差も大きく、
各ベースウェアとの時期感・前後関係 (先達/並行 等) は概算のため実際と異なる場合があります"]

    SAME -.- NOTE
```

---

## DIAG-09: 大規模ソースファイル Top 10 重心チャート（`IMG-HIS-05` 対応）

* **配置先**: `# ソフトウェアとその開発について`（1.2 DOM・手続きコード肥大化のトレードオフ）
* **狙い**: コード量が「Vanilla TS の UI/イベント制御」と「OS 互換エッジケース（DWM プレビュー、Android オーバーレイ IPC、設定プロファイル）」に集中している実態を数値で示す（単位: KB、テスト・成果物除外）。

```mermaid
xychart-beta
    title "Top 10 Largest Source Files (KB, as of 2026-12-06)"
    x-axis ["character.ts", "settings-h.ts", "events/setup", "surface-mgr", "taskbar.rs", "android_ipc", "sakura.ts", "app-cfg.ts", "profiles.rs", "calendar-h"]
    y-axis "Size (KB)" 0 --> 65
    bar [59.0, 44.8, 40.6, 40.2, 33.5, 32.8, 31.0, 29.5, 27.9, 26.7]
```
