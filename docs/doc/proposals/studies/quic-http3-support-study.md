# QUIC / HTTP/3 対応検討書

- **ステータス**: 検討中（未決定）
- **位置づけ**: SSP 最新バージョン追随（通信互換性・最新プロトコル対応検討）
- **対象範囲**: `src-tauri/` の HTTP クライアント通信（ネットワーク更新・ヘッドライン取得・開発用プロキシ・将来の `\![execute,http-*]` 実装）および通信基盤全般
- **関連文書**:
  - [Tauri v2 全プラグイン移行・活用検討書](./tauri-plugin-migration-study.md)
  - [高負荷ゴースト最適化・SSP 学習方針検討書](./high-load-ghost-optimization-study.md)
  - [依存クレート・ライセンス調査](../research/dependency-licenses.md)

---

## 1. 検討の目的と結論（サマリー）

本ドキュメントは、**SSP 最新バージョンへの機能・通信仕様追随**の一環として、次世代トランスポートプロトコルである **QUIC（RFC 9000）** および **HTTP/3（RFC 9114）** について、`nanai-android-mascot` の各通信経路への適用可否・メリット・技術的制約を整理し、導入方針を検討するためのものである。

SSP 最新バージョン追随の観点では、Windows 上の標準通信基盤（WinINet / WinHTTP や同梱ライブラリ等）や配布サーバー側の CDN（Cloudflare 等）の HTTP/3 対応が進む中で、本プロジェクト側もネットワーク更新や `\![execute,http-*]` 等の外部通信で同等以上の互換性・接続性を確保することが望ましい。一方で、現時点の Rust / Tauri / Android クロスビルド環境の制約を踏まえた結論は以下の通り。

1. **即時・全面的な HTTP/3 強制導入は推奨しない（安全に追随する段階的アプローチを採用）**:
   - ゴースト配布元（個人サイト・レンタルサーバー等）は HTTP/1.1 または HTTP/2 が主流であり、UDP 443 ブロック環境や HTTP プロキシ環境も多いため、HTTP/2 / HTTP/1.1 への確実なフォールバックが前提となる。
   - Rust 側の `reqwest`（`0.13.5`）で HTTP/3 を有効化する場合、実験的フラグや TLS バックエンド（`rustls` + 暗号プリミティブの Android NDK クロスビルド）に伴う制約・バイナリサイズ増のコストが大きい。
2. **第 1 段階として「`reqwest::Client` 共通化による HTTP/2 コネクション再利用」と `rustls` 検証を先行する**:
   - 現在のネットワーク更新処理では操作ごとに `reqwest::Client::builder()` を新規生成しており、接続プーリングや HTTP/2 多重化の恩恵を十分に受けられていない。クライアントの共有化だけで、QUIC 導入より低リスクに大幅な高速化が見込める。
3. **QUIC / HTTP/3 は「SSP 追随の次フェーズ（前提整備後のオプトイン対応）」として位置づける**:
   - クライアント共通化と `rustls` バックエンドの Android ビルド検証を行った上で、`reqwest` 等のエコシステムで自動 `Alt-Svc` ネゴシエーションとフォールバックが安定した段階で `feature` フラグによる実験的対応・追随を行う。

---

## 2. 現状の通信経路とプロトコル棚卸し

現在、本プロジェクトに存在するネットワーク通信経路は以下の通り分類できる。

| 通信経路 | 実装箇所 / 基盤 | 現在のプロトコル | QUIC / HTTP/3 検討対象 |
| :--- | :--- | :--- | :--- |
| ゴースト / シェル / バルーン / プラグイン更新 | `src-tauri/src/commands/update/network/` (`reqwest 0.13.5`) | HTTP/1.1, HTTP/2 | **対象（主検討領域）** |
| ヘッドライン更新・取得 | `src-tauri/src/commands/update/network/` (`reqwest 0.13.5`) | HTTP/1.1, HTTP/2 | **対象** |
| `\![execute,http-get/http-post]`（将来本実装） | `ui/ts/ghost/command-handler/media.ts` / Rust 連携候補 | 未統合（検討中） | **対象（設計時考慮）** |
| Android 開発時 `dev_url` アセットプロキシ | `src-tauri/src/invoke/android_overlay_ipc.rs` (`reqwest::blocking`) | HTTP/1.1 (ローカル開発用) | 対象外（開発専用） |
| アプリ本体自己更新 | `tauri-plugin-updater`（内部 `reqwest`） | HTTP/1.1, HTTP/2 | 対象外（プラグイン内部管理） |
| `\![execute,websocket,...]` | `tauri-plugin-websocket` | WebSocket over TCP | 対象外（RFC 9220 WebTransport は別仕様） |
| WebView 内アセット・外部描画 | WebView2 (Windows) / Android WebView / WKWebView | OS / エンジン標準（Chromium 系は HTTP/3 対応済み） | 対象外（OS エンジンへ委譲） |
| MCP サーバー / SSTP 等のローカル通信 | `src-tauri/src/setup/mcp.rs` 等 (`tokio::net::TcpListener`) | TCP (`127.0.0.1`) | 対象外（既存プロトコル互換必須） |

