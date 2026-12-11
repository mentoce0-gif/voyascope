#!/usr/bin/env python3
"""流星を眺める（/meteors/）の星座線：web/meteors/data/constellations.json を作る（2026-11-28 段階4。オーナー：d3-celestial・星座名は国立天文台）。

出典：
- 星座線：d3-celestial の constellations.lines.json（Copyright (c) 2015, Olaf Frohn。BSD-3-Clause）
  https://github.com/ofrohn/d3-celestial （版を固定：COMMIT）。座標の並びを、ヒッパルコス星表の星（0.05°以内）の番号に直す。
  星表に位置がない星（おおぐま座ξ星 HIP 55203 など）は、d3-celestial の座標のまま（負の番号）
- 星の位置：ESA, 1997, The Hipparcos and Tycho Catalogues, ESA SP-1200（CDS/VizieR I/239 の hip_main。星の点と同じ）
- 星座名：国立天文台「星座名・星座略符一覧（略符順）」 https://www.nao.ac.jp/new-info/constellation2.html
  （「わし（鷲）」→「わし座」。カッコの漢字と黄道星座の＊は外す）
- 放射点のある星座：d3-celestial の constellations.bounds.json（星座の境界。もとは Davenhall & Leggett 1989, VizieR VI/49）で、
  各夜のファイルの放射点（meta.radiant）がどの星座の中かを調べる（境界は作るときだけ使い、ページには載せない）

使い方：python3 -I scripts/gmn/build_constellations.py   （fetch_and_filter.py --auto で夜を作り直したら、これも作り直す）
標準ライブラリだけで動く。
"""
import datetime as dt
import glob
import html
import json
import math
import os
import re
import urllib.request

COMMIT = "7e720a3de062059d4c5400a379146a601d9010e0"  # d3-celestial の版（2026-11-28 に git ls-remote で確認した HEAD）
D3 = f"https://raw.githubusercontent.com/ofrohn/d3-celestial/{COMMIT}/"
NAOJ = "https://www.nao.ac.jp/new-info/constellation2.html"
HIP_URL = ("https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source=I/239/hip_main"
           "&-out=HIP&-out=RAICRS&-out=DEICRS&-out=Vmag&Vmag=%3C9&-out.max=100000")
MATCH_DEG = 0.05
DATA = os.path.join(os.path.dirname(__file__), "..", "..", "web", "meteors", "data")
UA = {"User-Agent": "voyascope-mockup/0.1 (static site; one-off download)"}
BSD = """Copyright (c) 2015, Olaf Frohn
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE."""


def get(url, enc="utf-8"):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=180) as r:
        return r.read().decode(enc, "replace")


def hipparcos():
    hip = {}
    for line in get(HIP_URL).splitlines():
        p = line.split("\t")
        if len(p) >= 4 and p[0].strip().isdigit():
            try:
                hip[int(p[0])] = (float(p[1]), float(p[2]), float(p[3]))
            except ValueError:
                pass
    return hip


def naoj_names():
    t = get(NAOJ, "shift_jis")
    names = {}
    for ab, ja in re.findall(r'<td class="name[24]"[^>]*>([A-Z][A-Za-z]{2})</td><td class="name5?"[^>]*>([^<]+)</td>', t):  # へび座は頭部・尾部の2行（name4・name5）
        ja = re.sub(r"（[^）]*）", "", html.unescape(ja)).replace("＊", "").strip()
        names[ab] = ja + "座"
    return names


def to_b1875(ra, dec):
    """J2000 の赤経・赤緯を B1875 の分点に戻す（IAU 1976 の歳差。星座の境界は B1875 の赤経・赤緯の線で決まっているため）"""
    T = (2405889.258550475 - 2451545.0) / 36525  # B1875.0 の JD から J2000.0 までの世紀（負）
    zeta = math.radians((2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3) / 3600)
    z = math.radians((2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3) / 3600)
    th = math.radians((2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3) / 3600)
    a, d = math.radians(ra), math.radians(dec)
    A = math.cos(d) * math.sin(a + zeta)
    B = math.cos(th) * math.cos(d) * math.cos(a + zeta) - math.sin(th) * math.sin(d)
    C = math.sin(th) * math.cos(d) * math.cos(a + zeta) + math.cos(th) * math.sin(d)
    return (math.degrees(math.atan2(A, B) + z)) % 360, math.degrees(math.asin(max(-1, min(1, C))))


def inside(ra, dec, poly):
    """RA/Dec の点が星座の境界（d3 の経度 -180〜180・緯度）の中か。
    境界の経度を順につなげて連続にし（360°の飛びをなくす）、点の経度をその範囲に合わせてから、ふつうの多角形の中外判定"""
    xs, prev = [], None
    for lon, _ in poly:
        x = lon % 360
        if prev is not None:
            x += 360 * round((prev - x) / 360)
        xs.append(x); prev = x
    if abs(xs[-1] - xs[0]) > 180 or max(xs) - min(xs) >= 359:  # 天の極を囲む境界（こぐま座など）：流星群の放射点はないので扱わない
        return False
    mid = (max(xs) + min(xs)) / 2
    px = ra + 360 * round((mid - ra) / 360)
    pts = list(zip(xs, (lat for _, lat in poly)))
    c = False
    for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1]):
        if (y1 > dec) != (y2 > dec) and px < x1 + (dec - y1) * (x2 - x1) / (y2 - y1):
            c = not c
    return c


