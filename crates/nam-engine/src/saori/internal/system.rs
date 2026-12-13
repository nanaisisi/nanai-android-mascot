//! `internal_system` SAORI-Ex module: module & function discovery.

use super::super::env::{SaoriCall, SaoriError, SaoriResult};
use super::INTERNAL_MODULES;

pub fn dispatch(function: &str, call: &SaoriCall<'_>) -> Result<SaoriResult, SaoriError> {
    match function.to_ascii_lowercase().as_str() {
        "listmodules" => {
            let names: Vec<String> = INTERNAL_MODULES
                .iter()
                .map(|m| m.name.to_string())
                .collect();
            Ok(SaoriResult::list(names))
        }
        "listfunctions" => {
            let target = call.arg(0)?.trim();
            let module = INTERNAL_MODULES
                .iter()
                .find(|m| m.name.eq_ignore_ascii_case(target))
                .ok_or_else(|| SaoriError::bad("unknown module"))?;
            let fns: Vec<String> = module.functions.iter().map(|f| (*f).to_string()).collect();
            Ok(SaoriResult::list(fns))
        }
        _ => Err(SaoriError::bad("unknown function")),
    }
}
