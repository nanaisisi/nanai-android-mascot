use super::parser::parse_ghost_manifest;
use std::fs;

#[test]
fn test_parse_ghost_manifest_with_makoto() {
    let unique_id = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let dir = std::env::temp_dir().join(format!("test_manifest_makoto_{}", unique_id));
    let master_dir = dir.join("ghost").join("master");
    fs::create_dir_all(&master_dir).expect("create master dir");

    let descript_content = "\
charset,UTF-8\r\n\
name,テストゴースト\r\n\
shiori,yaya.dll\r\n\
makoto,makoto.dll\r\n\
craftman,整備者\r\n\
";
    fs::write(master_dir.join("descript.txt"), descript_content).expect("write descript");

    let manifest = parse_ghost_manifest(&dir, "test_ghost");
    assert_eq!(manifest.display_name(), "テストゴースト");
    assert_eq!(manifest.shiori(), Some("yaya.dll"));
    assert_eq!(manifest.makoto(), Some("makoto.dll"));
    assert_eq!(manifest.craftman(), Some("整備者"));

    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn test_parse_ghost_manifest_without_makoto() {
    let unique_id = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let dir = std::env::temp_dir().join(format!("test_manifest_no_makoto_{}", unique_id));
    let master_dir = dir.join("ghost").join("master");
    fs::create_dir_all(&master_dir).expect("create master dir");

    let descript_content = "\
charset,UTF-8\r\n\
name,シンプルゴースト\r\n\
shiori,shiori.dll\r\n\
";
    fs::write(master_dir.join("descript.txt"), descript_content).expect("write descript");

    let manifest = parse_ghost_manifest(&dir, "simple_ghost");
    assert_eq!(manifest.display_name(), "シンプルゴースト");
    assert_eq!(manifest.shiori(), Some("shiori.dll"));
    assert_eq!(manifest.makoto(), None);
    assert!(!manifest.dont_need_onmousemove());
    assert!(!manifest.dont_need_bind());
    assert!(!manifest.dont_need_seriko_talk());
    assert!(manifest.name_allowoverride());

    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn test_parse_ghost_manifest_dont_need_and_name_allowoverride() {
    let dir = std::env::temp_dir().join("nanai_test_ghost_manifest_dont_need");
    let master_dir = dir.join("ghost").join("master");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&master_dir).expect("create master dir");

    let descript_content = "\
charset,UTF-8\r\n\
name,テストゴースト\r\n\
don't need onmousemove,1\r\n\
don't need bind,1\r\n\
don't need seriko talk,1\r\n\
name.allowoverride,0\r\n\
";
    fs::write(master_dir.join("descript.txt"), descript_content).expect("write descript");

    let manifest = parse_ghost_manifest(&dir, "dont_need_ghost");
    assert!(manifest.dont_need_onmousemove());
    assert!(manifest.dont_need_bind());
    assert!(manifest.dont_need_seriko_talk());
    assert!(!manifest.name_allowoverride());

    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn test_parse_ghost_manifest_metainfo_standard_overlay_and_fallback() {
    let dir = std::env::temp_dir().join("nanai_test_ghost_manifest_metainfo");
    let master_dir = dir.join("ghost").join("master");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&master_dir).expect("create master dir");

    let descript_content = "\
charset,UTF-8\r\n\
name,Descript Name\r\n\
craftman,Descript Author\r\n\
version,0.1.0\r\n\
craftmanurl,https://example.com/descript\r\n\
";
    fs::write(master_dir.join("descript.txt"), descript_content).expect("write descript");

    // 1. Valid metainfo.json overrides non-empty fields and falls back for omitted/empty fields
    let metainfo_json = r#"{
        "schema_version": "1.0",
        "name": "Metainfo Ghost",
        "author": "",
        "version": "2.0.0",
        "license": "MIT",
        "homeurl": "https://example.com/metainfo"
    }"#;
    fs::write(dir.join("metainfo.json"), metainfo_json).expect("write metainfo");

    let manifest = parse_ghost_manifest(&dir, "metainfo_ghost");
    assert_eq!(manifest.display_name(), "Metainfo Ghost");
    assert_eq!(manifest.craftman(), Some("Descript Author"));
    assert_eq!(manifest.version(), Some("2.0.0"));
    assert_eq!(manifest.license(), Some("MIT"));
    assert_eq!(
        manifest.craftman_url(),
        Some("https://example.com/metainfo")
    );

    // 2. Malformed metainfo.json falls back cleanly to descript.txt without panicking
    fs::write(dir.join("metainfo.json"), "{ invalid json").expect("write malformed metainfo");
    let fallback_manifest = parse_ghost_manifest(&dir, "metainfo_ghost");
    assert_eq!(fallback_manifest.display_name(), "Descript Name");
    assert_eq!(fallback_manifest.version(), Some("0.1.0"));
    assert_eq!(fallback_manifest.license(), None);

    let _ = fs::remove_dir_all(&dir);
}
