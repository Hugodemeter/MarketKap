#!/usr/bin/env python3
"""
Étend le référentiel src/data/catalog.json avec les actions du monde entier.

Source : FinanceDatabase (https://github.com/JerBouma/FinanceDatabase, licence MIT), fichier
compression/equities.parquet, mis à jour chaque jour. Aucun titre inventé : on ne garde que les sociétés nommées,
non radiées, sur leur place d'origine. Les cotations secondaires (Francfort, Vienne, certificats mexicains ou
brésiliens d'actions étrangères…) sont écartées pour ne pas répéter dix fois la même entreprise.

    pip install pandas pyarrow
    python scripts/catalogue.py equities.parquet

Les lignes déjà présentes ne sont jamais retirées ni renommées (des portefeuilles peuvent les contenir).
Écrit src/data/catalog.json (sans descriptions) et src/data/descriptions.json (symbole → description).
"""
import json, re, sys, unicodedata
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent / "src" / "data"

# suffixe Yahoo → (code de place du référentiel, nom affiché, devise, pays d'origine acceptés)
PLACES = {
    # Europe
    "PA": ("PA", "Euronext Paris", "EUR", {"France", "Luxembourg", "Monaco"}),
    "DE": ("XETRA", "Xetra", "EUR", {"Germany"}),
    "L": ("LSE", "Londres", "GBP", {"United Kingdom", "Guernsey", "Jersey", "Isle of Man", "Gibraltar"}),
    "AS": ("AS", "Euronext Amsterdam", "EUR", {"Netherlands"}),
    "BR": ("BR", "Euronext Bruxelles", "EUR", {"Belgium"}),
    "MI": ("MI", "Borsa Italiana", "EUR", {"Italy"}),
    "MC": ("MC", "Bolsa de Madrid", "EUR", {"Spain"}),
    "LS": ("LS", "Euronext Lisbonne", "EUR", {"Portugal"}),
    "SW": ("SW", "SIX Suisse", "CHF", {"Switzerland", "Liechtenstein"}),
    "ST": ("ST", "Stockholm", "SEK", {"Sweden"}),
    "OL": ("OL", "Oslo", "NOK", {"Norway", "Faroe Islands"}),
    "CO": ("CO", "Copenhague", "DKK", {"Denmark"}),
    "HE": ("HE", "Helsinki", "EUR", {"Finland"}),
    "VI": ("VI", "Vienne", "EUR", {"Austria"}),
    "IR": ("IR", "Dublin", "EUR", {"Ireland"}),
    "WA": ("WAR", "Varsovie", "PLN", {"Poland"}),
    "AT": ("AT", "Athènes", "EUR", {"Greece"}),
    "PR": ("PR", "Prague", "CZK", {"Czech Republic"}),
    "BD": ("BUD", "Budapest", "HUF", {"Hungary"}),
    "IC": ("IC", "Reykjavik", "ISK", {"Iceland"}),
    "TL": ("TL", "Tallinn", "EUR", {"Estonia"}),
    "RG": ("RG", "Riga", "EUR", {"Latvia"}),
    "VS": ("VS", "Vilnius", "EUR", {"Lithuania"}),
    "IS": ("IS", "Istanbul", "TRY", {"Turkey"}),
    # Asie et Pacifique
    "T": ("TSE", "Tokyo", "JPY", {"Japan"}),
    "HK": ("HK", "Hong Kong", "HKD", {"Hong Kong", "China", "Macau"}),
    "SS": ("SHG", "Shanghai", "CNY", {"China"}),
    "SZ": ("SHE", "Shenzhen", "CNY", {"China"}),
    "KS": ("KO", "Corée (KOSPI)", "KRW", {"South Korea"}),
    "KQ": ("KQ", "Corée (KOSDAQ)", "KRW", {"South Korea"}),
    "TW": ("TW", "Taïwan", "TWD", {"Taiwan"}),
    "TWO": ("TWO", "Taïwan (Taipei)", "TWD", {"Taiwan"}),
    "NS": ("NSE", "Inde (NSE)", "INR", {"India"}),
    "BO": ("BSE", "Inde (BSE)", "INR", {"India"}),
    "SI": ("SG", "Singapour", "SGD", {"Singapore"}),
    "BK": ("BK", "Bangkok", "THB", {"Thailand"}),
    "KL": ("KLSE", "Kuala Lumpur", "MYR", {"Malaysia"}),
    "JK": ("JK", "Jakarta", "IDR", {"Indonesia"}),
    "AX": ("AU", "ASX Sydney", "AUD", {"Australia"}),
    "NZ": ("NZ", "NZX", "NZD", {"New Zealand"}),
    # Moyen-Orient, Afrique, Amériques
    "TA": ("TA", "Tel Aviv", "ILS", {"Israel"}),
    "SR": ("SR", "Riyad", "SAR", {"Saudi Arabia"}),
    "QA": ("QA", "Doha", "QAR", {"Qatar"}),
    "JO": ("JSE", "Johannesburg", "ZAR", {"South Africa"}),
    "TO": ("TO", "Toronto", "CAD", {"Canada"}),
    "V": ("V", "TSX Venture", "CAD", {"Canada"}),
    "SA": ("SA", "São Paulo", "BRL", {"Brazil"}),
    "MX": ("MX", "Mexico", "MXN", {"Mexico"}),
    "SN": ("SN", "Santiago", "CLP", {"Chile"}),
}
US = {"NMS": "Nasdaq", "NGM": "Nasdaq", "NCM": "Nasdaq", "NYQ": "NYSE", "ASE": "NYSE American"}
SECTOR = {
    "Industrials": "Industrie", "Materials": "Matériaux", "Financials": "Finance", "Information Technology": "Technologie",
    "Health Care": "Santé", "Consumer Discretionary": "Consommation cyclique", "Consumer Staples": "Consommation de base",
    "Real Estate": "Immobilier", "Communication Services": "Services de communication", "Energy": "Énergie", "Utilities": "Services publics",
}
SIZE = {"Mega Cap": 5, "Large Cap": 4, "Mid Cap": 3, "Small Cap": 2, "Micro Cap": 1, "Nano Cap": 1}
# Places où une même société peut coter deux fois : on garde la première rencontrée.
TWINS = {"BO": "NS"}
FUND = re.compile(r"\b(etf|etn|fund|funds|index|warrants?|rights?|notes? due|preferred|certificates?|debentures?|acquisition corp)\b", re.I)

