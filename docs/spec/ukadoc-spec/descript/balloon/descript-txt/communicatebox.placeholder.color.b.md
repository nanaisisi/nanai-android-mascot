# communicatebox.placeholder.color.b,数値

- **規格**: [communicatebox.placeholder.color.b.md](https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#communicatebox.placeholder.color.b)
- **検索語**: communicatebox.placeholder.color.b
- **対応状況**: ⚠️ 一部対応

## 突合結果

`ui/ts/core/actions/balloon-descript/layout/communicate-box.ts` の `rgbFromComponents` により `communicatebox.placeholder.color.r/g/b` を合成し、CSS 変数 `--communicatebox-placeholder-color` として動的適用を完全実装済み。

## 実装箇所

- `ui/ts/core/actions/balloon-descript/layout/communicate-box.ts:33` `props["communicatebox.placeholder.color.b"];`
