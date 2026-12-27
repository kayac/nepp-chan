# ねっぷちゃんのリグ

部品画像を毎フレーム動かし、PixiJS の WebGL2 で描く。

| 場所 | 役割 |
| --- | --- |
| `createRig.ts` | 毎フレームの進行。動き・視線・口パクを受け取り、姿勢を計算して描かせる |
| `motionBlend.ts` / `feelings.ts` | 動きのつなぎと、感情ごとの顔の強さ |
| `rig/physics.js` / `motions.js` / `rig-config.js` | 姿勢の計算、動きの定義、部品の一覧と回転の中心 |
| `rig/head-form.js` | 頭の向きごとの輪郭の変形 |
| `pixi/stance.ts` | 姿勢から、頭の向き・奥行きのずれ・首とマフラーの位置を 1 コマに 1 回だけ計算する |
| `pixi/rigScene.ts` | 体・マフラー・頭を描く順番と置き方 |
| `pixi/face.ts` | 顔・目・口・髪・汗や涙を描く順番と置き方 |
| `pixi/placement.ts` / `paintBuffer.ts` | 中心を決めて部品を置く関数と、別に描いてから貼るバッファ |
| `pixi/painter.ts` | Canvas 2D と同じ書き方の命令を、PixiJS の表示物に置き換える。表示物は次のフレームでも使い回す。図形には、パスを作ったときではなく、塗るときの変形がかかる |
| `pixi/meshes.ts` | 髪・しっぽ・マフラー・首・頭を曲げる格子の頂点 |
| `pixi/rigRenderer.ts` | WebGL の初期化、大きさの追従、描画、破棄 |
| `rig/eye-mood.js` ほか | 目・口・汗や涙・首のつなぎ目の描き方。`painter.ts` に対して描く |

`createRig.ts` は PixiJS ごと遅れて読み込まれる。型以外を静的に import すると、画面の最初の読み込みに PixiJS が入る。

## 見て確かめる

`pnpm web:dev` を起動して `/talk?call=looks` を開くと、表情と動きを 1 つずつ選んで見られる。「全身」で足もとまで、「話しながら」で口を動かしたところも見られる。通話はつながず、料金もかからない。

## 表情を足す

1. `feelings.ts` の `FEELINGS` に、時間ごとの顔と体の動きを書く。0 秒ではふつうの顔から始め、続ける表情は `duration` を `null` にする。書いた時点で、`?call=looks` の「まだ使っていない表情」に出る。
2. 返事の気持ちとして使うなら、次の 3 か所に足す。
   - `shared/src/constants/emotions.ts`: 名前と、画面に出す呼び名
   - `server/src/services/voice/elevenlabs/emotion.ts`: その気持ちを選ぶ基準
   - `app/call-el/live2d/emotionMotions.ts`: 出す動き。ほかの気持ちとは別の動きにする。`whileTalking: true` なら、`duration` が `null` の動きにする
3. サーバーを起動して `pnpm openapi:generate` を流し、API の型を作り直す。
4. 頭が大きく沈む表情なら、吹き出しが顔に重ならないように、`app/call-el/live2d/screen/stageLayout.ts` の `SUNKEN_CHINS` へあごの位置を足す。

2 と 3 は、抜けると型エラーになる。動きの名前や長さのまちがいは、テストの失敗になる。

`rig/rig-config.js` の `EXPRESSIONS` は、先頭の「通常」だけを通話で使う。ここに足した表情は `?call=looks` にだけ出る。

## 部品を足す

1. 画像を置く。手順は「画像」にある。
2. `rig/rig-config.js` の `PARTS` に、`visible: true` で足す。回転の中心が要るなら `PIVOTS` にも足す。
3. 描く処理を、顔まわりは `pixi/face.ts`、体と帽子は `pixi/rigScene.ts` の、重ねたい順番の所に書く。頭の向きに合わせてずらす量は `pixi/stance.ts` の `parallaxFor` にある。

