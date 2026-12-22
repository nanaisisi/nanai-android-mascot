# anchor.font.shadowstyle,形態指定

- **規格**: [anchor.font.shadowstyle.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#anchor.font.shadowstyle) (ukadoc-spec/descript/balloon/descript-txt/anchor.font.shadowstyle.md)
- **検索語**: anchor.font.shadowstyle
- **対応状況**: ✅ 実装済

## 突合結果

`ui/js/core/actions/balloon-descript/font.js` の `applyFontProperties()` 内 `applyAnchorGroup("anchor", "--balloon-anchor")` において `props["anchor.font.shadowstyle"]` を検出し、`--balloon-anchor-shadow-style` カスタムプロパティへ反映する実装が行われている。

## 実装箇所

- `ui/js/core/actions/balloon-descript/font/group.js:6` `*  anchor.font.shadowstyle, anchor.pen.color.r/g/b, anchor.brush.color.r/g/b,`
- `ui/js/core/actions/balloon-descript/font/group.js:14` `* [anchor.font.shadowstyle,影の形状]`
- `ui/js/core/actions/balloon-descript/font/group.js:72` `// [anchor.font.shadowstyle / cursor.font.shadowstyle / *.font.shadowstyle]:`
