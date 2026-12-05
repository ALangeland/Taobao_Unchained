# Haulberegner · hjemmeserver

Kører på din headless hjemme-PC i Docker. Henter dine Basetao-data (varer, vægte, indbetalinger,
fragttakster) automatisk og viser Haulberegneren på dit hjemmenetværk.
Den opdaterer også sig selv, når der kommer ændringer i dette GitHub-repo.

## Installation (én gang)

```bash

git clone https://github.com/ALangeland/Taobao_Unchained.git ~/claude/haulberegner
cd ~/claude/haulberegner/hjemmeserver
cp .env.example .env
nano .env        # brugernavn, kode, REPO_DIR (fx /home/dig/claude/haulberegner), evt. ntfy
```

**Dine egne tal:** læg `seed/state.json` fra zip-filen *haulberegner-hjemmeserver.zip* ind i `seed/`.
Den er ikke på GitHub, fordi repoet er offentligt. Springer du den over, starter beregneren med standardtal.

```bash
docker compose up -d --build
docker compose logs -f
```

Åbn **http://hjemmepc:8080** (eller PC'ens IP) fra computer eller mobil.

## Første login

1. Åbn **http://hjemmepc:8080/status**.
2. Står der "Logget ud", vises Basetaos captcha. Tast tegnene og tryk **Log ind**.
3. Bruger du 2FA på Basetao, beder siden om koden bagefter.

Sessionen gemmes i `data/profile` og holdes i live af de løbende hentninger. Hvis Basetao alligevel
logger den ud, får du en ntfy-besked med link til statussiden. Captchaen løses ikke automatisk.

## Automatisk opdatering

Containeren `haulberegner-updater` tjekker GitHub hvert 5. minut. Er der nye commits, hentes de, og
ændres noget i `hjemmeserver/`, genbygges og genstartes Haulberegneren. Du får en ntfy-besked.
`.env`, `data/` og `seed/state.json` er ikke i git og bliver aldrig overskrevet.

Se hvad den laver: `docker logs -f haulberegner-updater`

## Hvad sker der ved hver hentning fra Basetao

- **Varer, der ikke er sendt endnu,** erstatter listen i beregneren, men kun hvis noget har ændret sig
  på Basetao. Dine egne navne og skønnede vægte bevares.
- **Varer med status Arrived** får Basetaos vægt og markeres som vejet ✓.
- **Fragttakster** til Danmark opdateres. Linjer, Basetao ikke returnerer, beholdes.
- **Nye PayPal-indbetalinger** tilføjes under *Tab på overførsler*. Kronebeløbet fra PayPal skal du selv skrive.

## Sikkerhed

- Siden har intet login. Lad den blive på hjemmenetværket, og åbn ikke port 8080 i routeren.
  Vil du bruge den ude, så brug Tailscale eller WireGuard.
- Updateren har adgang til Docker på PC'en for at kunne genbygge. Den kører kun det, der ligger i repoet.
- Serveren læser kun fra Basetao. Den bestiller, betaler og ændrer intet.

## Fejlfinding

- `docker compose logs -f haulberegner` viser hver hentning.
- **http://hjemmepc:8080/api/last** viser de rå data fra seneste hentning.
- Står der Cloudflare-fejl i loggen, så prøv at øge `FETCH_EVERY_MIN` og genstart.
