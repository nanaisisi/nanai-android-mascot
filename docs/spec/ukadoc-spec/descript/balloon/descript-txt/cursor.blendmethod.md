# cursor.blendmethod,コマンド

- **規格**: [cursor.blendmethod.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#cursor.blendmethod) (ukadoc-spec/descript/balloon/descript-txt/cursor.blendmethod.md)
- **検索語**: cursor.blendmethod
- **対応状況**: ✅ 実装済

## 突合結果

`ui/js/core/actions/balloon-descript/font.js` の `applyFontProperties()` 内 `applyGroupProperties("cursor", "--balloon-cursor")` において `props["cursor.blendmethod"]` を検出し、`--balloon-cursor-blendmethod` カスタムプロパティへ反映する実装が行われている。

## 実装箇所

- `ui/js/core/actions/balloon-descript/font/group.js:45` `// [anchor.blendmethod / cursor.blendmethod / *.blendmethod]:`
- `ui/js/core/actions/balloon-descript/font/group.js:33` `* [cursor.blendmethod,合成方法]`
- `ui/js/core/actions/balloon-descript/font/group.js:85` `// [anchor.blendmethod / cursor.blendmethod / *.blendmethod]:`
