# バージョン間コミット数集計 (Version Commit History)

Git タグ（リリースバージョン）ごと、および最新タグから現時点の最新コミット（`HEAD`）までのコミット数をまとめた集計ドキュメントです。

- **集計基準日**: 2026-12-19
- **対象ブランチ**: `dev`
- **集計時点の `HEAD`**: `e544f0e4`（`Improve doc release note draft` / 2026-12-19）
- **初回コミット**: `4a89e7a8`（`init` / 2025-04-20）

---

## バージョン間コミット数一覧

| 区間 | 対象コミット（終端） | コミット数（全件） | コミット数（マージ除く） | マージコミット数 | 累計（全件） | 期間（コミット日） |
| :--- | :--- | ---: | ---: | ---: | ---: | :--- |
| 初回（`4a89e7a8`）.. `v0.1.0` | `6e4c2c31` | 2,596 | 2,251 | 345 | 2,596 | 2025-04-20 〜 2026-12-04 |
| `v0.1.0` .. `v0.1.1` | `9c991a07` | 1 | 1 | 0 | 2,597 | 2026-12-04 |
| `v0.1.1` .. `v0.2.0` | `9788a485` | 35 | 31 | 4 | 2,632 | 2026-12-04 〜 2026-12-05 |
| `v0.2.0` .. `v0.2.1` | `229c11df` | 2 | 1 | 1 | 2,634 | 2026-12-05 |
| `v0.2.1` .. `v0.2.2` | `10baec8f` | 2 | 2 | 0 | 2,636 | 2026-12-05 |
| `v0.2.2` .. `HEAD` | `e544f0e4` | 172 | 163 | 9 | 2,808 | 2026-12-05 〜 2026-12-19 |
| **合計** | `e544f0e4` | **2,808** | **2,449** | **359** | **2,808** | 2025-04-20 〜 2026-12-19 |

---

## タグ一覧（参照元）

| タグ | コミット | コミット日 | コミットメッセージ |
| :--- | :--- | :--- | :--- |
| `v0.1.0` | `6e4c2c31` | 2026-12-04 | `Fix v0.1.0` |
| `v0.1.1` | `9c991a07` | 2026-12-04 | `Add doc` |
| `v0.2.0` | `9788a485` | 2026-12-05 | `Merge pull request #310 from nanaisisi/dev` |
| `v0.2.1` | `229c11df` | 2026-12-05 | `Merge pull request #320 from nanaisisi/dev` |
| `v0.2.2` | `10baec8f` | 2026-12-05 | `Fix overlay` |

---

## 再集計コマンド

リリース追加時や最新コミット反映時は、以下の PowerShell コマンドで同様の値を再集計できます。

```powershell
$tags = git tag --sort=version:refname
$prev = $null
foreach ($t in $tags) {
  if ($null -eq $prev) {
    $all = git rev-list --count $t
    $nomerge = git rev-list --count --no-merges $t
    Write-Output "初回..$t | all=$all | no-merges=$nomerge"
  } else {
    $all = git rev-list --count "$prev..$t"
    $nomerge = git rev-list --count --no-merges "$prev..$t"
    Write-Output "$prev..$t | all=$all | no-merges=$nomerge"
  }
  $prev = $t
}
$allHead = git rev-list --count "$prev..HEAD"
$nomergeHead = git rev-list --count --no-merges "$prev..HEAD"
Write-Output "$prev..HEAD | all=$allHead | no-merges=$nomergeHead"
```

---

## 関連ドキュメント

- [配布・ビルド・設定・運用目次](./index.md)
- [パッケージング・リリース方針](./packaging-and-release.md)
- [リリースノート書式・運用仕様](./release-notes-format.md)