DEVISE = {"GBp": "GBP", "GBX": "GBP", "ILA": "ILS", "ZAC": "ZAR", "ZAc": "ZAR"}
# Actions de préférence, bons, droits et unités : « BAC-PB », « X-WT », « ABC-UN »…
SERIE = re.compile(r"-(P[A-Z]?|PR-?[A-Z]*|WT[A-Z]?|WS|UN|U|R|RI|RT|DB[-A-Z]*|NT[-A-Z]*)$")

txt = lambda v: "" if v is None or v != v else re.sub(r"\s+", " ", str(v)).strip()
key = lambda n: re.sub(r"[^a-z0-9]", "", re.sub(r"\b(co|ltd|limited|company|inc|corp|corporation|plc|the)\b", "", unicodedata.normalize("NFD", n).encode("ascii", "ignore").decode().lower()))


def cut(s, n=300):
    if len(s) <= n:
        return s
    return s[: n - 1].rsplit(" ", 1)[0].rstrip(",;:") + "…"


def main(parquet):
    df = pd.read_parquet(parquet)
    if "symbol" not in df.columns:
        df = df.reset_index()
    old = json.loads((ROOT / "catalog.json").read_text())
    desc_file = ROOT / "descriptions.json"
    desc = json.loads(desc_file.read_text()) if desc_file.exists() else {}
    rows = []
    for r in old:
        if not r[0].split(".")[0]:
            continue  # symbole vide dans l'ancienne source
        if len(r) == 13:  # ancien format : la description était dans la ligne
            if r[9]:
                desc[r[0]] = r[9]
            r = r[:9] + r[10:]
        rows.append(r)
    have = {r[0] for r in rows}
    added = {}
    df = df[df["delisted"] != True]  # noqa: E712
    for x in df.itertuples(index=False):
        sym, name = txt(x.symbol), txt(x.name)
        sector = SECTOR.get(txt(x.sector))
        if not sym or not name or not sector or FUND.search(name):
            continue
        code, _, suf = sym.rpartition(".")
        if not code:
            if txt(x.exchange) not in US or txt(x.currency) not in ("USD", ""):
                continue
            s, place, cur = f"{sym}.US", US[x.exchange], "USD"
        else:
            p = PLACES.get(suf)
            if not p or txt(x.country) not in p[3]:
                continue
            if suf == "L" and re.match(r"^0[A-Z0-9]{3}$", code):
                continue  # lignes internationales de Londres
            cur = DEVISE.get(txt(x.currency), txt(x.currency))
            s, place, cur = f"{code}.{p[0]}", p[1], cur if cur in ("USD", "EUR", "GBP", "CNY") else p[2]
        # Au Canada « -UN » désigne les parts de fiducies cotées, on les garde.
        if s in have or SERIE.search(s.rpartition(".")[0]) and not s.endswith(("-UN.TO", "-UN.V")):
            continue
        added.setdefault(suf if code else "US", []).append(
            [s, name, place, cur, sector, txt(x.industry), txt(x.country), SIZE.get(txt(x.market_cap), 1), txt(x.website), 0, 0, 0])
        d = cut(txt(x.summary))
        if d:
            desc[s] = d
        have.add(s)
    for twin, main_place in TWINS.items():
        names = {key(r[1]) for r in added.get(main_place, [])}
        codes = {r[0].rpartition(".")[0] for r in added.get(main_place, [])}
        added[twin] = [r for r in added.get(twin, []) if key(r[1]) not in names and r[0].rpartition(".")[0] not in codes]
    for k in sorted(added, key=lambda k: -len(added[k])):
        print(f"{k:4} +{len(added[k])}")
        rows += added[k]
    keep = {r[0] for r in rows}
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
    (ROOT / "catalog.json").write_text("[\n" + ",\n".join(dump(r) for r in rows) + "\n]\n")
    desc_file.write_text("{\n" + ",\n".join(f"{dump(k)}:{dump(v)}" for k, v in desc.items() if k in keep) + "\n}\n")
    print(len(rows), "titres dont", sum(r[4] != "ETF" for r in rows), "actions")


if __name__ == "__main__":
    main(sys.argv[1])
