import base64, json, os, subprocess, sys, urllib.request, urllib.error

TOKEN = os.environ['GH_TOKEN_TMP']
OWNER, REPO = 'mensa1905', 'areumdaun-care'
BASE_DIR = '/workspace/work/areumdaun-care'
API = 'https://api.github.com'


def call(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(f'{API}{path}', data=data, method=method)
    req.add_header('Authorization', f'Bearer {TOKEN}')
    req.add_header('Accept', 'application/vnd.github+json')
    req.add_header('Content-Type', 'application/json')
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        print('HTTP', e.code, method, path, e.read().decode()[:800])
        raise


ref = call('GET', f'/repos/{OWNER}/{REPO}/git/ref/heads/main')
remote_head = ref['object']['sha']
base_commit = call('GET', f'/repos/{OWNER}/{REPO}/git/commits/{remote_head}')
base_tree = base_commit['tree']['sha']
print('remote head', remote_head, base_tree)

remote_tree = call('GET', f'/repos/{OWNER}/{REPO}/git/trees/{base_tree}?recursive=1')
remote = {e['path']: e['sha'] for e in remote_tree['tree'] if e['type'] == 'blob'}

local = {}
out = subprocess.check_output(['git', 'ls-tree', '-r', 'HEAD'], cwd=BASE_DIR).decode().strip().split('\n')
for line in out:
    meta, path = line.split('\t', 1)
    mode, typ, sha = meta.split()
    local[path] = sha

added = [p for p, sha in local.items() if remote.get(p) != sha]
deleted = [p for p in remote if p not in local]
print('changed', len(added), 'deleted', len(deleted))

entries = []
for path in added:
    full = os.path.join(BASE_DIR, path)
    if not os.path.exists(full):
        continue
    content = base64.b64encode(open(full, 'rb').read()).decode()
    blob = call('POST', f'/repos/{OWNER}/{REPO}/git/blobs', {'content': content, 'encoding': 'base64'})
    if blob['sha'] != local[path]:
        print('sha mismatch (line endings?)', path)
    entries.append({'path': path, 'mode': '100755' if os.access(full, os.X_OK) else '100644', 'type': 'blob', 'sha': blob['sha']})
for path in deleted:
    entries.append({'path': path, 'mode': '100644', 'type': 'blob', 'sha': None})

if not entries:
    print('nothing to push')
    sys.exit(0)

msg = subprocess.check_output(['git', 'log', '-1', '--pretty=%B'], cwd=BASE_DIR).decode().strip()
tree = call('POST', f'/repos/{OWNER}/{REPO}/git/trees', {'base_tree': base_tree, 'tree': entries})
commit = call('POST', f'/repos/{OWNER}/{REPO}/git/commits', {'message': msg, 'tree': tree['sha'], 'parents': [remote_head]})
call('PATCH', f'/repos/{OWNER}/{REPO}/git/refs/heads/main', {'sha': commit['sha']})
print('pushed commit', commit['sha'])
