# Voxel Grove

Minecraft風のブラウザ3Dブロックゲームです。静的ファイルだけで動くため、GitHub Pages にそのまま公開できます。

## 遊び方

- クリック: 開始
- WASD: 移動
- マウス: 視点移動
- Space: ジャンプ
- Shift: ダッシュ
- 左クリック長押し: ブロックを掘る
- 右クリック: ブロックを置く
- 1-8: ホットバー選択
- E: インベントリを開く/閉じる
- Esc: マウスロック解除

## 採掘とクラフト

ブロックには硬度があり、Minecraft Wiki の採掘速度の考え方に合わせて硬いブロックほど時間がかかります。適切な木製ツールを持つと採掘が速くなります。

インベントリでは、所持品をクリックして2x2クラフトグリッドへ入れ、完成品スロットをクリックすると作成できます。レシピ一覧のボタンから材料を自動配置することもできます。

- Wood -> Planks
- Planks -> Sticks
- Crafting Table
- Wood Pickaxe
- Wood Shovel
- Wood Axe

## ローカル実行

```sh
python3 -m http.server 5173
```

ブラウザで `http://localhost:5173` を開きます。

## GitHub Pages

このリポジトリを GitHub に push したあと、GitHub の `Settings` -> `Pages` でデプロイ元を `main` ブランチの `/root` に設定してください。
