//! `InternalSaori` (SAORI-Ex built-in modules) dispatcher.

pub mod crypto;
pub mod data;
pub mod file;
pub mod jwt;
pub mod random;
pub mod system;
pub mod text;
pub mod time;

use super::codec::{SaoriMethod, SaoriRequest, SaoriResponse};
use super::env::{INTERNAL_VERSION_RESULT, SaoriCall, SaoriEnv, SaoriError, SaoriResult};

pub struct InternalModuleMeta {
    pub name: &'static str,
    pub functions: &'static [&'static str],
}

pub const INTERNAL_MODULES: &[InternalModuleMeta] = &[
    InternalModuleMeta {
        name: "internal_crypto",
        functions: &["Hash", "Digest", "Hmac", "Protect", "Unprotect"],
    },
    InternalModuleMeta {
        name: "internal_random",
        functions: &["Bytes", "Number", "UUID"],
    },
    InternalModuleMeta {
        name: "internal_time",
        functions: &[
            "Now",
            "Format",
            "Parse",
            "Diff",
            "Add",
            "IsLeapYear",
            "DaysInMonth",
        ],
    },
    InternalModuleMeta {
        name: "internal_data",
        functions: &["Encode", "Decode"],
    },
    InternalModuleMeta {
        name: "internal_text",
        functions: &["Normalize", "Length", "Trim", "Upper", "Lower"],
    },
    InternalModuleMeta {
        name: "internal_jwt",
        functions: &["Decode", "Sign", "Verify"],
    },
    InternalModuleMeta {
        name: "internal_system",
        functions: &["ListModules", "ListFunctions"],
    },
    InternalModuleMeta {
        name: "internal_file",
        functions: &["Exists", "Size", "Read", "Write", "Delete", "Mkdir", "List"],
    },
];

/// Executes an `internal_*` module request (either `internal_crypto` with `Argument0=Digest`
/// or `internal_crypto.Digest` with `Argument0=...`).
pub fn execute(
    module: &str,
    inline_function: Option<&str>,
    req: &SaoriRequest,
    env: &dyn SaoriEnv,
) -> SaoriResponse {
    if req.method == SaoriMethod::GetVersion {
        return SaoriResponse::ok(INTERNAL_VERSION_RESULT);
    }

    let (function, raw_args) = match inline_function.filter(|f| !f.is_empty()) {
        Some(f) => (f, req.arguments.as_slice()),
        None => {
            let Some((first, rest)) = req.arguments.split_first() else {
                return SaoriError::bad("missing function").into_response();
            };
            (first.as_str(), rest)
        }
    };

    let (positional_count, allowed_opts) = signature(module, function);
    let call = match SaoriCall::parse(env, raw_args, positional_count, allowed_opts) {
        Ok(c) => c,
        Err(e) => return e.into_response(),
    };

    let async_id = call.opt("async").map(str::to_string);
    let result = dispatch_module(module, function, &call);

    if let Some(id) = async_id.filter(|s| !s.is_empty()) {
        match &result {
            Ok(r) => {
                let event = if id.starts_with("On") {
                    id.clone()
                } else {
                    "OnInternalSaoriComplete".to_string()
                };
                let mut refs = vec![
                    id,
                    r.result.clone(),
                    module.to_string(),
                    function.to_string(),
                ];
                refs.extend(r.values.iter().cloned());
                env.dispatch_async_event(&event, refs);
            }
            Err(e) => {
                let event = if id.starts_with("On") {
                    format!("{id}Failure")
                } else {
                    "OnInternalSaoriFailure".to_string()
                };
                let refs = vec![
                    id,
                    e.description.clone(),
                    module.to_string(),
                    function.to_string(),
                ];
                env.dispatch_async_event(&event, refs);
            }
        }
        return SaoriResponse::no_content();
    }

    match result {
        Ok(r) => r.into_response(),
        Err(e) => e.into_response(),
    }
}

fn dispatch_module(
    module: &str,
    function: &str,
    call: &SaoriCall<'_>,
) -> Result<SaoriResult, SaoriError> {
    match module.to_ascii_lowercase().as_str() {
        "internal_crypto" => crypto::dispatch(function, call),
        "internal_random" => random::dispatch(function, call),
        "internal_time" => time::dispatch(function, call),
        "internal_data" => data::dispatch(function, call),
        "internal_text" => text::dispatch(function, call),
        "internal_jwt" => jwt::dispatch(function, call),
        "internal_system" => system::dispatch(function, call),
        "internal_file" => file::dispatch(function, call),
        _ => Err(SaoriError::bad("unknown module")),
    }
}

fn signature(module: &str, function: &str) -> (Option<usize>, &'static [&'static str]) {
    match (
        module.to_ascii_lowercase().as_str(),
        function.to_ascii_lowercase().as_str(),
    ) {
        ("internal_crypto", "hash" | "digest") => (Some(2), &["in", "out"]),
        ("internal_crypto", "hmac") => (Some(3), &["in", "out"]),
        ("internal_crypto", "protect" | "unprotect") => (Some(1), &["in", "out"]),
        ("internal_random", "bytes") => (Some(1), &["out"]),
        ("internal_random", "number") => (None, &[]),
        ("internal_random", "uuid") => (Some(0), &["version"]),
        ("internal_time", "now") => (Some(0), &["unit"]),
        ("internal_time", "format") => (Some(2), &["tz"]),
        ("internal_time", "parse") => (Some(1), &[]),
        ("internal_time", "diff" | "add") => (Some(2), &["unit"]),
        ("internal_time", "isleapyear") => (Some(1), &[]),
        ("internal_time", "daysinmonth") => (Some(2), &[]),
        ("internal_data", "encode" | "decode") => (Some(2), &[]),
        ("internal_text", "normalize") => (Some(2), &[]),
        ("internal_text", "length" | "trim" | "upper" | "lower") => (Some(1), &[]),
        ("internal_jwt", "decode") => (Some(1), &[]),
        ("internal_jwt", "sign" | "verify") => (Some(2), &[]),
        ("internal_system", "listmodules") => (Some(0), &[]),
        ("internal_system", "listfunctions") => (Some(1), &[]),
        ("internal_file", "write") => (Some(2), &[]),
        ("internal_file", _) => (Some(1), &[]),
        _ => (None, &[]),
    }
}
