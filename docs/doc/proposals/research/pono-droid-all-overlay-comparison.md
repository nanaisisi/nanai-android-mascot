> **AI 関与について**: このドキュメントは Antigravity の支援により作成されました。公開情報（リポジトリ構成・作者解説等）および本リポジトリ内の設計文書をもとに比較整理した調査メモであり、設計方針の最終決定を行うものではありません。未確認の実装細部は推測で埋めず「未確認」と明記しています。

# pono-droid の「全部オーバーレイスタイル」と Nanai Android Mascot の比較検討

- **参照プロジェクト・権利表記**:
  - **pono-droid（pono どろいど）**: [ukagaka-irono/pono-droid](https://github.com/ukagaka-irono/pono-droid) / 解説記事・ドキュメント（[ukagaka-irono.github.io](https://ukagaka-irono.github.io/)） - 伺々 彩乃 氏
  - **伺か標準仕様 / SSP 拡張仕様**: [ukatech/ukadoc-spec](https://ukatech.shillest.net/ukadoc-spec/) / [ukatech/ukadoc-ssp](https://github.com/ukatech/ukadoc-ssp) - © UKADOC project (CC BY 4.0) / C.Ponapalt / DOIchan!

本ドキュメントは、Android 向け伺かベースウェアの先行実装である **pono-droid** が採用する「**全部オーバーレイスタイル**（マスコット表示・対話をシステムオーバーレイ全面へ集約する設計）」と、**Nanai Android Mascot (NAM)** の現行および検討中の Android アーキテクチャを比較し、NAM の設計判断へ還元すべき知見と差異を整理する。

関連ドキュメント:

- [baseware-comparison-plan.md](./baseware-comparison-plan.md) - 既存ベースウェア比較検討 計画・目次
- [android-window-architecture.md](../sensitive/android-window-architecture.md) - Android ウインドウアーキテクチャおよびオーバーレイ提供方式の検討・計画（案 1〜案 5）
- [android-native-overlay-study.md](../sensitive/android-native-overlay-study.md) - Android オーバーレイ ネイティブ化案 検討書（案 3〜案 4 詳細）
- [android-overlay-return-to-app-study.md](../sensitive/android-overlay-return-to-app-study.md) - Android オーバーレイからアプリ画面へ戻る導線の検討書
- [android-unified-overlay.md](../../nam-spec/android-unified-overlay.md) - Android 全キャラ単一ウインドウ統合表示および連続性仕様（`#319`）
- [window-design.md](../../developer/design-ui/window-design.md) - 従来の Single Container ウインドウ設計

---

## 1. 両アプローチの構造定義

### 1.1 pono-droid の「全部オーバーレイスタイル」

公開情報およびプロジェクト構成から整理される `pono-droid` の特徴は、**マスコットの表示・対話面をすべて Android のシステムオーバーレイ（`WindowManager` / `TYPE_APPLICATION_OVERLAY`）上へ集約し、アプリ本体（Activity）を管理・設定専用へ割り切る**点にある。

- **表示・操作の場をオーバーレイへ一本化**: ホーム画面や他アプリの上に常駐するオーバーレイ上でキャラクターを直接タップ・ドラッグ・長押し（メニュー呼び出し）する前提であり、アプリ内の設定画面等ではマスコットへのタッチ操作を行わない。
- **ネイティブ `WindowManager` による要素別ウィンドウ管理**: キャラクターとバルーン（吹き出し）を別々のオーバーレイウィンドウとして分離管理し、Android 特有の「ウィンドウ矩形内の透明ピクセルが背面アプリへのタッチを遮断する」問題に対処している。
- **Android ネイティブ中心のモジュール構成**: Android UI と `WindowManager` 制御を担う `app` モジュール、さくらスクリプト・サーフェス・SHIORI 連携等を担う Kotlin コア（`baseware`）、C/C++ 連携の SHIORI 実行環境（YAYA 等）で構成される。

### 1.2 Nanai Android Mascot (NAM) の現行／検討中スタイル

NAM は **Windows / Android / Web のクロスプラットフォーム共有（Tauri v2 + Rust コア + Web UI）** と **SSP 互換の維持** を軸にしており、Android では以下の構造を前提としている。

- **デュアルモード（`InAppStage` / `SystemOverlay`）**: `SYSTEM_ALERT_WINDOW` 未許可時やアプリ内表示時は `MainActivity`（単一 Tauri WebView）の `InAppStage` で動作し、許可・稼働時は `NanaiForegroundService` による `SystemOverlay` へ移行する。切替時には最小状態スナップショット（`#319`）で座標比率・サーフェス・バルーン状態を引き継ぐ。
- **オーバーレイ対象とメインウィンドウ対象の境界分離**: [android-window-architecture.md](../sensitive/android-window-architecture.md) で定めたとおり、案 1〜案 4 のいずれを採る場合でも、オーバーレイ面は「キャラクター・バルーン・SSP コンテキストメニュー」の 3 要素に限定し、設定・エクスプローラー・開発パレット・入力ダイアログ等の非メニュー独立ウィンドウは `MainActivity`（Tauri WebView）へ集約する。
- **オーバーレイ実装方式の段階的検討（案 1〜案 4）**: 既存 Web UI をそのまま活かす WebView オーバーレイ（案 1・案 2）、キャラやメニューのみ軽量ネイティブ化するハイブリッド（案 3・案 3'）、オーバーレイ 3 要素をすべて Kotlin View 化するフルネイティブ（案 4）を比較検討中である。

### 1.3 アーキテクチャ構造の対比図

```mermaid
flowchart LR
    subgraph PD["pono-droid: 全部オーバーレイスタイル"]
        PD_Act["App Activity (ゴースト一覧・設定専用)"]
        PD_Core["Kotlin baseware + Native SHIORI"]
        PD_Char["Overlay: キャラ窓 (Native View)"]
        PD_Bal["Overlay: バルーン窓 (Native View)"]
        PD_Menu["Overlay: メニュー (長押し起動)"]
        PD_Act --> PD_Core
        PD_Core --> PD_Char
        PD_Core --> PD_Bal
        PD_Core --> PD_Menu
    end

    subgraph NAM["NAM: デュアルモード + 段階的オーバーレイ構成"]
        NAM_Act["MainActivity / Tauri WebView (管理画面 + 未許可時 InAppStage)"]
        NAM_Core["Rust Core (SHIORI / nanai-surface / VFS)"]
        NAM_Ov["NanaiForegroundService (SystemOverlay: 案1〜4で選択)"]
        NAM_Act <-->|"Tauri IPC / 連続性スナップショット (#319)"| NAM_Core
        NAM_Core <-->|"JNI / Bridge"| NAM_Ov
        NAM_Ov -.->|"設定・復帰導線"| NAM_Act
    end
```

---

## 2. 多角比較マトリクス

| 比較軸 | pono-droid（全部オーバーレイ・ネイティブ型） | NAM 現行 / 案 1〜2（WebView 併用・デュアルモード） | NAM 案 3'〜4（オーバーレイ面ネイティブ化＋Tauri 管理画面） |
| :--- | :--- | :--- | :--- |
| **実行・描画基盤** | Android ネイティブ（Kotlin + `WindowManager` + C/C++ SHIORI） | Tauri v2 + Rust コア + WebView（HTML/CSS/TS） | Rust コア + オーバーレイは Kotlin View、管理画面は Tauri WebView |
| **マスコット表示の場** | システムオーバーレイへ一本化（アプリ内ステージなし） | `InAppStage`（Activity 内）と `SystemOverlay` の二重モード | 同左（権限許可時はオーバーレイ専任、未許可時は `InAppStage`） |
| **ウィンドウ分割方針** | キャラ・バルーン等を独立オーバーレイ窓として分離管理 | 案 1 は単一統合 WebView + 動的矩形、案 2 は 2〜3 WebView 上限 | キャラ・メニュー・バルーンを最小矩形の独立ネイティブ窓（またはキャラ統合） |
| **透明領域・背面透過（Android 12+）** | 独立窓＋最小矩形により背面アプリへのタッチ透過を確保しやすい | 案 1 は発話/メニュー時の外接矩形内余白が背面タッチを遮断、案 2 は改善するが RAM 増 | 全要素を最小矩形で配置でき、Android 12+ 背面透過に最も適合 |
| **オーバーレイ権限未許可時の動作** | 権限付与が実質必須（未許可時のアプリ内操作は想定外） | `InAppStage` でそのまま動作可能（オンボーディング・安全弁あり） | 同左（`MainActivity` の既存 WebView がフォールバックとして機能） |
| **管理画面とオーバーレイの往来** | Activity は設定・一覧専用で責務が単純 | 状態引き継ぎ（`#319`）や復帰導線（BAL 対策・通知・メニュー項目）の設計が必要 | 同左（ただし常駐ループを Rust 側へ独立させれば復帰時の再構築負担は軽減） |
| **SSP 互換メニュー（オーナードロー等）** | モバイル向けメニュー構成（`menu.*.bitmap` 完全互換の扱いは未確認） | 既存 `menu-iframe.html` 流用で SSP 2.x・`menu.*.bitmap` を維持（ただし WebView 起動ラグやサブメニュー枠制約あり） | Rust 側で項目ツリーと `menu.*.bitmap` を解決し、Kotlin `Canvas` で即時・外タップ閉鎖対応のメニューを描画 |
| **常駐メモリ・LMK 耐性** | 良好（WebView 非依存のため常駐 RAM を抑えやすい） | 中〜高（WebView 1 窓で 60〜100MB、2〜3 窓で 120〜220MB 超・レンダラー単独停止リスク） | 非常に良好（案 4 で常時 10〜25MB 目安・WebView 常駐 0 個） |
| **クロスプラットフォーム共有** | Android 特化（他 OS との UI 共有は前提としない） | Windows / Android / Web で UI 資産をほぼ 100% 共有 | 描画層のみ Android 独自だが、仕様解釈・合成・SHIORI は Rust クレートで共有 |
| **実装・保守コストの所在** | Android ネイティブ描画と SHIORI 移植に集中 | Service 内 WebView IPC ブリッジ・二重モード同期・レンダラー生存管理 | オーバーレイ 3 要素の Kotlin 表示層追加（Rust 共通化でロジック重複を抑制） |

---

## 3. 全部オーバーレイスタイルの長所とトレードオフ

### 3.1 長所（pono-droid スタイルが優れる点）

1. **状態遷移と責務の単純さ**: 「マスコットは常にオーバーレイ、Activity は常に設定・一覧」と割り切ることで、NAM が抱えている `InAppStage` ↔ `SystemOverlay` 間の座標比率変換、連続性スナップショット（`#319`）、二重描画抑止、Activity 復帰時の再表示制御といった複雑な同期問題が構造的に発生しない。
2. **Android OS の制約に対する素直さ**: Android の `WindowManager` はウィンドウ単位でタッチ配送を判定するため、ネイティブ View でキャラとバルーンを別ウィンドウとして最小矩形配置する方式は、Android 12+（API 31+）の Untrusted Touch 制限や背面アプリ操作との両立において最も破綻が少ない。
3. **常駐安定性と軽量性**: オーバーレイ面に WebView（別プロセス Chromium レンダラー）を持たないため、メモリ消費が小さく、カメラやゲーム等の重いアプリを併用した際の LMK キル耐性やバッテリー効率に優れる。
4. **「伺か」本来の体験への一貫性**: デスクトップマスコットは「他の作業画面の上に常駐して語りかけてくる存在」であり、アプリ画面の中に閉じ込めない全部オーバーレイスタイルはユーザー体験として直感的である。

### 3.2 短所・制約（全部オーバーレイスタイルが抱える課題）

1. **`SYSTEM_ALERT_WINDOW` 権限への全面依存**: 権限を付与できない端末（一部 Android Go 端末や組織管理端末）や、初回起動直後にいきなり他アプリ上への重ね合わせ権限を許可することに抵抗があるユーザーに対して、体験の入口（お試し表示・プレビュー）を提供しにくい。
2. **OS・OEM 固有制約の直撃**: 通知からの復帰、バックグラウンド Activity 起動制限（BAL）、一部 OEM ROM（MIUI / HyperOS / ColorOS 等）の独自省電力キルやオーバーレイ権限制限の影響をアプリ体験全体が直接受ける。
3. **マルチプラットフォーム展開時の資産非共有**: Windows 版や Web 版と UI・描画コードを共有する前提がないため、クロスプラットフォーム展開を行う場合は描画・レイアウト層をプラットフォームごとに保守する必要がある。
4. **SSP 互換表現の追従コスト**: オーナードローメニュー（`menu.*.bitmap`）、階層サブメニュー、バルーンの 96 DPI 換算や細かなさくらスクリプト表現をすべて Android ネイティブ View 側で再現・維持する場合、デスクトップ版と並行して仕様追従する負担が生じる。

---

## 4. NAM への設計フィードバック（取り入れる点・維持する点）

### 4.1 pono-droid スタイルから NAM が取り入れるべき知見

- **オーバーレイ稼働時の「管理画面＝設定ハブ専任」徹底**:
  - `SystemOverlay` 稼働中は `MainActivity` でマスコットを一切描画せず、ゴースト管理・設定・エクスプローラー専用に徹する方針（[android-window-architecture.md](../sensitive/android-window-architecture.md) 2.1 節の不変条件）は、`pono-droid` の明確な責務分離と整合しており、中途半端な二重表示を排すべきである。
- **要素別の独立オーバーレイウィンドウ化（最小矩形・背面透過優先）**:
  - キャラクターとバルーン（さらにメニュー）を別ウィンドウとして管理する設計は、Android 12+ のタッチ透過要件を満たすうえで本質的に有利である。単一統合 WebView（案 1）は初期到達コストが低い反面、発話・メニュー時の透明余白が背面タッチを塞ぐ制約が残るため、中長期的には要素別ウィンドウ分離（案 3'〜案 4）が理にかなう。
- **Activity ライフサイクル非依存の常駐実行**:
  - `MainActivity` の背景化やタスク終了でタイマー・SHIORI が止まらないよう、Rust コア側へ自律タイマーとネイティブ SHIORI 実行（`.so` / 静的リンク）を寄せる設計（[android-native-overlay-study.md](../sensitive/android-native-overlay-study.md) 3 節）は、全部オーバーレイ型の安定性を NAM に取り込むうえで不可欠である。
- **タッチ操作への自然な置換**:
  - 長押しによるメニュー起動や、マウス専用操作（右クリック・ホイール等）のモバイルジェスチャー置換は、Android 独自仕様（`nam-spec`）として一貫性を持たせる必要がある。

### 4.2 NAM が全部オーバーレイへ全面統一せず維持すべき設計

- **`InAppStage` フォールバックの維持**:
  - NAM は `MainActivity` 自体が Tauri WebView を持つため、追加コストを抑えつつ「権限未許可時の安全な着地点・初回起動プレビュー」として `InAppStage` を残せる。この安全弁は全部オーバーレイ専用アプリにはない NAM 側の強みである。
- **非メニュー独立ウィンドウの `MainActivity`（Tauri WebView）集約**:
  - 本体設定、ゴースト／シェル／バルーンエクスプローラー、着せ替えパネル、開発者パレット、入力ダイアログ（`\![open,inputbox]`）はオーバーレイ上へ持ち込まず、`MainActivity`（タブレット 840dp 以上では Activity Embedding 2 ペイン）へ集約する原則を維持する。これにより IME・ファイルピッカー・既存 Web UI 資産の 100% 流用を両立できる。
- **Rust コア一元化による SSP 互換維持**:
  - 仮にオーバーレイ面を `pono-droid` に近いネイティブ View 化（案 3'〜案 4）へ進める場合でも、`surfaces.txt` 合成・当たり判定（`nanai-surface`）、メニューツリーと `menu.*.bitmap` 解決、さくらスクリプト解析は Rust コアへ集約し、Kotlin 側を薄い表示層に留めることで Windows 版との二重保守を最小化する。

---

## 5. NAM の既存検討案との対応関係と未確認事項

### 5.1 既存検討案（案 1〜案 4）との位置づけ

[android-window-architecture.md](../sensitive/android-window-architecture.md) の選択肢に照らすと、`pono-droid` の全部オーバーレイスタイルに構造上もっとも近いのは **案 4（オーバーレイ全 3 要素の Kotlin ネイティブ化）** である。

ただし、NAM 案 4 は以下の 2 点で `pono-droid` の純粋な全部オーバーレイスタイルと異なる **折衷型** となる。

1. **管理画面・重いモーダルは Tauri WebView（`MainActivity`）をそのまま維持**し、Android 全面ネイティブ書き換え（[android-native-overlay-study.md](../sensitive/android-native-overlay-study.md) の段階 D）を避ける。
2. **権限未許可時のフォールバックとして `InAppStage` を残す**ことで、権限付与前でも起動・確認できる導線を確保する。

### 5.2 未確認・今後の実地調査項目

本比較では公開情報に基づく構造整理に留めており、以下の項目は `pono-droid` のソースコードおよび実機動作で未確認である。必要に応じて [baseware-comparison-plan.md](./baseware-comparison-plan.md) の Phase 2 で補完する。

- `pono-droid` における複数キャラクター（`\0`・`\1` 等）の個別ウィンドウ配置とバルーン追従座標の具体的な制御方式（未確認）
- オーナードローメニュー（`menu.*.bitmap`）や SSP 拡張さくらスクリプトタグの対応範囲（未確認）
- `\![open,inputbox]` 等のキーボード入力を伴うダイアログをオーバーレイ上で扱うか、Activity へ遷移させるかの実装方式（未確認）
- Android 12+ のクリックスルー（不透明度上限 `0.8` 制約）および Android 14+ の BAL 制限・通知／Quick Settings 導線の実装詳細（未確認）
