# 検証対象ゴースト一覧・方針（Verification Target Ghosts）

本ドキュメントは、`nanai-android-mascot` における互換性・動作・性能検証の対象となるゴーストを **SHIORI エンジン別** に整理し、公式・標準テンプレート系から著名な公開ゴースト、高負荷ベンチマークまでの具体例、検証観点、および配置・権利境界を定義します。

関連ドキュメント:

- [shiori-support-design.md](../architecture/shiori-support-design.md)（SHIORI 一覧・優先度・SAORI 互換設計）
- [spec-implementation-and-assurance-plan.md](./spec-implementation-and-assurance-plan.md)（Phase C: 仕様検証ゴースト＆自動 E2E ハーネス）
- [deferred-implementation-plan.md](../roadmap/deferred-implementation-plan.md)（Phase 6: `#284` 多様なゴースト・SHIORI 安定化）
- [v0.3.0-release-plan.md](../roadmap/v0.3.0-release-plan.md)（`v0.3.0` と `v0.4.0` 以降の境界）
- [high-load-ghost-optimization-study.md](../../proposals/studies/high-load-ghost-optimization-study.md)（高負荷ゴースト互換・最適化目標）

---

## 1. 基本方針と権利・配置境界

1. **段階的な検証範囲の拡大**:
   - 常時実行する自動スモーク・CI 検証は本体同梱の基準ゴースト（`mock_nanai`）および Conformance Ghost を中心に行う。
   - 将来的な実互換性検証（Phase 6 / `#284` / `v0.4.0` 以降）の対象として、各 SHIORI の**公式・標準テンプレート系ゴースト**および**著名・代表的な公開ゴースト**を系統的に位置づける。
2. **第三者著作物の非同梱原則**:
   - 公式ゴースト・著名ゴースト・外部検証用ゴーストは第三者著作物であるため、**本リポジトリへコミット・配布同梱しない**。
   - Git 管理およびアプリ同梱対象は引き続き `assets/ghost/mock_nanai/` のみとし、検証用の外部ゴーストは各配布元の利用規約に従ったうえで `.gitignore` 管理外のローカル環境（`assets/ghost/<ghost_dir>/` 等）へ開発者が手動配置して検証する（参照: [local-reference-and-test-spec](../../ssp-spec/external-specs/local-reference-and-test-spec/index.md)）。
3. **仕様への還元原則**:
   - 外部ゴースト検証で見つかった互換不具合は個別ワークアラウンドに留めず、UKADOC / SSP 仕様に照らして原因を一般化し、可能な限り `mock_nanai`・Conformance Ghost または単体／統合テスト（L2〜L3）へ回帰テストとして取り込む。

---

## 2. SHIORI 別 検証対象サマリー

