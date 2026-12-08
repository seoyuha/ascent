영어 점프왕 — 그래픽 넣는 곳
================================
이 폴더에 아래 이름 그대로 PNG 파일을 넣으면 게임이 자동으로 그 그림을 써요.
없는 파일은 지금처럼 단순한 도형(임시 그림)으로 그려요. 하나씩 넣어도 돼요.
도트 그림은 2배로 또렷하게(픽셀 그대로) 확대돼요.

[캐릭터] 한 칸 18×24 px. 움직임이 여러 장이면 가로로 이어 붙인 한 장으로 (예: 4장 = 72×24)
  player_idle.png    가만히
  player_walk.png    걷기
  player_charge.png  충전(웅크리기)
  player_jump.png    올라가는 중
  player_fall.png    떨어지는 중
  player_land.png    착지
  ※ 오른쪽을 보는 그림으로 그려 주세요. 왼쪽은 자동으로 뒤집어요.

[발판] 한 칸 18×18 px, 가로로 반복해서 깔아요
  지역별:  tile_forest.png  tile_sewer.png  tile_wall.png  tile_ruins.png
           tile_ice.png     tile_swamp.png  tile_cloud.png tile_summit.png
  특수 지형(지역보다 먼저 써요):
           tile_ice.png(얼음) tile_snow.png(눈) tile_wet.png(젖은 바위) tile_swamp.png(늪)
           tile_metal.png(기계) tile_cloud.png(구름) tile_gold.png(정상)

[배경] 가로 960 px 이상 권장, 세로로 반복 + 천천히 스크롤
  bg_forest.png bg_sewer.png bg_wall.png bg_ruins.png bg_ice.png bg_swamp.png bg_cloud.png bg_summit.png

[아이템] 18×18 px
  item_coin.png(은화) item_map.png(비밀 지도) item_cape.png(망토) item_key.png(고대 열쇠)
  item_boots.png(안정 부츠) item_mushroom.png(신비 버섯) item_crystal.png(희귀 수정)
  item_crown.png(정복 왕관) item_feather.png(정화의 깃털)

[기타]
  goal.png     정상 표식 (36×72 정도)
  gear.png     톱니 (정사각형)
  lantern.png  안전 발판(영어 문제) 등불 18×18
  secret.png   비밀 통로 벽 (54×78)

효과음: 파일을 넣은 뒤 js/config.js 의 SOUND_FILES 에 이름을 꼭 적어 주세요 (예: ["jump","win"]).
효과음도 같은 방법: assets/sound/ 폴더에 jump.mp3 land.mp3 fall.mp3 bonk.mp3 coin.mp3
right.mp3 wrong.mp3 tick.mp3 attack.mp3 shield.mp3 win.mp3
