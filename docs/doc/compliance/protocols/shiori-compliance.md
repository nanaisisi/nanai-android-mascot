# SHIORI 規格対応仕様 (SHIORI Compliance)

- **言及規格の元ドキュメント・権利者・ライセンス**:
  - **SHIORI 仕様 / 各種サブシステム**:
    - **SHIORI/3.0 規格**: [ukatech/ukadoc-spec: shiori3](https://ukatech.shillest.net/ukadoc-spec/spec/shiori3/) - © UKADOC project (CC BY 4.0)
    - **里々 (SATORI)**: [ukatech/satori-docs](https://ukatech.shillest.net/satori-docs/) - © Kusigahama Yagi / SEIBIHAN (BSD 2-Clause License)
    - **YAYA**: [YAYA-shiori/yaya-docs](https://yaya-shiori.github.io/yaya-docs/) - (The Unlicense / Public Domain)
    - **華和梨 (KAWARI)**: [ukatech/kawari-docs](https://ukatech.shillest.net/kawari-docs/) - © KAWARI Development Team (BSD 2-Clause License)
  - **さくらスクリプト (Sakura Script)**: [ukatech/ukadoc-spec: さくらスクリプト](https://ukatech.shillest.net/ukadoc-spec/spec/sakura-script/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)
  - **伺か標準仕様 / ゴースト / シェル**: [ukatech/ukadoc-spec (UKADOC project)](https://ukatech.shillest.net/ukadoc-spec/) - © UKADOC project / Ukagaka Tech Team (CC BY 4.0)

Nanai Android Mascot における「SHIORI プロトコル」およびイベント通信規格への個別対応仕様です。

## 1. 概要と対応度

- **プロトコル規格**: SHIORI/3.0（および SHIORI/2.x エミュレーション）
- **対応度**: **95%**
- **主要実装ファイル**:
  - `crates/nam-wasm/src/shiori/shiori_protocol.rs`: SHIORI 3.0 リクエスト/レスポンス Rust 統一パーサー・モデル
  - `src-tauri/src/shiori/ffi/mod.rs`: ネイティブ SHIORI DLL 連携およびリクエストビルダー (`on_biff_*` / `on_update_*`)
  - `../../../src-tauri/src/shiori/dynamic/mod.rs`: ケースインセンシティブ VFS 探索、SHIORI 2.x 自動フォールバック・アダプター
  - `src-tauri/src/commands/shiori_lifecycle/mod.rs`: `VitreumRisum` (里々/satori.dll) 等の柔軟なゴーストロード処理
  - `../../../ui/ts/ghost/ghost.ts`: イベントパイプライン・キューイング制御

---

## 2. プロトコル対応詳細

| 項目 / 規格                         | 対象仕様                                   |  対応状況   | 実装詳細・動作仕様                                                                                                                                                                                                                   |
| :---------------------------------- | :----------------------------------------- | :---------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **SHIORI 3.0 プロトコル**           | `GET Version SHIORI/3.0`, `GET SHIORI/3.0` |  ✅ 対応済  | リクエストヘッダ（ID, Sender, Reference0..n）の構築とレスポンス（200 OK, 204 No Content, Value）の完全パース                                                                                                                         |
| **SHIORI 2.x プロトコル**           | `GET Sentence SHIORI/2.x` 等               |  ✅ 対応済  | SHIORI 3.0 エラー時に自動で 2.x プロトコル形式へトランスレート（変換）して再送し、3.0 応答へラップする自動フォールバック・アダプター完備                                                                                             |
| **Web Worker 実行**                 | 非同期サンドボックス実行                   |  ✅ 対応済  | UIスレッドをブロックしない Web Worker 内での非同期 SHIORI 実行                                                                                                                                                                       |
| **C/C++ SHIORI (里々/YAYA/華和梨)** | DLL / .so 動的実行                         | ✅ 完全対応 | Windows (32bit/64bit DLL: shiori-host32経由含む) および Linux/Android (.so) の動的ロードに対応。`VitreumRisum`（里々/satori.dll）等の互換性向上のため、ファイル名の大文字小文字を完全に吸収する VFS ケースインセンシティブ探索を完備 |

---

## 3. イベント対応詳細

| イベント名           | トリガー条件                 | 対応状況  | パラメータ (Reference) / 備考                                                                                                                                                                                                                      |
| :------------------- | :--------------------------- | :-------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OnBoot`             | ゴースト起動時               | ✅ 対応済 | Reference0: 起動シェル名。初回トークの再生                                                                                                                                                                                                         |
| `OnClose`            | 終了操作時                   | ✅ 対応済 | Reference0: 終了理由。終了トーク完了後にウィンドウ破棄                                                                                                                                                                                             |
| `OnFirstBoot`        | 初回インストール起動時       | ✅ 対応済 | 初回専用トークの再生                                                                                                                                                                                                                               |
| `OnGhostChanging`    | ゴースト切り替え開始時       | ✅ 対応済 | Reference0: 切替先さくら名, Reference1: manual/automatic, Reference2: 切替先ゴースト名, Reference3: 切替先パス。204/空応答時は `OnClose` へフォールバックし再生完了まで待機 |
| `OnGhostChanged`     | ゴースト切り替え完了時       | ✅ 対応済 | Reference0: 切替元さくら名, Reference1: 切替元終了スクリプト, Reference2: 切替元ゴースト名, Reference3: 切替元パス, Reference7: 現在シェル名。204/空応答時は `OnBoot` へフォールバック |
| `OnShellChanging`    | シェル着せ替え開始時         | ✅ 対応済 | Reference0: 切替先シェル名, Reference1: 切替元シェル名, Reference2: 切替先シェルパス。応答スクリプト再生完了後にシェル切替を実行 |
| `OnShellChanged`     | シェル着せ替え完了時         | ✅ 対応済 | Reference0: 現在シェル名, Reference1: 現在ゴースト名, Reference2: 現在シェルパス。応答スクリプトを再生 |
| `OnBalloonChange`    | バルーン切り替え時           | ✅ 対応済 | Reference0: 切替後バルーン名, Reference1: 切替後バルーンパス。`OnNotifySelfInfo` 送出後に発火し応答スクリプトを再生 |
| `OnMouseClick`       | キャラクタータップ/クリック  | ✅ 対応済 | Reference0: X, Reference1: Y, Reference3: キャラID(\0 or \1), Reference4: 部位名(head, bust等)                                                                                                                                                     |
| `OnMouseDoubleClick` | ダブルタップ/ダブルクリック  | ✅ 対応済 | 同上                                                                                                                                                                                                                                               |
| `OnSecondChange`     | 毎秒タイマー                 | ✅ 対応済 | ランダムトーク頻度計算、待機モーション制御                                                                                                                                                                                                         |
| `OnMinuteChange`     | 毎分タイマー                 | ✅ 対応済 | 時報トーク、バックグラウンド処理                                                                                                                                                                                                                   |
| `OnChoiceSelect`     | さくらスクリプト `\q` 選択時 | ✅ 対応済 | Reference0: 選択肢ID, Reference1: 選択肢テキスト                                                                                                                                                                                                   |
| `OnTranslate`        | スクリプト発話前             | ✅ 対応済 | ゴースト側で発話テキストを動的に翻訳・置換するためのパイプライン (`send_on_translate`)                                                                                                                                                             |
| `OnUpdate*`          | ネットワーク更新実行時       | ✅ 対応済 | OnUpdateProcessExec → OnUpdateBegin → OnUpdateReady → OnUpdate.OnDownloadBegin/OnMD5Compare* → OnUpdateComplete/Failure（Ref0 理由: none/changed/timeout/md5 miss/404/fileio、Ref3: ghost、Ref4: manual）。updates2.dau/updates.txt 差分取得実装済 |
| `OnUpdateCheck*`     | 更新チェックのみ実行時       | ✅ 対応済 | メニュー「ネットワーク更新チェックのみ」(U/C キー) 時。OnUpdateCheckComplete (Ref0: 総数 or none)、OnUpdateCheckFailure (Ref0: 失敗理由)                                                                                                           |
| `OnUpdateResult*`    | 更新実行後の一括結果通知     | ✅ 対応済 | 全更新終了後に OnUpdateResultEx → (スクリプト未返答なら) OnUpdateResult を送信。Reference0: (\1 区切り) 名前/種別/OK\|NG/件数または理由/失敗ファイル。チェックのみ時は OnUpdateCheckResult(Ex)                                                     |
| `OnBIFF*`            | メールチェック実行時         | ✅ 対応済 | OnBIFFBegin → POP3/アカウントチェック → OnBIFFComplete (Ref0: 통수, Ref1: サイズ, Ref2: アカウント名) / OnBIFF2Complete (ヘッダ情報付) / OnBIFFFailure (理由: connect/login等) 送信パイプライン完備                                                |
