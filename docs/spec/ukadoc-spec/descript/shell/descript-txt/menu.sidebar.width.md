# menu.sidebar.width,数値

- **規格**: [menu.sidebar.width.md](../../../../../ukadoc-spec/descript/shell/descript-txt/menu.sidebar.width.md)
- **検索語**: menu.sidebar.width
- **対応状況**: ⚠️ 一部対応

## 突合結果

未確認・未実装。


## 実装箇所

- `src-tauri/src/ghost/scan/shell/theme.rs:42` `let side_width = merged.get("menu.sidebar.width").cloned();`
- `ui/ts/ui/app-menu.ts:207` `sidebar_width: manifestDescript["menu.sidebar.width"] || "",`
- `ui/ts/ui/renderers/menu-theme-renderer.ts:50` `{ resource: "menu.sidebar.width", field: "sidebar_width" },`
