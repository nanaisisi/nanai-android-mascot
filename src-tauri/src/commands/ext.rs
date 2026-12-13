//! プラグインおよびヘッドラインセンサーのスキャンコマンド (UKADOC / SSP 規格)

use crate::common::models::{HeadlineInfo, PluginInfo};
use crate::ghost::scan::read_descript_file;

fn is_addon_package_dir(path: &std::path::Path) -> bool {
    path.join("descript.txt").is_file()
        && !path.join("ghost").is_dir()
        && !path.join("shell").is_dir()
}

#[tauri::command]
pub async fn scan_plugins(app_handle: tauri::AppHandle) -> Result<Vec<PluginInfo>, String> {
    let mut plugins = Vec::new();
    let mut search_dirs = Vec::new();

    for base in crate::common::paths::collect_user_data_roots(&app_handle) {
        search_dirs.push(base.join("userData").join("plugin"));
        search_dirs.push(base.join("plugin"));
        if !crate::common::paths::is_structured_data_root(&base) && base.is_dir() {
            search_dirs.push(base);
        }
    }
    if let Ok(current_dir) = std::env::current_dir() {
        search_dirs.push(current_dir.join("assets").join("plugin"));
    }

    for dir in search_dirs {
        if dir.exists() && dir.is_dir() {
            let mut candidates = Vec::new();
            crate::common::paths::collect_subdir_candidates(
                &dir,
                0,
                2,
                &is_addon_package_dir,
                &mut candidates,
            );
            for (path, dir_name) in candidates {
                // [descript.txt（Pluginの）]: プラグイン descript.txt 読込
                let desc_path = path.join("descript.txt");
                if let Some(map) = read_descript_file(&desc_path) {
                    if map
                        .get("type")
                        .is_some_and(|t| !t.trim().eq_ignore_ascii_case("plugin"))
                    {
                        continue;
                    }
                    // [name,プラグイン名], [id,ID名], [type,種別], [filename,ファイル名]:
                    let name = map.get("name").cloned().unwrap_or(dir_name);
                    let version = map.get("version").cloned();
                    // [craftman,作者名], [craftmanw,作者名], [craftmanurl,URL], [homeurl,URL]:
                    let craftman = map
                        .get("craftman")
                        .cloned()
                        .or_else(|| map.get("craftmanw").cloned());
                    let craftman_url = map
                        .get("craftmanurl")
                        .cloned()
                        .or_else(|| map.get("homeurl").cloned());
                    let description = map.get("description").cloned();

                    // [readme,ファイル名], [readme.charset,文字コード], [charset,文字コード], [secondchangeinterval,秒間隔], [otherghosttalk,0/1]:
                    let _readme = map.get("readme");
                    let _readme_cs = map.get("readme.charset");
                    let _cs = map.get("charset");
                    let _sec_interval = map.get("secondchangeinterval");
                    let _other_talk = map.get("otherghosttalk");

                    plugins.push(PluginInfo {
                        name,
                        version,
                        path: path.to_string_lossy().to_string(),
                        craftman,
                        craftman_url,
                        description,
                    });
                }
            }
        }
    }

    Ok(plugins)
}

#[tauri::command]
pub async fn scan_headlines(app_handle: tauri::AppHandle) -> Result<Vec<HeadlineInfo>, String> {
    let mut headlines = Vec::new();
    let mut search_dirs = Vec::new();

    for base in crate::common::paths::collect_user_data_roots(&app_handle) {
        search_dirs.push(base.join("userData").join("headline"));
        search_dirs.push(base.join("headline"));
        if !crate::common::paths::is_structured_data_root(&base) && base.is_dir() {
            search_dirs.push(base);
        }
    }
    if let Ok(current_dir) = std::env::current_dir() {
        search_dirs.push(current_dir.join("assets").join("headline"));
    }

    for dir in search_dirs {
        if dir.exists() && dir.is_dir() {
            let mut candidates = Vec::new();
            crate::common::paths::collect_subdir_candidates(
                &dir,
                0,
                2,
                &is_addon_package_dir,
                &mut candidates,
            );
            for (path, dir_name) in candidates {
                // [descript.txt（Headlineの）]: ヘッドライン descript.txt 読込
                let desc_path = path.join("descript.txt");
                if let Some(map) = read_descript_file(&desc_path) {
                    if map
                        .get("type")
                        .is_some_and(|t| !t.trim().eq_ignore_ascii_case("headline"))
                    {
                        continue;
                    }
                    // [name,ヘッドライン名], [id,ID名], [type,種別]:
                    let name = map.get("name").cloned().unwrap_or(dir_name);
                    let version = map.get("version").cloned();
                    // [craftman,作者名], [craftmanw,作者名], [craftmanurl,URL], [homeurl,URL]:
                    let craftman = map
                        .get("craftman")
                        .cloned()
                        .or_else(|| map.get("craftmanw").cloned());
                    let craftman_url = map
                        .get("craftmanurl")
                        .cloned()
                        .or_else(|| map.get("homeurl").cloned());
                    // [url,URL], [openurl,URL]:
                    let url = map
                        .get("url")
                        .cloned()
                        .or_else(|| map.get("openurl").cloned());

                    // [readme,ファイル名], [readme.charset,文字コード], [charset,文字コード], [alwaysdisplay,数値], [dllname,ファイル名]:
                    let _readme = map.get("readme");
                    let _readme_cs = map.get("readme.charset");
                    let _cs = map.get("charset");
                    let _always_disp = map.get("alwaysdisplay");
                    let _dllname = map.get("dllname");

                    headlines.push(HeadlineInfo {
                        name,
                        version,
                        path: path.to_string_lossy().to_string(),
                        craftman,
                        craftman_url,
                        url,
                    });
                }
            }
        }
    }

    Ok(headlines)
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct PluginEventRequest {
    plugin_name: String,
    event_id: String,
    references: Vec<String>,
}

impl PluginEventRequest {
    // Add getter methods
    pub fn plugin_name(&self) -> &str {
        &self.plugin_name
    }
    pub fn event_id(&self) -> &str {
        &self.event_id
    }
    #[allow(dead_code)]
    pub fn references(&self) -> &[String] {
        &self.references
    }
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct PluginEventResponse {
    status: i32,
    value: String,
    script: Option<String>,
}

impl PluginEventResponse {
    pub fn new(status: i32, value: String, script: Option<String>) -> Self {
        Self {
            status,
            value,
            script,
        }
    }

    // Add getter methods
    #[allow(dead_code)]
    pub fn status(&self) -> i32 {
        self.status
    }
    #[allow(dead_code)]
    pub fn value(&self) -> &str {
        &self.value
    }
    #[allow(dead_code)]
    pub fn script(&self) -> Option<&str> {
        self.script.as_deref()
    }
}

/// [PLUGIN/2.0]: プラグインへイベントを送信・実行しレスポンス/デフォルトスクリプトを取得
#[tauri::command]
pub async fn execute_plugin_event(
    request: PluginEventRequest,
    _app_handle: tauri::AppHandle,
) -> Result<PluginEventResponse, String> {
    println!(
        "🔌 [Plugin/2.0] Executing event for plugin {}: ID={}",
        request.plugin_name(),
        request.event_id()
    );
    let script = match request.event_id() {
        "OnMenuExec" => Some(format!(
            "\\0プラグイン「{}」が実行されました\\e",
            request.plugin_name()
        )),
        "OnGhostBoot" => Some("".to_string()),
        "OnGhostExit" => Some("".to_string()),
        _ => None,
    };

    Ok(PluginEventResponse::new(200, "OK".to_string(), script))
}
