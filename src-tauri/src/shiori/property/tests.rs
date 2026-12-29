use super::evaluator::{evaluate_property_query, evaluate_property_query_with_context};

#[test]
fn test_property_evaluation() {
    assert_eq!(
        evaluate_property_query_with_context("currentghost.name", Some("Emily"), Some(1)),
        "Emily"
    );
    assert_eq!(
        evaluate_property_query_with_context("ghostlist.count", Some("Emily"), Some(1)),
        "1"
    );
    assert_eq!(evaluate_property_query("currentghost.name"), "");
    assert_eq!(evaluate_property_query("ghostlist.count"), "0");
    assert_eq!(
        evaluate_property_query("baseware.name"),
        "Nanai Android Mascot"
    );
    assert_eq!(
        evaluate_property_query("baseware.version"),
        env!("CARGO_PKG_VERSION")
    );
    assert_eq!(evaluate_property_query("baseware.windowmode"), "normal");
    assert_eq!(
        evaluate_property_query("system.baseware.version"),
        env!("CARGO_PKG_VERSION")
    );
    assert_eq!(evaluate_property_query("currentghost.name"), "");
    assert_eq!(evaluate_property_query("username"), "");
    assert_eq!(evaluate_property_query("shiori.version"), "3.0");
    assert_eq!(
        evaluate_property_query("shiori.name"),
        "SHIORI/3.0 Standard"
    );
    assert_eq!(evaluate_property_query("shiori.encoding"), "UTF-8");
    let now = jiff::ZonedDateTime::now();
    assert_eq!(
        evaluate_property_query("system.year"),
        now.year().to_string()
    );
    assert_eq!(
        evaluate_property_query("system.month"),
        now.month().to_string()
    );
    assert_eq!(evaluate_property_query("system.day"), now.day().to_string());
    assert_eq!(
        evaluate_property_query("system.hour"),
        now.hour().to_string()
    );
    assert_eq!(
        evaluate_property_query("system.minute"),
        now.minute().to_string()
    );
    assert_eq!(
        evaluate_property_query("system.second"),
        now.second().to_string()
    );
    assert!(!evaluate_property_query("system.cursor.pos").is_empty());
    assert_eq!(evaluate_property_query("system.theme.app.mode"), "dark");
    assert_eq!(evaluate_property_query("system.theme.os.mode"), "dark");
    assert_eq!(evaluate_property_query("system.dnd.mode"), "normal");
    assert_eq!(evaluate_property_query("system.monitor.count"), "1");
    let disk_count: usize = evaluate_property_query("system.disk.count")
        .parse()
        .expect("system.disk.count should be a number");
    assert!(disk_count >= 1);
    let os_name = evaluate_property_query("system.os.name");
    assert!(!os_name.is_empty());
    #[cfg(target_os = "windows")]
    assert!(os_name.starts_with("Windows"));
    assert_eq!(
        evaluate_property_query("system.cpu.name"),
        std::env::consts::ARCH
    );
    assert!(!evaluate_property_query("system.memory.total").is_empty());
    assert!(!evaluate_property_query("system.power.source").is_empty());
    assert!(!evaluate_property_query("system.power.battery.percent").is_empty());
    assert_eq!(evaluate_property_query("system.network.state"), "online");
    assert_eq!(
        evaluate_property_query("system.monitor.index(0).rect"),
        "0,0,1920,1080"
    );
    assert!(!evaluate_property_query("system.disk.index(0).free").is_empty());
    assert_eq!(evaluate_property_query("update_time"), "");
    assert_eq!(evaluate_property_query("sakura.bind.menu"), "auto");
    assert_eq!(evaluate_property_query("kero.bind.menu"), "auto");
    assert_eq!(evaluate_property_query("char0.bind.menu"), "auto");
    assert_eq!(
        evaluate_property_query("definedsurfaceonlybutton.caption"),
        "1"
    );
    assert_eq!(
        evaluate_property_query("collisionvisiblebutton.caption"),
        "1"
    );
    assert_eq!(evaluate_property_query("balloonlist.count"), "0");
    assert_eq!(evaluate_property_query("balloonlist.index(0).name"), "");
    assert_eq!(evaluate_property_query("currentghost.balloon.count"), "0");
    assert_eq!(evaluate_property_query("currentghost.balloon.name"), "");
    assert_eq!(
        evaluate_property_query("currentghost.balloon.mousecursor.arrow"),
        ""
    );
    assert_eq!(
        evaluate_property_query("currentghost.balloon.scope(0).rect"),
        "0,0,280,100"
    );
    assert_eq!(
        evaluate_property_query("currentghost.balloon.scope(0).num"),
        "-1"
    );
    assert_eq!(
        evaluate_property_query("currentghost.balloon.scope(0).validwidth"),
        "260"
    );
    assert_eq!(
        evaluate_property_query("currentghost.balloon.scope(0).validheight"),
        "80"
    );
    assert_eq!(
        evaluate_property_query("currentghost.balloon.scope(0).scaling"),
        "100"
    );
    assert_eq!(
        evaluate_property_query("currentghost.balloon.scope(0).vertical"),
        "0"
    );
    assert_eq!(evaluate_property_query("history.balloon.count"), "0");
    assert_eq!(evaluate_property_query("history.balloon.index(0).name"), "");
    assert_eq!(
        evaluate_property_query("currentghost.seriko.surfacelist.defined"),
        "0,1,10"
    );
    assert_eq!(
        evaluate_property_query("currentghost.seriko.surfacelist.all"),
        "0,1,10"
    );
    assert_eq!(evaluate_property_query("currentghost.seriko.zorder"), "");
    assert_eq!(
        evaluate_property_query("currentghost.seriko.sticky-window"),
        ""
    );
    assert_eq!(evaluate_property_query("currentghost.status"), "");
    assert_eq!(evaluate_property_query("currentghost.sound.count"), "0");
    assert_eq!(evaluate_property_query("currentghost.sound"), "");
    assert_eq!(evaluate_property_query("currentghost.sound.index(0)"), "");
    assert_eq!(evaluate_property_query("currentghost.mousecursor"), "");
    assert_eq!(
        evaluate_property_query("currentghost.mousecursor.arrow"),
        ""
    );
    assert_eq!(evaluate_property_query("currentghost.mousecursor.hand"), "");
    assert_eq!(evaluate_property_query("activeghostlist.current"), "");
    assert_eq!(evaluate_property_query("activeghostlist.index(0)"), "");
    assert_eq!(evaluate_property_query("activeghostlist.index(0).ext"), "");
    assert_eq!(
        evaluate_property_query("currentghost.shelllist.index(0)"),
        ""
    );
    assert_eq!(
        evaluate_property_query("currentghost.seriko.cursor.scope(0).mousehoverlist.count"),
        "0"
    );
    assert_eq!(
        evaluate_property_query("currentghost.seriko.cursor.scope(0).mousehoverlist.index(0).name"),
        ""
    );
    assert_eq!(
        evaluate_property_query("currentghost.seriko.tooltip.scope(0).textlist.count"),
        "0"
    );
    assert_eq!(
        evaluate_property_query("currentghost.seriko.tooltip.scope(0).textlist.index(0).text"),
        ""
    );
    assert_eq!(evaluate_property_query("developer.log.error.count"), "0");
    assert_eq!(evaluate_property_query("developer.log.error.index(0)"), "");
    assert_eq!(evaluate_property_query("headlinelist.index(0)"), "");
    assert_eq!(evaluate_property_query("pluginlist.index(0).ext"), "");
    assert_eq!(evaluate_property_query("history.ghost.count"), "0");
    assert_eq!(evaluate_property_query("history.ghost.index(0)"), "");
    assert_eq!(evaluate_property_query("history.headline.count"), "0");
    assert_eq!(evaluate_property_query("history.plugin.count"), "0");
    assert_eq!(
        evaluate_property_query("rateofuselist.index(0).bootminute"),
        "0"
    );
    assert_eq!(
        evaluate_property_query("rateofuselist.index(0).percent"),
        "0"
    );
    assert_eq!(evaluate_property_query("rateofuselist.index(0).name"), "");
    assert_eq!(
        evaluate_property_query("callsstpsendboxbutton.caption"),
        "1"
    );
    assert_eq!(evaluate_property_query("updatefmobutton.caption"), "1");
    assert_eq!(
        evaluate_property_query("switchlocalsstpbutton.caption"),
        "1"
    );
    assert_eq!(
        evaluate_property_query("switchremotesstpbutton.caption"),
        "1"
    );
    assert_eq!(evaluate_property_query("switchreloadbutton.caption"), "1");
    assert_eq!(evaluate_property_query("historyrootbutton.caption"), "1");
    assert_eq!(evaluate_property_query("sntpbutton.caption"), "1");
    assert_eq!(evaluate_property_query("sakura.menu"), "auto");
    assert_eq!(evaluate_property_query("kero.menu"), "auto");
    assert_eq!(evaluate_property_query("menu.font.name"), "sans-serif");
    assert_eq!(evaluate_property_query("menu.font.height"), "12");
    assert_eq!(evaluate_property_query("menu.frame.color.r"), "0");
    assert_eq!(evaluate_property_query("menu.frame.color.g"), "0");
    assert_eq!(evaluate_property_query("menu.frame.color.b"), "0");
    assert_eq!(evaluate_property_query("menu.background.font.color.r"), "0");
    assert_eq!(
        evaluate_property_query("menu.foreground.font.color.r"),
        "255"
    );
    assert_eq!(evaluate_property_query("menu.disable.font.color.r"), "128");
    assert_eq!(evaluate_property_query("menu.separator.color.r"), "192");
    assert_eq!(evaluate_property_query("sakura.menuitem0"), "");
    assert_eq!(evaluate_property_query("kero.menuitemex1"), "");
    assert_eq!(
        evaluate_property_query("unknown.prop"),
        "(unknown property: unknown.prop)"
    );
}