| SHIORI 系統 | Nanai 対応優先度 | 実行経路（Windows / Android） | 主な検証対象ゴースト（代表例） | 配布・管理 |
| :--- | :--- | :--- | :--- | :--- |
| **YAYA** (`yaya.dll`) | Tier 1（最優先） | DLL 直接＋内蔵検証 / 同梱 `libyaya.so` | `Emily/Phase4.5`、`紺野ややめ`、`とらふぃっく☆とれいん`、`Taromati` / `Taromati2`、`SHIORIES`、`ssp_doom` | 非同梱（ローカル手動配置） |
| **里々** (`satori.dll`) | Tier 1（最優先） | DLL 直接＋内蔵検証 / 同梱 `libsatori.so`＋`ssu` シム | `mock_nanai`（同梱基準）、`ポストと狛犬`（`Ｒポストと狛犬` / `POST_and_KOMAINU_V2`）、`SHIORIES`（里々版） | `mock_nanai` のみ同梱、他は非同梱 |
| **華和梨** (`shiori.dll`) | Tier 1（優先） | DLL 直接＋内蔵検証 / 同梱 `libkawari.so` | 華和梨公式サンプル、`OpenKEEPS` / `KLAFT` / `FUDS` 系テンプレート、`CLDSP2+` | 非同梱（ローカル手動配置） |
| **Pasta** (`pasta_shiori`) | 対応済み（非 Windows Rust 組込） | DLL 直接 / Rust 組込 | `hello-pasta`（公式サンプル） | 非同梱（ローカル手動配置） |
| **湊 (`Minato`)** | Tier 2（Rust 統合候補） | DLL 直接・Rust 組込候補 / Rust 組込・`.so` | 公式サンプル・ベータ版ゴースト（`.mnt`） | 非同梱（ローカル手動配置） |
| **蒼空 (`aosora-shiori`) / `powershiori`** | Windows のみ互換 | DLL 直接 / 非対応通知＋フォールバック | 蒼空公式デモ（`demo.nar`）、`ukatech/powershiori` サンプル | 非同梱（ローカル手動配置） |
| **旧文 (`AYA4`/`AYA5`)・美坂・独自 DLL 等** | Windows のみ互換 / 互換代替 | `shiori-host32`・DLL 直接 / 非対応通知（AYA5 は YAYA 代替検討） | `さくら` / `まゆら` 系、`奈留`、`せりこ`、`毒子`、`木村屋安子` / `黒姉` 系などの歴史的定番作（配布版により採用 SHIORI が異なる） | 非同梱（ローカル手動配置） |
| **コミュニティ OSS（Lua / JS / Python / .NET）** | Tier 3・調査対象 | DLL 直接・WebView JS 連携 / エンジン別 | `kagari_shiori`、`kotori`、`quickshiori`、`nashi-shiori-studio-2`、`dnproxy`、`phiori` の各公式サンプル | 非同梱（ローカル手動配置） |
| **WASM / JS SHIORI** | クロスプラットフォーム共通 | WebView (V8) WASM / JS 隔離実行 | Conformance Ghost（計画中・プロジェクト内作成） | プロジェクト管理 |

---

## 3. SHIORI 別 具体例と重点検証観点

### 3.1 YAYA（`Yet Another AYA` / `yaya.dll`）

現役シェアが最も大きく、SSP 標準ゴーストから高負荷ゲーム移植まで幅広い表現をカバーする最優先検証領域。

| ゴースト名 | 区分 | 特徴・文字コード・構成 | 重点検証観点 |
| :--- | :--- | :--- | :--- |
| `Emily/Phase4.5`（`emily4`） | SSP 公式同梱 | `yaya.dll` / Shift_JIS / 3 キャラ（Emily・Teddy・Emilio `/ \p[2]`）・専用バルーン `Balloon for Emily/P4`・着せ替え・RSS | 複数スコープ表示と同期、`OnNotifySelfInfo` / `OnBalloonChange` のバルーン名連携、特殊マーカー（`\_b[...]`）、環境変数・単語辞書、オーナードローメニュー |
| `紺野ややめ`（はろー YAYA わーるど / YAYA 新テンプレート） | 公式・定番テンプレート | 現行 YAYA 標準辞書・メニュー・選択肢・入力系・着せ替え | YAYA 32bit/64bit DLL および Android `libyaya.so` の基準動作、SHIORI/3.0 基本イベント往復、選択肢・InputBox |
| `とらふぃっく☆とれいん`（`DE10_3001`） | SSP 作者作・著名定番 | `yaya.dll` / UTF-8 / ラーシェ・ティセ / 推奨バルーン `てつどう！` / 多要素 SERIKO・豊富な切替反応 / SSP 拡張ネットワーク疎通確認・診断ツール群（`ping` / `traceroute` / MTU / `nslookup` / `http-get` / `saori/iptools.dll`） | UTF-8 辞書、`surfaces.txt` 複雑アニメーション・透過・PNA 合成、`OnGhostChanging` 切替反応、推奨バルーン連携、SSP 拡張ネットワーク診断コマンド群（ICMP・TTL・DF フラグ・DNS・非同期 HTTP）、`OnNetworkStatusChange` / `OnNetworkHeavy`、Windows 専用 SAORI（`iptools.dll`）連携および非 Windows 境界 |
| `Taromati` / `Taromati2`（橘花＆斗和） | 著名・高機能会話系 | 時間経過・関係性変化・複雑な条件分岐・長文会話・状態データ | 長期状態保持とセーブデータ互換、複合イベント発火、長文バルーンの改行・スクロール・フォント描画 |
| `SHIORIES`（YAYA 版） | 著名・システム系 | SHIORI 擬人化キャラクターによるシステム・仕様寄り対話構成 | SHIORI 情報取得、システムイベント・拡張通知の整合確認 |
| `ssp_doom`（伺か DOOM） | 高負荷ベンチマーク | 7〜15+ FPS ゲームループ・低解像度拡大・別スコープステータス描画・BGM＋SE 多重再生 | 高頻度 SHIORI 往復の低遅延化、画像デコード／描画転送、ニアレストネイバー拡大補間、`OnKeyPress` / `OnMouseMove` 非ブロッキング処理 |

