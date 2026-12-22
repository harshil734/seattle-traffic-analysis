"""Download a reproducible subset of SDOT's public traffic counts."""

import csv
import gzip
import io
import json
import time
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

DATA = Path(__file__).resolve().parent / "data"
CITY = "https://services.arcgis.com/ZOyb2t4B0UYuYNYH/arcgis/rest/services/"
HOURS = [f"hr{i:02}_total" for i in range(1, 25)]


def get(url, params):
    req = Request(
        url + "?" + urlencode(params), headers={"User-Agent": "SeattleTrafficAtlas/1.0"}
    )
    for attempt in range(4):
        try:
            with urlopen(req, timeout=80) as response:
                return response.read().decode("utf-8-sig")
        except OSError:
            if attempt == 3:
                raise
            time.sleep(2**attempt)


def query(resource, sql):
    raw = get(f"https://data.seattle.gov/resource/{resource}.csv", {"$query": sql})
    return list(csv.DictReader(io.StringIO(raw)))


def save(name, rows):
    print(name, len(rows), flush=True)
    with gzip.open(DATA / (name + ".csv.gz"), "wt", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=rows[0].keys(), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def counts():
    studies = query(
        "xucb-vzhc",
        """
        SELECT study_id, title, compkey, start_date, end_date, lane_designation_code_id,
               traffic_flow_dir_id, adt, awdt, study_days, study_weekdays
        WHERE start_date >= '2023-01-01T00:00:00' AND start_date < '2026-01-01T00:00:00'
          AND traffic_flow_dir_id=11 ORDER BY study_id LIMIT 10000""",
    )
    assert len(studies) < 10000
    save("studies", studies)
    daily = []
    for i in range(0, len(studies), 180):
        ids = ",".join(s["study_id"] for s in studies[i : i + 180])
        chunk = query(
            "g32r-fjzp",
            f"""
            SELECT statistic_id,study_id,weekday,holiday_yn,total,{",".join(HOURS)}
            WHERE study_id in ({ids}) ORDER BY statistic_id LIMIT 10000""",
        )
        assert len(chunk) < 10000
        daily.extend(chunk)
    save("daily", daily)


def geography():
    districts = get(
        CITY + "Seattle_City_Council_Districts/FeatureServer/0/query",
        dict(
            f="geojson",
            where="1=1",
            geometryPrecision=5,
            outFields="C_DISTRICT",
            outSR=4326,
            maxAllowableOffset=0.00012,
        ),
    )
    polygons = json.loads(districts)["features"]
    assert len(polygons) == 7
    with gzip.open(DATA / "districts.json.gz", "wt", encoding="utf-8") as f:
        json.dump([p["geometry"] for p in polygons], f, separators=(",", ":"))
    base = CITY + "Street_Network_Database_SND/FeatureServer/0/query"
    params = dict(
        where="1=1",
        f="geojson",
        geometryPrecision=5,
        outSR=4326,
        outFields="OBJECTID,COMPKEY,ARTERIAL_CODE",
        orderByFields="OBJECTID",
        maxAllowableOffset=0.00004,
        resultRecordCount=2000,
    )
    paths = []
    while True:
        chunk = json.loads(get(base, dict(params, resultOffset=len(paths))))
        for feature in chunk["features"]:
            props = feature["properties"]
            paths.append(
                [
                    feature["id"],
                    props["COMPKEY"],
                    props["ARTERIAL_CODE"],
                    feature["geometry"],
                ]
            )
        if not chunk.get("properties", {}).get("exceededTransferLimit"):
            break
    assert len(set(p[0] for p in paths)) == len(paths)
    with gzip.open(DATA / "roads.json.gz", "wt", encoding="utf-8") as f:
        json.dump(paths, f, separators=(",", ":"))
    print("Street features:", len(paths))


if __name__ == "__main__":
    DATA.mkdir(exist_ok=True)
    counts()
    geography()
