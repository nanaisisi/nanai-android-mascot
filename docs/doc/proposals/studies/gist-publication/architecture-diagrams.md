# Gist 記事で使用する構成図 (`architecture-diagrams`)

* **対象企画**: 伺か・伺的 [第2会場] Advent Calendar 2026（公開日まで非公開）
* **記事タイトル**: `Webview型Android向けのベースウェアをGoogle Geminiと作っている話。`

本ドキュメントは、上記記事本文へ埋め込む構成図の Mermaid ソース定義と、各図の狙い・配置先セクションをまとめたファイルです。GitHub Gist では Mermaid コードブロックが直接レンダリングされますが、他媒体転載やモバイル表示安定化のため書き出し画像を併用する場合は [04-architecture-and-diagram-exports.md](./images/04-architecture-and-diagram-exports.md) で管理します。

> 関連資料: [構成ファイル](./article-structure.md) / [管理体制](./gist-management-policy.md)

---

## DIAG-01: 全体 3 層ハイブリッド構成図

* **配置先**: `# ソフトウェアとその開発について` / `## 本ベースウェアの非SSP特徴（AIの翻案を改変）。`
* **狙い**: なぜブラウザ単体や Electron ではなく「Tauri 2 + Pure Rust WASM + OS 固有ブリッジ」の構成を採ったのかを一目で示す。

```mermaid
flowchart TB
    subgraph FE["Frontend Layer (ui/ - Vanilla TS & Multi-Window HTML)"]
        HTML["Window HTMLs (character.html, balloon.html, index.html)"]
        UI["UI Logic (character.ts, balloon-window.ts, command-palette.ts)"]
        WASM["Pure Rust WASM (crates/nam-wasm)"]
        HELPER["3-Mode IPC Adapter (tauri-helper.ts)"]
        HTML --> UI
        UI --> WASM
        UI --> HELPER
    end

    subgraph HOST["Native Host Layer (src-tauri & Core Crates)"]
        IPC["Tauri IPC / tauri-specta (ui/bindings.ts)"]
        OVIPC["Overlay Dispatcher (android_overlay_ipc.rs)"]
        CORE["Core Crates (nam-engine, nam-surface, nam-vfs OverlayVfs)"]
        SHIORI["SHIORI Layer (nam-shiori-vm + C++ submodules)"]
        IPC --> CORE
        OVIPC --> CORE
        CORE --> SHIORI
    end

    subgraph OS["Platform-Specific Bridges"]
        WIN["Windows Native (shiori-host32 32-bit DLL, DWM Preview, JumpList, win_icon)"]
        AND["Android Native (AndroidOverlayPlugin.kt, ForegroundService, TYPE_APPLICATION_OVERLAY)"]
    end

    HELPER -->|"Desktop Tauri"| IPC
    HELPER -->|"Android Overlay JSON"| OVIPC
    SHIORI -->|"Windows 32-bit DLL"| WIN
    OVIPC -->|"JNI / Plugin"| AND
```

---

## DIAG-02: Windows 32-bit SHIORI DLL 隔離 & `stdout` パイプ退避シーケンス

* **配置先**: `# ソフトウェアとその開発について`（技術的実態・互換ハック節）
* **狙い**: 64-bit 本体から 32-bit 既存 SHIORI DLL を安全に呼び出す仕組みと、DLL の `printf` 出力によるバイナリ IPC 破壊を防ぐ `isolate_ipc_stdout()` の工夫を示す。

```mermaid
sequenceDiagram
    participant App as "src-tauri (64-bit Host)"
    participant Host32 as "shiori-host32.exe (32-bit Process)"
    participant Win32 as "Win32 / CRT Handles"
    participant DLL as "32-bit SHIORI DLL (satori.dll etc.)"

    App->>Host32: "Spawn process with stdin/stdout pipes"
    Host32->>Win32: "DuplicateHandle(STD_OUTPUT_HANDLE) -> ipc_stdout"
    Host32->>Win32: "Redirect STD_OUTPUT_HANDLE & FD 1 -> NUL"
    Host32->>DLL: "SetDllDirectoryW + load(HGLOBAL)"
    DLL-->>Win32: "Optional printf/cout (safely discarded to NUL)"
    App->>Host32: "Write binary frame (SHIORI/3.0 Request)"
    Host32->>DLL: "request(HGLOBAL, &len)"
    DLL-->>Host32: "Return response HGLOBAL"
    Host32-->>App: "Write binary frame to ipc_stdout (status + len + payload)"
```

---

## DIAG-03: Android オーバーレイ独自 IPC ブリッジ構成図

* **配置先**: `# ソフトウェアとその開発について`（Android 常駐・技術的実態節）
* **狙い**: Tauri 標準 IPC が届かない `TYPE_APPLICATION_OVERLAY` 上の WebView を、独自 JSON ブリッジとイベントバッファで本体 Rust コマンドへ繋ぐ仕組みを示す。

