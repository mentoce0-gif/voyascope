# VOYASCOPE の画面ツリー（2026-12-01 時点）

実線＝画面の中の部分、点線＝入口（ボタン・リンク）。試験版・試作は名前に書いた。

```mermaid
flowchart LR
  TOP["🌍 トップ（地球の画面）<br/>/"]

  %% ---------- トップの中 ----------
  TOP --> BOOT["起動画面<br/>おかえり・いってらっしゃい"]
  TOP --> ROOM["部屋の帯（PC）"]
  TOP --> GLOBE["地球（3D）"]
  TOP --> LIST["左：一覧パネル"]
  TOP --> DETAIL["右：機体の詳細<br/>カード"]
  TOP --> NEXT["次の出来事パネル"]
  TOP --> TIME["下：時間の操作<br/>LIVE・再生 ×1/×60/×600・追尾"]
  TOP --> TIPSBAR["SpaceTips の帯"]
  TOP --> SCOPE["SCOPE（スマホ右下）"]
  TOP --> ABOUT["このアプリについて<br/>画像の出典・TLE"]

  GLOBE --> VIEW["表示切替<br/>すべて／日本／衛星／打ち上げ予定"]
  GLOBE --> PINS["衛星・射場のピン<br/>高さの輪・ミニマップ"]
  GLOBE --> LAUNCHFLOW["打ち上げの計画の流れ<br/>（射場のビーコン）"]

  LIST --> FAM["家族タブで絞る<br/>すべて・各家族"]
  LIST --> PLANNED["予定タブ<br/>次の出来事・世界の打ち上げ"]
  LIST --> TONIGHT["観測タブ＝今夜<br/>県を選ぶ"]
  TONIGHT --> ISSPASS["ISS の通過<br/>レーダー"]
  TONIGHT --> METEORNIGHT["流星群<br/>放射点のレーダー<br/>（出現期間〜極大の翌日）"]
  ISSPASS --> OBSLOG["OBS-LOG<br/>X に投稿・コピー"]

  ROOM --> R1["地球のまわり"]
  ROOM --> R2["遠くを見る"]
  ROOM --> R3["これから行く<br/>＝打ち上げ予定の表示"]

  SCOPE --> S1["OBS＝地球を見る<br/>（何もしない）"]
  SCOPE --> S2["METEOR"]
  SCOPE --> S3["TIPS"]
  SCOPE --> S4["FAR"]
  SCOPE --> S5["MMX（出来事があるとき）"]

  %% ---------- 遠くを見る ----------
  FAR["🔭 遠くを見る部屋<br/>（トップの中で開く）<br/>光で飛ぶ 3D の旅＋距離のはしご"]
  R2 -.-> FAR
  S4 -.-> FAR

  %% ---------- 別ページ ----------
  SKY["🎯 SKY OBSERVER（試験版）<br/>/sky/<br/>?s=iss ／ ?s=meteor"]
  ISSPASS -.->|丸い OBS| SKY
  METEORNIGHT -.->|丸い OBS| SKY
  NEXT -.->|流星群の「その日まで」| SKY

  METEORS["☄️ 流星を眺める｜見上げる（試験版）<br/>/meteors/<br/>場所・日付・おまかせ再生・星座"]
  ROOM -.-> METEORS
  S2 -.-> METEORS

  MISSIONS["💡 SpaceTips 一覧<br/>/missions/"]
  MISSIONS --> MP["一言ページ × 23<br/>/missions/&lt;機体&gt;/<br/>5つの問い＋3D の図"]
  ROOM -.-> MISSIONS
  S3 -.-> MISSIONS
  TIPSBAR -.-> MP

  MMXNOW["🚀 MMX いまどこ<br/>/mmx/now/"]
  MMXTOP["MMX を追う（予告）<br/>/mmx/"]
  MMXPART["MMX: Who Built What<br/>/mmx/partners/"]
  TOP -.->|MMX ボタン| MMXNOW
  S5 -.-> MMXNOW
  MP -.->|MMX の一言ページ| MMXNOW
  ORPHAN["⚠ どこからもリンクなし"]
  ORPHAN -.- MMXTOP
  ORPHAN -.- MMXPART

  TOUR["ARTEMIS II ツアー<br/>/tour/artemis2/<br/>月の旅と月の地図"]
  FAR -.->|月を選ぶと「アルテミス2号に乗ってみる」| TOUR
  MP -.->|アルテミス2号の一言ページ| TOUR

  %% ---------- 試作の部屋 ----------
  LAB["🔒 試作の部屋（パスワード）<br/>/lab/"]
  LAB --> L1["観測ログ /lab/obslog/"]
  LAB --> L2["小さな衛星 /lab/cubesat/"]
  LAB --> L3["流星：宇宙から見る<br/>/lab/meteors-space/"]
  LAB -.->|02 の案内| SKY
  LAB -.->|04 の案内| METEORS

  classDef page fill:#0b1d3a,stroke:#f5b942,color:#fff
  classDef beta fill:#0b1d3a,stroke:#5ef2c2,color:#fff,stroke-dasharray:4 3
  classDef lab fill:#222,stroke:#888,color:#ccc
  classDef warn fill:#3a1d0b,stroke:#f57842,color:#fff
  class TOP,FAR,MISSIONS,MMXNOW,MMXTOP,MMXPART,TOUR page
  class SKY,METEORS beta
  class LAB,L1,L2,L3 lab
  class S1,ORPHAN warn
```

## 気づいたこと

- **SKY OBSERVER（/sky/）への入口は、条件つきの丸い OBS ボタンだけ**（ISS の通過がある／流星群の期間）。常に開ける入口がない
- SCOPE の **「OBS」は名前と中身が合っていない**（地球を見る＝何もしない）
- **/mmx/（予告）と /mmx/partners/ は、サイトの中のどこからもリンクされていない**（URL を知っている人だけが開ける）
- **/tour/artemis2/** は、遠くを見る部屋で月を選んだときと、アルテミス2号の一言ページからだけ行ける
- 入口が「部屋の帯（PC）」「SCOPE（スマホ）」「SpaceTips の帯」「今夜の欄」「次の出来事」に分かれていて、PC とスマホで行ける場所が少しずつ違う