---

## 3. QUIC / HTTP/3 対応の期待効果と課題

### 3.1 期待されるメリット

- **モバイル回線（Android）での安定性と再接続コスト低減**:
  - QUIC のコネクションマイグレーションにより、Wi-Fi とモバイル回線（4G/5G）の切り替え時にも TCP 再ハンドシェイクなしでセッションを維持・再開しやすい。
- **大量小ファイルの更新時におけるレイテンシ削減**:
  - ゴーストのネットワーク更新（`updates2.dau` に基づく差分ダウンロード）では多数の小〜中サイズファイルを連続取得するため、TCP 層のヘッドオブラインブロッキング（HoL Blocking）回避および 0-RTT / 高速ハンドシェイクの恩恵を受けやすい。

### 3.2 技術的制約・課題

- **配布サーバー側の対応率とフォールバック必須要件**:
  - 伺か（Ukagaka）関連のゴースト配布元は個人のレンタルサーバー・GitHub Pages 等が多く、HTTP/3 に対応していないサーバーが多数存在する。HTTP/3 接続失敗時に遅延なく HTTP/2 / HTTP/1.1 へフォールバックする仕組み（`Alt-Svc` キャッシュと Happy Eyeballs 相当）が不可欠となる。
- **ネットワーク環境（UDP 443 ブロック / プロキシ）**:
  - 企業・学校等のファイアウォールでは UDP ポート 443 が遮断されているケースがある。
  - 本プロジェクトは SSP 互換設定として `http_proxy`（`src-tauri/src/common/config_profiles/setting_txt.rs`）を持つが、一般的な HTTP プロキシ（HTTP CONNECT）は TCP トンネリング前提であり、QUIC（UDP）をそのまま中継できない環境が多い。
- **Rust エコシステム・Android クロスビルドの制約**:
  - `reqwest` の `http3` 機能は、歴史的に `RUSTFLAGS="--cfg reqwest_unstable"` 等の不安定フラグや `rustls` バックエンドを前提としており、破壊的変更や制限（`blocking` クライアントとの併用制限や一部オプション未対応など）を受けやすい。
  - `quinn` + `rustls` を有効化すると、暗号バックエンド（`ring` または `aws-lc-rs`）のネイティブコードビルドが必要になり、特に Windows 上からの **Android NDK クロスビルド**（`cargo tauri android build`）において CMake / Clang 設定の複雑化やビルド時間増加を招く。
- **配布バイナリサイズ・ライセンス管理への影響**:
  - `quinn` / `h3` / `rustls` 系クレートの追加により、デスクトップ実行ファイルおよび Android APK サイズが増加し、`npm run generate:licenses` で管理するサードパーティライセンス一覧も増える。

---

## 4. 実装方式・採用候補の比較検討

Pure Rust 実装、C ライブラリ FFI（`MsQuic` / `quiche` / `libcurl`）、および OS ネイティブスタック委譲を含めた比較は以下の通り。

| 方式 | 概要・対象レイヤ | 長所 | 短所 / リスク | 評価 |
| :--- | :--- | :--- | :--- | :--- |
| **案 A: `reqwest` の `http3` feature 活用** | 既存の `reqwest::Client` に `http3` + `rustls` feature を有効化（Pure Rust ベース） | 既存コード（`check.rs` / `execute.rs`）への変更が最小限で済み、Windows / Android で単一コードベースを維持できる | 不安定フラグや `rustls` 移行が必要。自動 `Alt-Svc` 切替やフォールバック制御の柔軟性に制約がある | **将来候補（実験的オプトイン）** |
| **案 B: `quinn` + `h3` 直接実装** | Pure Rust の QUIC クレート `quinn` と HTTP/3 クレート `h3` を組み合わせる | 0-RTT・コネクションマイグレーション・ストリーム制御を完全に自前制御できる | HTTP/1.1・HTTP/2 フォールバック、リダイレクト、プロキシ、TLS 証明書検証を自前統合する必要があり保守負荷が過大 | **不採用** |
| **案 C: `MsQuic` + `msquic-h3`（C + FFI）** | Microsoft 製 QUIC ライブラリ `MsQuic`（MIT）を `msquic` / `msquic-h3` 経由で利用 | Windows では OS 標準の SChannel 連携・IOCP ベースで非常に高速かつ本番実績が豊富 | QUIC 専用であり HTTP/3 層や HTTP/1.1・HTTP/2 フォールバックは別管理が必要。Android では OpenSSL 依存となり、NDK + CMake での `libmsquic.so` + OpenSSL クロスビルド保守が重い | **不採用（Windows 専用 QUIC 用途のみ有力）** |
| **案 D: `quiche` / `libcurl`（HTTP/3 有効化）** | Cloudflare 製 `quiche`（BoringSSL）や `libcurl`（nghttp3 / quiche 等）を利用 | HTTP/3 相互接続性・フォールバック・プロキシ対応の実装自体は成熟している | BoringSSL / CMake / NDK のクロスビルドとリンク構成が複雑化し、既存 `reqwest` との二重管理・バイナリ肥大化を招く | **不採用** |
| **案 E: OS ネイティブスタック委譲** | Windows は `WinHTTP`、Android は `Cronet`（Chromium ネットワーク層）等を FFI / JNI 経由で利用 | OS 証明書ストア・システムプロキシ・成熟した HTTP/3 と自動フォールバックをそのまま活用でき、本家 SSP に近い挙動を得やすい | Windows と Android で完全に別実装のブリッジが必要になり Rust 共通化の利点が失われる。Android では Cronet 同梱による APK サイズ増（数 MB 規模）が発生 | **見送り（将来 OS 統合要件が出た場合のみ再評価）** |
| **案 F: `reqwest` 共通化 + HTTP/2 最適化先行** | クライアント生成を共通化し、HTTP/2 コネクション再利用と `rustls` 評価を先に行う | 既存サーバー全体に対して確実に高速化でき、UDP ブロックやプロキシ制約を受けない | HTTP/3 自体は使わないため、Wi-Fi/モバイル切替時の接続維持等の恩恵は次フェーズ持ち越し | **推奨（第 1 段階）** |

