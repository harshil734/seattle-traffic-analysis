-- Run by build.py after validating the study and day records.
-- A row in eligible is a combined-direction study with an unambiguous start.
CREATE VIEW eligible AS
WITH flagged AS (
    SELECT *, count(*) OVER (PARTITION BY segment, started) AS same_day
    FROM studies
)
SELECT id, segment, started, substr(started,1,4) AS year, location
FROM flagged WHERE same_day=1 AND mapped=1;

-- First calculate a weekday and a weekend profile for each study.
-- Hour 0 is SDOT's HR01_TOTAL, which starts at midnight local time.
CREATE TABLE study_hours AS
SELECT e.year, e.segment, e.id, h.hour,
       avg(h.volume) FILTER (WHERE h.dow BETWEEN 2 AND 6) AS weekday,
       avg(h.volume) FILTER (WHERE h.dow IN (1,7)) AS weekend
FROM eligible AS e JOIN hours AS h ON e.id=h.study_id
WHERE h.holiday='N'
GROUP BY e.year, e.segment, e.id, h.hour;

-- Repeat studies contribute equally inside a segment and year.
CREATE TABLE profiles AS
SELECT year, segment, hour, avg(weekday) AS weekday, avg(weekend) AS weekend
FROM study_hours GROUP BY year, segment, hour;

CREATE VIEW totals AS
SELECT year, segment, sum(weekday) AS weekday, sum(weekend) AS weekend
FROM profiles GROUP BY year, segment;

CREATE VIEW rankings AS
SELECT *, row_number() OVER (PARTITION BY year ORDER BY weekday DESC, segment) AS position
FROM totals;

-- Changing coverage makes a comparison of unmatched years misleading.
CREATE VIEW matched AS
SELECT year, segment, weekday, weekend FROM totals
WHERE segment IN (SELECT segment FROM totals GROUP BY segment HAVING count(*)=3);

CREATE VIEW annual_summary AS
SELECT year, count(*) AS segments, avg(weekday) AS weekday_mean,
       avg(weekend) AS weekend_mean,
       100.0 * (avg(weekend)/avg(weekday)-1) AS weekend_change_pct
FROM totals GROUP BY year;

-- Sensitivity to the choice of matched locations, 2024 to 2025.
CREATE VIEW sensitivity AS
WITH pairs AS (
  SELECT a.segment, a.weekday AS before_volume, b.weekday AS after_volume,
         EXISTS (SELECT 1 FROM totals c WHERE c.segment=a.segment AND c.year='2023') AS earlier
  FROM totals a JOIN totals b ON a.segment=b.segment
  WHERE a.year='2024' AND b.year='2025'
), samples AS (
  SELECT '2024-25' AS sample, * FROM pairs
  UNION ALL
  SELECT '2023-25', * FROM pairs WHERE earlier
)
SELECT sample, count(*) AS segments, sum(after_volume>before_volume) AS higher,
       100.0 * (avg(after_volume)/avg(before_volume)-1) AS change_pct
FROM samples GROUP BY sample;
