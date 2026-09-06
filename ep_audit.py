import os, re
root = r"D:\repositories\Quant-Nanggroe-AI-worktree\dashboard\src"
pat = re.compile(r"""(?:apiRequest(?:<[^>]*>)?|fetch)\(\s*[`'"]([^`'"]+)""")
hits = {}
for dp, dn, fn in os.walk(root):
    if "__tests__" in dp:
        continue
    for f in fn:
        if not (f.endswith(".tsx") or (f.endswith(".ts") and "__tests__" not in dp)):
            continue
        if "__tests__" in f:
            continue
        fp = os.path.join(dp, f)
        try:
            txt = open(fp, encoding="utf-8", errors="ignore").read()
        except Exception:
            continue
        for m in pat.finditer(txt):
            url = m.group(1)
            if url.startswith("/api/"):
                norm = re.sub(r"\$\{[^}]*\}", "{id}", url).split("?")[0]
                hits.setdefault(norm, []).append(
                    os.path.relpath(fp, root) + ":" + str(txt[:m.start()].count("\n") + 1))
for k in sorted(hits):
    print(k, "<-", "; ".join(hits[k][:2]))
print("TOTAL:", len(hits))
