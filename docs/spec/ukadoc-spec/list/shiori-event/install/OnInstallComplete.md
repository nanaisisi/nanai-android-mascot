# OnInstallComplete

- **規格**: [OnInstallComplete.md](https://ukatech.shillest.net/ukadoc-spec/list_shiori_event.html#OnInstallComplete) (ukadoc-spec/list/shiori-event/install/OnInstallComplete.md)
- **検索語**: OnInstallComplete
- **対応状況**: ✅ 実装済

## 突合結果

UKADOC 規格準拠の「OnInstallComplete」イベント引数構築 (`build_install_complete_args`) を Rust コアおよび TypeScript アクションとして完全実装。

## 実装箇所

- `crates/nam-wasm/src/protocol/install_protocol/events.rs:31` `/// OnInstallComplete SHIORI 引数生成`
- `ui/ts/core/actions/ghost-install-action.ts:235` `"OnInstallComplete",`
- `tests/ghost/ssp-recent-updates-and-pacing.test.ts:266` `assert.ok(shioriEvents.some((e) => e.event === "OnInstallComplete"));`
- `ui/ts/core/actions/ghost-install-action.ts:249` `"OnInstallComplete",`
- `ui/ts/core/actions/ghost-install-action.ts:269` `"OnInstallComplete",`
- `ui/ts/core/actions/ghost-install-action.ts:292` `"OnInstallComplete",`
