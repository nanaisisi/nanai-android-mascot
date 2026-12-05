use std::collections::HashMap;
use std::path::{Path, PathBuf};

use super::super::protocol::{ShioriRequest, ShioriResponse};
use super::super::types::ShioriMethod;
use super::state::ShioriLifecycleState;
use super::trait_def::ShioriEngine;

/// テスト・スタンドアロン実行用のモック SHIORI エンジン
pub struct MockShioriEngine {
    state: ShioriLifecycleState,
    dir_path: Option<PathBuf>,
    handlers: HashMap<String, String>,
}

impl MockShioriEngine {
    pub fn new() -> Self {
        let mut handlers = HashMap::new();
        handlers.insert("OnBoot".to_string(), r"\0\s[0]起動しました。\e".to_string());
        handlers.insert(
            "OnClose".to_string(),
            r"\0\s[0]終了します。さようなら。\w9\w9\-\e".to_string(),
        );
        handlers.insert(
            "OnMouseClick".to_string(),
            r"\0\s[0]クリックされました。\e".to_string(),
        );
        handlers.insert(
            "OnSecondChange".to_string(),
            String::new(), // 空応答 (204 No Content になる)
        );

        Self {
            state: ShioriLifecycleState::Unloaded,
            dir_path: None,
            handlers,
        }
    }

    /// 特定イベントへの応答スクリプトを登録
    pub fn set_response(&mut self, event_id: impl Into<String>, script: impl Into<String>) {
        self.handlers.insert(event_id.into(), script.into());
    }

    fn build_dynamic_mouse_response(parsed: &ShioriRequest) -> Option<String> {
        let part = parsed
            .references
            .get(4)
            .map(|s| s.trim().to_ascii_lowercase())
            .unwrap_or_default();
        match parsed.id.as_str() {
            "OnMouseClick" | "OnMouseDoubleClick" => {
                let is_double = parsed.id == "OnMouseDoubleClick";
                match part.as_str() {
                    "head" => Some(if is_double {
                        r"\0\s[0]いたっ、頭をつつかないで！\e".to_string()
                    } else {
                        r"\0\s[0]ん？頭がどうかしましたか？\e".to_string()
                    }),
                    "face" => Some(r"\0\s[0]顔に触れないでください。\e".to_string()),
                    "bust" => Some(r"\0\s[0]っ！？そこは触らないでください！\e".to_string()),
                    "skirt" => Some(r"\0\s[0]スカートを引っ張らないで！\e".to_string()),
                    _ if is_double => Some(r"\0\s[0]つつかれました。\e".to_string()),
                    _ => None,
                }
            }
            "OnMouseMove" => match part.as_str() {
                "head" => Some(r"\0\s[0]なでなで…くすぐったいです。\e".to_string()),
                "face" => Some(r"\0\s[0]頬を撫でていますね。\e".to_string()),
                "bust" => Some(r"\0\s[0]ちょっと、手が変なところを撫でてますよ！\e".to_string()),
                _ => None,
            },
            "OnMouseGesture" => {
                let dir = parsed
                    .references
                    .get(5)
                    .map(|s| s.trim().to_ascii_lowercase())
                    .unwrap_or_default();
                if dir == "end" || dir.is_empty() {
                    return None;
                }
                if part == "skirt" && dir == "up" {
                    return Some(r"\0\s[0]きゃっ！？スカートめくり禁止です！\e".to_string());
                }
                Some(format!(r"\0\s[0]ジェスチャ（{}）を受け取りました。\e", dir))
            }
            _ => None,
        }
    }
}

impl Default for MockShioriEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl ShioriEngine for MockShioriEngine {
    fn load(&mut self, dir_path: &Path) -> Result<(), String> {
        self.state = ShioriLifecycleState::Active;
        self.dir_path = Some(dir_path.to_path_buf());
        Ok(())
    }

    fn request(&self, request_str: &str) -> Result<String, String> {
        if self.state == ShioriLifecycleState::Suspended {
            return Err("SHIORI is suspended".to_string());
        }
        if self.state != ShioriLifecycleState::Active {
            return Err("SHIORI is not loaded".to_string());
        }

        let parsed = ShioriRequest::parse(request_str)
            .map_err(|e| format!("Failed to parse request: {:?}", e))?;

        if parsed.method == ShioriMethod::Notify {
            return Ok(ShioriResponse::no_content().build());
        }

        if let Some(script) = self.handlers.get(&parsed.id) {
            if script.is_empty() {
                return Ok(ShioriResponse::no_content().build());
            }
            // デフォルト登録済みマウスイベントでも部位/方向が指定されていれば動的応答を優先する
            if let Some(dynamic) = Self::build_dynamic_mouse_response(&parsed) {
                return Ok(ShioriResponse::ok(&dynamic).with_charset("UTF-8").build());
            }
            Ok(ShioriResponse::ok(script).with_charset("UTF-8").build())
        } else if let Some(dynamic) = Self::build_dynamic_mouse_response(&parsed) {
            Ok(ShioriResponse::ok(&dynamic).with_charset("UTF-8").build())
        } else {
            // 未知イベントは 204 No Content
            Ok(ShioriResponse::no_content().build())
        }
    }

    fn unload(&mut self) -> Result<(), String> {
        self.state = ShioriLifecycleState::Unloaded;
        self.dir_path = None;
        Ok(())
    }

    fn is_loaded(&self) -> bool {
        self.state == ShioriLifecycleState::Active || self.state == ShioriLifecycleState::Suspended
    }

    fn suspend(&mut self) -> Result<(), String> {
        if self.is_loaded() {
            self.state = ShioriLifecycleState::Suspended;
            Ok(())
        } else {
            Err("Cannot suspend unloaded SHIORI".to_string())
        }
    }

    fn resume(&mut self) -> Result<(), String> {
        if self.state == ShioriLifecycleState::Suspended {
            self.state = ShioriLifecycleState::Active;
            Ok(())
        } else if self.state == ShioriLifecycleState::Active {
            Ok(())
        } else {
            Err("Cannot resume unloaded SHIORI".to_string())
        }
    }

    fn lifecycle_state(&self) -> ShioriLifecycleState {
        self.state
    }
}
