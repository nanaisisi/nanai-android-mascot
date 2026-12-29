use crate::common::models::GhostInfo;
use crate::common::paths::{open_text_file, resolve_ghost_directory};
use crate::ghost::scan::assets::{discover_ghost_assets, load_ghost_thumbnail_data_url};
use crate::ghost::scan::directory::manifest::parse_ghost_manifest;
use crate::ghost::scan::directory::package_files::{
    find_ghost_readme, find_ghost_terms, find_ghost_thumbnail,
};
use crate::ghost::scan::shell::{load_shiori_menu_bitmap_data_url, scan_shells_from_ghost};
use crate::ghost::scan::translator::{find_ghost_makoto, find_shell_makoto, translate_order};
use std::path::{Path, PathBuf};

fn resolve_ghost_dir_opt(ghost_name: &str, app_handle: &tauri::AppHandle) -> Option<PathBuf> {
    resolve_ghost_directory(ghost_name, app_handle).ok()
}

#[tauri::command]
pub async fn get_ghost_info(
    ghost_name: String,
    app_handle: tauri::AppHandle,
) -> Result<GhostInfo, String> {
    let dir = resolve_ghost_dir_opt(&ghost_name, &app_handle)
        .ok_or_else(|| format!("Ghost not found: {}", ghost_name))?;

    let manifest = parse_ghost_manifest(&dir, &ghost_name);
    let shells = scan_shells_from_ghost(&dir);

    // 省略されているプロパティはデフォルト値かNoneを入れる
    Ok(GhostInfo {
        assets: Default::default(),
        name: manifest.display_name().to_string(),
        version: manifest.version().map(ToString::to_string),
        path: dir.to_string_lossy().to_string(),
        sakura_name: manifest.sakura_name().map(ToString::to_string),
        kero_name: manifest.kero_name().map(ToString::to_string),
        num_characters: manifest.num_characters(),
        shiori: manifest.shiori().map(ToString::to_string),
        makoto: manifest.makoto().map(ToString::to_string),
        craftman: manifest.craftman().map(ToString::to_string),
        craftman_url: manifest.craftman_url().map(ToString::to_string),
        license: manifest.license().map(ToString::to_string),
        install_kind: None,
        shells,
        group: manifest.group().map(ToString::to_string),
        install_date: None,
        update_date: None,
        update_result: None,
        recommended_balloon: manifest.recommended_balloon().map(ToString::to_string),
        recommended_balloon_path: manifest.recommended_balloon_path().map(ToString::to_string),
        default_balloon_path: manifest.default_balloon_path().map(ToString::to_string),
        balloon_defaultsurface: manifest.balloon_defaultsurface(),
        sakura_balloon_defaultsurface: manifest.sakura_balloon_defaultsurface(),
        kero_balloon_defaultsurface: manifest.kero_balloon_defaultsurface(),
        char_balloon_defaultsurfaces: manifest.char_balloon_defaultsurfaces().clone(),
        char_seriko_defaultsurfaces: manifest.char_seriko_defaultsurfaces().clone(),
        shiori_version: manifest.shiori_version().map(ToString::to_string),
        shiori_cache: manifest.shiori_cache().map(ToString::to_string),
        shiori_encoding: manifest.shiori_encoding().map(ToString::to_string),
        shiori_forceencoding: manifest.shiori_forceencoding().map(ToString::to_string),
        shiori_escape_unknown: manifest.shiori_escape_unknown().map(ToString::to_string),
        shiori_logo_file: manifest.shiori_logo_file().map(ToString::to_string),
        shiori_logo_align: manifest.shiori_logo_align().map(ToString::to_string),
        shiori_logo_x: manifest.shiori_logo_x(),
        shiori_logo_y: manifest.shiori_logo_y(),
        dont_need_onmousemove: manifest.dont_need_onmousemove(),
        dont_need_bind: manifest.dont_need_bind(),
        dont_need_seriko_talk: manifest.dont_need_seriko_talk(),
        name_allowoverride: manifest.name_allowoverride(),
    })
}