#### 特記: `とらふぃっく☆とれいん`（`DE10_3001`）のネットワーク疎通確認・診断機能

SSP 作者（ばぐとら研究所）制作ゴーストである `とらふぃっく☆とれいん` は、一般ゴーストではほとんど使われない SSP 独自の尖ったネットワーク拡張タグ・イベントと専用ネイティブ SAORI を実用メニューとして実装しており、**ネットワーク系 SSP 拡張仕様および OS 境界フォールバックの好適な検証対象**となる。

- **SSP 独自 `\![execute,...]` ネットワーク診断コマンドと非同期進捗イベント**:
  - **疎通確認（`ping`）**: `\![execute,ping,--host=...,--count=...,--timeout=...,--size=...,--event=...]` の実行と、`OnPingProgress` / `OnPingComplete`（および指定イベント名ベースの進捗・完了イベント）における `CHR(1)` 区切り結果・RTT 集計・リアルタイム再描画
  - **経路調査（`traceroute`）**: `\![execute,ping,...--ttl=1..32]` を段階的にインクリメントしてホップ別遅延・TTL 超過（`EXPIRE`）応答を逐次表示し、途中中断や結果からの DNS / Whois 連鎖呼び出しを行う構成
  - **MTU 調査（Path MTU 相当）**: `\![execute,ping,...--size=...,--df=true]`（Don't Fragment フラグ付き ICMP Echo）の二分探索による最大伝送単位測定
  - **名前／IP 調査（`nslookup`）**: `\![execute,nslookup,--host=...,--event=...]` の正引き・逆引きおよび完了／失敗イベント（`*Complete` / `*CompleteFailure`）
  - **非同期 HTTP 取得（`http-get`）**: `\![execute,http-get,...,--async=...,--file=...,--nodescript]` によるグローバル IP 取得・定期ステータス取得（`var/` 配下ファイル保存＋完了／失敗イベント）
- **OS ネットワーク状態イベント**:
  - `OnNetworkStatusChange`（`online` 状態・`CHR(1)` 区切り自 IP リスト）および `OnNetworkHeavy` の通知整合
- **専用ネイティブ SAORI（`saori/iptools.dll`）とプラットフォーム境界**:
  - `flushdns`（DNS キャッシュ削除）、`ipwhois_async`（`hwnd` 連携による非同期 Whois 調査）、`ras_enum` / `ras_dial` / `ras_hangup`（ダイヤルアップ／VPN 操作と非同期ステータス通知）を使用
  - Windows 環境では SAORI 呼び出し・ウィンドウハンドル連携・ICMP オプション（TTL / DF フラグ）の実動作を確認し、Android などの非 Windows 環境では OS 権限制約（raw ICMP・RAS・Windows DLL 非対応）を踏まえた安全なエラー返却・代替／非対応フォールバックの検証ケースとして扱う

### 3.2 里々（`Yet Another SATORI` / `satori.dll`）

本体同梱ゴーストの基準エンジンであり、国内個人制作ゴーストの採用数が極めて多い最優先検証領域。特に `ssu` 連携とケースインセンシティブ VFS の再現が重要。

| ゴースト名・系統 | 区分 | 特徴・文字コード・構成 | 重点検証観点 |
| :--- | :--- | :--- | :--- |
| `mock_nanai`（`assets/ghost/mock_nanai/`） | 本体同梱・基準ゴースト | `satori.dll` / Shift_JIS / `ちぇっか`（`\0`）・`てすた`（`\1`） | CI 自動スモーク・リリース QA の基準。起動・初回発話・つつき・メニュー・バルーン描画・終了の垂直貫通 |
| `ポストと狛犬`（`Ｒポストと狛犬` / `POST_and_KOMAINU_V2` 等） | 公式・定番テンプレート | `satori.dll` + `ssu` 連携 / Shift_JIS 版および Unicode メンテナンス版 | 里々標準辞書構文、自動改行・ウェイト展開、`ssu` シム（Android / 非 Windows）、セーブデータ保持（`satori_savedata.txt`） |
| `SHIORIES`（里々移植版） | 著名・システム系 | 里々構成での複数イベント・システム参照 | 里々辞書・イベント応答と YAYA 版との挙動比較 |
| 著名な里々製公開ゴースト群（日常会話・着せ替え・3 人以上系） | 実運用互換 | 大文字小文字混在ファイルパス、多層着せ替え（`bind`）、独自 `ssu` / SAORI 併用 | VFS 大文字小文字吸収、着せ替え状態復元、Android `libsatori.so`＋`ssu` シムでの実互換性 |

