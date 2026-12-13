# 非同期ランタイム検討書（`tokio` 標準下での `compio` 導入可否）

- **ステータス**: 検討中（未決定）
- **位置づけ**: 非同期ランタイム・I/O アーキテクチャ方針検討（`tokio` 標準維持を前提とした `compio` 併用の費用対効果評価）
- **対象範囲**: `src-tauri/` およびワークスペース内クレート（`nam-vfs`、`nam-engine` 等）の非同期 I/O・並列処理基盤
- **関連文書**:
  - [非 Android（デスクトップ）向け `compio` 積極導入案](./compio-desktop-adoption-plan.md)
  - [高負荷ゴースト最適化・SSP 学習方針検討書](./high-load-ghost-optimization-study.md)
  - [QUIC / HTTP/3 対応検討書](./quic-http3-support-study.md)
  - [依存クレート・ライセンス調査](../research/dependency-licenses.md)

---

## 1. 検討の目的と結論（サマリー）

本ドキュメントは、Tauri の標準ランタイムである **`tokio`** を引き続き中核（標準）として維持しつつ、Completion-based（Proactor）型非同期ランタイムである **`compio`** を補助的・部分的に導入する価値があるかを検討したものである。

結論は以下の通り。

1. **現時点では `compio` を導入する価値は乏しい（見送り推奨）**:
   - 本プロジェクトの主な I/O 負荷は「数万同時接続を捌くサーバー型 I/O」ではなく、「数百〜数千ファイルのローカル FS 走査・MD5 計算・画像デコード（CPU/メタデータ主体）」および「数十並列程度の HTTP 更新通信」である。この性質に対して `compio` のプロアクター型モデルを導入しても体感性能の改善は限定的である。
   - **Android 環境の制約**: Android では SELinux / seccomp により `io_uring` システムコールが原則制限・遮断されており、`compio` も `polling`（epoll 相当）フォールバック動作となるため、Linux サーバー環境のような `io_uring` の恩恵を得られない。
   - **`tokio` とのランタイム二重化コスト**: `compio` は `!Send`（thread-per-core）かつ所有権移動型のバッファモデル（`IoBuf`）を採用しており、`tokio` / `tauri` / `reqwest` と直接相互運用できない。専用ワーカースレッド＋チャネル境界を新設する複雑性・保守コストがリターンに見合わない。
2. **優先すべき代替策**:
   - ファイル走査・ハッシュ計算等の CPU/FS 混在処理は、既存の `tokio::task::JoinSet`（`spawn_blocking`）や `rayon` の活用、不要なメタデータ参照・I/O 回数の削減で改善する。
   - ネットワーク更新の高速化は、[QUIC / HTTP/3 対応検討書](./quic-http3-support-study.md) で整理した通り `reqwest::Client` の共通化（HTTP/2 コネクション再利用）を優先する。

---

## 2. 本プロジェクトにおける `tokio` の現状利用状況

現在、`tauri` 2.x が標準で `tokio` ランタイムを統合しており、アプリケーション全体の非同期基盤は `tokio` に統一されている。

| 利用領域 | 実装箇所 | 現在の手法・用途 | 負荷の性質 |
| :--- | :--- | :--- | :--- |
| Tauri IPC / プラグイン基盤 | `src-tauri/` 全体 | `tauri::async_runtime`（`tokio` ベース） | イベント駆動・UI 応答 |
| ゴーストディレクトリ走査 | `src-tauri/src/ghost/scan/directory/scan.rs` | `tokio::task::JoinSet` で各ディレクトリ解析を並列実行 | FS メタデータ・Shift_JIS/JSON 解析 |
| 更新ファイル差分チェック | `src-tauri/src/commands/update/network/commands/check.rs` | `tokio::task::JoinSet` でファイル存在確認・MD5 計算を並列実行 | ファイル読み込み・CPU ハッシュ計算 |
| ネットワーク更新通信 | `src-tauri/src/commands/update/network/` | `reqwest 0.13.5`（`tokio` 上の `hyper`） | 外部 HTTP 通信 |
| MCP ローカルサーバー | `src-tauri/src/setup/mcp.rs` | `tokio::net::TcpListener` / `BufReader` | ローカル少量通信 |
| イベント待機・タイマー | `src-tauri/src/events.rs` | `tokio::time::sleep` | 低頻度タイマー |

---

## 3. `compio` の技術特性と評価

### 3.1 `compio` の強み（一般論）

