use super::image::*;
use super::info::*;
use super::manifest::*;
use base64::Engine;

#[test]
fn resolves_scope_specific_then_generic() {
    let d = std::env::temp_dir().join("nam_balloon_ui_asset_test");
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    std::fs::write(d.join("clickwait.png"), b"x").unwrap();
    std::fs::write(d.join("clickwaitk.png"), b"x").unwrap();
    assert!(
        resolve_balloon_ui_asset(&d, "clickwait", 1)
            .unwrap()
            .ends_with("clickwaitk.png")
    );
    assert!(
        resolve_balloon_ui_asset(&d, "clickwait", 0)
            .unwrap()
            .ends_with("clickwait.png")
    );
    assert!(resolve_balloon_ui_asset(&d, "ok_up", 0).is_none());
    let _ = std::fs::remove_dir_all(&d);
}

#[test]
fn composites_sibling_pna_alpha_into_png_data_url() {
    let d = std::env::temp_dir().join("nam_balloon_pna_test");
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();

    let base_path = d.join("balloons0.png");
    let pna_path = d.join("balloons0.pna");

    let base_img = image::RgbaImage::from_pixel(2, 2, image::Rgba([255, 10, 20, 255]));
    base_img.save(&base_path).unwrap();

    let mut pna_img = image::GrayImage::new(2, 2);
    pna_img.put_pixel(0, 0, image::Luma([128]));
    pna_img.put_pixel(1, 0, image::Luma([0]));
    pna_img.put_pixel(0, 1, image::Luma([64]));
    pna_img.put_pixel(1, 1, image::Luma([255]));
    pna_img
        .save_with_format(&pna_path, image::ImageFormat::Png)
        .unwrap();

    assert_eq!(
        find_sibling_pna(&base_path).as_deref(),
        Some(pna_path.as_path())
    );
    assert!(find_sibling_pna(&pna_path).is_none());

    let composited = composite_pna_alpha(&base_path, &pna_path).unwrap();
    let decoded = image::load_from_memory(&composited).unwrap().to_rgba8();
    assert_eq!(decoded.get_pixel(0, 0).0, [255, 10, 20, 128]);
    assert_eq!(decoded.get_pixel(1, 0).0, [255, 10, 20, 0]);
    assert_eq!(decoded.get_pixel(0, 1).0, [255, 10, 20, 64]);
    assert_eq!(decoded.get_pixel(1, 1).0, [255, 10, 20, 255]);

    let data_url = encode_image_data_url(&base_path).unwrap();
    assert!(data_url.starts_with("data:image/png;base64,"));
    let b64 = data_url.trim_start_matches("data:image/png;base64,");
    let raw = base64::engine::general_purpose::STANDARD
        .decode(b64)
        .unwrap();
    let decoded_url = image::load_from_memory(&raw).unwrap().to_rgba8();
    assert_eq!(decoded_url.get_pixel(1, 0).0[3], 0);

    let _ = std::fs::remove_dir_all(&d);
}

