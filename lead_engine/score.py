"""Plain arithmetic. Each line returned here is shown in the CRM next to the company."""
from datetime import date

def score(c, s, today):
    P, lines = s["points"], []
    def add(part, pts, top, why): lines.append({"part": part, "points": pts, "max": top, "why": why})
    st = c.get("staff"); n = st and st["value"]
    if not n: add("Staff on site", P["staff_unknown"], 20, "Headcount not found")
    else:
        pts = P["staff_100_500"] if 100 <= n <= 500 else P["staff_over_500"] if n > 500 else P["staff_50_99"] if n >= 50 else 0
        if st["scope"] != "site": pts = round(pts * .75)
        add("Staff on site", pts, 20, f"{n} staff ({'this city' if st['scope'] == 'site' else 'company-wide figure, reduced by a quarter'})")
    k = c["canteen"]["value"]; add("Canteen", P["canteen_" + k], 15, {"no": "States it has none", "yes": "Has a canteen", "unknown": "Not mentioned"}[k])
    i = c.get("industry"); add("Industry", P["industry"] if i else 0, 10, i["value"] if i else "Not a listed target industry")
    add("Location", P["location"], 5, "Inside the search radius")
    ad = c.get("office_hr_ad")
    if ad and not ad["date"]:
        add("Office or HR job ad", P["office_hr_ad"] // 2, 15, f"\"{ad['title']}\", on the careers page, no date")
    elif ad:
        age = (today - date.fromisoformat(ad["date"])).days
        fresh = age <= s["job_ad_fresh_days"]
        add("Office or HR job ad", P["office_hr_ad"] if fresh else P["office_hr_ad"] // 2, 15, f"\"{ad['title']}\", {age} days old")
    else: add("Office or HR job ad", 0, 15, "None found")
    add("New or moved office", P["office_move"] if c.get("move") else 0, 10, c["move"]["value"] if c.get("move") else "None found")
    g = c["openings"]; add("Growth", P["growth"] if g >= s["growth_openings"] else 0, 5, f"{g} matching local openings")
    add("Food or benefits", P["food_benefit"] if c.get("food") else 0, 5, c["food"]["value"] if c.get("food") else "Not mentioned")
    p = c.get("contact"); add("Named contact", 0 if not p else P["contact_role"] if p["kind"] == "role" else P["contact_md"], 10, p["role"] if p else "None found")
    have = sum(bool(x) for x in (c.get("website"), c.get("address"), n, i, k != "unknown", p))
    add("Data confidence", round(P["confidence"] * have / 6), 5, f"{have} of 6 fields sourced")
    c["score"], c["score_lines"] = sum(l["points"] for l in lines), lines
    c["signals"] = [x for x, ok in (("Office/HR job ad", ad), ("New or moved office", c.get("move")), ("Growing headcount", g >= s["growth_openings"]), ("Food or benefits mentioned", c.get("food"))) if ok]
    c["list"] = "too small" if n and n < s["min_staff"] else "canteen alternative" if k == "yes" else "target" if n else "check headcount"
    return c
