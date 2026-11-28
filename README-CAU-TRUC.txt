CAU TRUC THU MUC (da sap xep lai)
=================================
Thu muc nay la GOC GAME: dua thu muc nay len hosting / dong goi APK.

[Chay game - KHONG di chuyen]
  index.html  admin.html  game.js  game.css  demo.js  hero-perf.js  hero-binary.js
  hero-binary-sw.js  asset-cache-sw.js  extra-assets-sw.js  battle-quality.js/.css
  cong-phap-data.js  binary-manifest.json

[Tai nguyen]
  heros/       moi tuong 1 thu muc: <slug>.bin + am thanh (+ hero-data.js)
  asset-bin/   goi BIN giao dien / giang ho + index.json + native-index.json
  giao-dien/   anh roi du phong, rig than thu, nen dau
  giang-ho/    cau hinh bao kho dao tien

[Backend Firebase - KHONG dua len hosting tinh]
  functions/   Cloud Functions + test
  firebase.json  firestore.rules  firestore.indexes.json  (+ ban .test / .live.template)

[Cong cu - chay bang CMD, tu tim ve goc game]
  tools/mo-game-local.cmd      mo game bang may chu local (127.0.0.1)
  tools/kiem-tra-bin.cmd       kiem tra SHA-256 cac BIN
  tools/kiem-tra-dot33.cmd     chay bo test + kiem tra tai nguyen (can Node 18+)
  tools/kiem-tra-dot24.cmd     test functions (Firebase)
  tools/dong-goi-tuong.cmd     them anh/am thanh vao BIN cua 1 tuong
  tools/dong-goi-giao-dien.cmd them anh vao BIN giao-dien / giang-ho

[Test]
  tests/        test con hieu luc (test-dot33, replay)

[Tai lieu]
  docs/HUONG-DAN.txt            huong dan chinh (Gift Code, dot 5B -> 11)
  docs/NHAT-KY-CAC-DOT.txt      gop tat ca HUONG-DAN-DOTxx (dot 12 -> 33)
  docs/GHI-CHU-SUA-TUYET-DE.txt  loi offset tuyet-de da sua khi sap xep (doc truoc khi nang cap tiep)
  docs/NHAT-KY-DON-DEP.txt      nhung gi da go bo khi don dep + viec con lai
