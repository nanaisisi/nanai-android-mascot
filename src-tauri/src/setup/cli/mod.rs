//! CLI & startup options module (`nam` / `option.md` compatible).

pub mod help;
pub mod offline_dump;
pub mod offline_tool;
pub mod parser;
pub mod runtime;
pub mod types;

pub use parser::parse_env_args;
pub use runtime::{
    apply_dpiaware_if_requested, apply_startup_options_to_state, handle_post_setup_cli_update,
    handle_pre_gui_cli, run_post_setup_startup_actions,
};
pub use types::StartupOptions;
