use super::*;

#[test]
fn test_parse_sakura_script_basic() {
    let script = "\\0\\s[0]こんにちは\\n\\1\\s[10]よろしくね\\e";
    let tokens = parse_sakura_script(script);

    assert_eq!(tokens[0], SakuraToken::Scope(0));
    assert_eq!(tokens[1], SakuraToken::Surface(0));
    assert_eq!(tokens[2], SakuraToken::Text("こんにちは".to_string()));
    assert_eq!(tokens[3], SakuraToken::Newline);
    assert_eq!(tokens[4], SakuraToken::Scope(1));
    assert_eq!(tokens[5], SakuraToken::Surface(10));
    assert_eq!(tokens[6], SakuraToken::Text("よろしくね".to_string()));
    assert_eq!(tokens[7], SakuraToken::Halt);
}

#[test]
fn test_parse_sakura_script_extended() {
    let script = "\\q[選択肢,id1]\\_a[anchor_id]リンク文字\\_a\\b[0]\\i[10]";
    let tokens = parse_sakura_script(script);

    assert_eq!(
        tokens[0],
        SakuraToken::Choice {
            title: "選択肢".to_string(),
            id: "id1".to_string(),
            args: vec![]
        }
    );
    assert_eq!(
        tokens[1],
        SakuraToken::Anchor {
            id: "anchor_id".to_string(),
            text: "リンク文字".to_string()
        }
    );
    assert_eq!(tokens[2], SakuraToken::Balloon(0));
    assert_eq!(tokens[3], SakuraToken::Animation(10));
}

#[test]
fn test_expand_sakura_environment_variables() {
    let ctx = SakuraEnvContext {
        username: "Master".to_string(),
        selfname: "Emily".to_string(),
        keroname: "Kero".to_string(),
        system_os: "Android".to_string(),
        system_version: "1.0.0".to_string(),
        ..Default::default()
    };
    let script =
        "こんにちは %username さん。私は %selfname です。OSは %system.os (%system.version) です。";
    let expanded = expand_sakura_environment_variables(script, &ctx);
    assert_eq!(
        expanded,
        "こんにちは Master さん。私は Emily です。OSは Android (1.0.0) です。"
    );
}

#[test]
fn test_parse_sakura_script_font_multi_args() {
    let script = "\\f[color,255,128,0]赤文字\\f[default]";
    let tokens = parse_sakura_script(script);

    assert_eq!(
        tokens[0],
        SakuraToken::Font {
            property: "color".to_string(),
            args: vec!["255".to_string(), "128".to_string(), "0".to_string()]
        }
    );
    assert_eq!(tokens[1], SakuraToken::Text("赤文字".to_string()));
    assert_eq!(
        tokens[2],
        SakuraToken::Font {
            property: "default".to_string(),
            args: vec![]
        }
    );
}

#[test]
fn test_parse_sakura_script_cycle6_extensions() {
    // \_u[0x41] -> A, \_m[66] -> B, \&[amp] -> &
    let script = "\\_u[0x41]\\_m[66]\\&[amp]";
    let tokens = parse_sakura_script(script);
    assert_eq!(tokens[0], SakuraToken::Text("A".to_string()));
    assert_eq!(tokens[1], SakuraToken::Text("B".to_string()));
    assert_eq!(tokens[2], SakuraToken::Text("&".to_string()));

    // \__q
    let script_q = "\\__q[OnChoice,arg1]Choice text\\__q";
    let tokens_q = parse_sakura_script(script_q);
    assert_eq!(
        tokens_q[0],
        SakuraToken::ChoiceScopeBegin {
            id: "OnChoice".to_string(),
            args: vec!["OnChoice".to_string(), "arg1".to_string()]
        }
    );
    assert_eq!(tokens_q[1], SakuraToken::Text("Choice text".to_string()));
    assert_eq!(tokens_q[2], SakuraToken::ChoiceScopeEnd);

    // \__v and \C / \c
    let script_vc = "\\__v[voice.wav]\\cHello\\CWorld";
    let tokens_vc = parse_sakura_script(script_vc);
    assert_eq!(
        tokens_vc[0],
        SakuraToken::Voice {
            path: "voice.wav".to_string()
        }
    );
    assert_eq!(
        tokens_vc[1],
        SakuraToken::Clear {
            keep_settings: false
        }
    );
    assert_eq!(tokens_vc[2], SakuraToken::Text("Hello".to_string()));
    assert_eq!(
        tokens_vc[3],
        SakuraToken::Clear {
            keep_settings: true
        }
    );
    assert_eq!(tokens_vc[4], SakuraToken::Text("World".to_string()));
}

