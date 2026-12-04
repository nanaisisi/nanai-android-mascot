# menu.sidebar.color,色

- **規格**: [menu.sidebar.color.md](../../../../../ukadoc-spec/descript/shell/descript-txt/menu.sidebar.color.md)
- **検索語**: menu.sidebar.color
- **対応状況**: ⚠️ 一部対応

## 突合結果

未確認・未実装。


## 実装箇所

- `src-tauri/src/ghost/scan/shell/theme.rs:39` `let side_color = parse_color("menu.sidebar.color");`
- `ui/ts/ui/app-menu.ts:204` `sidebar_color: manifestDescript["menu.sidebar.color"] || "",`
- `ui/ts/ui/renderers/menu-theme-renderer.ts:47` `{ resource: "menu.sidebar.color", field: "sidebar_color" },`