#[derive(Debug, Clone, Default, serde::Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BalloonPolicy {
    /// 切り替え先として決まったバルーンのディレクトリ名 (推奨 ＞ シェル標準 ＞ ゴースト標準 ＞ ゴースト専用バルーン先頭)
    pub effective: Option<String>,
    /// ゴースト側「推奨」バルーンのディレクトリ名 (他へ切り替える際の警告判定に使う)
    pub recommended: Option<String>,
}

/// バルーン名・フォルダ名・UUID を、利用可能なバルーン一覧（専用バルーン先頭・共有後続）から解決する。
fn resolve_balloon_ref(
    value: &str,
    balloons: &[crate::commands::shell::balloon::BalloonInfo],
) -> String {
    let wanted = value.trim();
    let leaf = wanted
        .trim_end_matches(['/', '\\'])
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or(wanted);
    balloons
        .iter()
        .find(|b| {
            b.dir_name().trim().eq_ignore_ascii_case(wanted)
                || b.dir_name().trim().eq_ignore_ascii_case(leaf)
                || b.name().trim().eq_ignore_ascii_case(wanted)
                || b.descript()
                    .get("uuid")
                    .is_some_and(|u| u.trim().eq_ignore_ascii_case(wanted))
        })
        .map(|b| b.dir_name().to_string())
        .unwrap_or_else(|| wanted.to_string())
}

pub fn compute_balloon_policy(
    ghost_dir: &Path,
    shell_name: Option<&str>,
    balloons: &[crate::commands::shell::balloon::BalloonInfo],
) -> BalloonPolicy {
    use crate::ghost::scan::directory::manifest::{
        resolve_balloon_for_shell, resolve_recommended_balloon,
    };
    use crate::ghost::scan::read_descript_file;

    let ghost_map =
        read_descript_file(&ghost_dir.join("ghost").join("master").join("descript.txt"))
            .or_else(|| read_descript_file(&ghost_dir.join("descript.txt")))
            .unwrap_or_default();
    let shell_map = shell_name
        .filter(|s| !s.is_empty())
        .and_then(|s| read_descript_file(&ghost_dir.join("shell").join(s).join("descript.txt")));

    let private_first = balloons
        .iter()
        .find(|b| b.is_private())
        .map(|b| b.dir_name().to_string())
        .or_else(|| {
            crate::commands::shell::balloon::scan_private_balloons_in_ghost_dir(ghost_dir)
                .into_iter()
                .next()
                .map(|b| b.dir_name().to_string())
        });

    BalloonPolicy {
        effective: resolve_balloon_for_shell(&ghost_map, shell_map.as_ref())
            .map(|v| resolve_balloon_ref(&v, balloons))
            .or(private_first),
        recommended: resolve_recommended_balloon(&ghost_map)
            .map(|v| resolve_balloon_ref(&v, balloons)),
    }
}

#[tauri::command]
pub async fn get_balloon_policy(
    ghost_name: String,
    shell_name: Option<String>,
    app_handle: tauri::AppHandle,
) -> Result<BalloonPolicy, String> {
    let dir = resolve_ghost_dir_opt(&ghost_name, &app_handle)
        .ok_or_else(|| format!("Ghost not found: {}", ghost_name))?;
    let balloons =
        crate::commands::shell::balloon::scan_balloons_for_ghost_dir(Some(&dir), &app_handle);
    Ok(compute_balloon_policy(
        &dir,
        shell_name.as_deref(),
        &balloons,
    ))
}

#[tauri::command]
pub async fn load_shiori_menu_bitmap(
    ghost_name: String,
    shell_name: Option<String>,
    rel_path: String,
    app_handle: tauri::AppHandle,
) -> Result<Option<String>, String> {
    let dir = resolve_ghost_dir_opt(&ghost_name, &app_handle)
        .ok_or_else(|| format!("Ghost not found: {}", ghost_name))?;
    let ghost_master_dir = dir.join("ghost").join("master");
    let shell_dir = dir
        .join("shell")
        .join(shell_name.as_deref().unwrap_or("master"));
    Ok(load_shiori_menu_bitmap_data_url(
        &rel_path,
        &ghost_master_dir,
        &shell_dir,
        &dir,
    ))
}

