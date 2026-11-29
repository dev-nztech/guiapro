import json,sys
def lum(h):
    h=h.lstrip('#'); r,g,b=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    f=lambda c: c/12.92 if c<=0.03928 else ((c+0.055)/1.055)**2.4
    return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b)
def ratio(a,b):
    la,lb=sorted([lum(a),lum(b)],reverse=True); return (la+0.05)/(lb+0.05)
t=json.load(open(sys.argv[1])); c=t['color']; fail=0
for fg,bg in t['pairs']:
    need=4.5
    if ':' in fg: fg,n=fg.split(':'); need=float(n)
    r=ratio(c[fg],c[bg]); ok=r>=need; fail+=not ok
    print(f"{'OK  ' if ok else 'FAIL'} {fg:24} on {bg:22} {r:5.2f}:1 (min {need})")
print(f"\n{len(t['pairs'])} pares, {fail} falhas"); sys.exit(1 if fail else 0)
