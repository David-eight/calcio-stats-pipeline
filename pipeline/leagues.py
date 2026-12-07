"""Competizioni aggiuntive (oltre ai Top 5): id FotMob -> (nome, paese, gruppo, codice football-data)."""
TOP5 = [55, 47, 87, 54, 53]
XL = {
    42: ("Champions League", "UEFA", "uefa", None), 73: ("Europa League", "UEFA", "uefa", None), 10216: ("Conference League", "UEFA", "uefa", None),
    61: ("Liga Portugal", "Portogallo", "eu", "P1"), 40: ("Pro League", "Belgio", "eu", "B1"), 57: ("Eredivisie", "Paesi Bassi", "eu", "N1"), 71: ("Süper Lig", "Turchia", "eu", "T1"),
    268: ("Brasileirão", "Brasile", "row", "BRA"), 112: ("Liga Profesional", "Argentina", "row", "ARG"), 130: ("MLS", "USA", "row", "USA"),
    86: ("Serie B", "Italia", "min", "I2"), 48: ("Championship", "Inghilterra", "min", "E1"), 140: ("Segunda División", "Spagna", "min", "SP2"), 146: ("2. Bundesliga", "Germania", "min", "D2"),
}
GROUPS = [("top5", "Top 5", None), ("uefa", "Competizioni UEFA", None), ("eu", "Altre leghe", "Europa"), ("row", "Altre leghe", "Resto del mondo"), ("min", "Altre leghe", "Serie minori")]
UEFA = [k for k, v in XL.items() if v[2] == "uefa"]
DOM = [k for k, v in XL.items() if v[2] != "uefa"]
OFF = 10_000_000   # id squadra/giocatore nelle competizioni UEFA = lid*OFF + id FotMob (evita collisioni con le schede del campionato)
def uid(lid, x): return lid * OFF + int(x) if lid in UEFA else int(x)