#[test]
fn test_parse_sakura_script_slash_prefix() {
    let script = "/p2/p3/u/h/0/1/s[0]";
    let tokens = parse_sakura_script(script);

    assert_eq!(tokens[0], SakuraToken::Scope(2));
    assert_eq!(tokens[1], SakuraToken::Scope(3));
    assert_eq!(tokens[2], SakuraToken::Scope(1));
    assert_eq!(tokens[3], SakuraToken::Scope(0));
    assert_eq!(tokens[4], SakuraToken::Scope(0));
    assert_eq!(tokens[5], SakuraToken::Scope(1));
    assert_eq!(tokens[6], SakuraToken::Surface(0));
}

#[test]
fn test_parse_sakura_script_marker() {
    let script = "\\![*]選択肢";
    let tokens = parse_sakura_script(script);
    assert_eq!(tokens[0], SakuraToken::Marker);
    assert_eq!(tokens[1], SakuraToken::Text("選択肢".to_string()));
}

#[test]
fn test_parse_sakura_script_unknown_and_inline_image_tags_do_not_leak() {
    let script = "\\_b[images\\long.png,inline,--option=opaque]テスト\\_x[arg]終了";
    let tokens = parse_sakura_script(script);
    assert_eq!(
        tokens,
        vec![
            SakuraToken::BalloonImage {
                path: "images\\long.png".to_string(),
                x: 0,
                y: 0,
                inline: true,
                options: vec!["--option=opaque".to_string()],
            },
            SakuraToken::Text("テスト".to_string()),
            SakuraToken::Text("終了".to_string()),
        ]
    );

    let positioned = parse_sakura_script("\\_b[banner.png,12,24,fixed]");
    assert_eq!(
        positioned,
        vec![SakuraToken::BalloonImage {
            path: "banner.png".to_string(),
            x: 12,
            y: 24,
            inline: false,
            options: vec!["fixed".to_string()],
        }]
    );

    let bracket_tags = parse_sakura_script("\\n[150]\\n[half]\\w[150]\\x[noclear]完了");
    assert_eq!(
        bracket_tags,
        vec![
            SakuraToken::Newline,
            SakuraToken::Newline,
            SakuraToken::Wait(150),
            SakuraToken::ClickWait,
            SakuraToken::Text("完了".to_string()),
        ]
    );
}

#[test]
fn test_parse_sakura_script_clear_arg() {
    let script = "\\c[line,1]\\c[char,5]\\C[line,2]";
    let tokens = parse_sakura_script(script);
    assert_eq!(
        tokens[0],
        SakuraToken::ClearArg {
            arg: "line,1".to_string()
        }
    );
    assert_eq!(
        tokens[1],
        SakuraToken::ClearArg {
            arg: "char,5".to_string()
        }
    );
    assert_eq!(
        tokens[2],
        SakuraToken::ClearArg {
            arg: "line,2".to_string()
        }
    );
}

#[test]
fn test_expand_sakura_env_pct_star() {
    let ctx = SakuraEnvContext::default();
    let expanded = expand_sakura_environment_variables("%*選択肢", &ctx);
    assert_eq!(expanded, "\\![*]選択肢");
}
