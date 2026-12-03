use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// パーツ用サーフィス名 (`__parts`) か判定する
pub fn is_parts_name(name: &str) -> bool {
    name.contains("__parts")
}

/// グループ内の1登録（`[サーフィス番号],[名前]`）
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct SurfTableEntry {
    pub(crate) surface_id: u32,
    pub(crate) name: String,
}

#[allow(dead_code)]
impl SurfTableEntry {
    // Add getter methods
    pub fn surface_id(&self) -> u32 {
        self.surface_id
    }
    pub fn name(&self) -> &str {
        &self.name
    }
    /// `__parts` として指定されたパーツ用サーフィスか
    pub fn is_parts(&self) -> bool {
        is_parts_name(&self.name)
    }
    /// サーフィステスト等での表示名（空文字や `__parts` の場合は `None`）
    pub fn display_name(&self) -> Option<&str> {
        if self.name.is_empty() || self.is_parts() {
            None
        } else {
            Some(&self.name)
        }
    }
}

/// `group,[グループ名] {}` の定義
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct SurfTableGroup {
    /// グループ名（`__disabled` は非表示グループ）
    pub(crate) name: String,
    /// グループ内で指定された `scope,` 番号（本体=0, 相方=1 など）
    pub(crate) scope: Option<u32>,
    pub(crate) entries: Vec<SurfTableEntry>,
}

#[allow(dead_code)]
impl SurfTableGroup {
    // Add getter methods
    pub fn name(&self) -> &str {
        &self.name
    }
    pub fn scope(&self) -> Option<u32> {
        self.scope
    }
    pub fn entries(&self) -> &[SurfTableEntry] {
        &self.entries
    }
    /// グループ内で最初に記述された標準的なサーフィス定義
    pub fn default_entry(&self) -> Option<&SurfTableEntry> {
        self.entries.first()
    }

    /// 非表示グループ（`__disabled`）か
    pub fn is_disabled(&self) -> bool {
        self.name == "__disabled"
    }
}

/// `surfacetable.txt` のパース結果
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SurfaceTable {
    /// 1行目に記述が必須の `charset,` 指定
    pub(crate) charset: Option<String>,
    /// `version,` 指定（2014年規格では 1 のみ、既定値 1）
    pub(crate) version: u32,
    /// トップレベル `scope,` 指定（互換用、通常はグループ内 `SurfTableGroup::scope` を使用）
    pub(crate) scope: Option<u32>,
    /// `option,` の内容（任意個）
    pub(crate) options: Vec<Vec<String>>,
    /// グループ定義（記述順）
    pub(crate) groups: Vec<SurfTableGroup>,
    /// 未分類のキー・バリュー
    pub(crate) properties: BTreeMap<String, String>,
}

impl Default for SurfaceTable {
    fn default() -> Self {
        Self {
            charset: None,
            version: 1,
            scope: None,
            options: Vec::new(),
            groups: Vec::new(),
            properties: BTreeMap::new(),
        }
    }
}

#[allow(dead_code)]
impl SurfaceTable {
    // Add getter methods
    pub fn charset(&self) -> Option<&str> {
        self.charset.as_deref()
    }
    /// `charset,` の値（未指定時は規定値 `Shift_JIS`）
    pub fn charset_or_default(&self) -> &str {
        self.charset.as_deref().unwrap_or("Shift_JIS")
    }
    pub fn version(&self) -> u32 {
        self.version
    }
    pub fn scope(&self) -> Option<u32> {
        self.scope
    }
    pub fn options(&self) -> &[Vec<String>] {
        &self.options
    }
    pub fn groups(&self) -> &[SurfTableGroup] {
        &self.groups
    }
    pub fn properties(&self) -> &BTreeMap<String, String> {
        &self.properties
    }

    /// グループ名で検索（大文字小文字・前後の空白は無視）
    pub fn group(&self, name: &str) -> Option<&SurfTableGroup> {
        self.groups
            .iter()
            .find(|g| g.name.eq_ignore_ascii_case(name))
    }

    /// 全グループの全登録エントリを取得する
    pub fn all_entries(&self) -> Vec<&SurfTableEntry> {
        self.groups.iter().flat_map(|g| g.entries.iter()).collect()
    }

    /// サーフィステストに表示すべき登録（`__disabled` グループを除外）
    pub fn visible_entries(&self) -> Vec<&SurfTableEntry> {
        self.groups
            .iter()
            .filter(|g| !g.is_disabled())
            .flat_map(|g| g.entries.iter())
            .collect()
    }

    /// サーフィスIDから名前を検索（可視グループのみ。空名・`__parts` は `None`）
    pub fn name_of(&self, surface_id: u32) -> Option<&str> {
        self.visible_entries()
            .into_iter()
            .find(|e| e.surface_id == surface_id)
            .and_then(|e| e.display_name())
    }

    /// 指定サーフィスIDが `surfacetable.txt` 内に明示されているか
    pub fn has_surface_id(&self, surface_id: u32) -> bool {
        self.all_entries()
            .iter()
            .any(|e| e.surface_id == surface_id)
    }

    /// サーフィスIDから名前を検索（非表示グループも含む全登録から検索）
    pub fn name_of_all(&self, surface_id: u32) -> Option<&str> {
        self.all_entries()
            .iter()
            .find(|e| e.surface_id == surface_id)
            .map(|e| e.name.as_str())
    }

    /// 名前からサーフィスIDを検索（大文字小文字無視、可視グループ優先）
    pub fn surface_id_of(&self, name: &str) -> Option<u32> {
        let trimmed = name.trim();
        self.visible_entries()
            .iter()
            .find(|e| e.name.eq_ignore_ascii_case(trimmed))
            .map(|e| e.surface_id)
            .or_else(|| {
                self.all_entries()
                    .iter()
                    .find(|e| e.name.eq_ignore_ascii_case(trimmed))
                    .map(|e| e.surface_id)
            })
    }

    /// 指定されたオプションが含まれているか判定する（大文字小文字無視）
    pub fn has_option(&self, option_name: &str) -> bool {
        self.options
            .iter()
            .flatten()
            .any(|opt| opt.eq_ignore_ascii_case(option_name))
    }

    /// `DisableNoDefineSurfaces` オプションが指定されているか
    pub fn disable_no_define_surfaces(&self) -> bool {
        self.has_option("DisableNoDefineSurfaces")
    }
}
