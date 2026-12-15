# SSP 向け WASM ロードプラグイン（`PLUGIN/2.0`）で SHIORI をロードできない理由 (`plugin-shiori-loading-impossibility.md`)

- **親目次**: [index.md](./index.md)
- **関連検討**:
  - [shiori-wasm-scope.md](./shiori-wasm-scope.md)
  - [plugin-wasm-scope.md](./plugin-wasm-scope.md)
  - [ssp-wasm-capabilities.md](./ssp-wasm-capabilities.md)
- **関連仕様**:
  - [plugin.md](../../../../ukadoc-spec/spec/plugin.md)
  - [request.md](../../../../ukadoc-spec/spec/shiori3/request.md)
  - [response.md](../../../../ukadoc-spec/spec/shiori3/response.md)

## 1. 結論

**SSP 向けの WASM ロードプラグイン（`PLUGIN/2.0` 規格のプラグイン DLL）を使って、ゴーストの本体である SHIORI をロード・実行させることは、実質的に「不可能」です。**

「プラグイン DLL の内部に WASM ランタイム（`wasmi` や `wasmtime`）を載せて、メモリ上に `shiori.wasm` を読み込み、`load()` や `request()` 関数を叩くこと」自体はプログラムとして書けます。しかし、**「それを SSP 上でゴーストの SHIORI として成立させること」は、SSP の設計思想・`PLUGIN/2.0` と `SHIORI/3.0` のプロトコル非対称性・イベント到達範囲・同期制御・セキュリティ境界のすべての面で破綻します。**

---

## 2. 前提の整理：「`shiori_wasm.dll`」と「プラグイン経由ロード」の決定的な違い

同じ「SSP で WASM 版 SHIORI を動かす」でも、アプローチはまったく別の 2 通りに分かれます。

1. **SHIORI ラッパー方式（`ghost/master/shiori.dll` として `shiori_wasm.dll` を置く）**:
   SSP からは通常の `SHIORI/3.0` エンジンとして認識され、ゴーストに 1 対 1 で紐づいて起動・対話します。これはプロトコル変換だけで成立します。
2. **プラグイン経由ロード方式（`plugin/` に置いた WASM ロードプラグインから SHIORI をロードする）**:
   本稿の検討対象です。SSP のプラグインマネージャがロードする `PLUGIN/2.0` DLL（`plugin_wasm.dll`）が、ゴーストの頭脳である SHIORI の役割を代行・ロードしようとする構成です。

2 番目が成立しない最大の理由は、**SSP における SHIORI と PLUGIN が「上下関係・主従関係」でも「同格」でもなく、そもそも接続されている配線（パイプライン）がまったく別物だから** です。

---

## 3. 決定的な壁①：イベントがそもそもプラグインに届かない

SHIORI がゴーストの頭脳として機能するためには、ユーザーや OS や SSP 本体から発生する膨大なイベントをすべて受け取る必要があります。しかし、**`PLUGIN/2.0` の仕様上、プラグインに通知されるイベントは全体のほんの一部に限定されています。**

[plugin.md](../../../../ukadoc-spec/spec/plugin.md) において、SSP がプラグインへ送る主なイベントは以下のような「全体監視・メニュー・明示的呼び出し」に限られます。

- `OnMenuExec`（プラグインメニューから実行された）
- `OnGhostBoot` / `OnGhostExit` / `OnGhostChanged`（ゴーストの起動・終了・切り替え通知）
- `OnSecondChange` / `OnMinuteChange`（1 秒・1 分ごとの定期通知）
- `otherghosttalk` が有効な場合の他ゴースト発話通知
- ゴースト側がさくらスクリプトで明示的に実行した `\![raiseplugin,...]` / `\![notifyplugin,...]`

一方で、**ゴーストが「キャラクター」として振る舞うために不可欠なイベント群は、プラグインには一切送られてきません。**

- **マウス操作**: `OnMouseClick`、`OnMouseDoubleClick`、`OnMouseMove`（撫で反応）、`OnMouseWheel`
- **バルーン・選択肢操作**: `OnChoiceSelect`、`OnChoiceTimeout`、`OnAnchorSelect`、`OnBalloonClose`、`OnBalloonTimeout`
- **入力・教示**: `OnUserInput`、`OnCommunicate`、`OnTeach`
- **描画・システム連携**: `OnSurfaceChange`、`OnSurfaceRestore`、`OnWindowStateRestore`、`OnKeyPress`
- **自動トーク**: `OnAiTalk`、`OnBoot`、`OnFirstBoot`、`OnClose`
- **文字列変換フック**: `OnTranslate`（全スクリプト再生直前の置換処理）

