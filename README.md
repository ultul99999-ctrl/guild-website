# 沒有坎可以過｜公會帳務網站

天堂經典服公會「沒有坎可以過」專用，會長坎離是最高管理員。全部繁體中文。
功能：成員申請帳號（待會長審核）、成員／幹部登入競標、幹部開標結標、
天幣／元寶帳務、結標自動扣款平均分紅（餘數入公會金庫）、公告、歷史紀錄。
2026-12-20 擴充：競標大廳（競拍中／待結算／待繳交／目前庫存）、轉帳、
申請領取分紅、申請入帳（會長審核）、個人掛賣區、個人帳戶明細、道具走勢、
個人設置（改密碼／遊戲名稱）、出席率、物品定價、掉寶追蹤、基金分配、
審核管理、成員管理（權限／重設密碼／刪除）、功能開關、操作日誌。
舊版 data.json 可直接沿用，缺的新欄位會自動補預設。沒有首領系統。

## 架到 Render（免費，一步步照做）

1. 先把這個資料夾放到 GitHub：
   - 到 github.com 註冊帳號（免費），點右上角「+」→「New repository」，
     名稱隨便取（例如 guild-website），選 Private 或 Public 都可以，點「Create repository」。
   - 在新倉庫頁面點「uploading an existing file」，把這個資料夾裡的檔案全部拖進去
     （server.js、package.json、render.yaml、public 資料夾、README.md），點「Commit changes」。
2. 到 render.com 註冊帳號，可以用 GitHub 帳號直接登入。
3. 點「New +」→「Web Service」，選剛才的 GitHub 倉庫，點「Connect」。
4. 設定照下面填，其他不用改：
   - Name：隨便取（這會變成網站網址的一部分）
   - Runtime：Node
   - Build Command：`echo ok`
   - Start Command：`npm start`
   - Instance Type：Free
5. 點「Create Web Service」，等幾分鐘，畫面出現網址（像 https://你的名字.onrender.com）就是你的網站。
6. 第一次打開網站，會看到「建立最高管理員帳號」：帳號預填坎離，
   自己設定一個密碼（不要跟其他網站一樣），點建立，然後登入。
7. 把網站網址貼給成員：成員點「登入／申請帳號」申請，你在「成員」頁按通過，
   他們就能登入出價競標。要給幹部權限，在成員名單把職位改成「幹部」。

## 注意事項（重要）

- 免費版網站沒人用會休眠，第一次打開要等約 1 分鐘，正常現象。
- 免費版的資料存在伺服器的 data.json 檔案裡，Render 免費版重新部署或重啟時
  檔案可能會被清掉，帳號和帳務有遺失風險。公會正式長期使用，建議升級 Render
  付費版加 Persistent Disk（持久硬碟），或之後請人改接資料庫。
- 密碼有加密儲存（scrypt），但請成員不要用跟銀行、遊戲相同的密碼。
- 之後要改網站內容：改完檔案重新上傳 GitHub，Render 會自動重新部署。

## 在自己電腦先試（可選）

裝好 Node.js 後，在這個資料夾執行 `npm start`，打開 http://localhost:3000 即可。
