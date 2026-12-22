# 配布形態・チャネル戦略 (Distribution Strategy)

本文書では、Nanai Android Mascot における配布チャネル（アプリストア系 / 実行ファイル直接配布系）の比較、プラットフォーム別の採用方針、署名および将来的な拡張余地を整理します。ビルド・パッケージングの詳細は [packaging-and-release.md](./packaging-and-release.md)、デスクトップ版自動アップデーターの仕様は [app-updater.md](./app-updater.md)、各公開サービス別の個別運用ドキュメントは [docs/doc/publishing/](../../publishing/index.md) を参照してください。

---

## 1. 現行の対応ステータス（スコープ）

現時点の配布・署名・更新に関する公式サポート範囲は以下の通りです。

| 項目                                                      | 現行ステータス              | 備考                                                                            |
| :-------------------------------------------------------- | :-------------------------- | :------------------------------------------------------------------------------ |
| GitHub Releases 直接配布 (Windows / Android)              | 対応（主軸）                | インストーラー・ポータブル ZIP・APK/AAB のビルド基盤あり                        |
| アプリ本体自動アップデーター (`tauri-plugin-updater`)     | 実装済み（鍵設定で有効化）  | デスクトップ直接配布向け。Minisign 公開鍵・秘密鍵の登録で稼働                   |
| アプリストア系 (Microsoft Store / Google Play / F-Droid)  | 非対応（将来検討）          | 審査・規約・再現ビルド要件のため現時点では対象外                                |
| 商用コード署名・Android 配布署名運用 (Authenticode 等)    | 非対応（未署名 / 任意設定） | Windows は SmartScreen 回避手順を案内。Android は Secrets 設定時のみ署名        |
| Scoop (独自バケット `nanai-android-mascot-scoop-bucket`)   | 対応（独自バケットのみ）    | 独自バケットで提供済み（公式グローバルバケット `main`/`extras` は未登録） |
| その他パッケージ管理・CLI 配布 (`winget` / `install.ps1`) | 非対応（努力目標・検討枠）  | 登録やスクリプト提供は余力に応じたベストエフォート対象                          |
| Cargo 配布 (`cargo install`)                              | 対象外                      | フロントエンド・アセット統合ビルドが必要なため非対応                            |

---

## 2. インストール形式（種別）と配布経路（チャネル）の対応

パッケージ自体の形式（種別）と、それをユーザーへ届ける配布経路（チャネル）を分けて整理します（現行生成物＋今後の追加予定を含む）。

### 2.1 大まかな分類（経路 × 種別）

- **大まかな経路（4分類）**:
  1. **直接配布経路**: GitHub Releases 等からユーザーや内蔵アップデーターが直接取得する。
  2. **パッケージマネージャー / CLI 経路**: Scoop / `winget` / `install.ps1` 等でコマンドラインから導入・更新する。
  3. **アプリストア経路**: Microsoft Store / Google Play / F-Droid 等、ストア審査・配信網を経由する。
  4. **ソースビルド経路**: `git clone` と `cargo tauri build` により手元環境で直接ビルドする。
- **大まかな種別（4分類）**:
  1. **OS 統合インストーラー型**（NSIS `.exe` / WiX `.msi` / 将来 `.deb` 等）: OS のスタートメニュー・アンインストーラー等に統合する形態。直接配布・`winget`・Microsoft Store (Win32) で共用可能。
  2. **ポータブル / 自己完結型**（ポータブル `.zip` / 将来 `.AppImage` 等）: システム領域を汚さずフォルダ単体で完結・持ち運びできる形態。直接配布・Scoop・`install.ps1` で共用可能。
  3. **ストア最適化 / コンテナ型**（`.aab` / 将来 `.msix`）: ストア側の配信最適化やサンドボックス・再署名モデルを前提とした形態。
  4. **単体導入 / ブートストラッパ型**（`.apk` / `install.ps1` 等）: 端末へ直接導入する単体パッケージや、実体を取得・配置する軽量スクリプト形態。