仮にプラグインの中で完璧に `shiori.wasm` をロードして待機させていたとしても、**ユーザーがキャラを突いても、頭を撫でても、選択肢をクリックしても、SSP はそのイベントをプラグインには渡してくれません。** ゴーストに備わっている `shiori.dll` にしか送られないため、プラグイン内の SHIORI は時報を待つだけの存在になってしまいます。

### 「ゴースト側に中継用ダミー SHIORI を置けばいいのでは？」という反論の破綻

「ゴースト側の `shiori.dll` に、受け取った全イベントを `\![raiseplugin,...]` でプラグインへ丸投げする極小の中継 DLL を置けば解決するのでは？」という考え方もありますが、以下の 2 点で破綻します。

1. **「プラグインで SHIORI をロードする」という前提の崩壊**: ゴースト側に専用の中継 `shiori.dll` を同梱しなければならないなら、最初からその `shiori.dll` 自体に WASM ランタイム（`shiori_wasm.dll`）を入れればよく、プラグインを経由する意味が完全に消滅します。
2. **同期返却の破綻（壁③）**: `\![raiseplugin]` はスクリプトタグであり、SSP が `SHIORI->request()` の戻り値として同期的に期待するレスポンスをその場で返す仕組みにはなれません。

---

## 4. 決定的な壁②：`SHIORI/3.0` リクエストヘッダの欠落

仮に何らかのイベントがプラグインに届いたとしても、**`PLUGIN/2.0` のリクエスト形式には、SHIORI が思考・発話判断を下すために不可欠なコンテキスト情報が含まれていません。**

[request.md](../../../../ukadoc-spec/spec/shiori3/request.md) で規定されている `SHIORI/3.0` リクエストと、`PLUGIN/2.0` リクエストを比較すると、以下の決定的ギャップがあります。

### 4.1 `Status` ヘッダの欠如
SSP は `SHIORI/3.0` のリクエストごとに、そのゴーストのリアルタイム状態を `Status` ヘッダで渡します。

- `talking`（現在喋っている途中）
- `choosing`（選択肢表示中）
- `minimizing`（最小化中）
- `induction` / `passive` / `timecritical` / `nouserbreak`（特殊モード中）
- `online`（ネットワーク通信中）
- `opening(communicate/input/teach/dialog)`（入力ボックスやダイアログが開いている）
- `balloon(0=2/1=0)`（各キャラのバルーン表示状態）

里々や YAYA をはじめとするほぼすべての SHIORI 辞書は、この `Status` ヘッダを見て「今 `choosing` だからランダムトークを抑制しよう」「`talking` 中だから割り込まないでおこう」という制御を行っています。ところが **`PLUGIN/2.0` のリクエストにはこの `Status` ヘッダが存在しません。** プラグイン側で各ゴーストの `talking` や `choosing` を正確にリアルタイム追跡する手段もないため、SHIORI としての正常な発話制御が成り立ちません。

### 4.2 `SecurityLevel` / `SecurityOrigin` / `SenderType` の欠如
SSP のセキュリティモデルにおいて、外部からの SSTP やコミュニケート、ネットワーク経由イベントが来た際、`SHIORI/3.0` には以下のヘッダが付与されます。

- `SecurityLevel`: `local`（端末内）か `external`（外部）か
- `SecurityOrigin`: `http://...` や `sstp://...` などの送信元オリジン
- `SenderType`: `internal`, `external`, `sakuraapi`, `embed`, `raise`, `property`, `plugin`, `sstp`, `communicate` の属性

SHIORI 側はこれらを見て、「`SecurityLevel: external` なら危険なスクリプトやシステム情報開示を拒否する」という防衛を行います。しかし `PLUGIN/2.0` 側では、プラグインへの呼び出し自体が `Sender: <ゴースト名>` 程度の情報に丸められてしまうため、**元イベントのセキュリティ文脈が欠落し、SHIORI 側のセキュリティ判定が機能しなくなります。**

### 4.3 `BaseID` の欠如
初回起動時の `ID: OnFirstBoot` に対して `BaseID: OnBoot` が付くような基底イベント情報が `PLUGIN/2.0` には渡らないため、イベントのフォールバック体系も維持できません。

---

## 5. 決定的な壁③：`SHIORI/3.0` レスポンスと同期実行モデルの非互換

SSP が `SHIORI->request()` を呼ぶときと、`PLUGIN->request()` を呼ぶときでは、**返却値の解釈と実行タイミングが根本的に異なります。**

