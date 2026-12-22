# anchor.brush.color.r,数値

- **規格**: [anchor.brush.color.r.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#anchor.brush.color.r) (ukadoc-spec/descript/balloon/descript-txt/anchor.brush.color.r.md)
- **検索語**: anchor.brush.color.r
- **対応状況**: ✅ 実装済

## 突合結果

`ui/js/core/actions/balloon-descript/font.js` の `applyFontProperties()` 内 `applyAnchorGroup("anchor", "--balloon-anchor")` において `rgbFromComponents(props, "anchor.brush.color")` をパースし、`--balloon-anchor-brush-color` カスタムプロパティへバインドする実装が行われている。

## 実装箇所

- `ui/js/core/actions/balloon-descript/font/group.js:6` `*  anchor.font.shadowstyle, anchor.pen.color.r/g/b, anchor.brush.color.r/g/b,`
- `ui/js/core/actions/balloon-descript/font/group.js:16` `* [anchor.brush.color.r,数値], [anchor.brush.color.g,数値], [anchor.brush.color.b,数値`
