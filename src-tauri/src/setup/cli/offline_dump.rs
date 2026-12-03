//! `--offline-dump` implementation for offline surface rendering and error checking.

use std::collections::{BTreeMap, HashSet};
use std::path::{Path, PathBuf};

use image::{ImageBuffer, Rgba, RgbaImage};
use nanai_surface::{
    SurfaceFrameBuffer, SurfacesTxt, composite_elements, expand_range, parse_surfaces_txt,
};

use super::types::{DumpBindEntry, OfflineDumpOptions};

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
#[allow(dead_code)]
enum LogLevel {
    Info = 0,
    Notice = 1,
    Warning = 2,
    Error = 3,
    Critical = 4,
}

impl LogLevel {
    fn as_str(self) -> &'static str {
        match self {
            Self::Info => "Info",
            Self::Notice => "Notice",
            Self::Warning => "Warning",
            Self::Error => "Error",
            Self::Critical => "Critical",
        }
    }

    fn exit_code(self) -> i32 {
        match self {
            Self::Info | Self::Notice => 0,
            Self::Warning => 1,
            Self::Error => 2,
            Self::Critical => 3,
        }
    }
}

struct ErrorLogCollector {
    ghost_name: String,
    entries: Vec<(String, LogLevel, String)>,
    max_level: Option<LogLevel>,
}

impl ErrorLogCollector {
    fn new(ghost_name: String) -> Self {
        Self {
            ghost_name,
            entries: Vec::new(),
            max_level: None,
        }
    }

    fn push(&mut self, level: LogLevel, message: impl Into<String>) {
        if self.entries.len() < 10_000 {
            let now = jiff::Timestamp::now();
            let time_str = now.strftime("%H:%M:%S").to_string();
            self.entries.push((time_str, level, message.into()));
        }
        self.max_level = Some(match self.max_level {
            Some(prev) => prev.max(level),
            None => level,
        });
    }

    fn exit_code(&self) -> i32 {
        self.max_level.map_or(0, LogLevel::exit_code)
    }

    fn write_csv_if_needed(&self, path: &Path) {
        if self.entries.is_empty() {
            return;
        }
        let mut out = String::from("\u{FEFF}");
        for (time, level, msg) in &self.entries {
            let row = format!(
                "\"{}\",\"{}\",\"{}\",\"{}\"\r\n",
                csv_escape(time),
                csv_escape(&self.ghost_name),
                csv_escape(level.as_str()),
                csv_escape(msg),
            );
            out.push_str(&row);
        }
        let _ = std::fs::write(path, out.as_bytes());
    }
}

fn csv_escape(s: &str) -> String {
    s.replace('"', "\"\"")
}

/// Execute `--offline-dump` and return the process exit code (0..=3).
pub fn run_offline_dump(opts: &OfflineDumpOptions) -> i32 {
    let Some(raw_ghost_dir) = &opts.ghost_dir else {
        return 0;
    };
    let cwd = std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."));
    let ghost_dir = resolve_rel(&cwd, raw_ghost_dir);
    let output_dir = opts
        .output_dir
        .as_ref()
        .map(|p| resolve_rel(&cwd, p))
        .unwrap_or_else(|| cwd.clone());
    let error_log_path = opts.error_log.as_ref().map(|p| resolve_rel(&cwd, p));

    let ghost_descript_path = ghost_dir.join("ghost").join("master").join("descript.txt");
    let Ok(ghost_descript) = read_text_lossy(&ghost_descript_path) else {
        return 0;
    };
    let ghost_name =
        parse_descript_field(&ghost_descript, "name").unwrap_or_else(|| "unknown".to_string());
    let mut logger = ErrorLogCollector::new(ghost_name);

    let default_shell =
        parse_descript_field(&ghost_descript, "shell").unwrap_or_else(|| "master".to_string());
    let shell_dir = match resolve_shell_dir(&ghost_dir, opts.shell.as_deref(), &default_shell) {
        Ok(dir) => dir,
        Err(msg) => {
            logger.push(LogLevel::Error, msg);
            if let Some(ref log_path) = error_log_path {
                logger.write_csv_if_needed(log_path);
            }
            return logger.exit_code();
        }
    };

    let (surfaces_txt, shell_descript) = load_shell_surfaces(&shell_dir, &mut logger);

    if let Some(ref surface_list) = opts.surface_list {
        let surface_ids = parse_surface_list(surface_list, &surfaces_txt, &mut logger);
        let active_binds = resolve_bind_ids(&shell_descript, &opts.bind_entries, &mut logger);

        if let Err(e) = std::fs::create_dir_all(&output_dir) {
            logger.push(
                LogLevel::Error,
                format!(
                    "Failed to create output directory {}: {e}",
                    output_dir.display()
                ),
            );
        } else {
            for sid in surface_ids {
                dump_single_surface(
                    &shell_dir,
                    &surfaces_txt,
                    sid,
                    &active_binds,
                    opts,
                    &output_dir,
                    &mut logger,
                );
            }
        }
    }

    if let Some(ref log_path) = error_log_path {
        logger.write_csv_if_needed(log_path);
    }

    logger.exit_code()
}