#[test]
fn reads_balloon_readme_and_thumbnail_from_dir() {
    let d = std::env::temp_dir().join(format!("nam_balloon_rt_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();

    assert!(read_balloon_readme_from_dir(&d).is_none());
    assert!(read_balloon_thumbnail_from_dir(&d).is_none());

    std::fs::write(d.join("readme.txt"), "balloon readme").unwrap();
    std::fs::write(d.join("thumbnail.png"), [1u8, 2, 3]).unwrap();

    assert_eq!(
        read_balloon_readme_from_dir(&d).as_deref(),
        Some("balloon readme")
    );
    let thumb = read_balloon_thumbnail_from_dir(&d).unwrap();
    assert!(thumb.starts_with("data:image/png;base64,"));

    let _ = std::fs::remove_dir_all(&d);
}

#[test]
fn test_resolve_balloon_option_candidates_scope_p_and_input_box() {
    let input_cands = resolve_balloon_option_candidates(Some(0), None, Some(2), true);
    assert_eq!(
        input_cands,
        vec![
            "balloonc2s.txt".to_string(),
            "balloonc0s.txt".to_string(),
            "ballooncs.txt".to_string()
        ]
    );

    let p_cands = resolve_balloon_option_candidates(Some(2), None, Some(1), false);
    assert_eq!(p_cands[0], "balloonp2def1s.txt");
    assert_eq!(p_cands[1], "balloonpdef1s.txt");
    assert!(p_cands.contains(&"balloonk1s.txt".to_string()));
    assert!(p_cands.contains(&"balloons1s.txt".to_string()));
}

#[test]
fn test_merge_balloon_option_files_overrides_descript() {
    let d = std::env::temp_dir().join(format!("nam_balloon_opt_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    std::fs::write(d.join("balloonp2def0s.txt"), "font.color.r,255\n").unwrap();
    std::fs::write(d.join("balloonc1s.txt"), "font.color.g,128\n").unwrap();

    let mut p_map = std::collections::BTreeMap::new();
    p_map.insert("font.color.r".to_string(), "0".to_string());
    merge_balloon_option_files(&d, Some(2), None, Some(0), false, &mut p_map);
    assert_eq!(p_map.get("font.color.r").map(String::as_str), Some("255"));

    let mut c_map = std::collections::BTreeMap::new();
    c_map.insert("font.color.g".to_string(), "0".to_string());
    merge_balloon_option_files(&d, None, None, Some(1), true, &mut c_map);
    assert_eq!(c_map.get("font.color.g").map(String::as_str), Some("128"));

    let _ = std::fs::remove_dir_all(&d);
}

#[test]
fn test_balloon_descript_map_metainfo_overlay_and_fallback() {
    let d = std::env::temp_dir().join(format!("nam_balloon_mi_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    std::fs::write(
        d.join("descript.txt"),
        "name,FallbackBalloon\ncraftman,LegacyAuthor\n",
    )
    .unwrap();
    std::fs::write(
        d.join("metainfo.json"),
        r#"{"name":"MetainfoBalloon","license":"MIT","homeurl":"https://example.com/balloon"}"#,
    )
    .unwrap();

    let overlaid = super::info::balloon_descript_map(&d);
    assert_eq!(
        overlaid.get("name").map(String::as_str),
        Some("MetainfoBalloon")
    );
    assert_eq!(
        overlaid.get("craftman").map(String::as_str),
        Some("LegacyAuthor")
    );
    assert_eq!(overlaid.get("license").map(String::as_str), Some("MIT"));

    std::fs::write(d.join("metainfo.json"), "{ invalid").unwrap();
    let fallback = super::info::balloon_descript_map(&d);
    assert_eq!(
        fallback.get("name").map(String::as_str),
        Some("FallbackBalloon")
    );

    let _ = std::fs::remove_dir_all(&d);
}

#[test]
fn scans_and_resolves_ghost_private_balloons_in_name_order() {
    let base = std::env::temp_dir().join(format!("nam_private_balloon_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&base);
    let ghost_dir = base.join("ghost_a");
    let bln_z = ghost_dir.join("balloon").join("z_folder");
    let bln_a = ghost_dir.join("balloon").join("a_folder");
    let nested = ghost_dir.join("balloon").join("group").join("nested_bln");
    std::fs::create_dir_all(&bln_z).unwrap();
    std::fs::create_dir_all(&bln_a).unwrap();
    std::fs::create_dir_all(&nested).unwrap();

    std::fs::write(
        bln_z.join("descript.txt"),
        "name,Alpha Private\nid,private-uuid-alpha\nuuid,11111111-1111-1111-1111-111111111111\n",
    )
    .unwrap();
    std::fs::write(bln_a.join("descript.txt"), "name,Zeta Private\n").unwrap();
    // 2階層下は仕様外（(myghost)/balloon/ の1階層下のみが専用バルーン）
    std::fs::write(nested.join("descript.txt"), "name,Nested Ignored\n").unwrap();

    let scanned = scan_private_balloons_in_ghost_dir(&ghost_dir);
    assert_eq!(scanned.len(), 2);
    assert!(scanned.iter().all(|b| b.is_private()));
    // 名前順: Alpha Private が先頭、Zeta Private が2番目
    assert_eq!(scanned[0].name(), "Alpha Private");
    assert_eq!(scanned[0].dir_name(), "z_folder");
    assert_eq!(scanned[1].name(), "Zeta Private");
    assert_eq!(scanned[1].dir_name(), "a_folder");

    // フォルダ名・名前・UUID すべてで専用バルーンを解決できる
    assert_eq!(
        resolve_private_balloon_dir_in_ghost(&ghost_dir, "z_folder").as_deref(),
        Some(bln_z.as_path())
    );
    assert_eq!(
        resolve_private_balloon_dir_in_ghost(&ghost_dir, "Alpha Private").as_deref(),
        Some(bln_z.as_path())
    );
    assert_eq!(
        resolve_private_balloon_dir_in_ghost(&ghost_dir, "11111111-1111-1111-1111-111111111111")
            .as_deref(),
        Some(bln_z.as_path())
    );
    assert!(resolve_private_balloon_dir_in_ghost(&ghost_dir, "nested_bln").is_none());

    let _ = std::fs::remove_dir_all(&base);
}

#[test]
fn compute_balloon_policy_falls_back_to_first_private_balloon_and_prefers_private() {
    use super::super::ghost::compute_balloon_policy;

    let base = std::env::temp_dir().join(format!("nam_policy_private_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&base);
    let ghost_dir = base.join("myghost");
    let master = ghost_dir.join("ghost").join("master");
    let priv1 = ghost_dir.join("balloon").join("mybln_b");
    let priv2 = ghost_dir.join("balloon").join("mybln_a");
    std::fs::create_dir_all(&master).unwrap();
    std::fs::create_dir_all(&priv1).unwrap();
    std::fs::create_dir_all(&priv2).unwrap();

    std::fs::write(master.join("descript.txt"), "name,TestGhost\n").unwrap();
    std::fs::write(priv1.join("descript.txt"), "name,Beta Balloon\n").unwrap();
    std::fs::write(priv2.join("descript.txt"), "name,Alpha Balloon\n").unwrap();

    let mut balloons = scan_private_balloons_in_ghost_dir(&ghost_dir);
    // 同じフォルダ名の共有バルーンを後ろに追加（専用が優先されるべき）
    balloons.push(BalloonInfo {
        dir_name: "mybln_b".to_string(),
        name: "Shared Duplicate".to_string(),
        descript: std::collections::BTreeMap::new(),
        thumbnail: None,
        readme: None,
        is_private: false,
        path: "assets/balloon/mybln_b".to_string(),
    });

    // 標準・推奨未指定時は専用バルーン先頭（名前順: Alpha Balloon -> mybln_a）が標準になる
    let policy_default = compute_balloon_policy(&ghost_dir, None, &balloons);
    assert_eq!(policy_default.effective.as_deref(), Some("mybln_a"));
    assert_eq!(policy_default.recommended, None);

    // default.balloon.path で専用バルーンを明示指定した場合
    std::fs::write(
        master.join("descript.txt"),
        "name,TestGhost\ndefault.balloon.path,mybln_b\n",
    )
    .unwrap();
    let policy_explicit = compute_balloon_policy(&ghost_dir, None, &balloons);
    assert_eq!(policy_explicit.effective.as_deref(), Some("mybln_b"));

    let _ = std::fs::remove_dir_all(&base);
}

#[test]
fn identifies_private_vs_shared_balloon_paths_for_folder_move_guard() {
    let base = std::env::temp_dir().join(format!("nam_private_guard_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&base);
    let ghost_dir = base.join("ghost").join("myghost");
    let private_bln = ghost_dir.join("balloon").join("my_private");
    let shared_bln = base.join("balloon").join("my_shared");
    std::fs::create_dir_all(ghost_dir.join("ghost").join("master")).unwrap();
    std::fs::create_dir_all(&private_bln).unwrap();
    std::fs::create_dir_all(&shared_bln).unwrap();

    assert!(is_private_balloon_path(&private_bln, Some(&ghost_dir)));
    assert!(is_private_balloon_path(&private_bln, None));
    assert!(!is_private_balloon_path(&shared_bln, Some(&ghost_dir)));
    assert!(!is_private_balloon_path(&shared_bln, None));

    let _ = std::fs::remove_dir_all(&base);
}
