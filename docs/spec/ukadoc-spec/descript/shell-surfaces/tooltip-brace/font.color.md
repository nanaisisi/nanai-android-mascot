# font.color,色

- **規格**: [font.color.md](https://ukatech.shillest.net/ukadoc-spec/descript_shell_surfaces.html#font.color) (ukadoc-spec/descript/shell-surfaces/tooltip-brace/font.color.md)
- **検索語**: tooltip.font.color
- **対応状況**: ❌ 未実装

## 突合結果

SSP 2.9.54 で追加された `surfaces.txt` の `tooltip` ブレスにおけるツールチップ文字色（枠線同色）指定。スコープ全体指定（`font.color,色`）と当たり判定別指定（`当たり判定名.font.color,色`）があり、優先順位は「当たり判定名付き指定 → SHIORI リソース `tooltip.font.color` → スコープ全体指定 → OS 既定色」。片方のみ指定時の視認性自動補正も規定。現行の `surfaces.txt` パーサ（`handle_tooltip_line`）は `当たり判定名,表示内容` のみ格納しており未対応。

## 実装箇所

実装コード内に未実装。