### 5.1 `GET` の同期性と `OnTranslate` の不可能さ
`SHIORI/3.0` では、SSP が「今すぐ喋る内容が欲しい」ときに `GET SHIORI/3.0` を呼び、**その 1 回の関数呼び出しの戻り値（`Value:` ヘッダ）を即座に受け取って次の処理（トランスレートやバルーン描画）へ進みます。**

特に致命的なのが **`OnTranslate`** です。SSP はゴーストが喋る直前に、生成されたスクリプトを `ID: OnTranslate` として SHIORI に渡し、SHIORI が加工して返した `Value:` を使って最終的な描画を行います。
この処理は **完全な同期パイプライン** の中に組み込まれているため、非同期イベント送信（`Event:` / `Script:`）しか返せない `PLUGIN/2.0` の仕組みで肩代わりすることはできません。仮にプラグインが `Script:` を返しても、それは「新しい別のスクリプト再生」としてキューに積まれるだけであり、元の `OnTranslate` の戻り値にはなりません。

### 5.2 特殊ステータスコード（`311` / `312` 等）の非対応
[response.md](../../../../ukadoc-spec/spec/shiori3/response.md) にある通り、`SHIORI/3.0` は HTTP に倣った以下のような特殊制御ステータスを持ちます。

- `311 Not Enough`: `OnTeach` において追加情報が必要なことを示し、SSP に入力ボックスを再度開かせる。
- `312 Advice`: 直前の入力が解釈不能であることを示し、最後の Reference を破棄して入力ボックスを再度開かせる。
- `ValueNotify`（SSP 2.5.35～）: `NOTIFY` リクエスト（通常は `Value` が無視される）の応答中であっても、`\![sound]` や `\![raise]` 等の限定されたタグだけは即時実行させる。
- `ErrorLevel` / `ErrorDescription` / `Marker`: エラーレベル通知（`info`〜`critical`）やバルーン下部のマーカー文字列表示。

`PLUGIN/2.0`（[plugin.md](../../../../ukadoc-spec/spec/plugin.md)）側が想定しているレスポンスは基本的に **`200 OK`（`Event:` / `Script:` / `Target:`）か `204 No Content`** のみであり、`311` や `312` による入力ボックスの再試行制御や、`ValueNotify` による `NOTIFY` 時限定タグ実行、SHIORI 固有の `ErrorLevel` 通知には対応していません。

---

## 6. 決定的な壁④：ファイルシステム（`ghost/master/`）と SAORI の断絶

SHIORI は単体で完結する純粋関数ではなく、**ゴーストのディレクトリ（`ghost/master/`）をホームディレクトリとして密結合している状態機械** です。

### 6.1 どのゴーストの辞書・セーブデータを読むのか問題
1 つのゴーストには、`ghost/master/` 配下に数十〜数百の辞書ファイル（`.dic`, `.txt`）、設定ファイル（`yaya.txt`, `satori_conf.txt`）、ユーザーごとのセーブデータ（`yaya_variable.cfg`, `satori_savedata.txt`）が存在します。さらに SSP は **複数ゴーストの同時起動** に対応しています。

`plugin/` フォルダに置かれた 1 つの WASM ロードプラグインが全ゴーストの SHIORI をロードしようとすると、以下の問題が噴出します。

1. **物理パスの取得手段が不安定**: `PLUGIN/2.0` の `OnGhostBoot` 等で渡されるのはゴースト名や識別情報であり、必ずしもすべてのイベントでそのゴーストの `ghost/master/` の絶対パスが安全・確実に渡ってくるわけではありません。
2. **インスタンス管理と切り替え・リロードの同期**: ユーザーがゴーストをリロードしたとき、SSP は対象ゴーストの `shiori.dll` に対して `unload()` → `load()` を呼びますが、**プラグインに対して「今このゴーストだけがリロードされたから内部の WASM インスタンスを破棄して再構築せよ」という専用のライフサイクル通知は来ません。**
3. **VFS とサンドボックスの崩壊**: WASM プラグインを安全にするために「自分のプラグインフォルダ配下だけ読み書き可」と制限すると、他フォルダにある `ghost/master/` の辞書もセーブデータも一切読めません。逆に「任意のゴーストフォルダへの読み書きを許可する」と、あるゴーストのセーブデータを破壊・窃取できる状態になり、WASM サンドボックスの安全性が崩壊します。

### 6.2 SAORI（`saori/*.dll`）呼び出しの壁
既存のゴーストのほとんどは、SHIORI の辞書内部から `FUNCTIONEX("saori/ssu.dll", ...)` のように、ゴースト同梱の Win32 SAORI DLL を同期呼び出しします。

