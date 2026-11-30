# Haulberegner

En beregner til Taobao-køb via Basetao. Skriv varer i yuan, eller hent dem fra Basetao, og få den reelle pris i danske kroner.

Åbn den på **https://alangeland.github.io/Taobao_Unchained/**, eller åbn `index.html` direkte i en browser. Der skal ikke installeres noget. Alt, du skriver, gemmes kun i din egen browser.

## Hukommelse

Som i Akut-Flow kan beregneren gemme alt i en fil på din computer, så du kan fortsætte på en anden computer:

1. Tryk **Forbind hukommelse** øverst til højre og vælg en mappe, fx i OneDrive.
2. Beregneren gemmer kurv, indbetalinger, fragtvalg og indstillinger i `haulberegner-hukommelse.json` i mappen, ca. 1,5 sekund efter hver ændring.
3. Vælg den samme mappe på dine andre computere. Det nyeste vinder, og siden genindlæses, når der kommer nyt fra en anden computer.

Knappen viser **💾 Gemt kl. …**, når alt er gemt. Hukommelsen kræver Chrome eller Edge på en PC eller Mac. På telefonen gemmes der kun i browseren som før.

## Fragt

Beregneren estimerer fragten til Danmark ud fra varernes samlede vægt og Basetaos takster for hver fragtlinje. Den billigste linje vælges automatisk, men du kan vælge en anden eller skrive fragten selv.

- Pris pr. linje = første vægtenhed + ekstra vægtenheder (rundet op) + evt. tolddeklaration.
- Taksterne er hentet fra Basetaos fragtberegner 28/10-2026. Fetcher-scriptet henter de aktuelle takster, hver gang du bruger det.
- Estimatet bruger den faktiske vægt. Store, lette pakker kan blive dyrere, hvis rumfangsvægten er højere.

## Sweet spot

Fragten har et fast startgebyr pr. pakke, så små pakker er dyre pr. kg. Under fragten viser beregneren, om din pakke er i sweet spot for den valgte linje. Det er fra den vægt, hvor prisen pr. kg er højst 20 % over det laveste, linjen kan give. For de toldfri DHL/DPD-linjer er det ca. 6–10 kg. Beregneren viser også, hvor mange gram der er til næste prisspring.

## Indbetalinger og tab

Under **Indbetalinger** fører du en log over dine overførsler:

| Felt | Hvor du finder det |
|---|---|
| Trukket kr | Det beløb, der blev trukket på dit kort (PayPal → transaktionsdetaljer) |
| Sendt $ | Det beløb, Basetao modtog i dollar |
| Fik ¥ | Det beløb, Basetao satte ind på din konto (Basetao → Account → Transactions) |
| Marked kr/$ og ¥/$ | ECB-kursen den dag. Knappen **Hent markedskurser** henter dem |

For hver indbetaling beregnes:

- **PayPal-tab** = (trukket kr − sendt $ × markedskurs) / trukket kr
- **Basetao-tab** = (sendt $ − fik ¥ / markedskurs) × kr pr. $ / trukket kr

Gennemsnittet (vægtet efter beløb, over alle eller de seneste 3, 5 eller 10) bruges i beregningen. Kender du endnu ikke beløbet i yuan, viser loggen et estimat ud fra dit gennemsnit. Kvitteringen viser også, hvor mange dollar du skal sende for at dække din kurv.

Loggen starter med 12 rigtige indbetalinger fra maj 2024 til juli 2026: PayPal tog i gennemsnit 4,37 % og Basetao 7,32 %.

## Hent dine data fra Basetao

`basetao-fetcher.js` henter data direkte fra din Basetao-konto:

1. Log ind på www.basetao.com.
2. Tryk F12 og vælg fanen **Console**.
3. Indsæt hele indholdet af `basetao-fetcher.js` og tryk Enter. Første gang skal du måske skrive `allow pasting` i Chrome.
4. En boks med dine varer vises øverst til højre på Basetao-siden. Tryk **Åbn i Haulberegner**, så åbnes beregneren med alt indlæst. Du kan også trykke **Kopiér data** og indsætte det under **Hent fra Basetao**.

Scriptet henter:

- de varer, der endnu ikke er sendt, eller varerne og fragten fra din seneste pakke, hvis du ikke har nogen
- dine seneste PayPal-indbetalinger (dollar og yuan), som lægges i loggen
- Basetaos aktuelle fragttakster til Danmark

Vil du have en bestemt pakke, så skriv dens waybill-ID i `BT_WAYBILL` øverst i scriptet. Scriptet læser kun fra din konto og sender intet andre steder hen.

## QC-browser

Bladr gennem QC-billederne fra dine Basetao-ordrer og markér det, der er nice.

1. Åbn **https://alangeland.github.io/Taobao_Unchained/qc.html** og træk knappen **QC-browser** op i bogmærkelinjen.
2. Log ind på basetao.com og klik på bogmærket.
3. Klik på et billede for at se det stort. `←` `→` skifter billede, `↑` `↓` skifter vare, `N` markerer ♥ nice og `X` markerer ✕ nope.
4. **Kopiér nice** kopierer en liste over de udvalgte varer, som du kan indsætte i chatten med Claude.

QC-browseren åbner oven på Basetao, fordi billederne kun kan hentes med dit login. Den læser kun fra din konto. Markeringerne gemmes i browseren på basetao.com.

I feltet **Slå op** kan du indtaste et eller flere ordre-ID'er, fx dem andre deler, og se deres QC-billeder sammen med dine egne. Den slår kun de ID'er op, du selv skriver.

Ændrer du `qc-browser.js`, så kør `python3 build-qc.py` for at opdatere reserveudgaven af bogmærket i `qc.html`.
