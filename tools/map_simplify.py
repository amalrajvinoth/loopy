#!/usr/bin/env python3
"""Simplify the Where Is It? map outlines in geography/where-is-it/data.js (Douglas-Peucker).

Shared borders stay identical on both sides: each ring is cut where the set of countries sharing a point
changes, and each piece is simplified once, in one direction, for every country that has it.
Run:   python3 tools/map_simplify.py geography/where-is-it/data.js 1.5 -w   (1.5 map units; without -w it only reports)
"""
import re, sys, gzip
path=sys.argv[1]; tol=float(sys.argv[2]); write='-w' in sys.argv
src=open(path).read()
ENTRY=re.compile(r'(\[\s*"[A-Z0-9]+","[a-z]+",)"([^"]+)"\]')
def parse(d):
    out=[]
    for part in re.findall(r'M[^M]*',d):
        closed=part.rstrip().endswith('z'); n=list(map(int,re.findall(r'-?\d+',part.rstrip().rstrip('z'))))
        x,y=n[0],n[1]; pts=[(x,y)]
        for i in range(2,len(n),2): x+=n[i]; y+=n[i+1]; pts.append((x,y))
        if closed and len(pts)>1 and pts[-1]==pts[0]: pts.pop()
        out.append((pts,closed))
    return out
entries=[(m.group(1),parse(m.group(2))) for m in ENTRY.finditer(src)]
owners={}
for ei,(_,rings) in enumerate(entries):
    for ri,(pts,_) in enumerate(rings):
        for p in pts: owners.setdefault(p,set()).add((ei,ri))
def dp(pts):
    if len(pts)<3: return pts
    keep=[False]*len(pts); keep[0]=keep[-1]=True; st=[(0,len(pts)-1)]
    while st:
        a,b=st.pop(); ax,ay=pts[a]; bx,by=pts[b]; dx,dy=bx-ax,by-ay; L=(dx*dx+dy*dy)**.5
        md,mi=-1,-1
        for i in range(a+1,b):
            px,py=pts[i]; d=abs(dy*(px-ax)-dx*(py-ay))/L if L else ((px-ax)**2+(py-ay)**2)**.5
            if d>md: md,mi=d,i
        if md>tol: keep[mi]=True; st+=[(a,mi),(mi,b)]
    return [p for p,k in zip(pts,keep) if k]
cache={}
def chain_s(ch):
    key=tuple(ch); rk=tuple(reversed(ch))
    if key in cache: return cache[key]
    if rk in cache: return list(reversed(cache[rk]))
    canon=list(key) if key<=rk else list(rk)
    r=dp(canon); cache[tuple(canon)]=r
    return r if list(key)==canon else list(reversed(r))
def local_junc(pts):
    n=len(pts); o=[frozenset(owners[p]) for p in pts]
    junc=[i for i in range(n) if o[i]!=o[i-1] or o[i]!=o[(i+1)%n]]
    if not junc:
        # whole ring has one owner set: split at the lexicographically smallest point and its farthest point
        s=min(range(n),key=lambda i:pts[i]); f=max(range(n),key=lambda i:(pts[i][0]-pts[s][0])**2+(pts[i][1]-pts[s][1])**2)
        junc=[s,f]
    return {pts[i] for i in junc}
# Junctions are global: a point that is a junction for one ring is one for every ring that has it,
# so both sides of a shared border are cut at the same points and simplify to the same chain.
JUNC=set()
for _,rings in entries:
    for pts,_ in rings:
        if len(pts)>4: JUNC|=local_junc(pts)
def ring_s(pts):
    n=len(pts)
    if n<=4: return pts
    junc=[i for i in range(n) if pts[i] in JUNC]
    out=[]
    for k,j in enumerate(junc):
        e=junc[(k+1)%len(junc)]
        ch=[pts[(j+t)%n] for t in range(((e-j)%n or n)+1)]
        out+=chain_s(ch)[:-1]
    return out if len(out)>=3 else pts
def enc(rings):
    s=''
    for pts,closed in rings:
        x,y=pts[0]; s+=f'M{x} {y}'; body=''
        for px,py in pts[1:]:
            for v in (px-x,py-y):
                t=str(v); body+=t if (not body or t.startswith('-')) else ' '+t
            x,y=px,py
        if body: s+='l'+body
        if closed: s+='z'
    return s
n0=n1=0; it=iter(entries)
def rep(m):
    global n0,n1
    head,rings=next(it); n0+=sum(len(p) for p,_ in rings)
    r2=[(ring_s(p),c) for p,c in rings]; n1+=sum(len(p) for p,_ in r2)
    return f'{head}"{enc(r2)}"]'
out=ENTRY.sub(rep,src)
print(f"tol {tol}: points {n0} -> {n1}, gzip {len(gzip.compress(src.encode(),9))} -> {len(gzip.compress(out.encode(),9))}")
if write: open(path,'w').write(out)
