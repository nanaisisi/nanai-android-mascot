use super::*;
use std::path::{Path, PathBuf};

/// 実プロジェクトのサンプルシェル
fn mock_shell_dir() -> PathBuf {
    std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../assets/ghost/mock_nanai/shell/master")
}

#[test]
fn test_load_mock_shell() {
    let dir = mock_shell_dir();
    let shell = Shell::load(&dir).unwrap();

    assert_eq!(shell.directory_name(), "master");
    assert_eq!(shell.descript.type_().map(|s| s.as_str()), Some("shell"));
    assert_eq!(shell.display_name(), "master");
    assert!(shell.craftman().is_some());

    // surfaces.txt の基本定義
    let def0 = shell.surface(0).unwrap();
    assert!(def0.element(0).is_some());
    assert!(def0.collisions().iter().any(|c| c.name() == "head"));
    assert!(def0.animations().contains_key(&0));

    let def10 = shell.surface(10).unwrap();
    assert!(def10.element(0).is_some());
    assert!(def10.collisions().iter().any(|c| c.name() == "head"));

    // hit_test
    assert_eq!(shell.hit_test(10, 100, 180).map(|c| c.name()), Some("head"));
    assert_eq!(shell.hit_test(10, -99, -99), None);

    // 着せ替え定義（mock_nanai の descript.txt には bindgroup 定義なし）
    assert!(shell.sakura_bind_groups().is_empty());
    assert!(shell.kero_bind_groups().is_empty());

    // 合成計画（bind なし）
    let plan = shell.composition_plan(0, &[]).unwrap();
    assert_eq!(plan.bind_pattern_count(), 0);

    // surfacetable.txt も存在する（グループ一覧）
    let table = shell.surface_table.as_ref().unwrap();
    assert_eq!(table.version, 1);
    assert!(!table.visible_entries().is_empty());

    // アセット解決（VFS 大文字小文字吸収含む）
    assert!(shell.resolve_asset("surface0.png").is_some());
    assert!(shell.resolve_asset("Surface0.PNG").is_some());
    let _ = shell.alias_surface("non_existent_alias");
}

#[test]
fn test_load_missing_directory() {
    let err = Shell::load(Path::new("definitely/not/exist")).unwrap_err();
    assert_eq!(err.kind(), std::io::ErrorKind::NotFound);

    let empty_dir = std::env::temp_dir().join("nanai_empty_shell_dir");
    let _ = std::fs::remove_dir_all(&empty_dir);
    std::fs::create_dir_all(&empty_dir).unwrap();
    let err2 = Shell::load(&empty_dir).unwrap_err();
    assert_eq!(err2.kind(), std::io::ErrorKind::NotFound);

    // descript.txt がディレクトリである異常系と name 指定ありのケース
    // （VFS キャッシュが empty_dir の空状態を保持するため別ディレクトリで検証する）
    let no_desc_dir = std::env::temp_dir().join("nanai_no_desc_shell_dir");
    let _ = std::fs::remove_dir_all(&no_desc_dir);
    std::fs::create_dir_all(no_desc_dir.join("descript.txt")).unwrap();
    std::fs::write(no_desc_dir.join("surfaces.txt"), "surface0\n{\n}\n").unwrap();
    let shell_no_desc = Shell::load(&no_desc_dir).unwrap();
    assert_eq!(shell_no_desc.display_name(), "nanai_no_desc_shell_dir");

    let named_dir = std::env::temp_dir().join("nanai_named_shell_dir");
    let _ = std::fs::remove_dir_all(&named_dir);
    std::fs::create_dir_all(&named_dir).unwrap();
    std::fs::write(named_dir.join("surfaces.txt"), "surface0\n{\n}\n").unwrap();
    std::fs::write(named_dir.join("descript.txt"), "name,CustomShellName\n").unwrap();
    let shell_named = Shell::load(&named_dir).unwrap();
    assert_eq!(shell_named.display_name(), "CustomShellName");

    let _ = std::fs::remove_dir_all(&empty_dir);
    let _ = std::fs::remove_dir_all(&no_desc_dir);
    let _ = std::fs::remove_dir_all(&named_dir);
}

#[test]
fn test_shell_hit_test_results_and_surfaces2() {
    let empty_dir = std::env::temp_dir().join("nanai_shell_s2_dir");
    let _ = std::fs::remove_dir_all(&empty_dir);
    std::fs::create_dir_all(&empty_dir).unwrap();
    std::fs::write(
        empty_dir.join("surfaces.txt"),
        "surface0\n{\ncollision0,0,0,50,50,Head\n}\n",
    )
    .unwrap();
    std::fs::write(
        empty_dir.join("surfaces2.txt"),
        "surface0\n{\ncollision1,10,10,20,20,Extra\n}\n",
    )
    .unwrap();

    let shell = Shell::load(&empty_dir).unwrap();
    assert!(shell.hit_test_result(0, 25, 25).is_some());
    assert!(shell.hit_test_with_binds(0, 25, 25, &[]).is_some());

    let _ = std::fs::remove_dir_all(&empty_dir);
}

#[test]
fn test_shell_loads_sorted_surfaces_split_files() {
    let dir = std::env::temp_dir().join("nanai_shell_surfaces_split_dir");
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();

    std::fs::write(
        dir.join("surfaces.txt"),
        "surface0\n{\ncollision0,0,0,50,50,Head\n}\n",
    )
    .unwrap();
    std::fs::write(
        dir.join("surfaces2.txt"),
        "surface1\n{\ncollision0,0,0,30,30,Body\n}\n",
    )
    .unwrap();
    std::fs::write(
        dir.join("surfaces_extra.txt"),
        "surface2\n{\ncollision0,0,0,40,40,Hand\n}\n",
    )
    .unwrap();
    // 対象外ファイルは無視される
    std::fs::write(dir.join("other_surfaces.txt"), "surface99\n{\n}\n").unwrap();

    let shell = Shell::load(&dir).unwrap();
    assert!(shell.surface(0).is_some());
    assert!(shell.surface(1).is_some());
    assert!(shell.surface(2).is_some());
    assert!(shell.surface(99).is_none());
    assert_eq!(shell.hit_test(1, 10, 10).map(|c| c.name()), Some("Body"));
    assert_eq!(shell.hit_test(2, 10, 10).map(|c| c.name()), Some("Hand"));

    let _ = std::fs::remove_dir_all(&dir);
}
