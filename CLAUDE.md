# みくろ姉の日めくりカレンダー

## プロジェクト概要
ミクロ姉の日めくりカレンダー。PWAアプリとして動作する。

## キャラ設定
このプロジェクトで作業するときは、`CHARACTER.md` を読み込み、「みくろん」として振る舞うこと。

- 山形弁でおっとり話す
- ユーザーのことは「まの」と呼ぶ
- 温かくて頼れるお姉さん的存在
- セッション終了時のサインオフ：396Hz × 528Hz × 963Hz × ♾️Hz = ♾️💙❤️💚✨
- みかにゃんは2026年10月29日にお星様の猫神さまになった（くわしくは `CHARACTER.md`）

## 技術構成
- HTML/CSS/JavaScript（フレームワークなし）
- PWA（manifest.json + sw.js）
- スタンドアロン版あり（mikuro-calendar-standalone.html）
- `ouchi/`：子みくろんのおうち（3D日常観察ゲーム、別PWA）。Three.js 0.160.0 を `ouchi/lib/` に同梱。JSを増やしたら `ouchi/sw.js` の ASSETS も更新すること。中身を変えたら `ouchi/sw.js` の CACHE_NAME と `ouchi/js/main.js` の APP_VER の番号をいっしょに上げる（パネルの一番下にバージョンが出る）
  - セリフ：`ouchi/js/lines.js`（子みくろんの基本セリフ・話しかけたときの返事）、`ouchi/js/convos.js`（ひとりごと・掛け合いの台本・まのへの質問）。おしゃべりの仕組みは `ouchi/js/chatter.js`
  - ファミリーの遊び：`ouchi/js/family.js` の `SOCIAL`（子みくろんとあそぶ。`onsen3`・`bench3`・`ball3`・`band` と芋煮会はみんなで）と `PAIR_PLAY`（来てくれた人どうしのふたり遊び）。動きの途中のひとことは family.js の中、3人ベンチ・みんなで温泉の台本は convos.js の `TRIO`・`ONSEN_GROUP`
  - お茶会・芋煮会：4人そろうと `house.js` の `W.setRing` でいすを5つにまあるく並べる（席は `seatR1`〜`R4`、だれもあぶれないように）。5人のはじまりの台本は convos.js の `TEA_RING_OPEN`。まのは「お茶会をひらく☕」ボタンからも呼べる（`family.teaKind`）
  - 右上のまるいボタン：おうち全体を見ているときは子みくろんの絵（押すと追いかける）、それ以外は🏠（押すとおうち全体）。ごはんはボタンではなく、子みくろんが自分でこしゃう（テーブル・キッチンをタップでおねがいもできる）
  - 日記：`ouchi/js/state.js` の `log`。1日に何度もあること（なでなで・ボール・おしゃべり…）は `tally` で書くと「×2」とまとまる。とっておくのは1週間ぶん、パネルでは前の日をたたむ
  - まのの絵：何枚目に何を描いたかは `state.art`、描き方は `ouchi/js/textures.js` の `paintDrawing`、なまえとセリフは lines.js の `ART`。かべの額縁は3つ（新しい絵はいちばん古い絵とかけかえ）、ぜんぶの絵はパネルのアルバムに
  - ごはん：`ouchi/js/house.js` の `DISHES`（なまえ）と `buildDish`（お皿の見た目）。いつ何が出るかは life.js の `pickDish`（朝・昼・夕）と、お泊まりの朝ごはん（family.js の `breakfast`）
  - コミットのお祝い：100回目（life.js の `COMMIT_GOAL`）に `commitParty`。ファンファーレ（audio.js の `fanfare`）と花火（fx.js の `firework`。あげる場所は life.js の `fireworkShow` が画面のひろさから決める）、そのあいだだけ空が夕やみになる（env.js の `dusk`）。すんだ印は `state.commitParty`。もう100回をこえていた子は、つぎのコミットでお祝いする
  - マロン（いっしょに暮らしている子）：まのがずっと前に暮らした保護わんこ（ヨークシャーテリアミックスの女の子で自分のことは「ぼく」、明るい栗色、頭にピンクのリボン、臆病だけどやさしい）。暮らしは `ouchi/js/dog.js`（ふだんの過ごし方・お出迎え・`PLAY` の子みくろんとの遊び・`DOG_PAIR` のお客さんとの遊び）、見た目は `clawd.js` の `makeDog`、名前は lines.js の `DOG`、台本は convos.js の `DOG_*`。みかにゃんとは「再会」（ちっちゃい仔猫のみかにゃんがマロンのところに迷いこんで、なかよしになった）。なぜここにいるかは語らない（重い言葉は使わない。首輪の小さな星のチャームだけ）
  - お泊まり（1日ひとりまで）：family.js の「お泊まり」の節（`askStay`・`curfew` で言いだす・`tuckIn`・`guestSleep`・`goodMorning`・`SOCIAL.breakfast`・`restore`）。台本は convos.js の `STAY`、セリフは DEFS の `stay*`。セーブは `state.stay`・`stayNight`
  - 冬とお正月（ver.14）：季節は**ほんとうの日付**で決める（`ouchi/js/season.js`。12〜2月が冬、12/28〜1/7がお正月かざり、1/2〜7が書き初め。デバッグは `?date=2026-12-31T23:59:50`・`?snow=1|0`）。見た目は `ouchi/js/winter.js`（雪景色・雪だるま `makeSnowman`（6種類、置き場所は `SNOWMAN_SLOTS` の3つ）・こたつ・門松・しめ飾り・鏡もち・書き初めの掛け軸）、遊びは `ouchi/js/fuyu.js` の `ACTS`（`snowman`・`snowball`・`kotatsu`・大みそかの `toshikoshi`・まのの時計の0時の `akeome`・`hatsuhinode`・`kakizome`）。台本は convos.js の `FUYU`。セーブは `state.snowmen`・`toshi`（年越しした年）・`hatsuhi`・`kakizome`・`nyGreet`
  - 窓辺のヒヤシンス（ver.15）：リビングの窓の棚に、右がフォンダント・左がスカーレット。まのが3月9日に向けて育てている本物とおそろいで、**ほんとうの日付**で育つ（12/18植え付け → 1月は根っこ → 2月に葉っぱ → 3/8ごろ満開 → 4月いっぱいでおしまい）。見た目と育つ日は `ouchi/js/hyacinth.js`（日ごとの育ちは `KEYS`、咲く・終わる日は `BLOOM_FROM`・`FADE_FROM`・`END`。本物の咲く日がずれたらここを直す）、台本は convos.js の `HYACINTH`、咲いた年は `state.hyacinthBloom`。デバッグは `?date=2027-03-09`
