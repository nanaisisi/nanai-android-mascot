# othersurfacechange,数値

- **規格**: [othersurfacechange.md](https://ukatech.shillest.net/ukadoc-spec/descript_plugin.html#othersurfacechange) (ukadoc-spec/descript/plugin/descript-txt/othersurfacechange.md)
- **検索語**: othersurfacechange
- **対応状況**: ⚠️ 一部対応

## 突合結果

`ui/ts/ghost/command-handler/defaults/system-handlers.ts` に `set:othersurfacechange` ハンドラが存在する一方、`src-tauri/src/commands/ext.rs` のプラグイン `descript.txt` 読み込みでの `othersurfacechange` キー参照とプラグイン向け `OnOtherSurfaceChange` 自動通知制御は未対応。

## 実装箇所

- `ui/ts/ghost/command-handler/defaults/system-handlers.ts:126` `registerCommandHandler("set:othersurfacechange", async (handler, args) => {`
