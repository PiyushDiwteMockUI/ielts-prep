#!/usr/bin/env python3
"""Checks content files against SPEC.md. Usage: validate.py data/exams/exam-01.json | data/lessons.json | data/drills.json"""
import json, re, sys
errs = []
def err(m): errs.append(m)
def wc(t): return len(re.findall(r"[A-Za-z0-9'’-]+", t or ""))
LIMITS = [("ONE WORD ONLY",1,0),("ONE WORD AND/OR A NUMBER",1,1),("NO MORE THAN TWO WORDS AND/OR A NUMBER",2,1),("NO MORE THAN TWO WORDS",2,0),("NO MORE THAN THREE WORDS AND/OR A NUMBER",3,1),("NO MORE THAN THREE WORDS",3,0),("A NUMBER",0,1)]
def limit(wl):
    for k,w,n in LIMITS:
        if k in (wl or "").upper(): return w,n
    return None
def norm(t): return re.sub(r"\s+"," ",re.sub(r"[^a-z0-9 ]"," ",t.lower().replace("’","'").replace("'",""))).strip()
def check_groups(groups, where, source=None):
    nums=[]
    for gi,g in enumerate(groups):
        t=g.get("type"); w=f"{where} group {gi+1} ({t})"
        if t not in ("mcq","multi","tfng","ynng","gap","match"): err(f"{w}: unknown type"); continue
        if not g.get("instructions"): err(f"{w}: no instructions")
        if t=="gap":
            lim=limit(g.get("wordLimit"))
            if not lim: err(f"{w}: wordLimit missing or not recognised")
            if g.get("layout") not in ("notes","sentences","summary","short","table","flow"): err(f"{w}: bad layout")
            ns_=[it.get("n") for it in g.get("items",[])]
            if g.get("layout")=="table":
                tb=g.get("table") or {}; cells=" ".join(c for r in tb.get("rows",[]) for c in r)
                if not tb.get("headers") or any(len(r)!=len(tb["headers"]) for r in tb.get("rows",[])): err(f"{w}: table needs headers and rows of equal width")
                if sorted(int(x) for x in re.findall(r"\{(\d+)\}",cells))!=sorted(ns_): err(f"{w}: table cells must contain each question once as {{n}}")
            if g.get("layout")=="flow":
                steps=" ".join(g.get("steps") or [])
                if sorted(int(x) for x in re.findall(r"\{(\d+)\}",steps))!=sorted(ns_): err(f"{w}: flow steps must contain each question once as {{n}}")
        if t=="match":
            keys=[o.get("key") for o in g.get("options",[])]
            if len(keys)<2: err(f"{w}: options missing")
        for it in g.get("items",[]):
            n=it.get("n"); ns=n if isinstance(n,list) else [n]; nums+=ns
            if not it.get("why"): err(f"{w} q{n}: no why")
            if t=="mcq":
                letters=[o[:1] for o in it.get("options",[])]
                if it.get("answer") not in letters: err(f"{w} q{n}: answer not in options")
                if len(letters)<3: err(f"{w} q{n}: needs 3+ options")
            elif t=="multi":
                letters=[o[:1] for o in it.get("options",[])]
                if not isinstance(n,list) or len(n)!=2 or len(it.get("answers",[]))!=2 or any(a not in letters for a in it.get("answers",[])): err(f"{w} q{n}: multi needs n:[a,b], 2 answers in options")
            elif t=="tfng":
                if it.get("answer") not in ("TRUE","FALSE","NOT GIVEN"): err(f"{w} q{n}: bad answer")
            elif t=="ynng":
                if it.get("answer") not in ("YES","NO","NOT GIVEN"): err(f"{w} q{n}: bad answer")
            elif t=="match":
                if it.get("answer") not in keys: err(f"{w} q{n}: answer not an option key")
            elif t=="gap":
                ans=it.get("answers") or []
                if not ans: err(f"{w} q{n}: no answers")
                if g.get("layout") not in ("table","flow") and ("before" not in it or "after" not in it): err(f"{w} q{n}: needs before and after")
                for a in ans:
                    words=[x for x in norm(a).split() if not x.isdigit()]; numsN=[x for x in norm(a).split() if x.isdigit()]
                    if lim and (len(words)>lim[0] or len(numsN)>lim[1]) and not (lim[0]==0 and not numsN and len(words)<=3):
                        err(f"{w} q{n}: answer '{a}' breaks limit {g.get('wordLimit')}")
                if source is not None and ans and not any(norm(a) in source for a in ans):
                    err(f"{w} q{n}: no accepted answer appears word for word in the text ('{ans[0]}')")
    return nums