fn matches_target_ghost(
    candidate_name: &str,
    target_name: &str,
    target_dir: &Path,
    app_handle: &tauri::AppHandle,
) -> bool {
    candidate_name == target_name
        || resolve_ghost_dir_opt(candidate_name, app_handle).as_deref() == Some(target_dir)
}

fn unload_ghost_engines_for_target(
    ghost_name: &str,
    target_dir: &Path,
    app_handle: &tauri::AppHandle,
) {
    use tauri::Manager;

    let state = app_handle.state::<crate::common::AppState>();
    let mut should_unload_main = false;
    {
        let mut current = state.current_ghost_name.lock();
        if current
            .as_deref()
            .is_some_and(|name| matches_target_ghost(name, ghost_name, target_dir, app_handle))
        {
            *current = None;
            should_unload_main = true;
        }
    }

    let matching_ids: Vec<String> = {
        let mut active = state.active_ghosts.lock();
        let ids: Vec<String> = active
            .iter()
            .filter(|(_, name)| matches_target_ghost(name, ghost_name, target_dir, app_handle))
            .map(|(id, _)| id.clone())
            .collect();
        for id in &ids {
            active.remove(id);
            if id == "main" {
                should_unload_main = true;
            }
        }
        ids
    };

    if should_unload_main && let Some(mut engine) = state.shiori_engine.lock().take() {
        let _ = engine.unload();
    }

    if !matching_ids.is_empty() {
        let mut engines = state.ghost_engines.lock();
        for id in matching_ids {
            if let Some(mut engine) = engines.remove(&id) {
                let _ = engine.unload();
            }
        }
    }
}

#[cfg(windows)]
fn clear_readonly_recursive(path: &Path) {
    let Ok(meta) = std::fs::symlink_metadata(path) else {
        return;
    };
    let mut perms = meta.permissions();
    if perms.readonly() {
        #[expect(
            clippy::permissions_set_readonly_false,
            reason = "Windows-only helper: clears the DOS readonly attribute without Unix mode bits"
        )]
        perms.set_readonly(false);
        let _ = std::fs::set_permissions(path, perms);
    }
    if meta.is_dir()
        && let Ok(entries) = std::fs::read_dir(path)
    {
        for entry in entries.flatten() {
            clear_readonly_recursive(&entry.path());
        }
    }
}

fn remove_dir_all_safe(dir: &Path) -> std::io::Result<()> {
    let target = if let (Some(parent), Some(name)) = (dir.parent(), dir.file_name()) {
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let staging = parent.join(format!(
            ".removing_{}_{}_{}",
            name.to_string_lossy(),
            std::process::id(),
            stamp
        ));
        std::fs::rename(dir, &staging)?;
        staging
    } else {
        dir.to_path_buf()
    };

    match std::fs::remove_dir_all(&target) {
        Ok(()) => Ok(()),
        Err(err) if err.kind() == std::io::ErrorKind::PermissionDenied => {
            #[cfg(windows)]
            clear_readonly_recursive(&target);
            std::fs::remove_dir_all(&target)
        }
        Err(err) => Err(err),
    }
}

#[tauri::command]
pub async fn uninstall_ghost(
    ghost_name: String,
    skip_confirm: Option<bool>,
    app_handle: tauri::AppHandle,
) -> Result<bool, String> {
    use tauri::Manager;
    use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

    if !skip_confirm.unwrap_or(false) {
        let state = app_handle.state::<crate::common::AppState>();
        *state.is_dialog_open.lock() = true;

        let confirmed = tauri::async_runtime::spawn_blocking({
            let app = app_handle.clone();
            let name = ghost_name.clone();
            move || {
                app.dialog()
                    .message(format!(
                        "ゴースト「{name}」をアンインストールしますか？\nゴーストのファイルはすべて削除されます（復元できません）。"
                    ))
                    .title("アンインストール確認")
                    .kind(MessageDialogKind::Warning)
                    .buttons(MessageDialogButtons::OkCancel)
                    .blocking_show()
            }
        })
        .await
        .unwrap_or(false);
        *app_handle
            .state::<crate::common::AppState>()
            .is_dialog_open
            .lock() = false;

        if !confirmed {
            return Ok(false);
        }
    }

    let Some(dir) = resolve_ghost_dir_opt(&ghost_name, &app_handle) else {
        return Ok(false);
    };

    unload_ghost_engines_for_target(&ghost_name, &dir, &app_handle);
    nam_vfs::invalidate_vfs_cache(&dir);
    crate::commands::shell::balloon::invalidate_balloon_cache();
    if let Ok(mut cache) = nam_surface::GLOBAL_SURFACE_CACHE.lock() {
        cache.clear();
    }

    remove_dir_all_safe(&dir)
        .map(|_| true)
        .map_err(|e| format!("ゴーストの削除に失敗しました: {e}"))
}