### 3.3 華和梨（`KAWARI` / `shiori.dll`）

Phase 7（`kawari.ini`）から Phase 8 / 9（`kawarirc.kis`）までの構成差、KIS スクリプト、連想配列・集合演算、SAORI 連携および高負荷用途を検証する領域。

| ゴースト名・系統 | 区分 | 特徴・文字コード・構成 | 重点検証観点 |
| :--- | :--- | :--- | :--- |
| 華和梨公式サンプル / ミドルウェア系テンプレート（`OpenKEEPS` / `KLAFT` / `FUDS` 等） | 公式・定番枠組み | `shiori.dll` / `kawarirc.kis` / `kawari.ini` / 単語・会話辞書分離・KIS | Phase 7/8/9 の起動差異吸収、KIS 評価・外部辞書ロード、どこいつ型学習・SAORI 呼び出し、Android `libkawari.so` 動作 |
| `CLDSP2+` | 高負荷ベンチマーク | `shiori.dll` + `kawarirc.kis` / UTF-8 / `shiori.cache,0` / FMDSP 風サウンドプレイヤー | `\![sound,...]` 連続再生・再生位置／スペクトラム連携、高頻度イコライザ描画、同期タイマー、`system.*` プロパティ高速応答 |
| 華和梨製クラシック名作・どこいつ系公開ゴースト | 著名・実運用互換 | 黎明期〜定番の連想配列・学習辞書・SAORI 併用構成 | SHIORI/2.x〜3.0 互換、Shift_JIS 辞書、長期学習データの永続化 |

### 3.4 Rust 組込・次世代 SHIORI（Pasta / 湊 / 蒼空 / `powershiori`）

| SHIORI | 検証対象ゴースト例 | 対応範囲 | 重点検証観点 |
| :--- | :--- | :--- | :--- |
| **Pasta** | `hello-pasta`（公式サンプル） | Windows / Android 共通（Rust 組込 `PastaShioriEngine`） | `pasta.toml` 自動判定、日本語 Pasta DSL → Lua 実行、DLL なし環境（Android 含む）での一貫動作 |
| **湊（`Minato`）** | 公式サンプル・ベータ版ゴースト | Windows DLL / Rust 統合候補 | `.mnt` 単一ブロック記法の自動判定・ロード、将来的な Rust 組込・`.so` 実行検証 |
| **蒼空（`aosora-shiori`）** | 公式デモゴースト（`demo.nar`） | Windows のみ互換 | 32bit/64bit DLL プロキシ実行、里々風トーク＋JS 風関数記法の応答、Android での未対応通知＋フォールバック |
| **`powershiori`** | `ukatech/powershiori` サンプル | Windows のみ互換 | `.dic.ps1` 自動判定、Windows PowerShell DLL 実行、Android での未対応通知＋フォールバック |

### 3.5 レガシー SHIORI（旧文・美坂・独自 DLL）・コミュニティ OSS・WASM / JS

歴史的な定番ゴーストには配布時期や派生版によって採用 SHIORI（華和梨・旧文/AYA4・AYA5・美坂・里々・独自 C++ DLL 等）が分かれる作品が多いため、レガシー互換・表現互換の横断検証枠としても整理する。

