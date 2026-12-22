# ukadoc-spec/list/sakura-script/misc 項目別突合

実装コードの文字列検索による一次調査です。

| 項目 | 検索語 | 対応状況 |
| :--- | :----- | :------: |
| [\_m[0x00]](_m-0x00.md) | \_m | ⚠️ 一部対応 |
| [\_u[0x0000]](_u-0x0000.md) | \_u | ⚠️ 一部対応 |
| [\&[ID]](amp-ID.md) | \&[ID] | ⚠️ 一部対応 |
| [\![cancel,filewatch,パス]](bang-cancel-filewatch.md) | Cancel | ✅ 実装済 |
| [\![cancel,http,URL]](bang-cancel-http-URL.md) | Cancel | ✅ 実装済 |
| [\![cancel,ical,URL]](bang-cancel-ical-URL.md) | Cancel | ✅ 実装済 |
| [\![cancel,rdap-get,クエリ]](bang-cancel-rdap-query.md) | cancel,rdap-get | ❌ 未実装 |
| [\![cancel,websocket,URL]](bang-cancel-websocket-URL.md) | Cancel | ✅ 実装済 |
| [\![cancel,whois-get,クエリ]](bang-cancel-whois-query.md) | cancel,whois-get | ❌ 未実装 |
| [\![close,websocket,URL]](bang-close-websocket-URL.md) | Close | ✅ 実装済 |
| [\![create,shortcut]](bang-create-shortcut.md) | CreateShortcut | ⚠️ 一部対応 |
| [\![enter,collisionmode]\![enter,collisionmode,rect]](bang-enter-collisionmode-bang-enter-collisionmode-rect.md) | ModeChange | ⚠️ 一部対応 |
| [\![enter,inductionmode]](bang-enter-inductionmode.md) | ModeChange | ⚠️ 一部対応 |
| [\![enter,passivemode]](bang-enter-passivemode.md) | ModeChange | ⚠️ 一部対応 |
| [\![enter,selectmode,モード(rect),左,上,右,下]\![enter,selectmode,モード(rect),当たり判定名]\![enter,selectmode,モード(rect)]](bang-enter-selectmode-rect-bang-enter-selectmode-rect-bang-enter-selectmode-rect.md) | ModeChange | ⚠️ 一部対応 |
| [\![execute,compressarchive,ファイル名,ディレクトリ名,オプション...]](bang-execute-compressarchive.md) | ArchiveExec | ⚠️ 一部対応 |
| [\![execute,createnar,出力先ファイル]](bang-execute-createnar.md) | ArchiveExec | ⚠️ 一部対応 |
| [\![execute,createupdatedata,出力先ファイル]](bang-execute-createupdatedata.md) | ArchiveExec | ⚠️ 一部対応 |
| [\![execute,dropdefault,file,ファイルパス,ファイルパス...] \![execute,dropdefault,url,URL,種別]](bang-execute-dropdefault-file-.-bang-execute-dropdefault-url-URL.md) | Command | ✅ 実装済 |
| [\![execute,dumpballoon,ディレクトリ,スコープID,prefix,イベントID]](bang-execute-dumpballoon-ID-prefix-ID.md) | Command | ✅ 実装済 |
| [\![execute,dumpsurface,ディレクトリ,スコープID,サーフェスリスト,prefix,イベントID,ゼロ位置切り出し,アニメーションID]](bang-execute-dumpsurface-ID-prefix-ID-ID.md) | Command | ✅ 実装済 |
| [\![execute,emptyrecyclebin]](bang-execute-emptyrecyclebin.md) | Command | ✅ 実装済 |
| [\![execute,extractarchive,ファイル名,ディレクトリ名,オプション...]](bang-execute-extractarchive.md) | ArchiveExec | ⚠️ 一部対応 |
| [\![execute,filewatch,パス,オプション...]](bang-execute-filewatch.md) | Command | ✅ 実装済 |
| [\![execute,http-delete-URL]](bang-execute-http-delete-URL.md) | Command | ✅ 実装済 |
| [\![execute,http-get-URL-2]](bang-execute-http-get-URL-2.md) | DownloadExec | ⚠️ 一部対応 |
| [\![execute,http-get-URL-3]](bang-execute-http-get-URL-3.md) | DownloadExec | ⚠️ 一部対応 |
| [\![execute,http-get-URL]](bang-execute-http-get-URL.md) | DownloadExec | ⚠️ 一部対応 |
| [\![execute,http-head-URL]](bang-execute-http-head-URL.md) | Command | ✅ 実装済 |
| [\![execute,http-options-URL]](bang-execute-http-options-URL.md) | Command | ✅ 実装済 |
| [\![execute,http-patch-URL]](bang-execute-http-patch-URL.md) | Command | ✅ 実装済 |
| [\![execute,http-post-URL-2]](bang-execute-http-post-URL-2.md) | UploadExec | ⚠️ 一部対応 |
| [\![execute,http-post-URL]](bang-execute-http-post-URL.md) | UploadExec | ⚠️ 一部対応 |
| [\![execute,http-put-URL]](bang-execute-http-put-URL.md) | Command | ✅ 実装済 |
| [\![execute,ical-get-URL]](bang-execute-ical-get-URL.md) | Command | ✅ 実装済 |
| [\![execute,ical-post-URL]](bang-execute-ical-post-URL.md) | Command | ✅ 実装済 |
| [\![execute,install,path,ファイル名]](bang-execute-install-path.md) | Command | ✅ 実装済 |
| [\![execute,install,url,URL,種別]](bang-execute-install-url-URL.md) | Command | ✅ 実装済 |
| [\![execute,network,connect,名前,オプション...]](bang-execute-network-connect.md) | execute,network,connect | ❌ 未実装 |
| [\![execute,network,disconnect,名前,オプション...]](bang-execute-network-disconnect.md) | execute,network,disconnect | ❌ 未実装 |
| [\![execute,nslookup,パラメータ1,パラメータ2,...]](bang-execute-nslookup-1-2.md) | Command | ✅ 実装済 |
| [\![execute,ping,パラメータ1,パラメータ2,...]](bang-execute-ping-1-2.md) | Command | ✅ 実装済 |
| [\![execute,rdap-get,クエリ,オプション,オプション,オプション...]](bang-execute-rdap-get-query.md) | execute,rdap-get | ❌ 未実装 |
| [\![execute,rss-get-URL]](bang-execute-rss-get-URL.md) | Command | ✅ 実装済 |
| [\![execute,rss-post-URL]](bang-execute-rss-post-URL.md) | Command | ✅ 実装済 |
| [\![execute,schedule-add,オプション,オプション,オプション...]](bang-execute-schedule-add.md) | ScheduleAdd | ⚠️ 一部対応 |
| [\![execute,schedule-delete,UID,オプション...]](bang-execute-schedule-delete-UID.md) | Command | ✅ 実装済 |
| [\![execute,schedule-get,オプション,オプション,オプション...]](bang-execute-schedule-get.md) | Command | ✅ 実装済 |
| [\![execute,websocket-URL]](bang-execute-websocket-URL.md) | Command | ✅ 実装済 |
| [\![execute,whois-get,クエリ,オプション,オプション,オプション...]](bang-execute-whois-get-query.md) | execute,whois-get | ❌ 未実装 |
| [\![leave,collisionmode]](bang-leave-collisionmode.md) | ModeChange | ⚠️ 一部対応 |
| [\![leave,inductionmode]](bang-leave-inductionmode.md) | ModeChange | ⚠️ 一部対応 |
| [\![leave,passivemode]](bang-leave-passivemode.md) | ModeChange | ⚠️ 一部対応 |
| [\![leave,selectmode]](bang-leave-selectmode.md) | ModeChange | ⚠️ 一部対応 |
| [\![load,makoto]](bang-load-makoto.md) | Command | ✅ 実装済 |
| [\![load,shiori]](bang-load-shiori.md) | Command | ✅ 実装済 |
| [\![reload,aigraph]](bang-reload-aigraph.md) | Command | ✅ 実装済 |
| [\![reload,balloon]](bang-reload-balloon.md) | Command | ✅ 実装済 |
| [\![reload,descript,パラメータ]](bang-reload-descript-2.md) | Command | ✅ 実装済 |
| [\![reload,descript]](bang-reload-descript.md) | Command | ✅ 実装済 |
| [\![reload,ghost]](bang-reload-ghost.md) | Command | ✅ 実装済 |
| [\![reload,makoto]](bang-reload-makoto.md) | Command | ✅ 実装済 |
| [\![reload,shell]](bang-reload-shell.md) | Command | ✅ 実装済 |
| [\![reload,shiori]](bang-reload-shiori.md) | Command | ✅ 実装済 |
| [\![reloadsurface]](bang-reloadsurface.md) | Command | ✅ 実装済 |
| [\![send,websocket-binary,URL,base64data]](bang-send-websocket-binary-URL-base64data.md) | Command | ✅ 実装済 |
| [\![send,websocket,URL,data1,data2,...]](bang-send-websocket-URL-data1-data2.md) | Command | ✅ 実装済 |
| [\![set,shioridebugmode,(true/false)]](bang-set-shioridebugmode-true-false.md) | Command | ✅ 実装済 |
| [\![timemachine,reset]](bang-timemachine-reset.md) | timemachine | ✅ 実装済 |
| [\![timemachine,set,値]](bang-timemachine-set-value.md) | timemachine | ✅ 実装済 |
| [\![unload,makoto]](bang-unload-makoto.md) | Command | ✅ 実装済 |
| [\![unload,shiori]](bang-unload-shiori.md) | Command | ✅ 実装済 |
| [\m[umsg,wparam,lparam]](m-umsg-wparam-lparam.md) | \m | ✅ 実装済 |
| [http/rss/ical/websocket オプション](notes_executehttp.md) | notes_executehttp.md | ✅ 実装済 |
| [iCal絞り込みオプション \[2.8.90\]](notes_executeical.md) | notes_executeical.md | ✅ 実装済 |
| [RSS絞り込みオプション \[2.8.92\]](notes_executerss.md) | notes_executerss.md | ✅ 実装済 |
| [InductionMode](notes_inductionmode.md) | notes_inductionmode.md | ✅ 実装済 |
| [PassiveMode](notes_passivemode.md) | notes_passivemode.md | ✅ 実装済 |
