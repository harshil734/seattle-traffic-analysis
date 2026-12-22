import csv
import mimetypes
import os
import sqlite3
import sys
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

base = Path.cwd() / "docs"

p = sync_playwright().start()
browser = p.chromium.launch(executable_path=os.getenv("CHROME_PATH"), headless=True)
page = browser.new_page(viewport={"width": 1440, "height": 930})
errors = []
page.on("pageerror", lambda e: errors.append(str(e)))
page.on("console", lambda msg: print(msg.text) if msg.type == "error" else None)


def handle(route):
    path = urlsplit(route.request.url).path.strip("/") or "index.html"
    f = (base / path).resolve()
    if not f.is_file() or not f.is_relative_to(base):
        return route.abort()
    mime = "text/javascript" if path.endswith(".js") else mimetypes.guess_type(path)[0]
    route.fulfill(path=str(f), content_type=mime)


if len(sys.argv) == 1:
    page.route("**/*", handle)
page.goto(sys.argv[1] if len(sys.argv) > 1 else "https://local.test/")
page.set_default_timeout(5000)
page.wait_for_selector("#list .street", timeout=15000)
page.wait_for_timeout(300)


def check_viewport(name, w, h):
    page.set_viewport_size({"width": w, "height": h})
    page.wait_for_timeout(400)
    assert page.evaluate("document.documentElement.scrollWidth") == w
    print(name, page.evaluate("document.documentElement.scrollWidth"))


check_viewport("atlas", 1440, 930)
check_viewport("mobile", 390, 840)

db = sqlite3.connect("file:atlas.sqlite?mode=ro", uri=True)


def read(selector):
    return page.locator(selector).first.inner_text()


def click(selector):
    page.locator(selector).first.click()


def export(selector):
    with page.expect_download() as d:
        click(selector)
    with d.value.path().open(encoding="utf8", newline="") as f:
        return list(csv.DictReader(f))


for width in [320, 375, 768, 954, 1080, 1440]:
    page.set_viewport_size({"width": width, "height": 920})
    page.wait_for_timeout(150)
    assert page.evaluate("document.documentElement.scrollWidth") == width
for year in ["2023", "2024", "2025"]:
    page.select_option("#year", year)
    exp = export("#export")
    totals = db.execute(
        "select segment,weekday,weekend from rankings where year=? order by position",
        (year,),
    ).fetchall()
    assert len(exp) == len(totals)
    for row, (key, wd, we) in zip(exp, totals):
        assert int(row["segment"]) == key
        assert abs(float(row["weekday_mean"]) - wd) < 0.0051
        assert abs(float(row["weekend_mean"]) - we) < 0.0051
    for key in ["weekday", "weekend"]:
        n = sum(float(row[key + "_mean"]) for row in exp) / len(exp)
        assert f"{n:,.0f}" in read("#metrics")
    print("All segment totals reconciled:", year, len(exp))
page.locator("#chart").focus()
page.keyboard.press("ArrowLeft")
assert "Weekday" in read("#chartTip")
click("#next")
click("#previous")
click("#direction")
assert read("#rankings h2") == "Quietest segments"
click("#direction")
click("[data-kind=we]")
click("[data-kind=wd]")
click("#plus")
click("#home")
point = page.evaluate("() => { const m=markers[markers.length-1];return [m.x,m.y] }")
page.locator("#canvas").click(position=dict(x=point[0], y=point[1]))
assert "West Seattle" in read("#title")
assert len(export("#export")) == 24
click("#back")
page.fill("#query", "ballard bridge")
page.keyboard.press("Enter")
assert "Ballard" in read("#title")
check_viewport("segment", 1320, 840)
click("#back")
click("#method")
page.keyboard.press("Escape")
click("#compareLink")
page.wait_for_selector("#matched tr")
check_viewport("compare", 1320, 860)
assert len(export("#exportMatched")) == 24
assert "+1.9%" in read("#takeaway")
page.select_option("#cohort", "two")
assert len(export("#exportMatched")) == 50
assert "3.0%" in read("#takeaway")
assert page.locator("#matched tr").count() == 50
click("#matched button")
page.wait_for_selector("#evidence:visible")
assert "West Seattle" in read("#title")
assert not errors, errors
print(
    "Passed map, chart, street profile, search, sorting, navigation and download checks"
)
browser.close()
p.stop()
