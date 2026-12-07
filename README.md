# Calcio Stats · Top 5 (v1)

Fonte dati: FotMob (dati Opta), endpoint JSON pubblici, uso personale (~4 richieste/s max).
Understat (in manutenzione), Sofascore e FBref (bloccano l'accesso automatico, 403) non sono usati.

## Aggiornare
    /workspace/football-app/run_update.sh
Fa: fetch.py (classifiche, rose, schede giocatore del giorno, ~2.600 richieste, ~25 min)
→ fetch_history.py (storico stagioni passate, cache permanente: dopo la prima volta quasi istantaneo)
→ build.py (data/app_data.json + webapp/data/) → teams.py (statistiche squadre, dopo build.py) → make_apk.sh (apk-release/CalcioStats-debug.apk)
→ page_summary.py (data/page_summary.json, i dati da incollare nella Page).

## File
- pipeline/   script Python (venv in ./venv)
- webapp/     web app standalone (apri webapp/index.html); webapp/data/app_data.json è il file da pubblicare per gli aggiornamenti remoti
- android/    progetto Android WebView (JDK in /workspace/jdk, SDK in /workspace/android-sdk, Gradle in /workspace/gradle-8.9)
- apk-release/CalcioStats-debug.apk

## Fantacalcio (solo Serie A)
- `pipeline/fanta_fetch.py`: scarica (pausa 2,5 s tra richieste, cache in `data/fanta/raw/<giorno>/`) le probabili formazioni di SOS Fanta e Fantacalcio.it (riscaricate se più vecchie di 3 ore), voti/fantavoti Fantacalcio.it per giornata (`data/fanta/voti/<g>.html`, le ultime 2 giornate si riscaricano), quotazioni/FVM, rigoristi e calci piazzati, arbitri della prossima giornata (FotMob).
- `pipeline/fanta_parse.py`: parser delle pagine.
- `pipeline/fanta.py`: abbinamento giocatori Fantacalcio.it ↔ FotMob, stato (titolare/ballottaggio/panchina/infortunato/squalificato), minuti attesi, stima base + moltiplicatore, backtest walk-forward, porta inviolata, rischio cartellino, calendario difficoltà; scrive `data/fanta.json`, `webapp/data/fanta.js` e `fanta.json`.
- In `run_update.sh` va dopo `teams.py` e prima dell'APK. La web app (`webapp/fanta.js`) aggiorna i dati fantacalcio anche da Pages (`fanta.json`).
- Grafici a dispersione: `webapp/scatter.js` (schermo intero, zoom/pan con rotella, trascinamento e pizzico, etichette senza sovrapposizioni). Non esiste più una pagina Grafici separata: i grafici stanno nella sezione «Grafici» delle schede (vedi sotto).

### Aggiunte (1 dic 2026)
- `pipeline/mantra.py`: moduli Mantra ufficiali e idoneità per casella dalla «Tabella sostituzioni per schema» (PDF) linkata in https://www.fantacalcio.it/regolamenti/sistema-mantra; aggiornata settimanalmente dentro `fanta.py` (cache in `data/fanta/mantra/`). Ruoli Mantra dei giocatori: listone quotazioni Fantacalcio.it.
- `pipeline/teams.py`: calci piazzati (squadra e giocatore) dalle situazioni tiro delle shot map FotMob.
- `webapp/best.js`: «Cerca migliori» (valutazione multi-statistica, liste salvate in localStorage).

## Scommesse (pipeline/betting.py, webapp/bet.js)
- Modello: forze attacco/difesa stimate congiuntamente per campionato (Poisson log-lineare MAP, IPF), decadimento temporale (emivita 75 gg), shrinkage (prior = 4 partite alla media; 6 corner, 8 falli, 10 cartellini), vantaggio campo. Gol = 75% npxG + 25% gol non su rigore + media rigori; matrice Poisson con correzione Dixon-Coles (rho -0,08). Corner/cartellini/tiri/falli: stesso modello + binomiale negativa. Palle inattive: xG da piazzato.
- Quote: football-data.co.uk fixtures.csv (pre-partita, media/max/B365 1X2, O/U 2,5, AH) e mmz4281/2627/*.csv (chiusura, per il backtest). Nomi squadre associati agli id FotMob per data+risultato. Mai quote inventate.
- Output: webapp/data/bets.js/json (U = prossime partite, P = pronostici pre-partita walk-forward delle partite giocate, BT = backtest, L = forze); aggiunge il gruppo "Scommesse" a TS in app_data.json.
- Nuove leghe: aggiungere id->codice football-data in DIV e l'id nel gruppo BGROUPS di bet.js.

## Competizioni UEFA e Altre leghe (pipeline/leagues.py, extra_fetch.py, packs.py, strength.py, extra.py · webapp/xl.js)
- Sezioni separate dai Top 5 (selettore in alto in Squadre/Giocatori): **Top 5**, **Competizioni UEFA** (Champions, Europa, Conference League: fase campionato, tabellone, statistiche squadre e giocatori), **Altre leghe** · Europa (Portogallo, Belgio, Eredivisie, Turchia) · Resto del mondo (Brasileirão, Argentina, MLS) · Serie minori (Serie B, Championship, Segunda División, 2. Bundesliga).
- Liste, pool, percentili e selettori usano solo i campionati della sezione aperta; percentili sempre dentro la propria competizione. In Cerca migliori si può aggiungere esplicitamente un campionato di un'altra sezione.
- Dati: un file per competizione `webapp/data/lg/<id>.js` (1–3 MB) caricato solo quando si apre; `data/lg/index.js` (indice, mappe squadra/giocatore/partita → lega, coefficienti). L'APK contiene solo l'indice: le competizioni aggiuntive si scaricano da GitHub Pages al primo uso (serve connessione).
- Statistiche giocatori e squadre aggregate dai dettagli partita FotMob (cache permanente `data/matches/`); anagrafica e storico dalle schede giocatore (`data/raw_x/players/`, rinnovate a rotazione dopo 7 giorni, max `FA_XP_DAY`=1200 al giorno). Nelle coppe le squadre hanno id separati (lega·10.000.000 + id) per non mescolarsi con il campionato.
- Scommesse: stesso modello dei Top 5 per ogni campionato; quote bookmaker solo dove football-data.co.uk le pubblica (P1, B1, N1, T1, I2, E1, SP2, D2, BRA, ARG, USA), altrimenti solo modello. Coppe: forze a priori = forza relativa nel campionato × fattore del campionato stimato sulle partite UEFA.
- Forza dei campionati (`strength.py`, stime): trasferiti (stesso giocatore, stagioni a 0,3–2,1 anni, ≥900′, correzione per età e per il livello offensivo del campionato, ridge) + partite UEFA (Poisson su npxG con offset di forza relativa, ridge σ=0,25) + prior di gruppo. Indice 100 = media Top 5. Fattori di traduzione per 22 statistiche; «Proietta in <lega>» in Confronta e Cerca migliori: valore × exp(c[dest] − c[orig]), shrinkage verso la media del ruolo con peso minuti/(minuti+600).
- FotMob: dal 1/12/2026 le API JSON rispondono 401 senza l'header firmato del loro client (`x-mas`). `fetch.py` non lo falsifica: passa automaticamente alle pagine pubbliche equivalenti (JSON `__NEXT_DATA__`, stessi dati) con un ritmo più lento (`FA_PAGE_GAP`=0,6 s). `FA_PAGES=1` forza le pagine. Le statistiche stagionali `playerStats` (storico) non hanno pagina equivalente: si usa la cache.
- Solo alcune leghe: `FA_XL=42,57 ./venv/bin/python pipeline/extra.py`.

## Impatto e valore (pipeline/impact.py, webapp/impact.js) · stime proprie
- Scheda giocatore in 3 blocchi: **Statistiche base** (Generale, Attacco, Disciplina) · **Statistiche avanzate** · **Impatto e valore** (WAR in alto, scomposizione attacco/difesa/rimpiazzo, tabella, curva d'età). Riepilogo WAR anche in Panoramica e voce «Impatto e valore · WAR» nel menu laterale.
- Chiavi aggiunte in coda al vettore giocatore (Top 5 e pacchetti delle altre competizioni): `war war90 gar gav goff gdef onoff on90 finsk oshare pasoe to100 cons agerel vpm warq fmq`. Confrontabili in Confronta, Cerca migliori (8 preset «Impatto») e Grafici (7 preset «Impatto»).
- WAR = (gol aggiunti per 90 − rimpiazzo del ruolo, 20° percentile) × minuti/90 × punti per gol (pendenza punti~differenza reti del campionato, ridge verso 1/3). Gol aggiunti = attacco (npxG + xA + 0,012·passaggi che rompono le linee + 0,02·dribbling − 0,02·palle perse) + difesa (0,025·tkl+int corretti per possesso + 0,006·recuperi + 0,008·aerei + 0,03·respinte + 0,004·spazzate − 0,6·errori da gol + quota per ruolo degli npxG concessi in meno della media in campo: P 16%, D 12%, C 8%, A 4%) + portieri: gol evitati × tiri/(tiri+40).
- On/off: intervalli in campo da formazioni, sostituzioni ed espulsioni; npxG dei tiri per minuto; shrinkage con minuti armonici/(+450). Finalizzazione = (gol non su rigore − npxG) × tiri/(tiri+80). Costanza = 100 − 40·dev. std. voti (≥30′, ≥5 partite, shrinkage verso il ruolo). Curva d'età = media mobile ±1,5 anni (Top 5, ≥450′).
- Verifica: correlazione somma WAR di squadra vs punti, per campionato (in Metodo e copertura) e complessiva standardizzata (`meta.imp.pooled`). Cache compatta delle partite in `data/mcache/`.

## Classifiche collegate (webapp/lb.js) e Proiezione in campionato (webapp/proj.js)
- Ogni riga statistica (scheda giocatore: base, avanzate, Impatto e valore, calci piazzati, proiezione; statistiche squadra; Confronta giocatori/squadre; valori nella tabella Statistiche Fantacalcio) apre la top 30 in quella statistica: bottom sheet su mobile, pannello a destra su desktop. Controlli: campionato/sezione (Top 5 insieme, UEFA insieme, ogni lega), ruolo (con Mantra per la Serie A), minuti minimi, Totale/Per 90′, Proietta in. Il tasto Indietro chiude il pannello e, tornando da una scheda aperta dal pannello, lo riapre (stato in `history.state.lb`). L'icona (i) resta solo informativa.
- Tab «Proiezione in campionato»: tutte le statistiche per 90′ con reale | proiettato | freccia | percentile nel campionato di destinazione (stesso ruolo, stessa soglia minuti), affidabilità = confidenza coppia di campionati × minuti/(minuti+600).
- Proiezione (xl.js): v × exp(k_dest − k_orig) per statistica; k unito a un a priori (pendenza per statistica × forza del campionato) in proporzione alla confidenza; rapporti (tiri in porta %, conversione, xG/tiro) dal rapporto dei fattori; percentuali limitate a 0–100, voto 3–10; WAR ricalcolato con rimpiazzo e punti per gol del campionato di destinazione. Rimosso lo shrinkage verso la media del ruolo di destinazione (faceva crescere contrasti e passaggi degli attaccanti verso campionati più forti).

## Scommesse · Combo e Schedina (webapp/slip.js, pipeline/combo.py)
- Scheda «Combo» in ogni partita da giocare: esito (1, X, 2, 1X, 12, X2) + Over/Under 0,5–4,5, + GG/NG, + multigol, + corner O/U; multigol totale e per squadra, gol totali esatti, segna/porta inviolata/vince a zero, margine di vittoria, Primo tempo/Finale e 1° tempo. Tutto dalla matrice del punteggio (Poisson + Dixon-Coles, ricostruita da λ e ρ come sul server); i gol del 1° tempo sono una ripartizione binomiale dei gol finali (quota per campionato stimata sui punteggi all'intervallo); corner/cartellini con binomiale negativa, indipendenti dai gol (correlazione misurata), Monte Carlo 20 000 simulazioni se combinati.
- Schedina: tocca una probabilità/quota (Combo, 1X2, doppia chance, O/U, GG, gol squadra, corner, cartellini) per aggiungerla; quota bookmaker precompilata da football-data quando c'è, altrimenti inserita a mano; probabilità totale (prodotto tra partite, congiunta nella stessa partita), quota equa, quota bookmaker, EV, sistema k/n, puntata → vincita e ritorno atteso; salvataggio in localStorage (`cs_slip`, `cs_slips`). Accesso da badge flottante, menu laterale e `#/schedina`.
- `pipeline/combo.py` (in run_update.sh dopo extra.py) scrive `data/combo.js/.json`: quota 1° tempo, verifica HT/FT, calibrazione walk-forward di O/U 1,5/3,5, multigol, gol esatti e combo, test corner–gol. Cache intervalli in `data/mcache/ht.json`.

## Grafici nelle schede (webapp/charts.js) e navigazione (webapp/nav.js)
- Sezione «Grafici» nella scheda giocatore e nella scheda squadra, solo preset. Unico controllo: «Confronta con» (giocatore: pari ruolo / stessa lega / Top 5 pari ruolo / ruolo Mantra in Serie A; squadra: stessa lega / Top 5).
- Preset giocatore per ruolo (ATT, CEN, DIF, POR) + WAR/90 vs minuti per tutti; preset squadra: xG fatti/subiti, possesso/PPDA, tiri fatti/concessi, xG piazzati, xPts/punti, corner. Soggetto evidenziato, altri attenuati, etichette solo per il soggetto e i 5 punti più estremi, linee tratteggiate = mediana. Tocco sul grafico = schermo intero; tocco su un punto = apre la scheda.
- Le vecchie rotte `#/g`, `#/tg`, `#/grafici` reindirizzano alla home.
- nav.js: nessuna barra a scorrimento laterale. In alto due menu affiancati [Competizione ▾ (Top 5 / UEFA / Altre leghe)] [Vista ▾]; nelle schede e nelle pagine con sezioni un unico menu «Sezione ▾» fisso in alto (`segTabs`/`segGo`). Menu laterale con contesto, ricerca, gruppi, icone e righe da 48px.
- t87u · una sola competizione per volta: il menu Competizione in alto (`CURL` in nav.js) è l'unico selettore di lega; classifiche giocatori, Scommesse (predefinito) e Cerca migliori (predefinito) lo seguono. Classifiche: un solo menu «Statistica» (Base / Avanzate / Impatto e valore), top 30. Confronti tra leghe solo in Confronta e Cerca migliori, con fogli a scelta multipla (`msel`/`msOpen`) per Campionati, Ruoli, Squadre. Niente muri di pulsanti (giornate Voti, difficoltà calendario, esito Combo ora sono menu).
- t93u/t94u · Cerca migliori: filtri a intervallo Età (anni), Altezza (cm), Valore di mercato (mln €, campo `mv` FotMob/Transfermarkt, «€919k»/«€46.2m»). Combinabili con pool, ruoli e soglie; con un filtro attivo i giocatori senza dato sono esclusi e contati («N esclusi (dato n.d.)»), altrimenti si mostra «n.d. per N su M».

## Quote bookmaker reali (pipeline/odds_api.py, webapp/odds.js) · NB-10
- The Odds API, regione eu, mercati h2h+totals (2 crediti/chiamata). Chiave in `secrets/odds_api_key` (chmod 600, mai in webapp/APK/Pages: publish.sh e make_apk.sh si fermano se la trovano nei file).
- Budget: una competizione si aggiorna solo con partite entro 36 h (deciso con `/events`, 0 crediti), max 1 volta al giorno; tetto 20 crediti/giorno (10 oltre i 300/mese); stop sotto 40 rimasti. Registro: `data/odds/odds_api_log.jsonl`, `odds_api_ledger.json`; ultima risposta per lega `data/odds/oa_<lid>.json`. Alias nomi: `pipeline/odds_alias.json` (nome API → id squadra).
- Uscita `webapp/data/odds_live.json/.js`: migliore (con bookmaker), media, n. bookmaker, ora. L'app la unisce ai pronostici (`olMerge`), mostra la card «Quote bookmaker vs modello» con EV e la quota migliore nella schedina (modificabile). Mercati non quotati (combo, multigol, corner…) restano a quota equa del modello, etichettata.
## Menu a tendina (webapp/sheet.js) · t97u
- Ogni `<select>` si apre in un foglio dal basso (icone, descrizioni `data-desc`, gruppi, ricerca oltre 12 voci, tasto Indietro, tastiera). Il select resta nel DOM e riceve `change`. `data-native` su un contenitore per tenere il menu nativo.
- Fantacalcio: Probabili e Voti mostrano una partita alla volta (menu «Partita»); gironi delle coppe uno alla volta (menu «Girone») se più di due.

## t102u – Grafici proiezione
In fondo alla sezione «Proiezione in campionato» della scheda giocatore: gli stessi grafici per ruolo della sezione Grafici (PCH in charts.js, `pjCharts`), con i valori **proiettati** nel campionato scelto (punto blu, etichetta oro) contro i pari ruolo del campionato di destinazione (soglia minuti = percentili, `minR`). Il valore reale è un anello vuoto tratteggiato collegato da una freccia sottile (`spec.ghost` in scatter.js, incluso nell'estensione degli assi e nello schermo intero). Segue il menu «Proietta in».

## t104u – La mia rosa, Trend di forma, Giocatori simili
- **La mia rosa** (`#/fanta/rosa`, menu Fantacalcio): dalla rosa salvata (`fanta_rosa`) mostra ruolo Mantra, forma (fantavoti ultime 5), prossimi 3 avversari colorati col Calendario difficoltà (difesa/portiere: attacco avversario; altri: difesa avversaria), titolarità e minuti attesi dalle probabili, stato (infortunato, squalificato, dubbio, diffidato). Riepilogo per reparto (fantamedia vs media di ruolo), «Da tenere d'occhio», link a Formazione suggerita. Stato vuoto con link per crearla.
- **Trend di forma** (sezione nella scheda giocatore e squadra, `form.js`): ultime 5/10 partite di campionato. Giocatore: voto FotMob, fantavoto (Serie A), G+A, xG (shot map, abbinamento per nome), minuti (da cambi/espulsioni, 90′). Squadra: punti, xG fatti/subiti, differenza xG. Indicatore ▲/▼/= rispetto alla media stagione. xA per partita non disponibile.
- **Giocatori simili** (sezione scheda giocatore): `pipeline/sim.py` → `data/sim.js` (caricato solo all'apertura della sezione). Percentili per ruolo su Top 5 + leghe nazionali (≥ minR minuti, coppe UEFA escluse), azioni difensive aggiustate per possesso; somiglianza = 100 − RMS degli scarti di percentile. Filtri: bacino, età massima, valore massimo; scorciatoia Confronta.

## t105u–t111u – La mia squadra (una sola pagina)
- Voce unica «La mia squadra» (`#/fanta/sq`) nel menu Fantacalcio al posto di «Calcolatore probabile risultato» e «La mia rosa»; i vecchi percorsi `#/fanta/calc`, `#/fanta/calc/rosa` e `#/fanta/rosa` reindirizzano qui.
- In alto: Modo (Mantra/Classic), Modulo («Migliore per la rosa» o modulo scelto: XI e panchina compilati dalla rosa con l'assegnazione ungherese) e il pulsante impostazioni (foglio: modificatore difesa, riserve, soglie, numero panchinari, formazioni salvate, rifai suggerita).
- Riepilogo: totale atteso con intervallo 80%, P(≥ soglie), distribuzione dei gol fantacalcio (simulazione di 6.000 giornate della sola mia squadra; chi non gioca è sostituito dal primo panchinaro dello stesso ruolo che gioca). Poi XI, panchina ordinata e resto della rosa («Modifica rosa» apre un foglio).
- Rimossi formazione avversaria, testa a testa ed esiti V/N/P (i punteggi sono indipendenti). La vecchia formazione avversaria salvata sul dispositivo viene migrata nelle formazioni salvate.
- Tocco su un giocatore (anche in Probabili formazioni): card sovrapposta in stile FM con prossima partita, FV atteso e range, barre P(titolare)/minuti/P(gol)/P(assist)/P(giallo)/porta inviolata (P(rosso) n.d.), ultimi 5 FV, rischi e link alla scheda completa.

## t113u–t122u · Scommesse › Top 50 probabili (dicembre 2026)
- 4ª voce del menu «Sezione» di Scommesse (`#/bet//top`, icona podio): le 50 giocate singole con la probabilità di vincita più alta del modello (Poisson/Dixon-Coles di `data/bets.js`; corner e cartellini binomiale negativa), solo top 5 campionati, partite dei prossimi 7 giorni. Calcolo nel browser (`bTopCalc` in `bet.js`), quindi si aggiorna da solo con `run_update.sh` (betting.py + odds_api.py).
- Mercati: 1X2, doppia chance, O/U 0,5–3,5, GG/NG, Multigol 1-3 e 2-4, gol squadra O/U 0,5 e 1,5, corner totali O/U 8,5–10,5, cartellini O/U 3,5–4,5.
- Soglia: probabilità ≤ 90% e, con quota reale, quota ≥ 1,10. Max 2 giocate per partita, di famiglie diverse. Filtro campionato con il menu a foglio.
- Pulsante + / ✓ per riga: aggiunge/toglie dalla schedina (toast, badge), blocca le selezioni incompatibili della stessa partita (probabilità congiunta < 0,5%); le compatibili vanno in schedina con il calcolo congiunto esistente.
- Banner quote in Partite: avviso giallo solo se nessuna partita filtrata ha quote The Odds API o football-data; altrimenti riga fonte con copertura.
- publish.sh: verifica SHA estesa a bet.js, slip.js, odds.js, sheet.js.
- t123u: menu «Tipo di giocata» (Tutte, Esito, Gol/No gol, Over, Under, Calci d'angolo), classifica top 50 per tipo (stessa soglia; max 2 linee per partita, 1 per Gol/No gol). Cartellini/falli esclusi: backtest cartellini O/U 4,5 (452 partite) log-loss 0,651 contro 0,646 della baseline ingenua; falli senza backtest né mercato in schedina. Etichette quote: «reale» (The Odds API) / «equa» (1/p). Cartellini tolti anche da «Tutte».
- t124u: Top 50 solo sulla prossima giornata di ogni campionato (bTopRounds: turno con il primo calcio d'inizio non ancora iniziato tra quelli con almeno metà delle partite di un turno completo, quindi esclusi i recuperi isolati; tutte le partite non iniziate del turno, anche su più giorni). Riga «Prossima giornata · Serie A G14 · …» sopra la lista; con un campionato solo: giornata, date e numero partite.

## Appendice Corner Premier League (dicembre 2026)
- App a parte, solo calci d’angolo PL: `pipeline/corners.py` (regressione binomiale negativa + logistica Over/Under, approccio Laurens & Pålsson 2023 riallenato su stagioni recenti; path giornaliero usa `data/corners/spec.json`, `--full` ricalcola le variabili). Dati: football-data.co.uk E0 + risultati FotMob della stagione in corso. Nessuna chiamata extra a The Odds API (i mercati corner costerebbero circa 10 crediti a giornata, regione EU).
- Web: `corner/` pubblicata su https://david-eight.github.io/calcio-stats-data/corner/. APK: `apk-release/CornerPL-debug.apk` (`it.calciostats.corner`), costruito da `pipeline/make_apk_corner.sh`. In `run_update.sh` dopo gli altri passi: `corners.py` (veloce) e APK corner. Link da Scommesse › Partite: «Appendice · Corner Premier League».
- Home: calendario della prossima giornata PL (attesi, data). Dettaglio partita: P(O/U) 7,5–12,5, attesi, distribuzione, attesi per squadra, intervallo 80%, tipo di partita, ultimi 5 vs media, 1°/2° tempo (quota di lega FotMob), affidabilità, quote reali e EV quando The Odds API le ha (altrimenti «non ancora pubblicate»). Schedina angoli (una linea per partita, prodotto delle p, localStorage). «Ottimizza schedina»: 5–6 partite e quota totale 18–22 di default, massimizza la probabilità congiunta, EV secondario; se mancano le quote reali, modalità «quote eque» (1/p, EV 0). Pagina Metodo con backtest e scostamenti dallo studio.
- Quote corner: `pipeline/corners_odds.py` dopo `corners.py`. Una volta a giornata, mattina del primo matchday, solo se le partite sono entro 36 h; `--force` per una prova (rispetta la riserva mensile 40). Log in `data/odds/odds_api_log.jsonl`.
- Verifica: `pipeline/corners_verify.py` congela in `data/corner_predictions.jsonl` l’ultimo snapshot pre-kickoff e, dopo le partite, confronta i corner reali (MAE, hit rate, log-loss/Brier, calibrazione, ROI +EV, suggerite Ottimizza). Scheda Verifica con grafici (stile scatter.js) e storico 2025/26 etichettato come non live.
