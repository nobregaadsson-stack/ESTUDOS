import sys
src, dst = sys.argv[1], sys.argv[2]
out=[]
for l in open(src,encoding='utf-8').read().strip().split("\n"):
    l=l.strip()
    if not l: continue
    i,s,a=l.split(" ",2); out.append(f"{i}|{s}|{a}")
open(dst,'w',encoding='utf-8').write("\n".join(out)+"\n")
