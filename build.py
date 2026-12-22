"""Build the SQLite analysis and compact web data from the repository snapshot."""

import csv
import gzip
import json
import math
import sqlite3
from collections import defaultdict

from fetch import DATA, HOURS

ROOT = DATA.parent
DOCS = ROOT / "docs"


def read(name):
    with gzip.open(DATA / (name + ".csv.gz"), "rt", encoding="utf-8") as src:
        return list(csv.DictReader(src))


def geometry():
    # Fixed local equirectangular projection. Heights and widths are in map units.
    def project(point):
        lon, lat = point
        return [round((lon + 122.34) * 3370, 1), round((47.61 - lat) * 5000, 1)]

    with gzip.open(DATA / "districts.json.gz") as src:
        land = []
        for shape in json.load(src):
            polygons = shape["coordinates"]
            if shape["type"] == "Polygon":
                polygons = [polygons]
            for poly in polygons:
                land.append([[project(p) for p in ring] for ring in poly])
    roads = [[], [], []]
    locations = {}
    with gzip.open(DATA / "roads.json.gz") as src:
        for _, key, code, line in json.load(src):
            if not line or line["type"] != "LineString":
                continue
            path = [project(p) for p in line["coordinates"]]
            layer = 2 if code in (4, 5) else int(code == 1)
            roads[layer].append(path)
            if not key:
                continue
            # Some SDOT keys have several polyline pieces. Approximate the
            # counter location by the midpoint along the longest piece.
            lengths = [math.dist(a, b) for a, b in zip(path, path[1:])]
            length = sum(lengths)
            if not length or (key in locations and locations[key][0] >= length):
                continue
            remaining = length / 2
            for i, part in enumerate(lengths):
                if part and remaining <= part:
                    point = [
                        round(a + (b - a) * remaining / part, 1)
                        for a, b in zip(path[i], path[i + 1])
                    ]
                    locations[key] = (length, point)
                    break
                remaining -= part

    def svg(path):
        return "M" + " ".join(f"{x:g},{y:g}" for x, y in path)

    paths = ["".join(svg(ring) + "Z" for poly in land for ring in poly)]
    paths.extend("".join(map(svg, layer)) for layer in roads)
    (DOCS / "map.json").write_text(
        json.dumps(paths, separators=(",", ":")), encoding="utf-8"
    )
    return locations


def load(db, locations):
    studies = read("studies")
    daily = read("daily")
    db.executescript("""
      CREATE TABLE studies(id INTEGER PRIMARY KEY, segment INTEGER, started TEXT,
        location TEXT, mapped INTEGER, awdt REAL);
      CREATE TABLE hours(study_id INTEGER REFERENCES studies(id), dow INTEGER,
        holiday TEXT, hour INTEGER, volume INTEGER,
        PRIMARY KEY(study_id,dow,hour)) WITHOUT ROWID;
    """)
    for s in studies:
        assert s["traffic_flow_dir_id"] == "11" and s["lane_designation_code_id"] == "1"
        key = int(s["compkey"])
        db.execute(
            "INSERT INTO studies VALUES(?,?,?,?,?,?)",
            (
                int(s["study_id"]),
                key,
                s["start_date"][:10],
                s["title"].split(";")[0],
                int(key in locations),
                float(s["awdt"]),
            ),
        )
    for row in daily:
        cells = [int(row[field]) for field in HOURS]
        dow = int(row["weekday"])
        assert min(cells) >= 0 and sum(cells) == int(row["total"])
        assert 1 <= dow <= 7 and row["holiday_yn"] in ("N", "Y")
        db.executemany(
            "INSERT INTO hours VALUES(?,?,?,?,?)",
            [
                (int(row["study_id"]), dow, row["holiday_yn"], h, n)
                for h, n in enumerate(cells)
            ],
        )
    assert len(daily) == 7 * len(studies)
    # Test the weekday convention against the agency's published average.
    errors = db.execute("""
        SELECT count(*) FROM (
          SELECT id FROM studies JOIN hours ON id=study_id
          WHERE holiday='N' AND dow BETWEEN 2 AND 6 GROUP BY id
          HAVING abs(sum(volume)*24.0/count(*) - awdt) > 0.01
        )""").fetchone()[0]
    assert not errors, "Published weekday averages do not match"
    db.executescript((ROOT / "analysis.sql").read_text(encoding="utf-8"))


def publish(db, locations):
    index = {}
    for year, key, title, started, study in db.execute(
        "SELECT year,segment,location,started,id FROM eligible ORDER BY started,id"
    ):
        item = index.setdefault(
            (year, key),
            dict(key=key, point=locations[key][1], studies=[], wd=[], we=[]),
        )
        item["label"] = title
        item["studies"].append([started, study])
    for year, key, hour, wd, we in db.execute(
        "SELECT * FROM profiles ORDER BY year, segment, hour"
    ):
        item = index[year, key]
        assert hour == len(item["wd"]) and wd is not None and we is not None
        item["wd"].append(round(wd, 6))
        item["we"].append(round(we, 6))
    years = defaultdict(list)
    for (year, key), record in index.items():
        assert len(record["wd"]) == 24
        years[year].append(record)
    (DOCS / "traffic.json").write_text(
        json.dumps(years, separators=(",", ":")), encoding="utf-8"
    )
    for query in (
        "SELECT * FROM annual_summary",
        "SELECT year,count(*),avg(weekday),avg(weekend) FROM matched GROUP BY year",
        "SELECT year,count(*) FROM eligible GROUP BY year",
        "SELECT count(*),sum(holiday='N') FROM hours JOIN eligible ON id=study_id",
        "SELECT count(distinct segment) FROM eligible",
        "SELECT count(*) FROM studies WHERE mapped=0",
        "SELECT min(weekday),max(weekday) FROM totals",
    ):
        print(query, db.execute(query).fetchall())
    for y, items in years.items():
        print(
            y,
            [
                (min(t["point"][i] for t in items), max(t["point"][i] for t in items))
                for i in range(2)
            ],
        )
        print(sorted([(sum(t["wd"]), t["label"]) for t in items], reverse=True)[:5])
        for col in ["wd", "we"]:
            avgs = [sum(t[col][h] for t in items) / len(items) for h in range(24)]
            print(col, avgs.index(max(avgs)), max(avgs))


def main():
    temp = ROOT / "atlas.tmp"
    temp.unlink(missing_ok=True)
    db = sqlite3.connect(temp)
    db.execute("PRAGMA foreign_keys=ON")
    try:
        locations = geometry()
        load(db, locations)
        publish(db, locations)
        db.commit()
    finally:
        db.close()
    temp.replace(ROOT / "atlas.sqlite")


if __name__ == "__main__":
    main()