### 2.2 具体的な形式・経路対応表

| OS            | インストール形式（種別）                         | 現行ステータス                   | 主な配布経路（チャネル）                                                                              |
| :------------ | :----------------------------------------------- | :------------------------------- | :---------------------------------------------------------------------------------------------------- |
| Windows       | NSIS インストーラー (`*-setup.exe`)              | 生成中 (`bundle.targets: "all"`) | GitHub Releases 直接配布 / `tauri-plugin-updater` 自動更新 /（将来: `winget`, Microsoft Store Win32） |
| Windows       | WiX MSI インストーラー (`*.msi`)                 | 生成中 (`bundle.targets: "all"`) | GitHub Releases 直接配布 / 企業・一括展開 /（将来: `winget`, Microsoft Store Win32）                  |
| Windows       | ポータブル ZIP (`*-windows-x86_64-portable.zip`) | 生成中 (`release.yml`)           | GitHub Releases 直接配布 / Scoop 独自バケット / `install.ps1`                                         |
| Windows       | 最小ポータブル ZIP (`*-windows-x86_64-minimal-portable.zip`) | 生成中 (`release.yml`) | GitHub Releases 直接配布（ninix スタイル：既定ゴースト・バルーン除外、UI 組み込みメニュー画像同梱） |
| Windows       | Scoop マニフェスト (`*.json`)                    | 対応（独自バケットのみ）         | `nanai-android-mascot-scoop-bucket` 経由でポータブル ZIP 展開・`bin` エイリアス・`persist` 構成       |
| Windows       | PowerShell スクリプト (`install.ps1`)            | 未導入（検討中）                 | GitHub Releases 上からポータブル ZIP 取得・ハッシュ検証・`-InstallDir` 指定展開                       |
| Windows       | MSIX パッケージ (`.msix`)                        | 未導入（将来検討）               | （将来: Microsoft Store 提出用、`windows.fullTrustProcess` 宣言構成）                                 |
| Android       | APK (`*.apk`)                                    | 生成中 (`release.yml`)           | GitHub Releases 直接配布 /（将来: IzzyOnDroid, 自前 F-Droid リポジトリ）                              |
| Android       | AAB (`*.aab`)                                    | 生成中 (`release.yml`)           | （将来: Google Play 提出用）                                                                          |
| macOS / Linux | `.dmg` / `.app` / `.AppImage` / `.deb`           | 対象外（将来余地）               | 現行 `release.yml` は未ビルド。将来対応時は GitHub Releases / Homebrew / 各ディストリ配布             |

---

## 3. 配布チャネル別の全体比較

| 観点           | アプリストア系 (Google Play / Microsoft Store 等)            | 実行ファイル直接配布系 (GitHub Releases 等)                 |
| :------------- | :----------------------------------------------------------- | :---------------------------------------------------------- |
| 導入のしやすさ | ストア検索からワンクリックで導入でき、一般ユーザー向け       | ブラウザ等からダウンロード・実行する手間がある              |
| 自動更新       | ストア側が OS レベルで管理（アプリ独自の自己更新は原則禁止） | アプリ内蔵アップデーター（`tauri-plugin-updater` 等）が必要 |
| 制約・審査     | サンドボックス制約や権限・コンテンツ審査がある               | ストア制約がなく、自由な構成・即時公開が可能                |
| 信頼性・警告   | ストア審査・配信署名により OS 警告が出にくい                 | 未署名バイナリでは OS 警告や不明アプリ許可が必要になる      |

---

## 4. プラットフォーム別の採用方針と理由

### 4.1 Windows（GitHub Releases 直接配布と Microsoft Store 提出の選択肢）

