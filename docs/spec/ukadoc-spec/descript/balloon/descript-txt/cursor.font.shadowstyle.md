# cursor.font.shadowstyle,形態指定

- **規格**: [cursor.font.shadowstyle.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#cursor.font.shadowstyle) (ukadoc-spec/descript/balloon/descript-txt/cursor.font.shadowstyle.md)
- **検索語**: cursor.font.shadowstyle
- **対応状況**: ✅ 実装済

## 突合結果

`ui/js/core/actions/balloon-descript/font.js` の `applyFontProperties()` 内 `applyGroupProperties("cursor", "--balloon-cursor")` において `props["cursor.font.shadowstyle"]` を検出し、`--balloon-cursor-shadow-style` カスタムプロパティへ反映する実装が行われている。

## 実装箇所

- `ui/js/core/actions/balloon-descript/font/group.js:36` `* [cursor.font.shadowstyle,影の形状]`
- `ui/js/core/actions/balloon-descript/font/group.js:72` `// [anchor.font.shadowstyle / cursor.font.shadowstyle / *.font.shadowstyle]:`
