from creative_engine import render, learn
def test_batch():
    b = list(render.briefs()); assert len(b) == 30 and len({x["angle"] for x in b}) >= 10 and len({x["format"] for x in b}) >= 3 and all(not render.check(x) for x in b)
def test_check_blocks_invented_proof():
    b = dict(next(render.briefs())); b["body"] = ("Kunden wie Siemens geben 5 Sterne", ""); assert render.check(b)
def test_loop():
    r = lambda i, s, v, c, l: dict(id=i, spend=s, impressions=v, clicks=c, leads=l); made = [dict(id=1, angle="A", persona="HR", format="static"), dict(id=2, angle="B", persona="CEO", format="video")]
    out, nxt = learn.learn([r(1, 200, 5000, 50, 2), r(2, 400, 9000, 90, 0)], made); assert [o["decision"] for o in out] == ["scale", "stop"] and nxt and all(n["angle"] == "A" for n in nxt)
    assert learn.decide(r(1, 20, 200, 0, 0))[0] == "wait"
