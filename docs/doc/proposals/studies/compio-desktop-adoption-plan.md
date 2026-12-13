# 非 Android（デスクトップ）向け `compio` 積極導入案

- **ステータス**: 検討案（PoC 前提・未採用）
- **位置づけ**: Windows（IOCP）・Linux（`io_uring`）等の非 Android 環境を対象とした、`compio` の段階的・積極的導入アーキテクチャ案
- **対象範囲**: `src-tauri/` および `nam-vfs` 等の I/O 基盤（`#[cfg(not(target_os = "android"))]` を主対象）
- **関連文書**:
  - [非同期ランタイム検討書（`tokio` 標準下での `compio` 導入可否）](./async-runtime-compio-study.md)
  - [高負荷ゴースト最適化・SSP 学習方針検討書](./high-load-ghost-optimization-study.md)
  - [QUIC / HTTP/3 対応検討書](./quic-http3-support-study.md)

---

## 1. 基本方針と割り切り

[非同期ランタイム検討書](./async-runtime-compio-study.md) で整理した通り、Android 環境では SELinux / seccomp により `io_uring` が制限され、`compio` も `polling` フォールバックとなるため優位性が薄い。一方で、デスクトップ版（特に主戦場である Windows の **IOCP** および Linux の **`io_uring`**）にターゲットを絞る場合、プロアクター型ランタイムを積極的に活用する余地がある。

本案では以下を基本方針とする。

1. **Tauri / プラグイン層は `tokio` を維持する**:
   - `tauri` 2.x や `tauri-plugin-*` は `tokio`（`Send + 'static`）前提であるため、アプリ全体の全面置換は行わない。
2. **非 Android 限定でバックエンド I/O エンジンを `compio` 化する**:
   - `#[cfg(not(target_os = "android"))]` において、FS 走査・アーカイブ展開・大量ファイル読み書き等を常駐 `compio` ワーカーへ集約する。
   - Android（および `compio` 無効化ビルド）では従来の `tokio`（`JoinSet` / `spawn_blocking`）実装を使う共通トレイト境界を維持する。

---

## 2. アーキテクチャ案（バックエンド I/O エンジン集約型）

### 2.1 ランタイム境界の分離

`compio` は `!Send`（thread-per-core）かつ所有権移譲バッファ（`IoBuf`）モデルを採用しているため、Tauri コマンド層とは **バッチ単位のチャネル境界** で接続する。

| レイヤー | ランタイム | 役割 |
| :--- | :--- | :--- |
| Tauri IPC / イベント / プラグイン層 | `tokio` | コマンド受付、状態管理、UI 通知、タイマー |
| ブリッジ層（I/O アクター窓口） | チャネル（`oneshot` / `flume` 等） | ディレクトリ単位・バッチ単位でのジョブ投入と結果回収 |
| バックエンド I/O エンジン（非 Android） | `compio`（専用 OS スレッド / プール） | 真の非同期ファイル I/O（IOCP / `io_uring`）、バッチ走査、連続読み書き |
| バックエンド I/O エンジン（Android） | `tokio`（`JoinSet` / `spawn_blocking`） | 既存互換の並列 I/O |

### 2.2 設計上のポイント

- **粒度（バッチ化）の徹底**: 1 ファイル読み取りごとに `tokio` ↔ `compio` 間でチャネル通信を行うとオーバーヘッドが勝つため、ディレクトリ走査全体や更新ファイルのバッチ検証など「まとまった I/O 単位」で `compio` 側へ渡す。
- **OS 抽象トレイトと Cargo Feature ゲート**: `compio` 依存は Cargo feature（例: `compio-io`）および `#[cfg(not(target_os = "android"))]` で隔離し、Android ビルドのバイナリサイズ・ビルド時間への影響をゼロに抑える。

---

## 3. 段階的導入フェーズ

| フェーズ | 対象・内容 | 目的・判断基準 |
| :--- | :--- | :--- |
| **Phase 1: PoC と実測比較** | `src-tauri/src/ghost/scan/directory/scan.rs` または `src-tauri/src/commands/update/network/commands/check.rs` の 1 経路を常駐 `compio` ワーカー化 | Windows 実機で既存の `tokio::task::JoinSet` 実装とコールドキャッシュ速度・CPU/スレッド負荷を比較し、有意差があるか検証する |
| **Phase 2: FS / アーカイブ I/O 集約** | `nam-vfs` のローカルファイル読み書き、NAR 展開、画像キャッシュ読み書きを非 Android のみ `compio::fs` ベースへ移行 | 大量ゴースト環境や高負荷ゴースト読み込み時の I/O スループット改善とスレッドプール枯渇の回避 |
| **Phase 3: 更新ネットワーク統合（検討枠）** | 更新ダウンロード経路を `compio` 系 HTTP クライアント（`cyper` 等）へ寄せ、「受信 → ディスク保存」を `compio` 内で完結させる | `reqwest` との二重同梱によるバイナリサイズ・ライセンス管理増と、通信〜保存の一貫パイプライン化による高速化を比較して採用可否を決める |

---

## 4. リスクと管理方針

1. **プラットフォーム間の実装二重化**:
   - Windows/Linux（`compio`）と Android（`tokio`）で I/O バックエンドが分かれるため、バックエンド境界の共通テストを用意し、OS 固有バグの混入を防ぐ。
2. **`compio` の pre-1.0 追従コスト**:
   - 破壊的変更の影響を限定するため、`compio` API を直接呼ぶコードは専用の内部アダプタモジュール内に閉じ込める。
3. **体感ボトルネックとの乖離**:
   - 実測（Phase 1）で I/O 待ちより文字コード変換・パース・画像デコード（CPU 処理）が支配的と判明した場合は、Phase 2 以降へ進まず `rayon` / キャッシュ最適化を優先する。
