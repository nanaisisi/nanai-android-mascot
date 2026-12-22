## 概要 / Summary

<!-- この PR で何を解決・変更するかを簡潔に記載してください -->

- 関連 Issue: <!-- 例: Closes #123 / Refs #123 -->

## 変更種別 / Type of Change

- [ ] バグ修正 (`fix`)
- [ ] 新機能・仕様適合 (`feat`)
- [ ] ドキュメント・仕様監査更新 (`docs`)
- [ ] リファクタリング・テスト・CI (`refactor` / `test` / `ci`)
- [ ] ライセンス・管理体制 (`chore`)

## Windows / Android 影響確認

- [ ] **Windows 11**: 影響なし / 確認済 / 未確認（該当する状態を明記）
- [ ] **Android**: 影響なし / 確認済 / ビルドのみ確認 / 実機未検証（該当する状態を明記）
- [ ] `#[cfg(target_os = ...)]` やプラットフォーム固有挙動を変更した場合、`docs/doc/compliance/ssp-platform/windows-android-parity/` を更新した（または影響なしを確認した）

## 検証結果 / Verification

<!-- 変更領域に応じて実行したコマンドと結果をチェック・記載してください -->

- [ ] `npm run verify:spec`（`docs/`・仕様変更時は必須）
- [ ] `python -m unittest discover -s tests/spec`（`scripts/compliance/` 変更時は必須）
- [ ] `npm run typecheck` / `npx @biomejs/biome check`（TS/CSS 変更時）
- [ ] `npm test`（フロントエンド・WASM 変更時）
- [ ] `cargo fmt --check --manifest-path src-tauri/Cargo.toml` / `cargo check --tests --manifest-path src-tauri/Cargo.toml` / `npm run lint:rust`（Rust 変更時）

## 確認事項 / Checklist

- [ ] 上流サブモジュール（`docs/ukadoc-spec/`, `docs/ukadoc-ssp/`, `cpp/*`）を直接改変していない
- [ ] リポジトリ内 Markdown に絶対パス（`file://` スキーム等）や表内 `<br>`・インライン HTML を混入していない
- [ ] 第三者著作物（外部配布ゴースト・シェル・バルーン本体や無断転載素材）を含んでいない
- [ ] 仕様適合ファイル（`docs/spec/`）を更新した場合、保証レベル（`L0`–`L4`）または仕様対応除外（`➖ 対象外` + 除外理由）を適切に反映した
- [ ] AI エージェントを使用して作成した場合、投稿者自身で内容・動作を確認し、`AGENTS.md` のエージェント署名（PR 本文冒頭・末尾およびコミットの `Co-authored-by:`）を付与した