- **現行方針**: GitHub Releases 等での直接配布（NSIS / MSI インストーラーおよびポータブル ZIP）＋ `tauri-plugin-updater` による自動更新。
- **採用理由**:
  - 本アプリは「伺か」互換環境として外部プロセス（`shiori-host32.exe`）の起動や、ユーザーが自由に配置するゴースト・バルーン・DLL（SHIORI / SAORI）を扱うため、直接配布であれば仮想化や審査による制約を受けず、自由なファイル構成と即時リリースを維持できる。
  - `tauri-plugin-updater`（Minisign 署名検証付き）によって初回導入後のアップデート体験も維持できる。
- **Microsoft Store 提出を検討する場合の技術的選択肢**:
  - **MSIX パッケージ化**: `ProcessorArchitecture` が x64（または arm64）であれば WOW64 経由で 32bit ヘルパー EXE（`shiori-host32.exe`）の同梱・起動が可能（`AppxManifest.xml` の `windows.fullTrustProcess` 拡張宣言を使用）。ただし MSIX コンテナ内ではレジストリ（`WOW6432Node` 等）や `AppData` が仮想化・リダイレクトされるため、プロセス間通信にはパッケージのローカルフォルダや名前付きパイプ・標準入出力を用いる必要がある。
  - **非パッケージ Win32 インストーラー配布**: MSIX の仮想環境とレガシーな 32bit ヘルパーや既存ゴーストの相性が悪い場合でも、MSIX 化せず既存の EXE / MSI インストーラーのまま Microsoft Store に提出する選択肢がある（通常のデスクトップアプリと同じ環境で動作）。なお、Microsoft Store 提出時はストア側が更新を管理するため、`tauri-plugin-updater` による自己更新は無効化する構成とする。
- **課題と現実解**:
  - 直接配布において OS のコード署名証明書（Authenticode）が未導入の間は Windows SmartScreen の警告が表示されるため、リリースノートで回避手順を案内する。

### 4.2 Android（APK 直接配布と AAB ストア提出の両立）

- **採用方針**: [release.yml](../../../../.github/workflows/release.yml) で `ANDROID_KEYSTORE_*` による署名付き **APK** と **AAB** の両方を生成し、開発・検証フェーズは GitHub Releases での APK 直接配布、将来的な一般公開時は Google Play（AAB）を想定する。
- **理由**:
  - 一般ユーザーへの普及には Google Play が最も導入障壁が低いが、本アプリはオーバーレイ権限（`SYSTEM_ALERT_WINDOW`）や Foreground Service を使用するため、ストア提出時には権限用途の審査説明が必要になる。
  - 開発中の α/β 配布や先行テストでは、審査なしで即公開できる GitHub Releases の APK 配布が機動的で適している。
- **アップデーターとの分離**:
  - `tauri-plugin-updater` は `#[cfg(desktop)]` 限定としており、Android ビルドには自己更新機能を組み込まないため、将来の Google Play 規約（自己書き換え禁止）とも競合しない。
- **F-Droid（OSS Android ストア / 互換リポジトリ）での配信**:
  - **更新と署名の仕組み**: F-Droid クライアント側がリポジトリインデックスを参照して更新・インストールを管理するため、アプリ本体への自己更新機能は不要。
  - **公式 F-Droid リポジトリ**: 完全 FOSS 要件（プロプライエタリ SDK 非依存・ライセンス適合）を満たした上で、F-Droid 側のビルドサーバー上でタグからソースビルド（Rust + Android NDK + Node/Vite + `wasm-pack` + `cargo-tauri`）を再現し、F-Droid 側の鍵で署名する方式。再現ビルド環境の構築コストが高い点に留意が必要。
  - **IzzyOnDroid / 自前 F-Droid リポジトリ**: GitHub Releases 上の署名済み APK（`ANDROID_KEYSTORE_*`）をそのまま配信・更新できるため、CI（[release.yml](../../../../.github/workflows/release.yml)）の成果物を活かして F-Droid クライアント経由の自動更新を提供したい場合に現実的な選択肢となる。

### 4.3 パッケージマネージャー系（winget / Scoop / Cargo）

