# Seattle Traffic Atlas

[Explore the map](https://harshil734.github.io/seattle-traffic-analysis/) · [Compare years](https://harshil734.github.io/seattle-traffic-analysis/#compare) · [Read the SQL](analysis.sql)

Seattle measured traffic on **481 street segments** in each of my 2024 and 2025 samples. Only **50** of those segments appeared in both. How much does that change the story?

I built this atlas with Python, SQLite and JavaScript to explore three years of Seattle Department of Transportation (SDOT) vehicle counts. Search for a street, inspect the study dates behind a point, compare weekday and weekend patterns, or download the numbers as CSV.

[![Seattle Traffic Atlas showing the 2025 street map, hourly volumes and busiest segments](overview.png)](https://harshil734.github.io/seattle-traffic-analysis/)

## Did weekday traffic fall?

The average weekday count per sampled segment fell from 9,181 to 7,274 vehicles. When I compared the same streets in both years, most of that gap disappeared.

| Segments included | Sample size | Change in mean weekday volume, 2024 to 2025 |
| --- | ---: | ---: |
| All segments measured each year | 481 per year | −20.8% |
| Measured in both 2024 and 2025 | 50 | −3.0% |
| Measured in 2023, 2024 and 2025 | 24 | +1.9% |

The 24 segments measured all three years skew toward busier streets. Their average weekday count in 2025 was 22,100 vehicles, roughly three times the full sample mean. Even within that group, 14 segments saw increases and 10 did not.

**What I’d recommend** is tracking a consistent set of streets during comparable weeks each year to measure trends. Rotating additional counters through new locations would expand coverage. Reporting those two groups separately would help planners distinguish changes in street use from changes in where they measured.

The samples cannot establish a citywide trend. Count dates, construction and seasonal travel can all affect the comparison. The figures measure vehicle passages. They cannot tell us how many distinct people traveled, how fast they moved or how much delay they experienced.

## How the analysis works

1. **Collect and validate.** [fetch.py](fetch.py) retrieves total-flow studies starting in 2023–2025. The included snapshot contains 2,205 studies and 370,440 hourly values. [build.py](build.py) checks each day's 24 bins against its total and reproduces SDOT's published average weekday traffic within 0.01 vehicles.
2. **Resolve coverage.** I excluded 46 studies in 21 groups that shared a segment and start date because the counts could overlap. One more study lacked a map match. That leaves 2,158 studies across 1,352 distinct segments.
3. **Compute comparable profiles.** [analysis.sql](analysis.sql) excludes holidays, leaving 357,912 hourly values. For each study, it averages weekdays and weekends separately by local hour. It then averages repeat studies within a segment and start year, sums the 24 hourly averages, and gives each segment equal weight in the annual mean.
4. **Compare like locations.** The SQL joins years on SDOT's street segment identifier (`COMPKEY`). The percentage change is the change in the group mean divided by the earlier mean. The [comparison view](https://harshil734.github.io/seattle-traffic-analysis/#compare) lets you switch between the two matched groups.
5. **Map the results.** Each marker approximates the midpoint of the longest mapped street piece for that identifier. The study title gives more detail about the count location. Blank areas indicate missing coverage.

## Reproduce the results

Use Python 3.11+ with SQLite 3.30+ from the repository root. The build uses the standard library and the compressed snapshot in [data](data/). It runs offline.

```sh
python build.py
python -m unittest discover -s tests -v
python -m http.server 8080 --bind 127.0.0.1 --directory docs
```

Open [localhost:8080](http://localhost:8080). The build creates a local `atlas.sqlite` and regenerates the two JSON files in [docs](docs/). Run these queries in the database to check the findings.

```sql
SELECT * FROM annual_summary ORDER BY year;
SELECT * FROM sensitivity ORDER BY sample;
SELECT * FROM rankings WHERE year = '2025' AND position <= 10 ORDER BY position;
```

The optional browser check runs against local files with Playwright. It checks the map, search, filters, chart, responsive layout and exported numbers against SQLite.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/browser_check.py
```

To refresh the inputs, run `python fetch.py` before rebuilding. This replaces the snapshot. City revisions may change the results, so review any differences against the snapshot tests.

## Sources and credits

- SDOT [Traffic Counts by Study](https://data.seattle.gov/Transportation/Traffic-Counts-by-Study/xucb-vzhc) and [Traffic Count Studies by Hour Bins](https://data.seattle.gov/Transportation/Traffic-Count-Studies-by-Hour-Bins/g32r-fjzp)
- City of Seattle [Street Network Database](https://www.arcgis.com/home/item.html?id=783fd63545304bdf9d3c5f2065751614) and [City Council Districts](https://www.arcgis.com/home/item.html?id=63667f8d2b57446da22bafff6398572b)
- [Inter font license](docs/assets/OFL.txt)

Independent portfolio project by [Harshil Shah](https://github.com/harshil734).