fn copy_dir_recursive(src: &Path, dst: &Path) -> Result<(), String> {
    std::fs::create_dir_all(dst)
        .map_err(|e| format!("移動先ディレクトリの作成に失敗しました: {e}"))?;
    let entries = std::fs::read_dir(src)
        .map_err(|e| format!("移動元ディレクトリの読み取りに失敗しました: {e}"))?;
    for entry in entries.flatten() {
        let path = entry.path();
        let target = dst.join(entry.file_name());
        if path.is_dir() {
            copy_dir_recursive(&path, &target)?;
        } else {
            std::fs::copy(&path, &target)
                .map_err(|e| format!("ファイルのコピーに失敗しました: {e}"))?;
        }
    }
    Ok(())
}

/// ゴーストを別の読み込みフォルダ（グループ）へ移動する（SSP 準拠: 起動中不可・同名衝突時はリネーム）
#[tauri::command]
pub async fn move_ghost_to_folder(
    ghost_name: String,
    target_folder: String,
    app_handle: tauri::AppHandle,
) -> Result<String, String> {
    use tauri::Manager;

    let dir = resolve_ghost_dir_opt(&ghost_name, &app_handle)
        .ok_or_else(|| format!("Ghost not found: {}", ghost_name))?;

    {
        let state = app_handle.state::<crate::common::AppState>();
        let active = state.active_ghosts.lock();
        let is_active = active
            .iter()
            .any(|(k, v)| k == &ghost_name || v == &ghost_name || Path::new(v) == dir);
        if is_active {
            return Err("起動中のゴーストは別のフォルダへ移動できません。".to_string());
        }
    }

    let dest_root = crate::common::paths::parse_user_supplied_path(target_folder.trim())?;
    if !dest_root.exists() {
        std::fs::create_dir_all(&dest_root)
            .map_err(|e| format!("移動先フォルダの作成に失敗しました: {e}"))?;
    }
    if !dest_root.is_dir() {
        return Err(format!(
            "移動先がディレクトリではありません: {}",
            dest_root.display()
        ));
    }

    let src_folder_name = dir
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "移動元フォルダ名を解決できませんでした。".to_string())?
        .to_string();

    if dir.parent().is_some_and(|p| p == dest_root) {
        return Ok(crate::common::paths::clean_verbatim_path(
            &dir.to_string_lossy(),
        ));
    }

    let mut dest_dir = dest_root.join(&src_folder_name);
    if dest_dir.exists() {
        let mut idx = 2usize;
        loop {
            let candidate = dest_root.join(format!("{src_folder_name} ({idx})"));
            if !candidate.exists() {
                dest_dir = candidate;
                break;
            }
            idx += 1;
        }
    }

    if let Err(_rename_err) = std::fs::rename(&dir, &dest_dir) {
        copy_dir_recursive(&dir, &dest_dir)?;
        remove_dir_all_safe(&dir)
            .map_err(|e| format!("移動元ディレクトリの削除に失敗しました: {e}"))?;
    }

    nam_vfs::invalidate_vfs_cache(&dir);
    nam_vfs::invalidate_vfs_cache(&dest_dir);
    crate::commands::shell::balloon::invalidate_balloon_cache();

    Ok(crate::common::paths::clean_verbatim_path(
        &dest_dir.to_string_lossy(),
    ))
}