fn resolve_rel(cwd: &Path, path: &Path) -> PathBuf {
    if path.is_absolute() {
        path.to_path_buf()
    } else {
        cwd.join(path)
    }
}

fn read_text_lossy(path: &Path) -> Result<String, String> {
    let bytes = std::fs::read(path).map_err(|e| format!("{}: {e}", path.display()))?;
    if let Ok(utf8) = std::str::from_utf8(&bytes) {
        return Ok(utf8.to_string());
    }
    let (decoded, _, _) = encoding_rs::SHIFT_JIS.decode(&bytes);
    Ok(decoded.into_owned())
}

fn parse_descript_field(content: &str, key: &str) -> Option<String> {
    for line in content.lines() {
        let trimmed = line.trim();
        if let Some((k, v)) = trimmed.split_once(',')
            && k.trim().eq_ignore_ascii_case(key)
        {
            return Some(v.trim().to_string());
        }
    }
    None
}

fn resolve_shell_dir(
    ghost_dir: &Path,
    requested: Option<&str>,
    default_shell: &str,
) -> Result<PathBuf, String> {
    let shell_root = ghost_dir.join("shell");
    if let Some(req) = requested {
        let by_folder = shell_root.join(req);
        if by_folder.is_dir() {
            return Ok(by_folder);
        }
        if let Ok(entries) = std::fs::read_dir(&shell_root) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_dir()
                    && let Ok(desc) = read_text_lossy(&p.join("descript.txt"))
                    && parse_descript_field(&desc, "name")
                        .is_some_and(|n| n.eq_ignore_ascii_case(req))
                {
                    return Ok(p);
                }
            }
        }
        return Err(format!(
            "Shell '{req}' not found under {}",
            shell_root.display()
        ));
    }

    let def_dir = shell_root.join(default_shell);
    if def_dir.is_dir() {
        return Ok(def_dir);
    }
    let master_dir = shell_root.join("master");
    if master_dir.is_dir() {
        return Ok(master_dir);
    }
    Err(format!(
        "Default shell directory not found under {}",
        shell_root.display()
    ))
}

fn load_shell_surfaces(shell_dir: &Path, logger: &mut ErrorLogCollector) -> (SurfacesTxt, String) {
    let shell_descript = read_text_lossy(&shell_dir.join("descript.txt")).unwrap_or_default();
    let mut merged = SurfacesTxt::default();
    let main_path = shell_dir.join("surfaces.txt");
    if main_path.is_file() {
        match read_text_lossy(&main_path) {
            Ok(txt) => merged.merge(parse_surfaces_txt(&txt)),
            Err(e) => logger.push(LogLevel::Error, format!("Failed to read surfaces.txt: {e}")),
        }
    } else {
        logger.push(
            LogLevel::Warning,
            format!("surfaces.txt not found in {}", shell_dir.display()),
        );
    }

    if let Ok(entries) = std::fs::read_dir(shell_dir) {
        let mut extra_paths: Vec<PathBuf> = entries
            .flatten()
            .map(|e| e.path())
            .filter(|p| {
                p.is_file()
                    && p.file_name().and_then(|n| n.to_str()).is_some_and(|n| {
                        let lower = n.to_ascii_lowercase();
                        lower.starts_with("surfaces")
                            && lower.ends_with(".txt")
                            && lower != "surfaces.txt"
                    })
            })
            .collect();
        extra_paths.sort();
        for p in extra_paths {
            if let Ok(txt) = read_text_lossy(&p) {
                merged.merge(parse_surfaces_txt(&txt));
            }
        }
    }

    (merged, shell_descript)
}

