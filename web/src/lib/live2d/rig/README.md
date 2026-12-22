# ねっぷちゃんのリグ

リグの試作ビューア（別管理）の `js/` を写したもの。見た目や動きの直しは試作側で行い、ここへ写し直す。ここでロジックは変えない。

写し直すときは 7 本を上書きし、`renderer.js` に次の点を入れ直してから `biome check --write` をかける。

- 表示スイッチをページの URL から読まない。コンストラクタの第 2 引数 `{ search }` で渡す
- `ResizeObserver` を `this.resizeObserver` に持たせ、画面を離れるときに外せるようにする
- `pose.extra.mouthFrown` が 0 より大きいとき、`drawMouthRig` の代わりに `frown-mouth.js` で笑っていない口を描く
- 眉の濃さは `pose.extra.browVisible` だけで決める（写し元は、眉を動かした量でも濃くする）。傾きに `browTilt` を足す
- 目に、`eye-mood.js` のうるみ（`wetEyes`）とまぶた（`lid` / `lidTilt`）を重ねる
- `castDown` のとき、上まつげの代わりに、閉じた目の線を少し持ち上げて描く（目を伏せる。線の下から黒目の下半分がのぞく）
- 耳の角度と高さに `earDroop`、首の高さに `headSink` を足す
- 最後に `mood-marks.js` で、汗・涙・ため息を描く
- 首のつなぎ目を `neck-seam.js` で描く。顔の絵に焼き付いた首の帯はマフラーの後ろへ移し、マフラーに重なった所だけ顎の線を足す。顎の影をマフラーと首に落とし、マフラーを顎に少し付いて動かす。絵の切り分けは `../createRig.ts` が読み込み直後に 1 回だけ行う。`drawHeadFeatures` の顔の置き方を変えたら、同じ式の `faceToBody` も直す

`frown-mouth.js`・`eye-mood.js`・`mood-marks.js`・`neck-seam.js` は写し元に無いファイルなので、上書きしても残る。
足した値がどれも 0 なら、眉の濃さと首のつなぎ目のほかは写し元と同じ絵になる。値を入れるのは `../motionBlend.ts`、顔ごとの強さは `../feelings.ts` に書く。

画像は `rig-config.js` の `PARTS` のうち `visible: true` のものだけを `web/public/live2d/neppchan/` へ写す。一度も描かれない絵は `visible: false` にして、画像も置かない。前髪は `hair_front_center` に線なしの絵（`hair_front_center_noline.png`）を割り当てる。写し直すときは、この 2 つも入れ直す。
