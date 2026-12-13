//! `CompatSaori` (compatibility modules for classic Ukagaka SAORI DLLs).

pub mod ssu;
pub mod string;
pub mod system_compat;

use super::codec::{SaoriMethod, SaoriRequest, SaoriResponse};
use super::env::{INTERNAL_VERSION_RESULT, SaoriEnv};

pub const COMPAT_MODULES: &[&str] = &[
    "ssu",
    "calc",
    "textcopy",
    "clipcopy",
    "saori_ip",
    "saori_cpuid",
    "cpuusage",
    "string",
    "httpc",
    "mciaudio",
    "houchi",
    "hanayu",
];

pub fn is_compat_module(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    COMPAT_MODULES.contains(&lower.as_str())
}

pub fn execute(module: &str, req: &SaoriRequest, env: &dyn SaoriEnv) -> SaoriResponse {
    let lower = module.to_ascii_lowercase();
    if req.method == SaoriMethod::GetVersion {
        if lower == "houchi" {
            env.on_houchi();
        }
        return SaoriResponse::ok(INTERNAL_VERSION_RESULT);
    }

    let args = &req.arguments;
    match lower.as_str() {
        "ssu" => ssu::execute(args),
        "calc" => system_compat::calc(args),
        "string" => string::execute(args),
        "textcopy" => system_compat::textcopy(args, env),
        "clipcopy" => system_compat::clipcopy(args, env),
        "saori_ip" => system_compat::saori_ip(args, env),
        "saori_cpuid" => system_compat::saori_cpuid(args, env),
        "cpuusage" => system_compat::cpuusage(env),
        "httpc" => system_compat::httpc(args, env),
        "mciaudio" => system_compat::mciaudio(args, env),
        "houchi" => {
            env.on_houchi();
            SaoriResponse::no_content()
        }
        "hanayu" => SaoriResponse::no_content(),
        _ => SaoriResponse::error(400, "unknown module"),
    }
}
