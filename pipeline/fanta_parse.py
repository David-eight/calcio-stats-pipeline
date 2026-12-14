"""Parser delle pagine fantacalcio scaricate da fanta_fetch.py."""
import re, html, unicodedata, difflib

def norm(s):
    s = unicodedata.normalize("NFKD", html.unescape(s or ""))
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    s = s.replace("ø", "o").replace("ß", "ss").replace("ł", "l").replace("đ", "d").replace("ı", "i")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()

def txt(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()

LINK = re.compile(r'href="https://www\.fantacalcio\.it/serie-a/squadre/([a-z0-9-]+)/[^/"]+/(\d+)"[^>]*>\s*<span>([^<]*)</span>')

def quotazioni(h):
    out = {}
    for row in re.findall(r'<tr class="player-row"(.*?)</tr>', h, flags=re.S):
        m = LINK.search(row)
        if not m: continue
        team, fid, name = m.group(1), int(m.group(2)), html.unescape(m.group(3)).strip()
        g = lambda k: (re.search(r'data-col-key="%s">\s*([\d.,-]+)' % k, row) or [None, None])[1]
        role = (re.search(r'data-filter-role-classic="(\w)"', row) or [None, None])[1]
        rm = (re.search(r'data-filter-role-mantra="([\w;|]+)"', row) or [None, None])[1]
        pl = (re.search(r'data-filter-playeds="(\d+)"', row) or [None, None])[1]
        num = lambda v: None if v in (None, "-") else float(v.replace(",", "."))
        out[fid] = dict(n=name, tm=team, r=role, rm=rm, qi=num(g("c_qi")), qa=num(g("c_qa")), fvm=num(g("c_fvm")), pl=int(pl) if pl else None,
                        mfvm=num(g("m_fvm")), mqa=num(g("m_qa")))
    return out

def _grade(v):
    if v is None or v == "": return None
    v = float(v.replace(",", "."))
    return None if v >= 50 else v  # 55 = s.v.

def voti(h, giornata):
    """Ritorna lista di righe voto: dict(g, fid, n, tm, r, v, fv, sv, bonus..., sub, opp, home, gf, ga)."""
    rows = []
    for li in re.findall(r'<li id="team-\d+" class="team-table">(.*?)</table>', h, flags=re.S):
        hdr = re.search(r'<div class="match-score">(.*?)</div>', li, flags=re.S)
        sp = re.findall(r'<span(?: class="([^"]*)")?>([^<]*)</span>', hdr.group(1)) if hdr else []
        if len(sp) < 5: continue
        home_n, hs, away_n, as_ = sp[0][1].strip(), sp[1][1], sp[4][1].strip(), sp[3][1]
        is_home = "current" in sp[0][0]
        tm = (re.search(r'class="team-name team-link[^"]*" href="https://www\.fantacalcio\.it/serie-a/squadre/([a-z0-9-]+)"', li) or [None, None])[1]
        for tr in re.findall(r"<tr>(.*?)</tr>", li, flags=re.S):
            m = LINK.search(tr)
            role = re.search(r'<span class="role" data-value="(\w)"', tr)
            if not m or not role: continue
            pills = re.findall(r'<span class="player-grade([^"]*)" data-value="([^"]*)"></span>\s*<span class="player-fanta-grade" data-value="([^"]*)"', tr)
            if not pills: continue
            cls, v, fv = pills[0]
            b = [float(x.replace(",", ".")) for x in re.findall(r'player-bonus cell (?:bonus|malus)" data-value="([^"]*)"', tr)]
            b = (b + [0] * 8)[:8]
            vv, ff = _grade(v), _grade(fv)
            rows.append(dict(g=giornata, fid=int(m.group(2)), n=html.unescape(m.group(3)).strip(), tm=tm, r=role.group(1),
                             v=vv, fv=ff if vv is not None else None, yc=1 if "yellow" in cls else 0, rc=1 if "red" in cls else 0,
                             gol=b[0], gs=b[1], aut=b[2], rs=b[3], rsb=b[4], rp=b[5], ass=b[6], pom=b[7],
                             sub=1 if "Icona subentrato" in tr else 0, out=1 if "Icona sostituito" in tr else 0,
                             home=1 if is_home else 0, opp_n=away_n if is_home else home_n,
                             gf=int(hs if is_home else as_), ga=int(as_ if is_home else hs)))
    return rows

def fc_probabili(h):
    """Fantacalcio.it: per squadra titolari/panchina con % + liste dettaglio."""
    teams = {}
    cards = re.findall(r'<div class="card team-card[^"]*">(.*?)</ul>\s*(?:<label class="label[^"]*">Panchina</label>\s*<ul class="player-list reserves">(.*?)</ul>)?', h, flags=re.S)
    order = []
    for st, rs in cards:
        name = txt((re.search(r'<h3 class="h6 team-name">(.*?)</h3>', st) or [None, ""])[1])
        form = txt((re.search(r'<div class="h6 team-formation">(.*?)</div>', st) or [None, ""])[1])
        def items(block, kind):
            o = []
            for it in re.findall(r'<li class="player-item[^"]*"[^>]*>(.*?)</li>', block or "", flags=re.S):
                m = LINK.search(it); r = re.search(r'data-value="(\w)"', it); p = re.search(r'aria-valuenow="(\d+)"', it)
                if m: o.append(dict(fid=int(m.group(2)), n=html.unescape(m.group(3)).strip(), tm=m.group(1), r=r.group(1) if r else None, p=int(p.group(1)) if p else None, k=kind))
            return o
        tm = None
        lst = items(st, "T") + items(rs, "P")
        if lst: tm = lst[0]["tm"]
        teams[tm] = dict(n=name, f=form, pl=lst); order.append(tm)
    # dettaglio: sezioni in ordine, 2 content (casa, trasferta) per partita
    det = {}
    secs = re.findall(r'<section class="(ballots|suspendeds|cautioneds|injureds|dubts)">(.*?)</section>', h, flags=re.S)
    k = -1
    for name, body in secs:
        if name == "ballots": k += 1
        conts = re.split(r'<div class="content">', body)[1:]
        for side, c in enumerate(conts[:2]):
            idx = 2 * k + side
            if idx >= len(order): continue
            tm = order[idx]
            d = det.setdefault(tm, dict(ballots=[], suspendeds=[], cautioneds=[], injureds=[], dubts=[]))
            if name == "ballots":
                t = txt(c)
                if "Nessun" not in t and t: d["ballots"].append(t)
            for li in re.findall(r"<li>(.*?)</li>", c, flags=re.S):
                m = LINK.search(li)
                if m: d[name].append(dict(fid=int(m.group(2)), n=html.unescape(m.group(3)).strip(), note=txt((re.search(r'<p class="description">(.*?)</p>', li, flags=re.S) or [None, ""])[1])))
    upd = re.findall(r"Ultimo aggiornamento\s*([\d/]+\s*-\s*[\d:]+)", txt(h))
    return teams, det, order, upd

def sos(h):
    """SOS Fanta: per partita, titolari %, ballottaggi, panchina %, in dubbio, indisponibili."""
    out = []
    for mid, a in re.findall(r'<article\s+id="match-([^"]+)"(.*?)</article>', h, flags=re.S):
        heads = re.findall(r'<h2[^>]*>(.*?)</h2>\s*<span[^>]*>(.*?)</span>', a, flags=re.S)
        tm = [txt(x[0]) for x in heads][:2]; fm = [txt(x[1]) for x in heads][:2]
        when = (re.search(r'<time datetime="([^"]+)"', a) or [None, None])[1]
        secs = re.findall(r'<h3[^>]*>(.*?)</h3>(.*?)(?=<h3|$)', a, flags=re.S)
        rec = dict(id=mid, tm=tm, f=fm, t=when, sec={})
        for title, body in secs:
            title = txt(title); uls = re.findall(r'<ul class="flex flex-col[^"]*">(.*?)</ul>', body, flags=re.S)
            sides = []
            for ul in uls[:2]:
                lst = []
                for li in re.findall(r"<li[^>]*>(.*?)</li>", ul, flags=re.S):
                    pct = [int(x) for x in re.findall(r"(\d+)%", txt(li))]
                    names = re.findall(r'<span class="[^"]*truncate[^"]*">\s*(.*?)\s*</span>', li, flags=re.S)
                    stat = re.findall(r'title="([^"]+)"', li)
                    note = re.findall(r'<span class="text-sm font-medium leading-5[^"]*">(.*?)</span>', li, flags=re.S)
                    nm = txt(names[0]) if names else ""
                    lst.append(dict(n=nm, p=pct, s=stat[0] if stat else None, note=txt(note[0]) if note else None))
                sides.append(lst)
            rec["sec"][title] = sides
        out.append(rec)
    return out

def rigoristi(h):
    """{team_slug: {rig: [fid...], cp: [fid...]}} in ordine di gerarchia."""
    out = {}
    for card in re.split(r'<div id="team-\d+" class="card team-card">', h)[1:]:
        parts = re.split(r"<header(?: class=\"[^\"]*\")?>([^<]+)</header>", card)
        for k in range(1, len(parts) - 1, 2):
            lab = parts[k].strip().lower(); body = parts[k + 1]
            key = "rig" if lab.startswith("rigor") else "cp"
            for m in LINK.finditer(body):
                d = out.setdefault(m.group(1), dict(rig=[], cp=[]))
                if int(m.group(2)) not in d[key]: d[key].append(int(m.group(2)))
    return out
