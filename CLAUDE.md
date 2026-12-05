# Haulberegner – baggrund til Claude

Brugeren skriver dansk. Svar på dansk, kort og konkret.

## Projektregler (fra ~/claude/mappestruktur)
- Hemmeligheder kun i `.env` på maskinen, aldrig i git eller i filer her.
- Filer der erstattes, flyttes til `arkiv/` i stedet for at blive slettet.
- Repoet er OFFENTLIGT (github.com/ALangeland/Taobao_Unchained). Brugerens ordrer, beløb og `data/` må ikke committes.
- Commit og push, når brugeren beder om det. Updater-containeren på serveren trækker `main` hvert 5. minut og genbygger ved ændringer i `hjemmeserver/`, så et push er et deploy.

## Hjemmeserveren (`hjemmeserver/`)
- `server.js`: Node + Playwright (persistent Chromium-profil i `data/profile`). Henter hvert `FETCH_EVERY_MIN` minut, fletter ind i `data/state.json` (samme format som Claude-artifactets `haul/state`: `{v, savedAt, state}`).
- Login: brugeren taster captchaen på `/status`. Captchaen må ikke løses automatisk (bot-beskyttelse).
- `public/index.html`: Haulberegneren, design A "Fragtseddel" (Archivo + IBM Plex Mono, accent #ff5a1f, lys/mørk). En lille bro (`window.claude.use("db")`-shim) gemmer via `/api/state`.
- `update.sh` + `updater`-service: auto-opdatering fra GitHub.
- Logs: `docker compose logs -f haulberegner`, `docker logs -f haulberegner-updater`. Rå data: `/api/last`.

## Basetao (logget ind, samme origin)
- Base: `https://www.basetao.com/best-taobao-agent-service`
- Ordrer: `/order/order_state?limit=100&offset=0&page=1&state=<pending|ordered|arrived|splitting|changing|transferring|shipped>` (state "5" = sendt)
- Kontohistorik: `/account/records?...` (PayPal recharge: "$X = ￥Y")
- POST-kald: form `bt_sb_token=<token fra /home/get_sb_token>` + `data=<JSON>`. Fragt: `/other_action/cost_freight` `{amount, weight, country:"52"}` (Danmark). Login: `/login/log_in` `{user-login, login-pass, login-code}` → value 1 ok, 2 = 2FA (`/login/verify_2fa`).
- Captcha-billede: `/show_code.html`.

## Tal
- Fragt: pris = ff + ceil((g − fw)/cw)·cf + told. Sweet spot for toldfri DHL/DPD ca. 6–10 kg (startgebyr ~¥175).
- Tab (13 indbetalinger 2024–2026): PayPal ~4,4 %, Basetao ~7,3 %, i alt ~11,7 % ≈ 113–116 kr pr. 100 ¥ (marked 102,50 kr, ECB 27/11-2026).
