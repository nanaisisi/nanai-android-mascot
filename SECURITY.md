# Security Policy

## サポート対象バージョン (Supported Versions)

本プロジェクトは現在開発段階（`v0.2.x`）です。セキュリティアップデートは最新のマイナーバージョン系列のみを対象としています。

| Version | Supported |
| --- | --- |
| 0.2.x | サポート対象 |
| < 0.2.0 | サポート対象外 |

## 脆弱性の報告方法 (Reporting a Vulnerability)

セキュリティ上の脆弱性を発見した場合は、修正前に詳細が公開されることを防ぐため、**通常の公開 Issue や Discussions には投稿しないでください**。

### 報告先

1. **GitHub Security Advisories（推奨）**
   リポジトリの [Security Advisories](https://github.com/nanaisisi/nanai-android-mascot/security/advisories/new) から非公開で報告してください。
2. **その他の連絡手段**
   GitHub Security Advisories を利用できない場合は、[メンテナー連絡先](https://ukadon.shillest.net/@nanaisisi) へ直接ご連絡ください（非公開のやり取り方法をご案内します）。

### 報告に含めていただきたい情報

可能な範囲で以下の情報をお知らせください。

- 対象バージョンおよび実行環境（OS: Windows / Android 等）
- 脆弱性の概要と想定される影響範囲（例: 任意のコード実行、パストラバーサル、不正な `.nar` / ゴースト / SHIORI データの読み込み等）
- 再現手順または最小限の検証コード（PoC）

### 対応方針と免責

- 本プロジェクトは個人開発および AI 支援による開発段階のソフトウェアです。
- 報告を受け取り次第、可能な限り確認・修正を行いますが、個人開発のため回答期限や対応 SLA の保証はいたしかねます。あらかじめご了承ください。
- 組み込み SHIORI エンジン（YAYA / 里々 / 華和梨）や外部依存パッケージ自体の脆弱性については、各上流プロジェクトのセキュリティポリシーもあわせてご確認ください。