fn parse_surface_list(
    raw: &str,
    surfaces_txt: &SurfacesTxt,
    logger: &mut ErrorLogCollector,
) -> Vec<u32> {
    let defined: HashSet<u32> = surfaces_txt.defined_surface_ids().into_iter().collect();
    let mut out = Vec::new();
    for item in raw.split(',').map(str::trim).filter(|s| !s.is_empty()) {
        let token = item.strip_prefix("surface").unwrap_or(item);
        if let Ok(id) = token.parse::<u32>() {
            if !defined.is_empty() && !defined.contains(&id) {
                logger.push(
                    LogLevel::Warning,
                    format!("[SERIKO] Surface={id} does not exist"),
                );
            }
            out.push(id);
        } else {
            let expanded = expand_range(token);
            for id in expanded {
                if defined.is_empty() || defined.contains(&id) {
                    out.push(id);
                }
            }
        }
    }
    out
}

fn resolve_bind_ids(
    shell_descript: &str,
    overrides: &[DumpBindEntry],
    logger: &mut ErrorLogCollector,
) -> Vec<u32> {
    let mut bindgroups: BTreeMap<u32, (String, String, bool)> = BTreeMap::new();
    let mut defaults: BTreeMap<u32, bool> = BTreeMap::new();

    for line in shell_descript.lines() {
        let trimmed = line.trim();
        let Some((k, v)) = trimmed.split_once(',') else {
            continue;
        };
        let key_lower = k.trim().to_ascii_lowercase();
        if let Some(rest) = key_lower.strip_prefix("sakura.bindgroup") {
            if let Some(id_str) = rest.strip_suffix(".name")
                && let Ok(id) = id_str.parse::<u32>()
            {
                let mut parts = v.split(',');
                let cat = parts.next().unwrap_or("").trim().to_string();
                let part = parts.next().unwrap_or("").trim().to_string();
                bindgroups.insert(id, (cat, part, false));
            } else if let Some(id_str) = rest.strip_suffix(".default")
                && let Ok(id) = id_str.parse::<u32>()
            {
                let on = matches!(v.trim(), "1" | "true");
                defaults.insert(id, on);
            }
        }
    }

    for (id, on) in defaults {
        if let Some(entry) = bindgroups.get_mut(&id) {
            entry.2 = on;
        }
    }

    for ov in overrides {
        let mut matched = false;
        let is_all = ov.part.is_empty() || ov.part == "__ALL__";
        for (cat, part, enabled) in bindgroups.values_mut() {
            if *cat == ov.category && (is_all || *part == ov.part) {
                *enabled = ov.enabled;
                matched = true;
            }
        }
        if !matched {
            logger.push(
                LogLevel::Warning,
                format!("Bind target not found: {},{}", ov.category, ov.part),
            );
        }
    }

    bindgroups
        .into_iter()
        .filter_map(|(id, (_, _, on))| on.then_some(id))
        .collect()
}

