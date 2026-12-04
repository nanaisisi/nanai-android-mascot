//! ゴーストディレクトリのスキャン（Tauri コマンド）

pub mod assets;
pub mod date;
pub mod descript;
pub mod directory;
pub mod shell;
pub mod translator;

pub use date::compute_ghost_dates;
pub use descript::read_descript_file;
pub use directory::{ScanResult, scan_ghost_directory};
pub use shell::scan_shells_from_ghost;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_ghost_scan_reexports() {
        assert!(read_descript_file(std::path::Path::new("nonexistent")).is_none());
    }

    #[test]
    fn test_format_system_time() {
        use std::time::{Duration, UNIX_EPOCH};
        // Pre-1971 timestamps (dummy/unset file metadata) are treated as None
        assert_eq!(date::format_system_time(UNIX_EPOCH), None);
        assert_eq!(
            date::format_system_time(UNIX_EPOCH + Duration::from_secs(86400)),
            None
        );

        let year_1971 = UNIX_EPOCH + Duration::from_secs(86400 * 365);
        assert_eq!(
            date::format_system_time(year_1971),
            Some("1971-01-01 00:00:00".to_string())
        );

        let next_day = year_1971 + Duration::from_secs(86400);
        assert_eq!(
            date::format_system_time(next_day),
            Some("1971-01-02 00:00:00".to_string())
        );
    }
}
