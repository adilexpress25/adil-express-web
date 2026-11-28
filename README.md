# Adil Express v2 — WEB version (local webserver)

Poora online ticketing system browser main — PC pe chalao, kisi bhi phone/computer se kholo.

## Files

- `server.js` — aik hi Node.js server: website + sync API (koi alag install nahi)
- `www-public/` — Public website: Home, Booking, Fares, Cargo, Contact, Track Ticket (login nahi)
- `www-client/` — Client app (adda / booking) — v2.0 APK wala code
- `www-master/` — Master app (owner dashboard) — v2.0 APK wala code
- `data.json` — server ka data (pehli dafa khud ban jata hai; backup lete rehna)

## Chalane ke steps (PC — Windows)

1. **Node.js install karo** (agar pehle se nahi hai):
   nodejs.org → LTS version (Windows) → download → install (Next, Next, Finish).

2. **Ye folder PC pe copy karo** (jaise `C:\AdilExpressWeb`).
   Zip kholo to andar `adil-express-web` naam ka folder niklega — usi folder main
   `server.js` hai (zip ke andar folder bhi hai, is liye seedha `C:\AdilExpressWeb`
   main `node server.js` nahi chalega).

3. **Command Prompt kholo** us folder main:
   `C:\AdilExpressWeb\adil-express-web` kholo → address bar main `cmd` likh ke Enter karo.
   (Ya `cmd` main `cd C:\AdilExpressWeb\adil-express-web` likho.)

4. **Server chalao:**
   ```
   node server.js 8734
   ```
   Ye likha aayega:
   ```
   Adil Express WEB running on port 8734
     Website    : http://localhost:8734/
     Client app : http://localhost:8734/client
     Master app : http://localhost:8734/master
   ```
   Ye window khuli rakho jab tak system use ho raha hai. Band kar di to website band.

5. **Browser main kholo:**
   - Website (public home page): `http://localhost:8734/`
   - Client (adda / booking): `http://localhost:8734/client`
   - Master (owner): `http://localhost:8734/master`

## Doosre phone/computer se (same Wi-Fi)

1. PC pe `ipconfig` chalao → **IPv4 Address** dekho (jaise `192.168.1.5`).
2. Phone ke browser main kholo:
   - Website: `http://192.168.1.5:8734/`
   - Client: `http://192.168.1.5:8734/client`
   - Master: `http://192.168.1.5:8734/master`

## Online sync ON karna (zaroori)

Website khulne ke baad, app main:
1. **Online Settings** kholo.
2. **Server address** main wahi address likho jo browser main khola hai
   (jaise `http://localhost:8734` ya `http://192.168.1.5:8734`).
3. **Test Connection** dabao — "Server OK" aana chahiye.
4. **Online ON** karo → **Sync Now** dabao.

Ab jo booking aik jagah hogi, Sync ke baad sab jagah dikhegi.

## Internet se (bahar se) chalana

- **Static public IP** milne ke baad: `http://<STATIC-IP>:8734/` aur `/master`
  (router main port 8734 PC ki taraf forward karna hoga).
- **Test ke liye Cloudflare Tunnel:** `cloudflared tunnel --url http://localhost:8734`
  jo link mile wo browser + app ke Online Settings main daalo.
- Koi naya build nahi chahiye — wahi server, wahi website.

## Login — web pe key nahi, User ID + Password

**Client web pe monthly key NAHI lagti.** Har adda ka apna **User ID + Password** hai.

### Admin Login (Master) — v2.0.2 (v2.0.3 main bhi yahi hai)

**Master web pe 4-digit PIN NAHI lagta.** Pehli dafa Master kholo to **Admin Login banayein** ki screen aayegi:

1. **Admin User ID** likho (jaise `admin`) aur **Password** likho (kam az kam 4 haroof), dobara likh ke confirm karo → **Create Admin Login**.
   - Agar is browser pe pehle Master PIN laga hua tha to **Current app PIN** bhi likhna hoga (aik dafa) — purana record Admin Password pe move ho jayega, kuch delete nahi hoga.
2. Uske baad Master hamesha **Admin Login** se khulega: User ID + Password.
   - Dobara kholo to User ID pehle se bhara hoga, sirf password mangega.
   - **Logout** (Menu main, sab se neeche) dabao to agle dafa dono dobara likhne honge.
3. **Admin Password badalna ho** to Master main **Settings → Change Admin Password**.
4. Admin login se Master khulta hai — **addas aur unke passwords yahin se lagte hain.**

**Phone app pe sab waisa hi hai jaisa tha** — monthly key + 4-digit PIN. Admin Login sirf web Master ke liye hai.

### v2.0.3 — kya naya hai

- **Master login ka masla theek:** browser ab purana page kabhi save nahi karta (no-store) — `/master` hamesha **Admin Login** dikhata hai, kabhi Terminal Login nahi. Browser ka tab bhi batata hai: **Adil Express — Master** ya **Adil Express — Client**.
- **Terminal Login pe `admin` likho** to seedha batata hai ke Admin login Master page pe hai (`/master`).
- **Adil Express logo** lag gaya hai — login screens, app header aur browser tab (favicon) pe. Logo files: `logo.svg` aur `logo.png` (dono www-client aur www-master main).

