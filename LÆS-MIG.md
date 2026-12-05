# Haulberegner (Taobao Unchained)

Beregner, der viser den reelle danske pris for Taobao-køb via Basetao, inkl. fragt og tab på PayPal og Basetao.

## Hvad ligger her

| Sti | Hvad |
|---|---|
| `hjemmeserver/` | **Det der kører på hjemmeserveren.** Docker: henter Basetao automatisk, viser beregneren på http://hjemmeserver:8080, opdaterer sig selv fra GitHub. Se `hjemmeserver/README.md`. |
| `index.html` | Den gamle webversion på GitHub Pages (https://alangeland.github.io/Taobao_Unchained/). |
| `basetao-fetcher.js` | Konsol-script til Basetao (F12). Erstattet af hjemmeserveren, men virker stadig. |
| `qc.html`, `qc-browser.js`, `qc.template.html`, `build-qc.py` | QC-browser som bogmærke til Basetaos QC-billeder. |
| `CLAUDE.md` | Baggrund og regler til Claude, når vi arbejder videre her. |
| `noter/` | Idéer og beslutninger. |

## Kom i gang på hjemmeserveren

```bash
cd ~/claude/haulberegner/hjemmeserver
cp .env.example .env && nano .env     # Basetao-login, REPO_DIR=$HOME/claude/haulberegner, evt. ntfy
docker compose up -d --build
```

Åbn derefter http://hjemmeserver:8080/status og tast Basetaos captcha én gang.

Hemmeligheder ligger kun i `hjemmeserver/.env`, som aldrig kommer i git.