def exam(d):
    L=d.get("listening",{}).get("parts",[])
    if len(L)!=4: err("listening: need 4 parts")
    allL=[]; accents=set()
    for p in L:
        text=" ".join(x.get("t","") for x in p.get("script",[])); n=wc(text); accents.add(p.get("accent"))
        if not 600<=n<=950: err(f"listening part {p.get('part')}: script {n} words (650-900)")
        if not p.get("context"): err(f"listening part {p.get('part')}: no context")
        ids={s.get("id") for s in p.get("speakers",[])}
        if any(x.get("s") not in ids for x in p.get("script",[])): err(f"listening part {p.get('part')}: script uses unknown speaker")
        nums=check_groups(p.get("groups",[]), f"listening part {p.get('part')}", norm(text))
        if len(nums)!=10: err(f"listening part {p.get('part')}: {len(nums)} questions (10)")
        allL+=nums
    if allL!=list(range(1,41)): err(f"listening numbering not 1..40 in order: {allL}")
    if len(accents-{None})<3: err("listening: use all three accents")
    R=d.get("reading",{}).get("passages",[])
    if len(R)!=3: err("reading: need 3 passages")
    allR=[]; want=[13,13,14]; types=set()
    for i,p in enumerate(R):
        text=" ".join(x.get("text","") for x in p.get("paragraphs",[])); n=wc(text)
        if not 720<=n<=1000: err(f"reading passage {i+1}: {n} words (750-950)")
        for g in p.get("groups",[]): types.add(g.get("type"))
        nums=check_groups(p.get("groups",[]), f"reading passage {i+1}", norm(text))
        if i<3 and len(nums)!=want[i]: err(f"reading passage {i+1}: {len(nums)} questions ({want[i]})")
        allR+=nums
    if allR!=list(range(1,41)): err(f"reading numbering not 1..40 in order: {allR}")
    for t in ("tfng","ynng","gap","match","mcq"):
        if t not in types: err(f"reading: no {t} group in the exam")
    W=d.get("writing",{})
    t1=W.get("task1",{}); t2=W.get("task2",{})
    c=t1.get("chart",{})
    if c.get("type") not in ("bar","line","pie","table"): err("task1: bad chart type")
    for s in c.get("series",[]):
        if len(s.get("values",[]))!=len(c.get("categories",[])): err(f"task1 chart: series {s.get('name')} length mismatch")
    if c.get("type")=="pie":
        for s in c.get("series",[]):
            if abs(sum(s["values"])-100)>0.5: err(f"task1 pie {s.get('name')} sums to {sum(s['values'])}")
    if not 150<=wc(t1.get("model"))<=200: err(f"task1 model {wc(t1.get('model'))} words (160-190)")
    if not 250<=wc(t2.get("model"))<=310: err(f"task2 model {wc(t2.get('model'))} words (260-300)")
    for k,t in (("task1",t1),("task2",t2)):
        if not t.get("prompt") or len(t.get("modelNotes",[]))<4: err(f"{k}: prompt or modelNotes missing")
    S=d.get("speaking",{})
    if not 8<=len(S.get("part1",[]))<=10: err("speaking part1: 8-10 questions")
    if not 5<=len(S.get("part3",[]))<=6: err("speaking part3: 5-6 questions")
    p2=S.get("part2",{})
    if len(p2.get("points",[]))!=4 or not 200<=wc(p2.get("sample"))<=280: err(f"speaking part2: 4 points and 220-260 word sample (has {wc(p2.get('sample'))})")
    for q in S.get("part1",[])+S.get("part3",[]):
        if not q.get("q") or not q.get("sample"): err("speaking: q or sample missing")
def lessons(d):
    ids=set()
    for l in d.get("lessons",[]):
        w=f"lesson {l.get('id')}"
        if l.get("id") in ids: err(f"{w}: duplicate id")
        ids.add(l.get("id"))
        if l.get("skill") not in ("listening","reading","writing","speaking","exam"): err(f"{w}: bad skill")
        kinds=[b.get("type") for b in l.get("blocks",[])]
        for need in ("example","tips","infographic"):
            if need not in kinds: err(f"{w}: no {need} block")
        if l.get("skill") in ("listening","reading") and "practice" not in kinds: err(f"{w}: no practice block")
        for b in l.get("blocks",[]):
            if b.get("type") not in ("p","h","tips","example","infographic","practice"): err(f"{w}: unknown block {b.get('type')}")
            if b.get("type")=="infographic" and b.get("kind") not in ("steps","split","stack","compare"): err(f"{w}: bad infographic kind")
            if b.get("type")=="practice":
                src=b.get("passage") or b.get("script")
                nums=check_groups(b.get("groups",[]), w, norm(src) if src else None)
                if not 5<=len(nums)<=10: err(f"{w}: practice has {len(nums)} questions (5-10)")
        if re.search(r"<[a-z/]|\*\*", json.dumps(l)): err(f"{w}: contains HTML or markdown")
def drills(d):
    ids=set()
    for x in d.get("drills",[]):
        w=f"drill {x.get('id')}"
        if x.get("id") in ids: err(f"{w}: duplicate id")
        ids.add(x.get("id"))
        if x.get("cat") not in ("vocab","collocation","paraphrase","grammar","spelling") or x.get("level") not in (1,2,3): err(f"{w}: bad cat or level")
        if x.get("cat")=="spelling":
            if not x.get("say") or x.get("answer")!=x.get("say") or not x.get("hint"): err(f"{w}: spelling needs say, hint, answer==say")
        elif len(x.get("options",[]))!=4 or x.get("answer") not in (0,1,2,3) or not x.get("why") or len(set(x["options"]))!=4: err(f"{w}: needs 4 distinct options, answer 0-3, why")
for path in sys.argv[1:]:
    d=json.load(open(path))
    if "listening" in d: exam(d)
    elif "lessons" in d: lessons(d)
    elif "drills" in d: drills(d)
    else: err(f"{path}: unknown file")
    print(("PASS " if not errs else f"FAIL ({len(errs)}) ")+path)
    for e in errs: print("  -",e)
    if errs: sys.exit(1)
