# anchor.font.shadowcolor.b,数値

- **規格**: [anchor.font.shadowcolor.b.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#anchor.font.shadowcolor.b) (ukadoc-spec/descript/balloon/descript-txt/anchor.font.shadowcolor.b.md)
- **検索語**: anchor.font.shadowcolor.b
- **対応状況**: ✅ 実装済

## 突合結果

`ui/js/core/actions/balloon-descript/font.js` の `applyFontProperties()` 内 `applyAnchorGroup("anchor", "--balloon-anchor")` において `rgbFromComponents(props, "anchor.font.shadowcolor")` をパースし、`--balloon-anchor-shadow-color` カスタムプロパティへバインドする実装が行われている。

## 実装箇所

- `ui/js/core/actions/balloon-descript/font/group.js:13` `* [anchor.font.shadowcolor.r,数値], [anchor.font.shadowcolor.g,数値], [anchor.font.s`