| SHIORI / 区分 | 検証対象ゴースト例 | 重点検証観点 |
| :--- | :--- | :--- |
| **旧文（`AYA4` / `AYA5`）・美坂（`Misaka`）・独自 DLL 含む歴史的定番系** | `さくら`（御影さくら＆うにゅう） / `まゆら` 系、`奈留`（一年後の奈留 等）、`せりこ`、`毒子`（THE TOXIC WALTZ 系）、`木村屋安子` / `黒姉` 派生・フリーシェル活用系 | `shiori-host32` 経由の 32bit 旧 DLL ロード、AYA5 の YAYA 互換代替、旧書式 `descript.txt` / `surfaces.txt`・Shift_JIS 資産、SERIKO 連続アニメーション・部位連動描画、フリーシェル差し替え・未定義サーフェス耐性 |
| **コミュニティ OSS SHIORI**（`kagari_shiori` / `kotori` / `quickshiori` / `nashi-shiori-studio-2` / `dnproxy` / `phiori`） | 各リポジトリの公式サンプル・テストゴースト | Windows DLL プロキシ互換（Lua / .NET / Python）、WebView JS 連携可能性（`quickshiori` / `nashi-shiori-studio-2`）、非対応環境での安全なフォールバック |
| **WASM / JS SHIORI** | Conformance Ghost（計画中・プロジェクト内作成） | WebView (V8) 上での `*.wasm` / `*.js` 隔離実行、主要タグ・バルーン `descript`・サーフェス合成・当たり判定・着せ替え・選択肢・異常系の L3〜L4 自動 E2E |

---

## 4. 共通検証チェック観点

いずれの SHIORI・ゴーストを実機確認する場合も、以下の観点を共通基準として点検する。

| 観点 | 主な確認項目 |
| :--- | :--- |
| SHIORI 判定・ライフサイクル | エンジン自動判定（`descript.txt`・辞書特徴・DLL）、32bit/64bit プロキシ、Android `.so`/Rust 組込/フォールバック、起動（`OnBoot` / `OnFirstBoot`）・終了待機・ゴースト切替（`OnGhostChanging`）、セーブデータ保持 |
| サーフェス・当たり判定 | `surfaces.txt` 解析、PNA / クロマキー透過、SERIKO アニメーション、着せ替え（`bind`）、3 人目以降（`\p[2]`）、当たり判定（`collision` / `collisionex`）と透過クリックスルー |
| バルーン・メニュー・UI | 推奨バルーン適用、`descript.txt` の座標・色・フォント・縦書き設定反映、マーカー・選択肢・アンカー、オーナードローメニュー、縦ボーダー制限と追従 |
| SAORI / 外部連携 | `ssu`・`iptools.dll` ほか主要 SAORI 呼び出し、`OnNotifySelfInfo` 等の Reference 整合、InputBox、SSP ネットワーク拡張（`\![execute,ping]` / `nslookup` / `http-get`・`OnNetworkStatusChange`）、SSTP / FMO / Communicate、`.nar` 導入・ネットワーク更新（`updates2.dau` / `updates.txt`） |
| プラットフォーム差分 | Windows（x64 / ARM64）、Android（インアプリ表示・オーバーレイ表示・バックグラウンド音声）、非 Windows 環境での挙動差 |

---

## 5. 発見課題の記録・還元フロー

1. **仕様不備・未対応の切り分け**:
   - UKADOC / SSP 仕様に対する未実装・破損 → `#250`（Broken spec support）または該当 `docs/spec/` 項目へ反映する。
   - 特定ゴースト／SHIORI 起因の互換不具合 → `#284`（Improve any ghost and shiori）または `#308`（Consider any shiori）・個別 Issue へ起票する。
   - 描画・非同期・音声の性能課題 → `#356` / `#357` または [high-load-ghost-optimization-study.md](../../proposals/studies/high-load-ghost-optimization-study.md) へ集約する。
2. **知見と回帰テストの蓄積**:
   - 規格解釈の落とし穴や実ゴースト起因の再発防止知見は [ukadoc-spec-conformance-lessons.md](../../compliance/ukadoc-audit/ukadoc-spec-conformance-lessons.md) に記録する。
   - 修正完了後は、外部ゴースト依存にならない最小再現ケースを単体テスト・統合テスト・`mock_nanai` / Conformance Ghost へ追加し、CI で継続防御する。
3. **一覧の保守**:
   - 各 SHIORI で 64bit DLL・縦書きバルーン・大型着せ替え・プラグイン連携など特定仕様の検証に適した公開ゴーストが確認できた場合は、配布可否・権利境界と実際の採用 SHIORI を確認したうえで該当セクションへ追記する。
