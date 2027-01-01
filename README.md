# Ricettario

Le ricette che hai fatto davvero, e quelle che vuoi provare. Web-app pensata per il telefono, installabile, consultabile anche senza rete.

**Costo: 0 €** con i piani gratuiti di Cloudflare: Workers (sito e server), D1 (database, foto comprese), Access (login).

## Come funziona

- **Piatto e varianti:** “Tiramisù” è un piatto; Classica, Fit, Vegana sono le sue varianti, tutte nella stessa pagina.
- **Ricette / Da provare:** una ricetta da provare passa tra le ricette quando tocchi “L'ho fatta”.
- **Diario e voti:** ogni volta che rifai una ricetta aggiungi data, voto (1–5 stelle, anche mezze) e nota, tutti modificabili. Il voto mostrato è l'ultimo. Una ricetta è “fatta” se ha almeno una riga nel diario, altrimenti è “da provare”.
- **Persone e spesa:** ogni ricetta dice per quante persone è. Nella Spesa scegli per quante cucini: le quantità si calcolano e gli ingredienti uguali si sommano. Le spunte funzionano anche senza rete.
- **Parti:** una ricetta fatta di più preparazioni (crema, biscotto, bagna) si divide in parti, ognuna con ingredienti e passaggi suoi. Kcal e spesa sommano tutto.
- **Ricette dentro ricette:** “Usa una ricetta” mette una ricetta dentro un'altra, scegliendo quanta usarne. *Collegata*: se cambi l'originale cambia ovunque. *Copia*: i dati diventano modificabili solo lì. Se elimini una ricetta collegata, dove era usata ne resta una copia.
- **Ordine:** ingredienti e passaggi si trascinano dalla maniglia, anche da una parte all'altra; toccandola si spostano senza trascinare.
- **Passaggi e cottura:** ogni passaggio può avere metodo, gradi e minuti. I metodi sono tag del gruppo “Cottura e riposo”: la ricetta li eredita dai passaggi, così si filtra per metodo senza riscrivere niente.
- **Timer:** in cucina si avviano dal passaggio, anche più di uno insieme. Suonano con l'app aperta sullo schermo.
- **Cucina:** schermo acceso, un passaggio alla volta con le dosi che servono, e se esci riprendi da dove eri.
- **Codice a barre e ricerca online:** i valori arrivano da [Open Food Facts](https://it.openfoodfacts.org) (gratis, senza chiave). È compilato da volontari: l'app controlla che i numeri siano coerenti e ti chiede sempre di confermarli con l'etichetta.
- **Ingredienti:** valori per 100 g, salvati una volta e riusati ovunque. Se ne correggi uno, le ricette si ricalcolano.
- **Quanto ne mangi?** Grammi, parti e kcal sono collegati: ne scrivi uno e gli altri si aggiornano.
- **Peso da cotto:** se lo indichi, i valori per 100 g si riferiscono al piatto pronto. Le kcal totali restano quelle degli ingredienti.

I 97 ingredienti già presenti hanno valori **indicativi** (a crudo, salvo dove scritto): fa fede l'etichetta.

## Dove cambiare le cose

Ogni dato e ogni regola sta in **un solo posto**; tutto il resto lo legge da lì.

| Cosa | File |
|---|---|
| Nome, descrizione, categorie, gruppi di tag, nutrienti, varianti proposte, stati, limiti | `public/js/config.js` |
| Colori e font (chiaro e scuro) | `public/css/theme.css` |
| Icona e favicon | `assets/icona.png` (quadrata), poi `npm run build` |
| Regole: cosa è valido, quando due nomi sono uguali, messaggi d'errore. Le usano sito e server | `public/js/domain.js` |
| Calcoli nutrizionali | `public/js/nutrition.js` |
| Indirizzi delle pagine | `public/js/paths.js` |
| Salvataggi e lettura dei dati | `public/js/store.js` |
| Voto a stelle (significati e mezzi voti sono in `config.js`) | `public/js/rating.js` |
| Diario | `public/js/diary.js` |
| Persone e dosi | `public/js/servings.js` |
| Pezzi e grammi | `public/js/pieces.js` |
| Calcolo della spesa (cosa non si compra: `NOT_SHOPPED` in `config.js`) | `public/js/shopping.js` |
| Passaggi e cottura: testi e regole | `public/js/cooking.js` |
| Parti della ricetta | `public/js/parts.js` |
| Ricette collegate: dosi e controlli | `public/js/compose.js` |
| Scelta della ricetta da usare | `public/js/use-recipe.js` |
| Trascinare le righe | `public/js/drag.js` |
| Passaggi nel modulo | `public/js/steps-editor.js` |
| Timer (limiti in `config.js`, `TIMER`) | `public/js/timers.js` |
| Modalità cucina | `public/js/views/cook.js` |
| Codice a barre e ricerca online | `public/js/finder.js`, `public/js/scanner.js`, `src/openfoodfacts.js` |
| Scelta e creazione dei tag | `public/js/tags.js` |
| Schede dal basso: chiusura con swipe | `public/js/swipe.js` |
| Pezzi di pagina riusati (ricerca, tag, finestre, avvisi) | `public/js/ui.js` |
| Server | `src/worker.js` |
| Tabelle | `migrations/` (una volta online per cambiarle aggiungi un file col numero successivo, es. `0008_….sql`, non toccare i vecchi) |
| Accesso e database | `wrangler.jsonc` |

**File generati, da non modificare a mano:** `public/index.html` (il modello è `templates/index.html`), `public/manifest.webmanifest`, `public/sw-files.js`, `public/favicon.ico` `public/icons/` (le icone si aggiungono da sole quando le nomini nel codice) e `public/vendor/`. Li crea `npm run build`, che parte da solo con `npm run dev` e `npm run deploy`; `npm test` avvisa se sono rimasti indietro.

**Nel database** ogni ingrediente, tag e piatto esiste una volta sola: le ricette li richiamano. “Tiramisù” e “TIRAMISU” sono riconosciuti come lo stesso nome, quindi non nascono doppioni.

## Provare sul computer

Serve Node.js 22 o più recente.

```bash
npm install
cp .dev.vars.example .dev.vars   # simula il login, solo in locale
npm run dev                      # http://localhost:8787
npm run db:demo:local            # facoltativo: tre piatti di prova
npm test
```

## Pubblicare

### 1. GitHub
Crea il repository **privato e vuoto** `ricettario` su github.com/new, poi:

```bash
git init -b main
git add -A
git commit -m "feat: prima versione del ricettario"
git remote add origin https://github.com/JBmanu/ricettario.git
git push -u origin main
```

### 2. Database
```bash
npm install
npx wrangler login
npx wrangler d1 create ricettario-db
```
Se chiede di aggiungerlo alla configurazione rispondi **no**. Incolla il `database_id` in `wrangler.jsonc` al posto di `INCOLLA-QUI-IL-DATABASE-ID`, poi fai commit e push.

### 3. Collegare GitHub a Cloudflare
Dashboard → **Workers & Pages → Create application → Import a repository** → `ricettario`, ramo `main`.

- **Project name:** `ricettario`
- **Build command:** vuoto
- **Deploy command:** `npm run deploy` (aggiorna anche le tabelle, poi pubblica)

Da qui ogni `git push` pubblica da solo. Se il build si ferma sulle migrazioni per un permesso mancante, lancia `npm run db:migrate` dal computer e usa `npx wrangler deploy` come Deploy command.

### 4. Login (Cloudflare Access)
Finché non è configurato il sito si apre ma non mostra né salva dati.

1. **Zero Trust → Access → Applications → Add an application → Self-hosted**, dominio `ricettario.TUONOME.workers.dev`.
2. **Session duration:** 1 mese, così non rifai il login ogni giorno.
3. Policy: **Action = Allow**, **Include = Emails**, solo la tua email.
4. Login methods: solo **One-time PIN**.
5. Copia **Application Audience (AUD) Tag** in `ACCESS_AUD` e `tuoteam.cloudflareaccess.com` in `ACCESS_TEAM_DOMAIN` (in `wrangler.jsonc`), poi commit e push.

### 5. Sul telefono
Apri il sito, entra, poi iPhone: Condividi → Aggiungi alla schermata Home. Android: menu → Installa app.

L'icona è incorporata nella pagina (`npm run build`), quindi il telefono la legge anche se il sito è sotto login. Se la cambi, togli l'app dalla schermata Home e aggiungila di nuovo.

## Copie di sicurezza
**Altro → Scarica una copia** salva ricette, diario, ingredienti, tag e spesa in JSON (senza foto).

---
Icone: [Lucide](https://lucide.dev) (ISC). Font: Sofia Sans (SIL OFL 1.1). Lettore di codici: barcode-detector e zxing-wasm (MIT). Dati dei prodotti: Open Food Facts (ODbL).