- **OS ネイティブ Proactor（完了通知）モデル**: Windows の **IOCP** および Linux の **`io_uring`** を中核に据え、Readiness（`epoll` / `kqueue`）ベースである `tokio` が不得意とする「真の非同期ファイル I/O」やゼロコピーに近い高スループット I/O を実現できる。
- **Thread-per-core（Share-nothing）**: スレッド間でのタスク移動（`Send` 境界やワークスティーリング）を行わないため、極限のスループットとテールレイテンシが求められるミドルウェア（メッセージブローカーやストレージエンジン等）で強みを発揮する。

### 3.2 本プロジェクトにおける課題・見送り理由

1. **Android における `io_uring` の制約**:
   - `compio` が最も性能を発揮する Linux `io_uring` は、Android アプリのサンドボックス（SELinux / seccomp）で制限・ブロックされるため実用上の前提にできない。結果として Android では `polling` ドライバーにフォールバックし、優位性が薄れる。
2. **ランタイム二重化と API モデルの非互換**:
   - `tokio` は `Send + 'static`・借用バッファ（`&[u8]` / `&mut [u8]`）モデルであるのに対し、`compio` は `!Send`・所有権移譲バッファ（`IoBuf`）モデルを採用している。
   - `tokio` を標準としたまま `compio` を導入する場合、専用 OS スレッド上で `compio::runtime::Runtime` を起動し、チャネル経由でタスク投入・結果回収を行うブリッジ層が必須となる。これは単純な `tokio::spawn` より認知負荷・デバッグ負荷が高い。
3. **本プロジェクトのボトルネックとのミスマッチ**:
   - デスクトップマスコットアプリにおける体感遅延の主因は、ファイルサイズより「ファイル数に応じたディレクトリ走査・メタデータ取得」「文字コード変換・テキストパース」「画像デコード・キャッシュ生成」「WebView 描画」にある。これらは `compio` へ切り替えても解決せず、キャッシュ設計・アルゴリズム改善・`spawn_blocking` / `rayon` 並列化の方が直接的に効く。
4. **成熟度・エコシステム・配布サイズ**:
   - `compio` は現時点で `0.18`〜`0.19` 系の pre-1.0（安定版 `1.0` 未到達）であり、API 変更の可能性がある。
   - `tokio` エコシステム（`reqwest`、`tauri-plugin-*` 等）とは別に第二のランタイム一式・HTTP スタック（`cyper` 等）を同梱すると、ビルド時間、バイナリ/APK サイズ、および `npm run generate:licenses` 管理対象の増加につながる。

---

## 4. `tokio` 標準下での比較まとめ

| 選択肢 | 概要 | 長所 | 短所 / リスク | 評価 |
| :--- | :--- | :--- | :--- | :--- |
| **案 A: `tokio` 単一標準を維持（現状路線）** | `tauri` + `tokio` を標準とし、重い FS/CPU 処理は `JoinSet` / `spawn_blocking` / `rayon` で処理する | ランタイム二重化がなく保守性が高い。Android / Windows 双方で挙動が安定し、エコシステムと完全に整合する | Windows での大量ファイル I/O を純粋な IOCP 非同期化することはできない（ただし実用上はスレッドプールで十分） | **推奨** |
| **案 B: `tokio` + `compio` 部分併用** | `tokio` を維持しつつ、専用ワーカースレッド上の `compio` へ特定 I/O 処理をオフロードする | Windows（IOCP）環境での連続ファイル読み書き等をプロアクター化できる | Android で `io_uring` の恩恵が得にくい。`!Send` 境界ブリッジ・pre-1.0 追従・バイナリサイズ増のコストが過大 | **不採用（見送り）** |

---

## 5. 将来再検討する条件

以下のいずれかの要件が明確に発生した場合に限り、`compio`（または安定版 `1.0` 到達後のバージョン）の専用ワーカー導入を再評価する。

1. Windows デスクトップ版において、数 GB 規模の単一〜多数ファイルに対する連続的なローカル読み書きが明確なボトルネックとなり、`spawn_blocking` + スレッドプール最適化では解消できないことが実測ベンチマークで確認された場合。
2. `compio` が `1.0` 安定版へ到達し、`tokio` との相互運用やエコシステムが成熟した場合。

なお、Android 環境の制約を切り離し、非 Android（Windows IOCP / Linux `io_uring`）限定で段階的・積極的に導入する場合の具体案（バックエンド I/O エンジン集約型・PoC 手順）は、[非 Android（デスクトップ）向け `compio` 積極導入案](./compio-desktop-adoption-plan.md) に別途整理している。
