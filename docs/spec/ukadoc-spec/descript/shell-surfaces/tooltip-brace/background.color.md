# background.color,色

- **規格**: [background.color.md](https://ukatech.shillest.net/ukadoc-spec/descript_shell_surfaces.html#background.color) (ukadoc-spec/descript/shell-surfaces/tooltip-brace/background.color.md)
- **検索語**: tooltip.background.color
- **対応状況**: ❌ 未実装

## 突合結果

SSP 2.9.54 で追加された `surfaces.txt` の `tooltip` ブレスにおけるツールチップ背景色指定。スコープ全体指定（`background.color,色`）と当たり判定別指定（`当たり判定名.background.color,色`）があり、優先順位は「当たり判定名付き指定 → SHIORI リソース `tooltip.background.color` → スコープ全体指定 → OS 既定色」。`font.color` のみ指定時の視認性自動補正も規定。現行の `surfaces.txt` パーサ（`handle_tooltip_line`）は `当たり判定名,表示内容` のみ格納しており未対応。

## 実装箇所

実装コード内に未実装。
