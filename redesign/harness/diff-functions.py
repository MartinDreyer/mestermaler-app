"""Compares every function in index.html with the version before the redesign (HEAD)."""
import re,subprocess,difflib,sys
old=subprocess.run(['git','show','HEAD:index.html'],capture_output=True,text=True).stdout; new=open('index.html').read()
def fns(s): return {m[1]:m[0] for m in re.finditer(r'^    (?:async )?function (\w+)\(.*?^    \}\n',s,flags=re.M|re.S)}
a,b=fns(old),fns(new)
print('UNCHANGED (%d):'%sum(a[k]==b.get(k) for k in a),', '.join(k for k in a if a[k]==b.get(k)))
print('\nCHANGED:',', '.join(k for k in a if k in b and a[k]!=b[k])); print('\nREMOVED:',', '.join(k for k in a if k not in b)); print('\nADDED:',', '.join(k for k in b if k not in a))
for k in sys.argv[1:]: print('\n=====',k); print('\n'.join(l for l in difflib.unified_diff(a[k].split('\n'),b[k].split('\n'),lineterm='',n=0)))
