# `anchor.notselect.font.color.b`,数値

- **規格**: [anchor.notselect.font.color.b.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#anchor.notselect.font.color.b) (ukadoc-spec/descript/balloon/descript-txt/anchor.notselect.font.color.b.md)
- **検索語**: anchor.notselect.font.color.b
- **対応状況**: ✅ 実装済

## 突合結果

`ui/js/core/actions/balloon-descript.js` の `rgbFromComponents` により `anchor.notselect.font.color.r/g/b` を合成し、CSS 変数 `--balloon-anchor-notselect-color` として動的適用を実装済み。

## 実装箇所

- `ui/js/core/actions/balloon-descript/font/group.js:26` `* [anchor.notselect.font.color.r,数値], [anchor.notselect.font.color.g,数値], [ancho`