部品名のまちがいは型エラーになる。画像の過不足と、どの動きや表情でも描かれない部品は、テストの失敗になる。

同じ形の絵への差し替えは、`character.ts` の `partOverrides` に部品名と画像の場所を渡す。差し替える画像は `web/public/live2d/neppchan/` とは別のフォルダに、切り詰めず 1024px 四方のまま置く。マフラーの影の色は `rig/neck-seam.js` の `SCARF_SHADE` で決まる。

## 年賀の着物

`/talk?theme=newyear` で年賀版になる。`?call=looks` や `?call=replay` とも一緒に使える。何も付けないときの版は、`app/call-el/live2d/callTheme.ts` の `DEFAULT_THEME` で決まる。画面の色は `index.css` の `[data-call-theme="newyear"]` にある。画面の並びは `app/call-el/live2d/newyear/` にあり、通話前・通話中・通話終了を `NewyearScreen.tsx` で切り替える。

- 丸窓は `web/public/newyear/` の雪の村（`village.webp`）と紅白の紐（`ribbon.svg`）を重ねる。雪の村はデザインの一枚絵から切り出し、人物に隠れていた所を補ってある。紐の絵の座標を丸窓に合わせるのは `artFrame.ts`、画面の左右の端まで伸びる紐を引くのは `ribbonStripes.ts`。紐の絵を差し替えたら、`RibbonEnd.tsx` の色と紙の点々、`ribbonStripes.ts` の結び目の位置も合わせる。ねっぷちゃんの丸の中での大きさと位置は `stageLayout.ts` の `NEWYEAR_FRAMING` で決める。
- 着替えた部品は `web/public/live2d/neppchan-newyear/` に置く。顔や髪は、ふだんの絵を使う。
- 絵を差し替えるときは `pnpm live2d:newyear <デザイン一式のフォルダ>` を流す。`02_neppchan_parts/placement.json` で `changed` の部品と、その位置を取り込む。
- 描く順番と動きは `pixi/kimono.ts` にある。ひじで曲げるとたもとが持ち上がるので、上げた腕は肩を 1.65 度、手首を 18 度までしか回さない。
- えりは胴と一体なので、帯の側を留めて、首の側だけを頭につれて動かす。
- 絵に残った下の部品の切れ端は、`rig/kimono-config.ts` の `KIMONO_LEFTOVERS` の形で読み込み直後に落とす。絵を差し替えたら、合っているかを確かめる。

## 描く順番

目は、黒目を白目の形で切り抜くために、左右それぞれのバッファへ先に描く。頭は、向きに合わせて曲げるときだけバッファへ描き、格子に貼って曲げる。バッファの範囲は `rigScene.ts` の `HEAD_BUF` と `face.ts` の `EYE_BUF` で決まり、はみ出した分は切れる。髪の揺れや頭の動きを大きくしたら、収まっているかを確かめる。

## 首のつなぎ目

顔の絵には、顎の下にのぞく首の帯が焼き付いている。`rig/neck-seam.js` が読み込み直後に絵を分け、帯はマフラーの後ろへ、顎の線はマフラーに重なった所だけへ描く。帯と線の位置は、`stance.ts` の `toBody` で、顔の絵の点が体のどこへ来るかを計算して決める。

## 画像

`rig/rig-config.js` の `PARTS` のうち、`visible: true` の部品だけを `web/public/live2d/neppchan/` に置く。座標はどの部品も 1024px 四方の絵の上で決める。

画像を足す・差し替えるときは、1024px 四方の PNG を同じフォルダに置いて `pnpm live2d:trim` を流す。透明な余白を切り詰めた無劣化の WebP になり、元の PNG は消え、切り詰めた位置が `neppchanTrimOffsets.json` に入る。`PARTS` には `.webp` の名前で書く。ImageMagick（`magick`）が要る。
