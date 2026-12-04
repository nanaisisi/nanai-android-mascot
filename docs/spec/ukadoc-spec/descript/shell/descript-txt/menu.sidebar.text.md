# menu.sidebar.text,文字列

- **規格**: [menu.sidebar.text.md](../../../../../ukadoc-spec/descript/shell/descript-txt/menu.sidebar.text.md)
- **検索語**: menu.sidebar.text
- **対応状況**: ⚠️ 一部対応

## 突合結果

未確認・未実装。


## 実装箇所

- `src-tauri/src/ghost/scan/shell/theme.rs:41` `let side_text = merged.get("menu.sidebar.text").cloned();`
- `ui/ts/ui/app-menu.ts:206` `sidebar_text: manifestDescript["menu.sidebar.text"] || "",`
- `ui/ts/ui/renderers/menu-theme-renderer.ts:49` `{ resource: "menu.sidebar.text", field: "sidebar_text" },`