pub fn read_ghost_readme_from_dir(dir: &Path) -> Option<String> {
    let path = find_ghost_readme(dir)?;
    open_text_file(&path).ok()
}

pub fn read_ghost_terms_from_dir(dir: &Path) -> Option<String> {
    let path = find_ghost_terms(dir)?;
    open_text_file(&path).ok()
}

pub fn resolve_ghost_thumbnail_from_dir(dir: &Path) -> Option<String> {
    find_ghost_thumbnail(dir)
        .map(|p| p.to_string_lossy().to_string())
        .or_else(|| discover_ghost_assets(dir).thumbnail)
}

pub fn resolve_ghost_thumbnail_data_url_from_dir(dir: &Path) -> Option<String> {
    resolve_ghost_thumbnail_from_dir(dir).and_then(|p| load_ghost_thumbnail_data_url(Path::new(&p)))
}

#[tauri::command]
pub async fn get_ghost_readme(
    ghost_name: String,
    app_handle: tauri::AppHandle,
) -> Result<Option<String>, String> {
    let dir = resolve_ghost_dir_opt(&ghost_name, &app_handle)
        .ok_or_else(|| format!("Ghost not found: {ghost_name}"))?;
    Ok(read_ghost_readme_from_dir(&dir))
}

#[tauri::command]
pub async fn get_ghost_terms(
    ghost_name: String,
    app_handle: tauri::AppHandle,
) -> Result<Option<String>, String> {
    let dir = resolve_ghost_dir_opt(&ghost_name, &app_handle)
        .ok_or_else(|| format!("Ghost not found: {ghost_name}"))?;
    Ok(read_ghost_terms_from_dir(&dir))
}

#[tauri::command]
pub async fn get_ghost_thumbnail(
    ghost_name: String,
    app_handle: tauri::AppHandle,
) -> Result<Option<String>, String> {
    let dir = resolve_ghost_dir_opt(&ghost_name, &app_handle)
        .ok_or_else(|| format!("Ghost not found: {ghost_name}"))?;
    Ok(resolve_ghost_thumbnail_data_url_from_dir(&dir))
}

#[derive(Debug, Clone, serde::Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MakotoTranslatorsInfo {
    pub ghost_makoto: Option<String>,
    pub shell_makoto: Option<String>,
    pub order: Vec<String>,
}

/// ゴーストディレクトリとシェル名から makoto.dll の配置と適用順序を検出する。
pub fn detect_makoto_translators(
    ghost_dir: &Path,
    descript_makoto: Option<&str>,
    shell_name: Option<&str>,
) -> MakotoTranslatorsInfo {
    let shell = shell_name.filter(|s| !s.is_empty()).unwrap_or("master");
    let shell_dir = ghost_dir.join("shell").join(shell);
    let ghost_makoto =
        find_ghost_makoto(ghost_dir, descript_makoto).map(|p| p.to_string_lossy().to_string());
    let shell_makoto = find_shell_makoto(&shell_dir).map(|p| p.to_string_lossy().to_string());
    let order = translate_order(ghost_makoto.is_some(), shell_makoto.is_some())
        .into_iter()
        .map(ToString::to_string)
        .collect();
    MakotoTranslatorsInfo {
        ghost_makoto,
        shell_makoto,
        order,
    }
}

