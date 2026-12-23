# ねっぷちゃんのリグ

43 枚の部品画像を毎フレーム動かし、PixiJS の WebGL2 で描く。

| 場所 | 役割 |
| --- | --- |
| `createRig.ts` | 毎フレームの進行。動き・視線・口パクを受け取り、姿勢を計算して描かせる |
| `motionBlend.ts` / `feelings.ts` | 動きのつなぎと、感情ごとの顔の強さ |
| `rig/physics.js` / `motions.js` / `rig-config.js` | 姿勢の計算、動きの定義、部品の一覧と回転の中心 |
| `rig/head-form.js` | 頭の向きごとの輪郭の変形 |
| `pixi/rigScene.ts` | 姿勢から絵を組む。部品を描く順番と置き方はここで決める |
| `pixi/painter.ts` | Canvas 2D と同じ書き方の命令を、PixiJS の表示物に置き換える。表示物は次のフレームでも使い回す。図形には、パスを作ったときではなく、塗るときの変形がかかる |
| `pixi/meshes.ts` | 髪・しっぽ・マフラー・首・頭を曲げる格子の頂点 |
| `pixi/rigRenderer.ts` | WebGL の初期化、大きさの追従、描画、破棄 |
| `rig/eye-mood.js` ほか | 目・口・汗や涙・首のつなぎ目の描き方。`painter.ts` に対して描く |

`createRig.ts` は PixiJS ごと遅れて読み込まれる。型以外を静的に import すると、画面の最初の読み込みに PixiJS が入る。

## 描く順番

目は、黒目を白目の形で切り抜くために、左右それぞれのバッファへ先に描く。頭は、向きに合わせて曲げるときだけバッファへ描き、格子に貼って曲げる。バッファの範囲は `HEAD_BUF` と `EYE_BUF` で決まり、はみ出した分は切れる。髪の揺れや頭の動きを大きくしたら、収まっているかを確かめる。

## 首のつなぎ目

顔の絵には、顎の下にのぞく首の帯が焼き付いている。`rig/neck-seam.js` が読み込み直後に絵を分け、帯はマフラーの後ろへ、顎の線はマフラーに重なった所だけへ描く。`faceToBody` は、顔の絵の点が体のどこへ来るかを `drawHeadFeatures` と同じ置き方で計算する。顔の置き方を変えたら、両方を直す。

## 画像

`rig/rig-config.js` の `PARTS` のうち、`visible: true` の部品だけを `web/public/live2d/neppchan/` に置く。座標はどの部品も 1024px 四方の絵の上で決める。

画像を足す・差し替えるときは、1024px 四方の PNG を同じフォルダに置いて `pnpm live2d:trim` を流す。透明な余白を切り詰めた無劣化の WebP になり、元の PNG は消え、切り詰めた位置が `neppchanTrimOffsets.json` に入る。新しい部品は、`rig/rig-config.js` の `PARTS` に `.webp` の名前で足す。ImageMagick（`magick`）が要る。