- **winget (Windows Package Manager)**:
  - **配布方法**: GitHub Releases 上の NSIS（`*-setup.exe`）または MSI（`*.msi`）の URL と SHA256 ハッシュを `winget-pkgs` マニフェストに登録して配信する。
  - **更新・注意点**: ストアと異なり自己更新は禁止されていないが、`tauri-plugin-updater` 側で自動更新すると `winget list` 上のバージョン認識と一時的にずれる場合がある（多くの OSS アプリでは並存運用）。
- **Scoop（独自バケット対応済み / 公式グローバルバケット未登録）**:
  - **配布方法**: 専用の GitHub リポジトリ（`https://github.com/nanaisisi/nanai-android-mascot-scoop-bucket`）で、[release.yml](../../../../.github/workflows/release.yml) が生成するポータブル ZIP（`*-windows-x86_64-portable.zip`）と `SHA256SUMS.txt` を参照するマニフェストを提供している。公式グローバルバケット（`main` / `extras` 等）には未登録のため、ユーザーは `scoop bucket add nanai` が必要（詳細は [scoop.md](../../publishing/scoop.md)）。
  - **特徴**: SmartScreen 警告を回避しつつ `scoop update` で更新管理できる（ポータブル版は Tauri Updater の上書き対象外のため `scoop update` と競合しない）。また、`persist` 対象やポータブル `.portable` 運用と組み合わせることで更新時のデータ保持も両立しやすく、マニフェストの `"bin"` エイリアス（`nam` / `nanai`）による CLI 起動・セルフアップデートコマンド連携（[app-updater.md](./app-updater.md) 参照）にも対応している。
- **Cargo (`cargo install` / crates.io)**:
  - **位置づけ**: 本アプリは `npm run build`（`wasm-pack` + Vite による `dist/` 生成）、`assets/` 同梱リソース、および `shiori-host32.exe` を `cargo tauri build` で統合する構成のため、単体の `cargo install` による配布には適さない。開発・コントリビュート用途はリポジトリをクローンしてビルドする前提とする。
- **PowerShell インストーラー（`install.ps1`・検討案）**:
  - **位置づけ**: `winget` / `Scoop` 未導入環境でも CLI から別ドライブ展開（`-InstallDir` / `-DataDir` / `-Portable`）や `SHA256SUMS.txt` 検証付き導入を行える補助手段として検討対象とする（詳細は [windows-install-and-data-directory-study.md](../../proposals/studies/windows-install-and-data-directory-study.md) を参照）。

---

## 5. プラットフォーム別の署名整理

| 配布形態                                     | 対象                              | 必須の署名                                                            | 任意の署名・補足                                                 |
| :------------------------------------------- | :-------------------------------- | :-------------------------------------------------------------------- | :--------------------------------------------------------------- |
| Windows 直接配布                             | `.exe` / `.msi`                   | Minisign 署名（`TAURI_SIGNING_PRIVATE_KEY` / `TAURI_UPDATER_PUBKEY`） | OS コード署名（SmartScreen 警告の抑制用）                        |
| Windows パッケージ管理 (winget / Scoop)      | `.exe` / `.msi` / `-portable.zip` | なし（マニフェストの SHA256 ハッシュ検証。`SHA256SUMS.txt` を活用）   | Scoop はポータブル ZIP 推奨。winget はサイレントインストール対応 |
| Windows ストア提出 (Microsoft Store / MSIX)  | `.msix`                           | パッケージ署名（提出後は Microsoft Store が再署名して配信）           | `windows.fullTrustProcess` 宣言とストア管理更新（自己更新無効）  |
| Windows ストア提出 (Microsoft Store / Win32) | `.exe` / `.msi`                   | コード署名証明書（Authenticode 署名）                                 | サイレントインストール対応・ストア管理更新（自己更新無効）       |
| Android 直接配布 / IzzyOnDroid               | `.apk`                            | Android Keystore（`ANDROID_KEYSTORE_*`）                              | 未署名（`-unsigned.apk`）は実機インストール不可                  |
| Android ストア提出 (Google Play)             | `.aab`                            | Android Keystore（アップロード鍵）                                    | 最終配信署名は Google Play App Signing が管理                    |
| Android ストア提出 (公式 F-Droid)            | ソースビルド APK                  | F-Droid ビルドサーバー側の署名鍵                                      | 再現ビルドレシピと完全 FOSS 依存の維持が必要                     |

