# アンインストールする

- **規格**: [boot.md](../../../../ukadoc-ssp/howto/boot.md) ([公式版](https://ukatech.shillest.net/ukadoc-ssp/howto-boot.html))
- **検索語**: uninstall
- **対応状況**: ✅ 実装済

## 突合結果

SSP 本体のアンインストール手順。


## 実装箇所

- `ui/ts/core/actions/menu-action-dispatcher.ts:600` `action === "uninstall-ghost" ||`
- `ui/menu-iframe.html:45` `<button type="button" class="menu-item main-only" id="uninstall-btn" role="menui`
- `tests/core/app/app-actions.test.ts:125` `await handle("uninstall");`
- `ui/ts/core/actions/menu-action-dispatcher.ts:601` `action === "uninstall" ||`
- `ui/ts/ui/command-palette.ts:99` `id: "cmd-uninstall-ghost",`
- `tests/core/app/app-actions.test.ts:126` `await handle("uninstall-ghost");`
