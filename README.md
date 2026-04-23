# Blockcraft

Minecraft風のブラウザ3Dブロックゲームです。静的ファイルだけで動くため、GitHub Pages にそのまま公開できます。

## 遊び方

- クリック: 開始
- WASD: 移動
- マウス: 視点移動
- Space: ジャンプ
- Shift: ダッシュ
- 左クリック: ブロックを壊す
- 右クリック: ブロックを置く
- 1-6: ブロック選択
- Esc: マウスロック解除

## ローカル実行

```sh
python3 -m http.server 5173
```

ブラウザで `http://localhost:5173` を開きます。

## GitHub Pages

このリポジトリを GitHub に push したあと、GitHub の `Settings` -> `Pages` でデプロイ元を `main` ブランチの `/root` に設定してください。
