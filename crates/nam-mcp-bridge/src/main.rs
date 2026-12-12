//! stdio-to-TCP bridge for Nanai Android Mascot MCP server (`nam-mcp-bridge`)

use std::io::{BufRead, BufReader};
use std::net::TcpStream;
use std::path::PathBuf;

const APP_IDENTIFIER: &str = "com.nanai-android-mascot.mascot";

fn default_port_file_candidates() -> Vec<PathBuf> {
    let mut cands = Vec::new();
    if let Ok(explicit) = std::env::var("NAM_MCP_PORT_FILE") {
        let trimmed = explicit.trim();
        if !trimmed.is_empty() {
            cands.push(PathBuf::from(trimmed));
        }
    }
    #[cfg(windows)]
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        cands.push(
            PathBuf::from(local_app_data)
                .join(APP_IDENTIFIER)
                .join("mcp.port"),
        );
    }
    #[cfg(target_os = "macos")]
    if let Ok(home) = std::env::var("HOME") {
        cands.push(
            PathBuf::from(home)
                .join("Library")
                .join("Application Support")
                .join(APP_IDENTIFIER)
                .join("mcp.port"),
        );
    }
    #[cfg(all(not(windows), not(target_os = "macos")))]
    {
        if let Ok(xdg) = std::env::var("XDG_DATA_HOME") {
            cands.push(PathBuf::from(xdg).join(APP_IDENTIFIER).join("mcp.port"));
        }
        if let Ok(home) = std::env::var("HOME") {
            cands.push(
                PathBuf::from(home)
                    .join(".local/share")
                    .join(APP_IDENTIFIER)
                    .join("mcp.port"),
            );
        }
    }
    cands
}

fn parse_port_str(raw: &str) -> Result<u16, String> {
    let port: u16 = raw
        .trim()
        .parse()
        .map_err(|_| format!("invalid MCP port value: {:?}", raw.trim()))?;
    if port == 0 {
        return Err("MCP port must be non-zero".to_string());
    }
    Ok(port)
}

fn resolve_mcp_port() -> Result<u16, String> {
    if let Ok(env_port) = std::env::var("NAM_MCP_PORT") {
        return parse_port_str(&env_port);
    }
    for path in default_port_file_candidates() {
        if let Ok(contents) = std::fs::read_to_string(&path) {
            return parse_port_str(&contents);
        }
    }
    Err("Nanai Android Mascot MCP server port not found (is the app running?)".to_string())
}

fn relay_lines<R: std::io::Read, W: std::io::Write>(
    reader: R,
    mut writer: W,
) -> std::io::Result<()> {
    let mut buf_reader = BufReader::new(reader);
    let mut line = String::new();
    loop {
        line.clear();
        let n = buf_reader.read_line(&mut line)?;
        if n == 0 {
            break;
        }
        writer.write_all(line.as_bytes())?;
        writer.flush()?;
    }
    Ok(())
}

fn main() {
    let port = match resolve_mcp_port() {
        Ok(p) => p,
        Err(e) => {
            eprintln!("[nam-mcp-bridge] {e}");
            std::process::exit(1);
        }
    };

    let stream = match TcpStream::connect(("127.0.0.1", port)) {
        Ok(s) => s,
        Err(e) => {
            eprintln!("[nam-mcp-bridge] failed to connect to 127.0.0.1:{port}: {e}");
            std::process::exit(1);
        }
    };

    let Ok(read_stream) = stream.try_clone() else {
        eprintln!("[nam-mcp-bridge] failed to clone TCP stream");
        std::process::exit(1);
    };

    let mut write_stream = stream;
    let stdin_handle = std::thread::spawn(move || {
        let stdin = std::io::stdin();
        let _ = relay_lines(stdin, &mut write_stream);
        let _ = write_stream.shutdown(std::net::Shutdown::Write);
    });

    let stdout = std::io::stdout();
    let _ = relay_lines(read_stream, stdout);
    let _ = stdin_handle.join();
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    #[test]
    fn test_parse_port_str() {
        assert_eq!(parse_port_str("12345\n").unwrap(), 12345);
        assert!(parse_port_str("0").is_err());
        assert!(parse_port_str("abc").is_err());
    }

    #[test]
    fn test_relay_lines_over_tcp() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();

        let server = std::thread::spawn(move || {
            let (conn, _) = listener.accept().unwrap();
            let conn_write = conn.try_clone().unwrap();
            relay_lines(conn, conn_write).unwrap();
        });

        let client_write = TcpStream::connect(addr).unwrap();
        let client_read = client_write.try_clone().unwrap();

        let input = std::io::Cursor::new(b"{\"jsonrpc\":\"2.0\",\"id\":1}\n".to_vec());
        relay_lines(input, &client_write).unwrap();
        client_write.shutdown(std::net::Shutdown::Write).unwrap();

        let mut output = Vec::new();
        relay_lines(client_read, &mut output).unwrap();
        assert_eq!(output, b"{\"jsonrpc\":\"2.0\",\"id\":1}\n");

        server.join().unwrap();
    }
}
