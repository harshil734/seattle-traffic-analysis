"""Regression checks for the included SDOT snapshot. Run build.py first."""

import json
import sqlite3
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class AtlasTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        path = (ROOT / "atlas.sqlite").as_uri()
        cls.db = sqlite3.connect(path + "?mode=ro", uri=True)
        cls.addClassCleanup(cls.db.close)

    def test_coverage(self):
        for table, count in (
            ("studies", 2205),
            ("hours", 370440),
            ("eligible", 2158),
            ("profiles", 1458 * 24),
            ("matched", 24 * 3),
        ):
            with self.subTest(table=table):
                self.assertEqual(
                    self.db.execute(f"SELECT count(*) FROM {table}").fetchone()[0],
                    count,
                )
        self.assertEqual(
            self.db.execute("SELECT count(DISTINCT segment) FROM eligible").fetchone()[
                0
            ],
            1352,
        )
        self.assertEqual(
            self.db.execute("""SELECT count(*) FROM hours JOIN eligible ON id=study_id
                                         WHERE holiday='N'""").fetchone()[0],
            357912,
        )

    def test_exclusions(self):
        self.assertEqual(
            self.db.execute("""
            SELECT count(*), sum(n) FROM (
                SELECT count(*) n FROM studies GROUP BY segment, started HAVING count(*) > 1
            )""").fetchone(),
            (21, 46),
        )
        self.assertEqual(
            self.db.execute("""
            SELECT count(*) FROM eligible e JOIN studies s ON s.id=e.id
            WHERE NOT s.mapped OR EXISTS (SELECT 1 FROM studies b
                WHERE b.segment=e.segment AND b.started=e.started AND b.id!=e.id)
            """).fetchone()[0],
            0,
        )

    def test_annual_means(self):
        results = self.db.execute("""SELECT year, segments, round(weekday_mean,2),
            round(weekend_mean,2) FROM annual_summary ORDER BY year""").fetchall()
        self.assertEqual(
            results,
            [
                ("2023", 496, 8356.89, 6866.29),
                ("2024", 481, 9180.59, 7598.06),
                ("2025", 481, 7274.15, 6058.97),
            ],
        )

    def test_same_streets_comparisons(self):
        results = self.db.execute("""SELECT sample, segments, higher, round(change_pct,1)
            FROM sensitivity ORDER BY sample""").fetchall()
        self.assertEqual(results, [("2023-25", 24, 14, 1.9), ("2024-25", 50, 19, -3.0)])

    def test_all_hourly_web_values(self):
        data = json.loads((ROOT / "docs/traffic.json").read_text(encoding="utf-8"))
        expected = {
            (year, key, hour): (wd, we)
            for year, key, hour, wd, we in self.db.execute("SELECT * FROM profiles")
        }
        for year, records in data.items():
            for record in records:
                self.assertEqual(len(record["wd"]), 24)
                self.assertEqual(len(record["we"]), 24)
                for hour, (wd, we) in enumerate(zip(record["wd"], record["we"])):
                    a, b = expected.pop((year, record["key"], hour))
                    self.assertAlmostEqual(a, wd, delta=0.000001)
                    self.assertAlmostEqual(b, we, delta=0.000001)
        self.assertFalse(expected)