#[tauri::command]
pub async fn get_makoto_translators(
    ghost_name: String,
    shell_name: Option<String>,
    app_handle: tauri::AppHandle,
) -> Result<MakotoTranslatorsInfo, String> {
    let dir = resolve_ghost_dir_opt(&ghost_name, &app_handle)
        .ok_or_else(|| format!("Ghost not found: {}", ghost_name))?;
    let manifest = parse_ghost_manifest(&dir, &ghost_name);
    Ok(detect_makoto_translators(
        &dir,
        manifest.makoto(),
        shell_name.as_deref(),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_readme_terms_and_thumbnail_from_ghost_dir() {
        let dir = std::env::temp_dir().join(format!("nam_ghost_cmd_{}", std::process::id()));
        let master = dir.join("ghost").join("master");
        std::fs::create_dir_all(&master).unwrap();

        assert_eq!(read_ghost_readme_from_dir(&dir), None);
        assert_eq!(read_ghost_terms_from_dir(&dir), None);
        assert_eq!(resolve_ghost_thumbnail_from_dir(&dir), None);

        std::fs::write(dir.join("readme.txt"), "hello readme").unwrap();
        std::fs::write(dir.join("terms.md"), "hello terms").unwrap();
        std::fs::write(master.join("thumbnail.png"), b"png").unwrap();

        assert_eq!(
            read_ghost_readme_from_dir(&dir).as_deref(),
            Some("hello readme")
        );
        assert_eq!(
            read_ghost_terms_from_dir(&dir).as_deref(),
            Some("hello terms")
        );
        assert!(
            resolve_ghost_thumbnail_from_dir(&dir).is_some_and(|p| p.ends_with("thumbnail.png"))
        );

        // ルート直下の thumbnail.pnr が ghost/master/ より優先される
        std::fs::write(dir.join("thumbnail.pnr"), b"pnr").unwrap();
        assert!(
            resolve_ghost_thumbnail_from_dir(&dir).is_some_and(|p| p.ends_with("thumbnail.pnr"))
        );

        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn detects_makoto_translators_and_order() {
        let dir = std::env::temp_dir().join(format!("nam_makoto_cmd_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let master = dir.join("ghost").join("master");
        let shell_master = dir.join("shell").join("master");
        let shell_alt = dir.join("shell").join("alt");
        std::fs::create_dir_all(&master).unwrap();
        std::fs::create_dir_all(&shell_master).unwrap();
        std::fs::create_dir_all(&shell_alt).unwrap();

        let empty = detect_makoto_translators(&dir, None, None);
        assert_eq!(empty.ghost_makoto, None);
        assert_eq!(empty.shell_makoto, None);
        assert_eq!(empty.order, vec!["shiori"]);

        std::fs::write(master.join("makoto.dll"), b"g").unwrap();
        std::fs::write(shell_master.join("makoto.dll"), b"s").unwrap();
        let both = detect_makoto_translators(&dir, None, None);
        assert!(both.ghost_makoto.is_some());
        assert!(both.shell_makoto.is_some());
        assert_eq!(both.order, vec!["shiori", "ghost", "shell"]);

        std::fs::write(master.join("custom_makoto.dll"), b"cg").unwrap();
        let custom = detect_makoto_translators(&dir, Some("custom_makoto.dll"), Some("alt"));
        assert!(
            custom
                .ghost_makoto
                .as_deref()
                .is_some_and(|p| p.ends_with("custom_makoto.dll"))
        );
        assert_eq!(custom.shell_makoto, None);
        assert_eq!(custom.order, vec!["shiori", "ghost"]);

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn resolves_pnr_thumbnail_data_url_with_top_left_transparency() {
        use base64::Engine;

        let dir = std::env::temp_dir().join(format!("nam_ghost_pnr_cmd_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        let img = image::RgbaImage::from_fn(2, 2, |x, _y| {
            if x == 0 {
                image::Rgba([10, 20, 30, 255])
            } else {
                image::Rgba([200, 100, 50, 255])
            }
        });
        let pnr_path = dir.join("thumbnail.pnr");
        let mut raw_png = Vec::new();
        let mut cursor = std::io::Cursor::new(&mut raw_png);
        img.write_to(&mut cursor, image::ImageFormat::Png).unwrap();
        std::fs::write(&pnr_path, &raw_png).unwrap();

        let data_url = resolve_ghost_thumbnail_data_url_from_dir(&dir).unwrap();
        let b64 = data_url
            .strip_prefix("data:image/png;base64,")
            .expect("expected PNG data URL");
        let decoded = base64::engine::general_purpose::STANDARD
            .decode(b64)
            .unwrap();
        let out_img = image::load_from_memory(&decoded).unwrap().to_rgba8();
        assert_eq!(out_img.get_pixel(0, 0)[3], 0);
        assert_eq!(out_img.get_pixel(1, 0)[3], 255);

        let _ = std::fs::remove_dir_all(&dir);
    }
}
