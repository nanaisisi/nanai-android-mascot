# anchor.visited.pen.color.b,数値

- **規格**: [anchor.visited.pen.color.b.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#anchor.visited.pen.color.b) (ukadoc-spec/descript/balloon/descript-txt/anchor.visited.pen.color.b.md)
- **検索語**: anchor.visited.pen.color.b
- **対応状況**: ✅ 実装済

## 突合結果

`ui/js/core/actions/balloon-descript/font.js` の `applyFontProperties()` 内 `applyGroupProperties("anchor.visited", "--balloon-anchor-visited")` において `rgbFromComponents(props, "anchor.visited.pen.color")` をパースし、`--balloon-anchor-visited-pen-color` カスタムプロパティへ反映する実装が行われている。

## 実装箇所

- `ui/js/core/actions/balloon-descript/font/group.js:22` `* [anchor.visited.pen.color.r,数値], [anchor.visited.pen.color.g,数値], [anchor.visi`