- プラグイン内の WASM サンドボックスで動いている SHIORI から、ゴースト同梱の Win32 SAORI DLL を呼ぶには、**プラグイン自身が `LoadLibrary` で任意ディレクトリの Win32 DLL をロードして実行する代理ホスト機能** を持たなければなりません。
- しかし、プラグインに任意 DLL の `LoadLibrary` 権限を与えた時点で、WASM の「安全なサンドボックス」という前提は完全に無意味になります。

---

## 7. 決定的な壁⑤：ホスティング構造の主客転倒（SSP の起動シーケンス）

SSP がゴーストを起動するとき、内部的には以下の順序で処理が走ります。

1. 対象ゴーストの `ghost/master/descript.txt` を読み、`shiori` キー（未指定なら `shiori.dll`）を探す。
2. `shiori.dll` を `LoadLibrary` し、`load(hGlobalDir, len)` で初期化に成功することを確認する。
3. **`shiori.dll` のロードに失敗（または存在しない）場合、SSP はゴーストの起動自体をエラー・異常状態とみなす**（ゴーストとして対話ループに入れない）。
4. 起動直後に `NOTIFY SHIORI/3.0` (`ownerghostname` 等) と `GET SHIORI/3.0` (`OnFirstBoot` / `OnBoot`) を送信して初回発話を得る。

**プラグインは SSP 本体の追加拡張として後からロードされる立場** にあります。
ゴースト側が `shiori.dll` を持たずに「プラグインに SHIORI をロードしてもらおう」と思ってもステップ 2 の時点で起動が成立せず、逆にゴースト側に `shiori.dll` が入っているなら SSP はその `shiori.dll` を正統な頭脳として会話を行うため、プラグイン側で勝手に別の SHIORI をロードしてもゴースト本来の SHIORI を置き換えることはできません。

---

## 8. 対比：「なぜ `shiori_wasm.dll` なら可能で、プラグイン経由は不可能なのか」

**「できない理由」の 100% は「WASM の限界」ではなく「`PLUGIN/2.0` という入口の限界」** にあります。

| 比較項目 | プラグイン経由（`plugin_wasm.dll` で SHIORI をロード） | SHIORI ラッパー（`ghost/master/shiori_wasm.dll`） |
| :--- | :--- | :--- |
| **SSP からの見え方** | 全体共有の外部プラグイン（`PLUGIN/2.0`） | ゴースト専属の頭脳（`SHIORI/3.0`） |
| **起動時の `load(dir)`** | 自プラグインのフォルダしか渡されない | ゴースト自身の `ghost/master/` パスが正規に渡される |
| **`OnMouseClick` 等の受信** | 届かない | すべて届く |
| **`Status` / `SecurityLevel`** | 届かない | すべて届く |
| **`OnTranslate` 同期変換** | 不可能 | 可能（`Value:` で同期返却） |
| **`311` / `312` 再入力制御** | 不可能 | 可能 |
| **リロード・複数起動の分離** | SSP とライフサイクルが連動しない | SSP がゴースト単位で `unload` / `load` 管理 |
| **結論** | ゴーストの SHIORI としては成立しない | 完全に普通の SHIORI として成立する |

---

## 9. まとめ

1. **「SSP 向けの WASM ロードプラグイン（`PLUGIN/2.0`）で、ゴーストの SHIORI をロード・運用できるか？」という問いへの答えは「できない」です。**
2. 理由は WASM ランタイムの性能やメモリ不足ではなく、**`PLUGIN/2.0` 規格には `OnMouseClick` / `OnChoiceSelect` / `OnTranslate` などのイベントも、`Status` / `SecurityLevel` ヘッダも、同期 `GET` 返却パイプラインも、ゴースト単位の `load`/`unload` ライフサイクルも存在しないため** です。
3. したがって、WASM ロードプラグイン（`plugin_wasm.dll`）にできるのはあくまで **「`PLUGIN/2.0` の枠内に収まる機能（メニュー起動・`OnSecondChange` 監視・`\![raiseplugin]` 経由の非同期処理・`Script:`/`Event:` による発話指示）」まで** であり、SHIORI の代替・ロードは対象外として明確に切り離す必要があります。
4. もし「SSP 上で WASM 製の SHIORI をロードしてみたい」という場合は、プラグイン経由ではなく **ゴーストの `shiori.dll` として `shiori_wasm.dll` を配置する方式** を採る以外に道はありません（その場合、`plugin_wasm.dll` と同じ WASM ランタイムコアを流用できるため、実装の共通化自体は可能です）。