---

## 6. アップデート・配布におけるアセットとユーザーデータの扱い

### 6.1 本体同梱アセットとユーザーデータの境界

| 種別               | 対象例                                                                 | 配置先（現行）                                                                                   | 本体アップデート時の挙動               |
| :----------------- | :--------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------- | :------------------------------------- |
| 本体同梱アセット   | `ghost/mock_nanai`, `balloon/nam`, `balloon/nam_vertical`, `LICENSE-*` | `resource_dir`（[tauri.conf.json](../../../../src-tauri/tauri.conf.json) の `bundle.resources`） | 新バージョンの内容で差し替わる         |
| ユーザー導入データ | `.nar` 導入ゴースト・バルーン・プラグイン・`schedules.json`            | `app_data_dir()`（Windows では `%APPDATA%\com.nanai-android-mascot.mascot` 系）                     | 保持され、上書き・消失しない           |
| UI 設定            | 画面・挙動設定（`nanai-android-mascot-settings`）                      | WebView の `localStorage`                                                                        | 通常のインプレース更新では引き継がれる |

### 6.2 設計上の留意点（保護・権利・サイズ）

- **同梱ゴーストへの書き込み分離**: `resource_dir` 側の初期アセットへ直接 SHIORI セーブデータ（`yaya_variable.cfg` 等）を書き込む構成は、本体アップデート時の差し替えや権限制約と競合するリスクがあるため、初期リソース（読み取り専用）と書き込み先（`app_data_dir` 等）を分離する前提とする。
- **単一フォルダ構成への移行時**: 将来的に [windows-install-and-data-directory-study.md](../../proposals/studies/windows-install-and-data-directory-study.md) で検討している `%LOCALAPPDATA%\Programs\NAM` 等の SSP 型単一フォルダ構成へ移行する場合は、インストーラー／アップデーター側で `ghost/`・`balloon/`・`plugin/`・`config/` を削除・上書きしない保護境界を明示する必要がある。
- **ストア審査・ライセンス・サイズ管理**: 本体には最小限の自作既定アセットとライセンス文書のみを同梱し、追加ゴースト・バルーンは `.nar` やネットワーク更新でユーザー側が導入する方針を維持する（各ストアの権利・サイズ審査との衝突を防ぐため）。
- **最小配布版（ninix スタイル）**: 既定ゴースト（`ghost/mock_nanai`）および既定バルーン（`balloon/nam`, `balloon/nam_vertical`）を除外し、ユーザーが独自に導入したゴースト・バルーンで運用する配布バリエーションを提供する。フロントエンド標準のメニュー画像（`ui/assets/menu_background*.svg`, `menu_foreground*.svg`, `menu_sidebar.svg` 等）は `dist/` に組み込み済みのため、最小配布版でもメニュー表示は維持される。カレンダースキン（`calendar/skin/default`）およびライセンス文書（`LICENSE-MIT`, `LICENSE-APACHE`, `THIRD-PARTY-NOTICES.md`）は引き続き同梱する。

---

## 7. 今後の拡張余地

- **Windows SmartScreen 対策**: 利用規模が拡大した段階で、OSS 向け無料コード署名プログラム（SignPath.io 等）や商用コード署名（Trusted Signing 等）の導入を検討する。
- **Android 直接配布時の更新通知**: Google Play を経由しない APK 配布を継続する場合、起動時に GitHub Releases の最新タグを確認し、更新があればダウンロードページをブラウザで開く軽量な通知機能の追加を検討する（アプリ内からの自己書き換えは行わない）。
