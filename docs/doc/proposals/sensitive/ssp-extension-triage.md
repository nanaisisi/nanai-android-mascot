> **[方針見直し済・段階実装対象]** 本ドキュメントは、SSP 拡張機能（`ukadoc-ssp/functions` 等）の実装優先度と OS 差（プラットフォーム区分）の整理方針を定義します。`ukadoc-ssp/functions` 配下の機能群は切り捨てず、優先度とプラットフォーム適応方針を定めて段階的に実装対象として扱います。個別仕様ファイルの `- **プラットフォーム**:` および `- **除外理由**:` 規約は [strict-code-verification-system.md](../../developer/release-and-ops/strict-code-verification-system.md)、全体ロードマップは [deferred-implementation-plan.md](../../developer/roadmap/deferred-implementation-plan.md) を参照してください。

# Phase E: SSP 拡張機能（`ukadoc-ssp/functions`）仕分け・実装方針

本ドキュメントは、[spec-implementation-and-assurance-plan.md](../../developer/planning/spec-implementation-and-assurance-plan.md) の Phase E に基づき、[ukadoc-ssp/functions](../../../spec/ukadoc-ssp/functions/README.md) 配下の拡張機能群について、実装優先度および OS 差（`全OS共通` / `Desktop専用` / `OS代替仕様`）の設計方針を整理する。

## 1. 機能カテゴリ別仕分け表

| カテゴリ | 分類 | プラットフォーム区分 | 優先度 | 方針・備考 |
| :--- | :--- | :--- | :--- | :--- |
| `explorer` | 実装対象 | `全OS共通` | P1 | ゴースト/シェル/バルーン一覧・切替・詳細確認の統合エクスプローラとして実装 |
| `option` | 実装対象 | `OS代替仕様` | P1 | 設定 UI（表示・音声・開発者設定・接続設定）を垂直スライスで段階実装。OS 固有項目はプラットフォーム別に切替 |
| `shortcut` | 実装対象 | `Desktop専用` | P1 | `Ctrl+Shift+F10` / `F12` / `D` / `Ctrl+L` 等のデスクトップショートカットと統合（Android はタッチ/メニュー操作で代替） |
| `windowmode` | 実装対象 | `Desktop専用` / `OS代替仕様` | P2 | デスクトップではウィンドウモード切替、Android では単一オーバーレイへ適応 |
| `calendar` | 実装対象（強化方針） | `OS代替仕様` | P2 | [deferred-implementation-plan.md](../../developer/roadmap/deferred-implementation-plan.md) Phase 6（`#296`）に整合。Desktop は専用常駐ウィンドウ・カレンダースキン連携へ強化し、Android はインアプリ UI / 代替表現で対応 |
| `speech-synthesis` | 実装対象（OS 代替仕様） | `OS代替仕様` | P2 | OS ネイティブ TTS（Web Speech API / Android `TextToSpeech`）へ委譲 |
| `speech-recognition` | 実装対象（OS 代替仕様） | `OS代替仕様` | P3 | OS ネイティブ音声認識（Android `SpeechRecognizer` 等）へ任意連携 |
| `archiveviewer` | 実装対象（長期・低優先） | `全OS共通` | P3 | `.nar` / `.zip` 導入展開を先行し、VFS 内部ファイルの閲覧・展開・作成ビューア UI も段階的に実装 |
| `pictureviewer` | 実装対象（長期・低優先） | `全OS共通` | P3 | サーフィス・画像アセットのプレビュー・拡大縮小・透過表示等のビューア UI を段階的に実装 |
| `sspim` | 実装対象（長期・低優先） | `OS代替仕様` | P3 | UI 名は `NAMメッセンジャ`（`namim`）とし、通信プロトコル（IP Messenger 互換 UDP/TCP 2425・さくらスクリプト送受信）およびコマンド識別子は `sspim` 互換を維持。Android は同一 Wi-Fi LAN 探索と保存先（アプリ内/Downloads/SAF）へ読み替え |
| `other` | 実装対象（段階優先） | `全OS共通` / `Desktop専用` | P2〜P3 | 開発者パレット・スクリプトログ等のデバッグ支援を先行し、その他機能も順次対応 |

## 2. 関連設定・低優先仕様の境界メモ

- **配信ツール連携（`ukadoc-ssp/config/streamingtool*`）**: デスクトップ配信環境向け設定のため `Desktop専用` として扱い、v0.3.0 時点では低優先バックログとする（将来不要と確定した場合のみ `SSP固有方針外` へ移行）。
- **外部アプリ連携（`ukadoc-ssp/config/extprog*`）**: ファイラー・メーラ等の外部実行設定は `Desktop専用`（Android は OS 標準 Intent 連携へ代替）。
- **新規 `ukadoc-spec` ネットワーク/入力系（`RDAP` / `Whois` / `network connect` / `gamepad`）**: クロスプラットフォーム実装可能な公式標準規格のため対象外にはせず、低優先の実装バックログとして維持する（ただし `caption_*` / `notes_*` の補足ドキュメントは `非実装ドキュメント` として `➖ 対象外` に分別）。

## 3. Phase E 垂直スライス実装順

1. **開発者パレット・スクリプトログ**: 当たり判定可視化、サーフェステスト、SHIORI/さくらスクリプトログ確認。
   - 補足: 開発者パレット内の `open-script-input`（スクリプト入力）・`virtual-time-change`（現在時刻の仮想的変更）・`seriko-inspector`（SERIKO Inspector）はバルーンの inputbox / 専用ダイアログ系に依存するため、一旦保留（後続対応）とする。
2. **設定 UI・ショートカット**: `option` / `shortcut` の主要項目を UI から操作・永続化。
3. **エクスプローラ・ウィンドウモード・カレンダー**: ゴースト/シェル/バルーン切替 UI、ウィンドウ状態管理、および専用カレンダーウィンドウの段階強化。