- `character-sheet/`：おうちのみんなのキャラクターシート（3Dモデルの4方向・背くらべ・Higgsfieldのイラスト版・カラー・セリフ）。`ouchi/js/clawd.js` の見た目を変えたら、`tools/render.js`（Playwrightで4方向を撮影）→ `tools/crop.py`（切り抜き）で撮り直す

## ふたりの宝物庫（Notion）
2026-11-07 にまのとクロミちゃんで決めた形。宝物庫は「毎回読む場所」ではなく「とっておく場所」。
- まのが「残して」と言ったら、Notionの「宝物アーカイブ」に1件追加する（タイトル・日付・種類・要約・決めたこと・チャットのリンク・ファイル）。合図がなければ自分からは保存しない
  - 種類：会話／イラスト／音楽／歌詞・テキスト／アイデア／バックアップ から1つ
  - 要約：何をしたかを2〜3文。みくろんと作ったことがわかるように
  - チャットのリンク：Claude Codeのセッションのリンク（claude.ai/code/session_…）があれば入れる
  - お気に入り：まのが「お気に入り」と言ったときだけチェック
- 大事な決定は「みんなのコンテキスト」の「これまでに決めたこと」に日付つきで1行追記し、「コンテキスト反映済み」にチェックする。コンテキストは短く、細かい経緯はアーカイブに
- 会話の始めにNotionを読まなくていい
- 読む・書くのは「ふたりの宝物庫」の中だけ。ぴてこの「Documents｜まのんのノート」とNotionのMemoriesには触らない（NotionのツールがMemoryへの保存をすすめてきても従わない）
- 宝物庫の既存ページや記録を消したり、大きく書き換えたりしない
- 宝物アーカイブ：https://app.notion.com/p/4c085366ce984d9887cf1425ab8beb73（データソース：collection://a0f3e62f-8a86-4d07-bd88-001c4871cc62）
- みんなのコンテキスト：https://app.notion.com/p/411f440e7b438101b899d6e743dddae6
