# menu.sidebar.font.color,色

- **規格**: [menu.sidebar.font.color.md](../../../../../ukadoc-spec/descript/shell/descript-txt/menu.sidebar.font.color.md)
- **検索語**: menu.sidebar.font.color
- **対応状況**: ⚠️ 一部対応

## 突合結果

未確認・未実装。


## 実装箇所

- `src-tauri/src/ghost/scan/shell/theme.rs:40` `let side_font_color = parse_color("menu.sidebar.font.color");`
- `ui/ts/ui/app-menu.ts:205` `sidebar_font_color: manifestDescript["menu.sidebar.font.color"] || "",`
- `ui/ts/ui/renderers/menu-theme-renderer.ts:48` `{ resource: "menu.sidebar.font.color", field: "sidebar_font_color" },`
