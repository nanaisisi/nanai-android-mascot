//! ゴーストネットワーク更新チェックコマンド

use super::super::helpers::{
    is_noupdate_excluded, read_noupdate_patterns, resolve_target_ghost_name,
    resolve_update_ghost_dir, validate_update_path,
};
use crate::commands::update::dau::*;

/// 更新定義ファイル (`updates2.dau` / `updates.txt`) のバイト列を UTF-8 / Shift_JIS 自動判定でデコードする
fn decode_update_definition_bytes(bytes: &[u8]) -> String {
    let bytes = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(bytes);
    if let Ok(utf8_str) = std::str::from_utf8(bytes) {
        let lower_head: String = utf8_str
            .lines()
            .take(5)
            .collect::<Vec<_>>()
            .join("\n")
            .to_ascii_lowercase();
        if !lower_head.contains("charset,shift_jis") && !lower_head.contains("charset,cp932") {
            return utf8_str.to_string();
        }
    }
    let (decoded, _, _) = encoding_rs::SHIFT_JIS.decode(bytes);
    decoded.to_string()
}

/// 更新定義ファイルの候補 URL を優先順（ゴーストルート優先、旧仕様 `ghost/master/` フォールバック）に生成する
fn build_update_candidate_urls(homeurl: &str) -> Vec<String> {
    let base = homeurl.trim_end_matches('/');
    vec![
        format!("{}/updates2.dau", base),
        format!("{}/updates.txt", base),
        format!("{}/ghost/master/updates2.dau", base),
        format!("{}/ghost/master/updates.txt", base),
    ]
}

pub(super) async fn check_dir_update(
    target_dir: &std::path::Path,
    target_name: &str,
    homeurl: Option<String>,
    missing_homeurl_msg: String,
) -> Result<UpdateCheckResult, String> {
    let homeurl = match homeurl {
        Some(url) => url,
        None => {
            return Ok(UpdateCheckResult::new(
                false,
                "".to_string(),
                target_name.to_string(),
                vec![],
                0,
                missing_homeurl_msg,
            ));
        }
    };

    let client = reqwest::Client::builder()
        .user_agent("NanaiAndroidMascot/1.0 (SSP Compatible)")
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| e.to_string())?;

    // ゴーストルート直下 (updates2.dau / updates.txt) を優先し、無ければ旧仕様 ghost/master/ へフォールバック
    let mut update_content = None;
    for url in build_update_candidate_urls(&homeurl) {
        if let Ok(resp) = client.get(&url).send().await
            && resp.status().is_success()
            && let Ok(bytes) = resp.bytes().await
        {
            update_content = Some(decode_update_definition_bytes(&bytes));
            break;
        }
    }

    let content = update_content.ok_or_else(|| {
        format!(
            "更新情報ファイル (updates2.dau / updates.txt) の取得に失敗しました ({})",
            homeurl
        )
    })?;

    let noupdate_patterns = read_noupdate_patterns(target_dir);
    let entries: Vec<_> = parse_update_definition(&content)
        .into_iter()
        .filter(|entry| {
            !entry.is_ignore()
                && !entry.is_ignore_flag()
                && !is_noupdate_excluded(entry.path(), &noupdate_patterns)
        })
        .collect();
    for entry in &entries {
        validate_update_path(entry.path())?;
    }

    // 候補ファイルの存在確認およびMD5ハッシュ計算を tokio::task::JoinSet により非同期並列実行
    let mut join_set = tokio::task::JoinSet::new();
    for (index, entry) in entries.into_iter().enumerate() {
        let target_dir = target_dir.to_path_buf();
        join_set.spawn_blocking(move || {
            let local_file_path = target_dir.join(entry.path());
            let mut needs_update = false;

            if entry.is_delete() || entry.is_delete_flag() {
                needs_update = local_file_path.exists();
            } else if (entry.is_readonly() || entry.is_readonly_flag()) && local_file_path.exists()
            {
                needs_update = false;
            } else if !local_file_path.exists() {
                needs_update = true;
            } else if !entry.md5().is_empty() {
                if let Some(local_md5) = calculate_file_md5(&local_file_path) {
                    if local_md5 != entry.md5() {
                        needs_update = true;
                    }
                } else {
                    needs_update = true;
                }
            }

            (index, entry, needs_update)
        });
    }

    let mut indexed_diff = Vec::new();
    while let Some(res) = join_set.join_next().await {
        if let Ok((index, entry, needs_update)) = res
            && needs_update
        {
            indexed_diff.push((index, entry));
        }
    }

    // updates2.dau 元の出現順を保持
    indexed_diff.sort_by_key(|(idx, _)| *idx);
    let diff_files: Vec<_> = indexed_diff.into_iter().map(|(_, entry)| entry).collect();

    let has_update = !diff_files.is_empty();
    let total_count = diff_files.len();
    let message = if has_update {
        format!("更新対象ファイルが {} 件見つかりました", total_count)
    } else {
        "最新の状態です。更新ファイルはありません".to_string()
    };

    Ok(UpdateCheckResult::new(
        has_update,
        homeurl,
        target_name.to_string(),
        diff_files,
        total_count,
        message,
    ))
}

/// ゴーストの更新チェック
#[tauri::command]
pub async fn check_ghost_update(
    state: tauri::State<'_, crate::common::state::AppState>,
    app_handle: tauri::AppHandle,
    ghost_name: Option<String>,
    ghost_path: Option<String>,
) -> Result<UpdateCheckResult, String> {
    let target_ghost = resolve_target_ghost_name(&state, ghost_name)?;

    let ghost_dir = resolve_update_ghost_dir(&target_ghost, ghost_path.as_deref(), &app_handle);
    let homeurl = get_ghost_homeurl(&ghost_dir);
    let missing_msg = format!(
        "ゴースト「{}」に homeurl が設定されていません",
        target_ghost
    );

    check_dir_update(&ghost_dir, &target_ghost, homeurl, missing_msg).await
}

#[cfg(test)]
mod tests {
    use super::{build_update_candidate_urls, decode_update_definition_bytes};

    #[test]
    fn test_decode_update_definition_bytes_utf8_and_shift_jis() {
        let utf8_with_bom = "\u{FEFF}ghost/master/辞書.txt\x01abc\n".as_bytes();
        assert_eq!(
            decode_update_definition_bytes(utf8_with_bom),
            "ghost/master/辞書.txt\x01abc\n"
        );

        let (sjis_bytes, _, _) =
            encoding_rs::SHIFT_JIS.encode("charset,Shift_JIS\nghost/master/辞書.txt\x01abc\n");
        assert!(decode_update_definition_bytes(&sjis_bytes).contains("ghost/master/辞書.txt"));
    }

    #[test]
    fn test_build_update_candidate_urls_with_trailing_slash() {
        let urls = build_update_candidate_urls("https://example.com/ghost/");
        assert_eq!(
            urls,
            vec![
                "https://example.com/ghost/updates2.dau",
                "https://example.com/ghost/updates.txt",
                "https://example.com/ghost/ghost/master/updates2.dau",
                "https://example.com/ghost/ghost/master/updates.txt",
            ]
        );
    }

    #[test]
    fn test_build_update_candidate_urls_without_trailing_slash() {
        let urls = build_update_candidate_urls("https://example.com/ghost");
        assert_eq!(
            urls,
            vec![
                "https://example.com/ghost/updates2.dau",
                "https://example.com/ghost/updates.txt",
                "https://example.com/ghost/ghost/master/updates2.dau",
                "https://example.com/ghost/ghost/master/updates.txt",
            ]
        );
    }
}