def main():
    lines = json.loads(get(D3 + "data/constellations.lines.json"))
    bounds = json.loads(get(D3 + "data/constellations.bounds.json"))
    hip, names = hipparcos(), naoj_names()
    band = {}
    for k, (r, d, m) in hip.items():
        band.setdefault(int(math.floor(d * 10)), []).append((r, d, k))

    def near(lon, lat):
        ra, best = lon % 360, (9.0, None)
        for b in range(int(math.floor(lat * 10)) - 1, int(math.floor(lat * 10)) + 2):
            for r, d, k in band.get(b, ()):
                dd = math.hypot(((r - ra + 180) % 360 - 180) * math.cos(math.radians(lat)), d - lat)
                if dd < best[0]:
                    best = (dd, k)
        return best

    stars, extra, cons, unmatched = {}, {}, [], []
    for f in lines["features"]:
        ab = f["id"]
        out, vecs = [], []
        for seg in f["geometry"]["coordinates"]:
            ids = []
            for lon, lat in seg:
                dd, k = near(lon, lat)
                if dd < MATCH_DEG:
                    stars[k] = [round(hip[k][0], 3), round(hip[k][1], 3)]
                else:  # 星表に位置がない星：d3-celestial の座標のまま
                    key = (round(lon % 360, 3), round(lat, 3))
                    k = next((i for i, v in extra.items() if tuple(v) == key), None)
                    if k is None:
                        k = -(len(extra) + 1); extra[k] = list(key); unmatched.append((ab, key, round(dd, 2)))
                ids.append(k)
                ra, de = math.radians(lon), math.radians(lat)
                vecs.append((math.cos(de) * math.cos(ra), math.cos(de) * math.sin(ra), math.sin(de)))
            out.append(ids)
        x, y, z = (sum(v[i] for v in vecs) for i in range(3))
        n = math.sqrt(x * x + y * y + z * z)
        label = [round(math.degrees(math.atan2(y, x)) % 360, 2), round(math.degrees(math.asin(z / n)), 2)]  # 名前の位置：線の星の平均の向き
        cons.append({"id": ab, "ja": names.get(ab, ab), "lines": out, "label": label})
    missing = [c["id"] for c in cons if c["ja"] == c["id"]]
    if missing:
        raise SystemExit(f"国立天文台の一覧に名前がない：{missing}")

    # 各夜の放射点がどの星座の中か
    radiant_con = {}
    for fp in sorted(glob.glob(os.path.join(DATA, "meteors_*.json"))):
        rad = json.load(open(fp, encoding="utf-8"))["meta"].get("radiant")
        if not rad:
            continue
        # 境界の角の点も放射点も B1875 に戻してから判定（境界の辺は B1875 の赤経・赤緯で直線。J2000 のまま直線でつなぐと境目の近くでずれる）
        r0, d0 = to_b1875(rad["ra"], rad["dec"])
        hit = [b["id"] for b in bounds["features"] for poly in ([b["geometry"]["coordinates"][0]] if b["geometry"]["type"] == "Polygon" else [p[0] for p in b["geometry"]["coordinates"]])
               if inside(r0, d0, [to_b1875(lon % 360, lat) for lon, lat in poly])]
        hit = sorted({re.sub(r"\d$", "", h) for h in hit})  # Ser1・Ser2 は Ser
        if len(hit) != 1:
            raise SystemExit(f"放射点の星座が1つに決まらない：{os.path.basename(fp)} {hit}")
        radiant_con[os.path.basename(fp)] = hit[0]
        print(os.path.basename(fp), rad["code"], rad["ra"], rad["dec"], "→", radiant_con[os.path.basename(fp)])

    doc = {
        "meta": {
            "lines_source": "d3-celestial constellations.lines.json (Olaf Frohn; lines based on the IAU constellation page with modifications by the author)",
            "lines_url": f"https://github.com/ofrohn/d3-celestial/blob/{COMMIT}/data/constellations.lines.json",
            "lines_license": "BSD-3-Clause",
            "lines_license_text": BSD,
            "stars_source": "ESA, 1997, The Hipparcos and Tycho Catalogues, ESA SP-1200 (CDS/VizieR I/239 hip_main), matched within %.2f deg" % MATCH_DEG,
            "names_source": NAOJ,
            "bounds_source": f"https://github.com/ofrohn/d3-celestial/blob/{COMMIT}/data/constellations.bounds.json (used only to find the constellation of each radiant)",
            "extra_note": "negative ids = stars without a Hipparcos position (coordinates from d3-celestial)",
            "built_at_utc": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        },
        "stars": {str(k): v for k, v in sorted(stars.items())},
        "extra": {str(k): v for k, v in extra.items()},
        "cons": cons,
        "radiant_con": radiant_con,
    }
    out = os.path.join(DATA, "constellations.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(cons)} 星座・{len(stars)} 星・星表にない点 {unmatched} → {os.path.relpath(out)}")


if __name__ == "__main__":
    main()
