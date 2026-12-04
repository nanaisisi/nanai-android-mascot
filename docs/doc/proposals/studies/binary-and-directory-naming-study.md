> **AI 関与について**: このドキュメントは Antigravity の支援により作成されました。本ドキュメントは NAM（Nanai Android Mascot）における実行ファイル名・ディレクトリ名・CLI エイリアスの命名方針を検討するものであり、採用・実装を決定するものではありません。

# 実行ファイル名・ディレクトリ名・CLI エイリアス 命名検討書

> **ステータス**: 適用済み（`v0.2.0` 破壊的変更として反映）  
> **対象スコープ**: Windows / デスクトップ版における `mainBinaryName`（`nam.exe` vs `nanai-android-mascot.exe`）、`productName`、インストール先フォルダ名、および CLI エイリアス（Scoop `bin` / NSIS `App Paths`）の整理。

関連ドキュメント:

- [windows-install-and-data-directory-study.md](./windows-install-and-data-directory-study.md) - Windows 版インストール先およびデータディレクトリ配置 検討書

---

## 1. 背景と課題

現在、[tauri.conf.json](../../../../src-tauri/tauri.conf.json) では `productName`・`mainBinaryName` が `nam` に設定され、[Cargo.toml](../../../../src-tauri/Cargo.toml) ではパッケージ名 `nanai-android-mascot` / `[[bin]] name = "nam"`、さらに [install.ps1](../../../../install.ps1) では既定展開先が `%LOCALAPPDATA%\Programs\nam` となっている。

この構成に対して以下の懸念がある。

1. **短い実行ファイル名 `nam.exe` の名前衝突リスク**
   - `nam` は 3 文字と短く、他ツール（例: NS-2 Network Animator や他社 CLI ツール、社内スクリプト等）と PATH 上で衝突しやすい。
   - タスクマネージャーやプロセス一覧、クラッシュレポート上でも `nam.exe` だけでは何のアプリか判別しにくい。
2. **ディレクトリ名の長さと補完・視認性の違い**
   - インストール先ディレクトリ名は CLI コマンドのように毎回手打ちする機会が少なく、エクスプローラーでの視認性や他アプリとの区別を優先して `nanai-android-mascot` のように長く一意な名前でも困りにくい。
   - 一方で `Programs\nam` は他アプリと紛れやすく、手動でパス指定する際もタブ補完に頼らないケースでは短所になり得る。
3. **「本体ファイル名」と「CLI エイリアス」の分離余地**
   - 本体バイナリは一意で分かりやすい長い名前（`nanai-android-mascot.exe`）にしておき、短い起動名（`nam` / `nanai`）は Scoop の `"bin"` エイリアスや NSIS の `App Paths` レジストリ等、CLI エイリアス層だけで提供する設計も可能。

---

## 2. 論点 1: 実行ファイル名（`mainBinaryName`）

| 観点                         | 案 1: `nam.exe`（現行）                | 案 2: `nanai-android-mascot.exe`（フルネーム）                                              |
| :--------------------------- | :------------------------------------- | :------------------------------------------------------------------------------------------ |
| 名前衝突リスク               | 高（3 文字のため他ツールと被りやすい） | 極低（プロジェクト固有の一意名）                                                            |
| プロセス一覧での視認性       | 低（`nam.exe` だけでは用途不明）       | 高（アプリ名が一目で分かる）                                                                |
| 直接入力での起動しやすさ     | 高い                                   | 長いが、エイリアス併用で補える                                                              |
| 既存設定・スクリプトへの影響 | 変更不要                               | `tauri.conf.json`・`Cargo.toml`・`hooks.nsh`・`release.yml`・Scoop マニフェストの更新が必要 |

---

## 3. 論点 2: インストール先・展開先ディレクトリ名

| 対象                              | 現行                                         | 候補（フルネーム寄り）                                                 | 備考                                                    |
| :-------------------------------- | :------------------------------------------- | :--------------------------------------------------------------------- | :------------------------------------------------------ |
| NSIS 既定先（`productName` 連動） | `%LOCALAPPDATA%\nam`                         | `%LOCALAPPDATA%\nanai-android-mascot`（または `Nanai Android Mascot`） | Tauri v2 の `installMode: "currentUser"` 既定挙動に追従 |
| `install.ps1` ポータブル既定先    | `%LOCALAPPDATA%\Programs\nam`                | `%LOCALAPPDATA%\Programs\nanai-android-mascot`                         | エクスプローラーでの識別性重視                          |
| ZIP 内トップディレクトリ          | `nanai-android-mascot-v<ver>-windows-x86_64` | 現行維持                                                               | すでにフルネームで一意                                  |

---

## 4. 論点 3: CLI エイリアスとの役割分担

本体ファイル名を `nanai-android-mascot.exe` にする場合でも、ターミナルからの呼び出し用に以下のエイリアス層を維持・調整できる。

- **Scoop 版**: `"bin"` 配列に `["nanai-android-mascot.exe", "nam"]`・`["nanai-android-mascot.exe", "nanai"]`・`"nanai-android-mascot.exe"` を定義（`nam` が既存ツールと衝突する場合はユーザー側判断または `nanai` 優先へ変更可能）。
- **NSIS 通常版**: `hooks.nsh` の `App Paths` で `nanai-android-mascot.exe` に加え `nam.exe` / `nanai.exe` のエイリアス登録を任意または継続。

---

## 5. 決定事項（`v0.2.0` で破壊的変更として適用予定）

以下の内容で確定し、既存環境のアップデーター・NSIS 更新先への影響を考慮して **`v0.2.0` での破壊的変更** として一括適用する（`v0.1.x` は現行 `nam` を維持）。

1. **実行ファイル名・製品名の統一**:
   - `productName` / `mainBinaryName`（[tauri.conf.json](../../../../src-tauri/tauri.conf.json)）および `[[bin]] name`（[Cargo.toml](../../../../src-tauri/Cargo.toml)）を `nanai-android-mascot` へ変更する（EXE 名は `nanai-android-mascot.exe`）。
2. **インストール先・展開先ディレクトリ名の統一**:
   - NSIS 既定先は `productName` 連動で `%LOCALAPPDATA%\nanai-android-mascot` へ統一する。
   - [install.ps1](../../../../install.ps1) のポータブル既定展開先は `%LOCALAPPDATA%\Programs\nanai-android-mascot` へ変更する。
3. **CLI エイリアスの維持**:
   - Scoop `"bin"`（`nanai-android-mascot.exe` + `nam` / `nanai` エイリアス）および NSIS `hooks.nsh` の `App Paths` により短い起動名は継続提供する。
4. **`v0.2.0` での更新対象一覧**:
   - `src-tauri/tauri.conf.json`（`productName` / `mainBinaryName`）
   - `src-tauri/Cargo.toml`（`[[bin]] name`）
   - `src-tauri/windows/hooks.nsh`（`DefaultIcon` / `shell\open\command` / `App Paths`）
   - `.github/workflows/release.yml`（ポータブル ZIP へのコピー対象 EXE 名）
   - `install.ps1`（`$InstallDir` 既定値）
   - `nanai-android-mascot-scoop-bucket/bucket/nanai-android-mascot.json`（`bin` / `shortcuts`）