### v2.0.4 — Master page ka asal masla theek (slash bug)

- **Asal wajah mil gayi:** `http://localhost:8734/master` (aakhir main `/` ke baghair) kholo to browser page ki files `/` (Client) se uthata hai, is liye Master page pe Terminal Login aa jata tha — cache ya folder ka masla nahi tha, server ka masla tha.
- **Fix:** server ab `/master` ko khud-ba-khud `/master/` pe bhej deta hai, aur page main bhi yehi fix hai — ab slash ke baghair bhi Master hamesha **Admin Login** dikhata hai.
- **Fori hal (purane version pe bhi):** address ke aakhir main `/` laga do — `http://localhost:8734/master/` — Admin Login foran aa jayega.

### v2.0.5 — Adda login ka masla theek (stale tab)

- **Wajah:** Client wala page Master se password lagane se PEHLE khula hua tha to uske paas purana record tha (bina password) — login karte waqt wo purana record hi dekhta tha. Is liye Master se password lagane ke baad bhi koi adda login nahi ho raha tha.
- **Fix:** Client login karte waqt ab pehle Master ka lagaya hua password dobara parhta hai — purana khula hua tab bhi login ho jata hai, reload ki zaroorat nahi.
- **Phir bhi check karein:** Master → Addas main adda ke neeche **Password: Set** likha hona chahiye (NOT SET ho to password dobara lagayein aur Save dabayein); phir Master → Online Settings → **Sync Now** dabayein; Client pe dobara login karein.

### v2.0.6 — Wapsi ka route + har adda ka apna rang

- **Rawalpindi To Karachi route aa gaya:** New Booking main Route ke neeche ab do options hain — Karachi To Rawalpindi aur Rawalpindi To Karachi. Wapsi ki timing dono taraf se **same** hai (09:00, 13:00, 15:00, 18:00). Wapsi ke stops ulta order main hain (Pindi Bhattian se Karachi tak).
- **Wapsi ka kiraya (mirror, provisional):** Rawalpindi se Karachi ka kiraya wahi hai jo Karachi se Rawalpindi ka hai (Luxury Rs 7,000 / Sleeper Rs 14,000 / Business Rs 14,000) — ye **provisional** hai, confirm nahi hua. Beech ke stops ka wapsi kiraya abhi confirm nahi hai (Rawalpindi se faasla Karachi se alag hai — jaise Chakwal Rawalpindi ke qareeb hai, is liye uska wapsi kiraya Karachi wale jaisa nahi ho sakta). Kiraya Change (Admin) main ja kar 'Karachi' stop ka kiraya badal sakte hain; baqi stops ka wapsi kiraya counter se confirm kar ke batayein.
- **Har adda ka apna rang:** seat map pe jo seat jis adda ne book ki hai, wo us adda ke rang main dikhegi — rang dekh kar foran pata chal jayega kis ne book ki hai. Seat map ke neeche har adda ka naam + uska rang likha hai. Naya adda add hoga to uska rang khud ban jayega, kuch lagana nahi parta. Counter/demo bookings purani gulabi rang main hi rehti hain.
- **Ahem:** dono taraf ki gaariyan alag hain — 15:00 wali Karachi ki seat aur 15:00 wali Rawalpindi ki seat aik doosri ko block nahi karti. Boarding (QR check) main bhi Route select karna hota hai, warna ghalat bus pe ticket accept ho jata.

### v2.0.9 — Ticket print + Driver Voucher (28 Nov 2026)

- **Ticket print naya:** upar AE logo ki photo, neeche "ADIL EXPRESS" aik line main; ticket **Net Amount pe khatam** hota hai — neeche kuch nahi (na Print Time, na Operator, na numbers wala foot, na boarding coupon). QR coupon ke sath khatam — boarding ab driver voucher ki seat list se hogi.
- **Driver Voucher (NAYA):** Menu main "Driver Voucher" — date + departure + route chuno, har adda ka apna voucher (sirf us adda ki Confirmed bookings). Seat table English main (Seat | From | To | Fare), Total Seats, Total Amount (Sale), Less 10% Commission, Less Diesel / Toll / Khana (driver ko dene se pehle likh lein — post-commission se kat-te hain), **Net = Driver Paid**, Operator/Driver signature lines. Terminal apna adda dekhta hai, Master sab.
- **Note:** purana "Final Voucher" (Closing Excel wala hisab) waisa hi hai — ye us se alag hai.

### v2.0.8 — Final version (public website changes, 28 Nov 2026)

- **Cargo — public booking band:** website pe cargo ki booking ka form nahi hai — sirf **tracking** (bilty number se). Cargo book sirf admin ya adda karega, counter/app se.
- **Track Ticket — naam + phone se bhi:** booking reference ke ilawa ab musafir ke **naam** ya **mobile number** se bhi ticket dhoond sakte hain; aik se zyada milen to list main se chuno.
- **Contact page:** Karachi ka adda ab **Sohrab Goth** hai, uske **dono number** (03001530095 + 03001560095); Talagang ke bhi **dono number** (03342744427 + 03008283095). Har number aik dafa, apne Call button ke sath.
- **Home page:** Karachi route card pe ab sirf **Sohrab Goth**; "Cargo Service" card hata diya (nav main Cargo link rehta hai — tracking ke liye).
- **Note:** Terminal/Master app wali changes (ticket print, driver voucher, loyalty) is zip main nahi hain — wo alag change file se aayengi.