fn dump_single_surface(
    shell_dir: &Path,
    surfaces_txt: &SurfacesTxt,
    surface_id: u32,
    active_binds: &[u32],
    opts: &OfflineDumpOptions,
    output_dir: &Path,
    logger: &mut ErrorLogCollector,
) {
    let Some(plan) = surfaces_txt.plan_composition(surface_id, active_binds) else {
        return;
    };

    let mut loaded_layers: Vec<(SurfaceFrameBuffer, i32, i32, nanai_surface::DrawMethod)> =
        Vec::new();
    for layer in plan.layers() {
        match layer {
            nanai_surface::CompositionLayer::Element(elem) => {
                let img_path = shell_dir.join(elem.file());
                if let Ok(dyn_img) = image::open(&img_path) {
                    let rgba = dyn_img.to_rgba8();
                    let (w, h) = rgba.dimensions();
                    if let Ok(fb) = SurfaceFrameBuffer::from_rgba(w, h, rgba.into_raw()) {
                        loaded_layers.push((fb, elem.x(), elem.y(), elem.method().clone()));
                    }
                }
            }
            nanai_surface::CompositionLayer::Pattern(pat) => {
                if pat.surface() >= 0
                    && let Some(sub_plan) =
                        surfaces_txt.plan_composition(pat.surface() as u32, active_binds)
                {
                    for sub_layer in sub_plan.layers() {
                        if let nanai_surface::CompositionLayer::Element(elem) = sub_layer {
                            let img_path = shell_dir.join(elem.file());
                            if let Ok(dyn_img) = image::open(&img_path) {
                                let rgba = dyn_img.to_rgba8();
                                let (w, h) = rgba.dimensions();
                                if let Ok(fb) = SurfaceFrameBuffer::from_rgba(w, h, rgba.into_raw())
                                {
                                    loaded_layers.push((
                                        fb,
                                        pat.x() + elem.x(),
                                        pat.y() + elem.y(),
                                        pat.method().clone(),
                                    ));
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    let Some((first_fb, _, _, _)) = loaded_layers.first() else {
        logger.push(
            LogLevel::Warning,
            format!("Failed to composite surface {surface_id}"),
        );
        return;
    };

    let base = SurfaceFrameBuffer::new(first_fb.width(), first_fb.height());
    let layer_refs: Vec<(&SurfaceFrameBuffer, i32, i32, nanai_surface::DrawMethod)> = loaded_layers
        .iter()
        .map(|(fb, x, y, m)| (fb, *x, *y, m.clone()))
        .collect();
    let mut fb = composite_elements(&base, &layer_refs);

    if opts.surface_options.collision
        && let Some(def) = surfaces_txt.surface(surface_id)
    {
        draw_collisions(&mut fb, def);
    }

    let out_name = format!("{}{surface_id}.png", opts.output_prefix);
    let out_path = output_dir.join(out_name);
    if let Err(e) = save_framebuffer_png(&fb, &out_path) {
        logger.push(
            LogLevel::Error,
            format!("Failed to save {}: {e}", out_path.display()),
        );
    }
}

fn draw_collisions(fb: &mut SurfaceFrameBuffer, def: &nanai_surface::SurfaceDefinition) {
    let w = fb.width();
    let h = fb.height();
    for area in def.collisions() {
        if let Some((x1, y1, x2, y2)) = area.shape().bounding_box() {
            for x in x1.max(0)..=x2.min(w as i32 - 1) {
                if y1 >= 0 && y1 < h as i32 {
                    fb.set_pixel(x as u32, y1 as u32, 255, 0, 0, 255);
                }
                if y2 >= 0 && y2 < h as i32 {
                    fb.set_pixel(x as u32, y2 as u32, 255, 0, 0, 255);
                }
            }
            for y in y1.max(0)..=y2.min(h as i32 - 1) {
                if x1 >= 0 && x1 < w as i32 {
                    fb.set_pixel(x1 as u32, y as u32, 255, 0, 0, 255);
                }
                if x2 >= 0 && x2 < w as i32 {
                    fb.set_pixel(x2 as u32, y as u32, 255, 0, 0, 255);
                }
            }
        }
    }
}

fn save_framebuffer_png(fb: &SurfaceFrameBuffer, path: &Path) -> Result<(), String> {
    let img: RgbaImage =
        ImageBuffer::<Rgba<u8>, _>::from_raw(fb.width(), fb.height(), fb.raw_pixels())
            .ok_or_else(|| "Invalid RGBA buffer dimensions".to_string())?;
    img.save(path).map_err(|e| e.to_string())
}