### 4.1 `MsQuic` および C 系ライブラリを見送る理由（補足）

- **`MsQuic` の位置づけ**: Microsoft が IIS / `.NET` / Windows 向けに開発している MIT ライセンスの優秀な QUIC 実装だが、あくまで **QUIC トランスポート層** であり HTTP/3 や HTTP/1.1・HTTP/2 フォールバックを包括的に提供する HTTP クライアントではない。また、Windows では SChannel を使える利点がある一方、Android ビルドでは OpenSSL のクロスビルドと CMake 連携が必須となり、本プロジェクトの「単一 Rust コードベース + 軽量 Android ビルド」方針と噛み合いにくい。
- **OS ネイティブ委譲（WinHTTP / Cronet）との比較**: SSP 最新版追随の観点では Windows 側で WinHTTP を叩く案も理論上は考えられるが、Android 側で同等挙動を得るには Cronet 等を別途 JNI 連携する必要があり、実装・テストの二重化コストが高い。まずは `reqwest` 基盤の整備を優先し、将来的に `reqwest` 側の `http3` が成熟した段階で乗る方が現実的である。

---

## 5. 段階的導入ロードマップ（提案）

リスクを抑えつつ将来的な QUIC / HTTP/3 対応の選択肢を残すため、以下の段階的アプローチを提案する。

### フェーズ 1: HTTP クライアント基盤の共通化と最適化（短期）

QUIC 導入の前段として、現在の `reqwest` 利用箇所の設計負債を解消する。

1. **共通 HTTP クライアント管理の切り出し**:
   - `src-tauri/src/commands/update/network/commands/check.rs` および `execute.rs` で都度実行している `reqwest::Client::builder()` を廃止し、`AppState` 等で共有クライアント（または設定ごとのキャッシュクライアント）を保持する。
   - これにより TCP/TLS コネクションプールと HTTP/2 ストリーム多重化が有効になり、多数ファイル更新時のオーバーヘッドを削減できる。
2. **プロキシ・タイムアウト・UA 設定の統一**:
   - `setting_txt.rs` の `http_proxy` 設定やユーザーエージェント文字列、リトライポリシーを一箇所で管理できるようにする。
3. **Android 向け `rustls` ビルド検証**:
   - デフォルト TLS バックエンドから `rustls`（`ring` / `aws-lc-rs`）へ切り替えた場合、Android NDK ビルドおよびバイナリサイズが許容範囲に収まるかを検証する。

### フェーズ 2: オプトインによる HTTP/3 検証（中〜長期）

フェーズ 1 完了後、以下の条件が揃った場合に実験的対応を検討する。

1. `reqwest` の HTTP/3 サポートが安定版（`reqwest_unstable` 不要）になり、HTTP/2・HTTP/1.1 への自動フォールバックが実用に耐えること。
2. Cargo のオプショナル feature（例: `http3`）およびユーザー設定（デフォルト OFF、または `Alt-Svc` 検出時のみ試行）として分離し、問題発生時に即座に無効化できること。
3. `\![execute,http-get]` 等の UKADOC 拡張実装を Rust 側へ統合する際、同一の共通 HTTP クライアント基盤を利用する設計とすること。

---

## 6. 今後の確認事項（未決定タスク）

- [ ] `check.rs` / `execute.rs` のクライアント共通化に伴うベンチマーク（更新チェックおよび多数ファイル取得の所要時間比較）
- [ ] `reqwest` の TLS バックエンドを `rustls` に変更した際の Windows / Android クロスビルド成否および APK サイズ差分の計測
- [ ] `setting_txt.rs` の `http_proxy` を実際の `reqwest::Client` ビルダーへ適用する際の仕様整理