```mermaid
sequenceDiagram
    participant Web as "Overlay WebView (tauri-helper.ts)"
    participant KT as "AndroidOverlayPlugin.kt (Kotlin)"
    participant RS as "android_overlay_ipc.rs (Rust)"
    participant CMD as "src-tauri Commands & AppState"

    Web->>KT: "__NANAI_OVERLAY_IPC__.invoke(reqId, cmd, argsJson)"
    KT->>RS: "Forward command via JNI / Plugin bridge"
    RS->>CMD: "dispatch_overlay_command(app_handle, cmd, args)"
    CMD-->>RS: "Result<Value, String>"
    RS-->>KT: "Callback response payload"
    KT-->>Web: "__NANAI_OVERLAY_IPC_RESOLVE__(reqId, ok, payloadJson)"

    Note over Web,KT: "Push events go through __NANAI_OVERLAY_EVENT_DISPATCH__ (up to 20 buffered)"
```

---

## DIAG-04: 開発タイムライン & 仕様駆動・品質ゲート構成図

* **配置先**: `# ここ数年ぐらいの話`
* **狙い**: 初期の迷走・休止から `2026-10-24` の仕様駆動再開、AI 高密度開発を支える多層品質ゲート、そして `v0.1.0`〜`v0.3.0` への流れを俯瞰させる。

```mermaid
flowchart LR
    P1["2025-04 init (Dioxus / Prototype)"] --> P2["2025-05 to 2026-08 (Pause, History Cleanup, GPUI / Bevy / Reactor)"]
    P2 --> P3["2026-10-24 Restart (ukadoc & C++ Submodules, AI Parallel Dev)"]

    subgraph GATES["Automated Quality Gates"]
        G1["Frontend: biome / markuplint / tsc / vitest"]
        G2["Rust Structure: cargo-coupling / deslop-please"]
        G3["Spec Audit: verify:spec (2515 items / L0-L4)"]
    end

    P3 --> GATES
    GATES --> R1["2026-12-04: v0.1.0 / v0.1.1"]
    R1 --> R2["2026-12-05: v0.2.0 / v0.2.1 / v0.2.2"]
    R2 --> R3["Next Target: v0.3.0 (27 Open Issues Triage)"]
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

## DIAG-07: 既存 14 ベースウェア系譜・ポジショニング図（`IMG-HIS-03` 対応）

* **配置先**: `# ここ数年ぐらいの話`（2.2 `pono_droid` と本作の立ち位置）
* **狙い**: Windows / Linux / macOS / Android / iOS / Web の既存系譜の中で、Tauri 2 + Rust + WebView + WASM による本作の横断ポジションを可視化する。

```mermaid
flowchart LR
    subgraph DESK["Desktop Basewares"]
        WIN["Windows: SSP (Reference)"]
        LNX["Linux: ninix-kagari, ninixw"]
        MAC["macOS: Utatane, Ourin"]
        NEW["Custom GUI: areka"]
    end

    subgraph MOB["Mobile Basewares"]
        AND_OLD["Android Legacy: Nanidroid, Androidの伺か"]
        AND_CUR["Android Active: pono-droid, Ukadroid"]
        IOS["iOS: まめフラスコ"]
    end

    subgraph WEB["Web / JS Basewares"]
        WEB_BW["Browser / Electron: Engawa, Ikagaka"]
    end

    NAM["Nanai Android Mascot (Tauri 2 + Rust + WebView + WASM)"]

    WIN -. "SSP Spec & Config Interop" .-> NAM
    AND_CUR -. "Android Overlay Ecosystem" .-> NAM
    WEB_BW -. "WebView / WASM Tech Overlap" .-> NAM
```

---

## DIAG-08: 大規模ソースファイル Top 10 重心チャート（`IMG-HIS-04` 対応）

* **配置先**: `# ソフトウェアとその開発について`（1.2 DOM・手続きコード肥大化のトレードオフ）
* **狙い**: コード量が「Vanilla TS の UI/イベント制御」と「OS 互換エッジケース（DWM プレビュー、Android オーバーレイ IPC、設定プロファイル）」に集中している実態を数値で示す（単位: KB、テスト・成果物除外）。

```mermaid
xychart-beta
    title "Top 10 Largest Source Files (KB, as of 2026-12-06)"
    x-axis ["character.ts", "settings-h.ts", "events/setup", "surface-mgr", "taskbar.rs", "android_ipc", "sakura.ts", "app-cfg.ts", "profiles.rs", "calendar-h"]
    y-axis "Size (KB)" 0 --> 65
    bar [59.0, 44.8, 40.6, 40.2, 33.5, 32.8, 31.0, 29.5, 27.9, 26.7]
```