### v2.0.7 — Public website (Home + Booking + Fares + Cargo + Contact + Track)

- **Website aa gayi:** `http://localhost:8734/` ab public home page hai — koi login nahi, aapki bus ki photo, dono routes, timings aur services. Upar **Book Ticket** aur **Terminal Login** ke buttons hain.
- **Terminal Login ab `/client` pe hai:** adda login ka address badal gaya hai — `http://localhost:8734/client`. Home page pe Terminal Login ka button bhi wahi kholta hai. Master `/master` waisa hi hai.
- **Booking page (`/booking`):** route + stop + date + time chuno, live seat map dikhega (server ka asal data — jo seat book hui wo grey ho jayegi). Online booking sirf **15:00 aur 18:00** ki gaariyon pe hai (09:00 aur 13:00 counter-only hain, jaise POS main likha hai). Online booking **Reserved** hoti hai — payment counter pe hoti hai, ticket wahi issue hota hai. Online booking ke liye **seats ki list abhi khaali hai** — owner jab seats batayega (kaun si seats online allow hon), to `www-public/booking.js` main `ONLINE_SEATS` ki list bhar dein, bas.
- **Fares page (`/fares`):** dono routes ki poori kiraya table (20 stops × 3 bus types). Verified kiraye saaf, baqi sab **provisional** likhe hain. Wapsi kiraya bhi provisional hai.
- **Cargo page (`/cargo`):** online cargo book karo (bilty number `AXC-0001` jaisa milta hai) aur bilty se track karo. Charges counter pe confirm hote hain. Cargo adda ki app main bhi dikhega (sync ke baad).
- **Contact page (`/contact`):** 4 terminals ke cards (Karachi Taj Complex 03001560095, Talagang 03342744427, Chakwal 03001510095, Rawalpindi 03001520095) + helpline banner + WhatsApp message form.
- **Track Ticket (`/track`):** booking reference (jaise `AX-20261127-K7Q2`) likho to ticket ki tafseel dikhegi.

### Adda Login (Client)

1. **Master** kholo (`/master`) → **Addas** → jis adda ka password lagana hai, uska **Edit** dabao.
2. **Web Login Password** likho (kam az kam 4 haroof) → **Save Changes**.
   - Har adda ki list main **Password: Set / NOT SET** likha dikhega — sab addas ka password lagao.
   - User ID wahi hai jo adda ka **Login ID** hai (jaise `taj-main`).
3. Master main **Online Settings** → server address → **Online ON** → **Sync Now** dabao,
   taake password server pe chala jaye (warna doosri jagah login nahi hoga).
4. **Client** kholo (`/client`) → **User ID + Password** likho → **Login**.
   - Ghalat password pe error aayega; sahi hone pe app khul jayegi.
   - Upar likha dikhega: **Logged in as: Taj Complex (Main) (taj-main)**.
   - Browser band kar ke dobara kholo to sirf **password** dobara mangega (User ID pehle se bhara hoga).
   - **Logout** (Menu main, sab se neeche) dabao to agle aadmi ko User ID + Password dono likhne honge.
   - Password bhool gaye ya badalna ho to Master se Edit kar ke naya password lagao, phir Sync Now.

**Phone app pe sab waisa hi hai jaisa tha** — monthly key + 4-digit PIN. Ye login sirf web version ke liye hai.

## Desktop (PC) — full screen

- **PC / laptop pe website poori screen pe khulti hai** — booking form aur seat map bade dikhte hain, do columns main.
- **Mobile wali screen sirf mobile ke liye hai** — chhoti screen (phone) pe wahi purana aik-column wala layout rehta hai.
- **Print:** ticket/bilty/voucher browser ke print se nikalte hain (koi bhi printer).
- **QR ticket:** browser main banta hai. **QR scan** ko camera chahiye — browser camera
  sirf `localhost` ya `https` pe deta hai, is liye scan PC pe (localhost) chalega,
  plain `http://192.168...` pe phone se scan block ho sakta hai.
- **SMS:** browser main SMS **queued** rehta hai, bhejta nahi (browser main SIM nahi hoti).
  Asal SMS sirf Master **phone app** se jata hai.
- **Data:** har browser apna data alag rakhta hai (localStorage). Sync server sab ko
  aik jaisa rakhta hai — is liye Online ON + Sync zaroori hai.

## Backup

`data.json` ka backup lete rehna (yehi poora record hai — bookings, cargo, addas).
Server band kar ke file copy kar lo, phir server dobara chalao.

## Security

Server pe koi login/password nahi hai. Ghar/dokan ke network pe theek hai.
Internet pe kholne se pehle VPN (Tailscale/WireGuard) ya HTTPS + password wala
reverse proxy lagao. Public address kisi ko mat do.
