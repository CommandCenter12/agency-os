#!/usr/bin/env python3
"""Local OpenStreetMap business lookup for Agency OS.

  python3 local/lookup.py check      memory, disk and download size
  python3 local/lookup.py setup      download one region and build the database
  python3 local/lookup.py start      run in the background
  python3 local/lookup.py status     health check and disk usage
  python3 local/lookup.py test       one sample search
  python3 local/lookup.py stop

Data lives outside this repo (default: ~/Library/Application Support/agency-lookup,
or set AGENCY_LOOKUP_HOME). Map data (c) OpenStreetMap contributors, ODbL.
"""
import argparse, hashlib, json, math, os, re, shutil, signal, sqlite3, subprocess, sys, threading, time
import urllib.error, urllib.parse, urllib.request
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOME = os.path.expanduser(os.environ.get('AGENCY_LOOKUP_HOME', '~/Library/Application Support/agency-lookup'))
DB, CACHE, LOG, VENV = (os.path.join(HOME, n) for n in ("places.sqlite", "cache.sqlite", "server.log", "venv"))
PORT = int(os.environ.get('AGENCY_LOOKUP_PORT', '8787'))
REGION = 'north-america/us/texas'
ORIGINS = {'https://commandcenter12.github.io', 'http://localhost:4173', 'http://127.0.0.1:4173'}
OSMIUM = 'osmium==4.4.0'
CACHE_DAYS, RATE = 7, (20, 10)  # at most 20 searches per 10 seconds
GB = 1024 ** 3

TAGS = {('craft', 'roofer'): 'roofing', ('craft', 'hvac'): 'hvac', ('craft', 'heating_engineer'): 'hvac', ('craft', 'plumber'): 'plumbing',
        ('shop', 'plumber'): 'plumbing', ('craft', 'gardener'): 'landscaping', ('craft', 'landscaper'): 'landscaping', ('craft', 'electrician'): 'electrical',
        ('craft', 'painter'): 'painting', ('craft', 'cleaning'): 'cleaning', ('shop', 'cleaning'): 'cleaning', ('office', 'cleaning'): 'cleaning', ('shop', 'car_detailing'): 'detailing'}
NAMES = [('roofing', r'\broof(ing|ers?|works?)?\b'), ('hvac', r'\bhvac\b|heating (&|and) (air|cooling)|air condition|\bcooling\b'),
         ('plumbing', r'\bplumb(ing|ers?)\b|\brooter\b'), ('landscaping', r'\blandscap|\blawn (care|service|maintenance)'), ('detailing', r'\b(auto|car|mobile)\b.*\bdetail|\bdetailing\b'),
         ('electrical', r'\belectric(al|ians?)\b'), ('painting', r'\b(house )?paint(ing|ers)\b'), ('cleaning', r'\b(maids?|house ?cleaning|home cleaning|cleaning services?|janitorial)\b')]
NAMES = [(t, re.compile(p, re.I)) for t, p in NAMES]
TRADES = sorted(set(TAGS.values()))
# a name only counts when the place is this kind of business, so "Painters Pub" is not a painter
NAME_OK = {'craft': None, 'office': {'yes', 'company', 'construction_company', 'contractor', 'cleaning'}, 'shop': {'yes', 'trade', 'car_repair', 'car', 'hvac', 'garden_centre', 'service', 'doityourself'}, 'amenity': {'car_wash'}}
PLACE = {'city': 0, 'town': 1, 'village': 2, 'suburb': 3, 'neighbourhood': 4, 'hamlet': 5}
SOCIAL = re.compile(r'(^|\.)(facebook|fb|instagram|yelp|linktr|nextdoor)\.(com|ee)$', re.I)
STATES = dict(zip('al ak az ar ca co ct de fl ga hi id il in ia ks ky la me md ma mi mn ms mo mt ne nv nh nj nm ny nc nd oh ok or pa ri sc sd tn tx ut vt va wa wv wi wy'.split(),
    'alabama alaska arizona arkansas california colorado connecticut delaware florida georgia hawaii idaho illinois indiana iowa kansas kentucky louisiana maine maryland massachusetts michigan minnesota mississippi missouri montana nebraska nevada new-hampshire new-jersey new-mexico new-york north-carolina north-dakota ohio oklahoma oregon pennsylvania rhode-island south-carolina south-dakota tennessee texas utah vermont virginia washington west-virginia wisconsin wyoming'.split()))


class Oops(Exception):
    def __init__(self, msg, code=400):
        super().__init__(msg); self.code = code


def norm(s):
    return re.sub(r'[^a-z0-9]+', ' ', s.lower()).strip()


def classify(t):
    for pair, trade in TAGS.items():
        if t.get(pair[0]) == pair[1]: return trade
    if any(k in t and (ok is None or t[k] in ok) for k, ok in NAME_OK.items()):
        for trade, rx in NAMES:
            if rx.search(t['name']): return trade
    return None


def split_site(t):
    """A Facebook page is not a website, so keep the two apart."""
    site, social = '', t.get('contact:facebook') or t.get('contact:instagram') or ''
    for k in ('website', 'contact:website', 'url'):
        v = (t.get(k) or '').split(';')[0].strip()
        if not v: continue
        if not re.match(r'https?://', v, re.I): v = 'https://' + v
        host = urllib.parse.urlsplit(v).hostname or ''
        if SOCIAL.search(host): social = social or v
        elif host: site = site or v
    if social and not re.match(r'https?://', social, re.I):
        social = 'https://' + social if '.' in social.split('/')[0] else 'https://www.facebook.com/' + social.lstrip('@/')
    return site, social


# ---------- building the database ----------
def free_space():
    p = HOME
    while not os.path.exists(p): p = os.path.dirname(p)
    return shutil.disk_usage(p).free


def memory():
    try: return os.sysconf('SC_PAGE_SIZE') * os.sysconf('SC_PHYS_PAGES')
    except (ValueError, OSError): return 0


def region_url(region):
    if not re.fullmatch(r'[a-z0-9-]+(/[a-z0-9-]+)+', region): raise Oops('Region looks like north-america/us/texas')
    return f'https://download.geofabrik.de/{region}-latest.osm.pbf'


def preflight(region):
    req = urllib.request.Request(region_url(region), method='HEAD', headers={'User-Agent': 'agency-lookup/1'})
    try:
        with urllib.request.urlopen(req, timeout=30) as r: size = int(r.headers['Content-Length'])
    except urllib.error.HTTPError as e: raise Oops(f'Geofabrik has no extract for {region} ({e.code})')
    need, free, mem = size + 2 * GB, free_space(), memory()
    print(f'Region     {region}\nDownload   {size / 1e6:,.0f} MB\nFree disk  {free / GB:.1f} GB (needs about {need / GB:.1f} GB while building)\nMemory     {mem / GB:.0f} GB')
    if size > 4 * GB: raise Oops('That extract is too big for this tool. Pick one state or a small country.')
    if free < need: raise Oops('Not enough free disk space.')
    if mem and mem < 3.5 * GB: raise Oops('This needs at least 4 GB of memory.')


def download(region):
    url, pbf = region_url(region), os.path.join(HOME, region.replace('/', '_') + '.osm.pbf')
    if not os.path.exists(pbf):
        subprocess.run(['curl', '-fL', '--retry', '3', '-C', '-', '-o', pbf + '.part', url], check=True)
        with urllib.request.urlopen(url + '.md5', timeout=30) as r: want = r.read().split()[0].decode()
        h = hashlib.md5()
        with open(pbf + '.part', 'rb') as f:
            for chunk in iter(lambda: f.read(1 << 20), b''): h.update(chunk)
        if h.hexdigest() != want:
            os.remove(pbf + '.part'); raise Oops('The download was damaged or changed partway. Run setup again.')
        os.replace(pbf + '.part', pbf)
    return pbf


def build(pbf, region):
    import osmium
    from osmium import osm
    FP = osmium.FileProcessor
    rows, places, need_way, need_node = {}, [], {}, {}
    print('Reading businesses and place names')
    keep = osmium.filter.KeyFilter('craft', 'shop', 'office', 'amenity', 'place')
    for o in FP(pbf, osm.NODE | osm.WAY | osm.RELATION).with_filter(keep):
        name = o.tags.get('name')
        if not name: continue
        kind = o.tags.get('place')
        if o.is_node() and kind in PLACE:
            pop = re.sub(r'\D', '', o.tags.get('population', ''))
            places.append((norm(name), name, PLACE[kind], int(pop or 0), o.location.lat, o.location.lon)); continue
        if not any(k in o.tags for k in ('craft', 'shop', 'office', 'amenity')): continue
        t = dict(o.tags); trade = classify(t)
        if not trade or 'brand:wikidata' in t: continue  # chains already have websites
        key = 'nwr'[0 if o.is_node() else 1 if o.is_way() else 2] + str(o.id)
        if o.is_node(): loc = (o.location.lat, o.location.lon)
        else:
            loc = None
            if o.is_way(): need_node[key] = [n.ref for n in o.nodes]
            else: need_way[key] = [m.ref for m in o.members if m.type == 'w']
        rows[key] = [trade, t, loc]
    ways = {w for v in need_way.values() for w in v}
    if ways:
        refs = {w.id: [n.ref for n in w.nodes] for w in FP(pbf, osm.WAY).with_filter(osmium.filter.IdFilter(ways))}
        for key, ws in need_way.items(): need_node[key] = [n for w in ws for n in refs.get(w, [])]
    ids = {n for v in need_node.values() for n in v}
    if ids:
        print('Finding locations')
        at = {n.id: (n.location.lat, n.location.lon) for n in FP(pbf, osm.NODE).with_filter(osmium.filter.IdFilter(ids)) if n.location.valid()}
        for key, ns in need_node.items():
            pts = [at[n] for n in ns if n in at]
            if pts: rows[key][2] = tuple((min(c) + max(c)) / 2 for c in zip(*pts))
    with osmium.io.Reader(pbf) as reader: stamp = reader.header().get('osmosis_replication_timestamp', '')
    write_db(rows, places, region, stamp)


def write_db(rows, places, region, stamp):
    tmp = DB + '.new'
    if os.path.exists(tmp): os.remove(tmp)
    db = sqlite3.connect(tmp)
    db.executescript('CREATE TABLE meta(k TEXT PRIMARY KEY,v TEXT);CREATE TABLE places(norm,name,rank INT,pop INT,lat REAL,lon REAL);'
                     'CREATE TABLE biz(id TEXT PRIMARY KEY,trade,name,phone,website,social,hours,address,lat REAL,lon REAL)')
    out = []
    for key, (trade, t, loc) in rows.items():
        if not loc: continue
        site, social = split_site(t)
        street = ' '.join(x for x in (t.get('addr:housenumber'), t.get('addr:street')) if x)
        address = ', '.join(x for x in (street, t.get('addr:city'), ' '.join(x for x in (t.get('addr:state'), t.get('addr:postcode')) if x)) if x)
        out.append((key, trade, t['name'], (t.get('phone') or t.get('contact:phone') or '').split(';')[0].strip(), site, social, t.get('opening_hours', ''), address, *loc))
    db.executemany('INSERT INTO biz VALUES(?,?,?,?,?,?,?,?,?,?)', out)
    db.executemany('INSERT INTO places VALUES(?,?,?,?,?,?)', places)
    db.executemany('INSERT INTO meta VALUES(?,?)', [('region', region), ('data_date', stamp), ('built', str(int(time.time())))])
    db.executescript('CREATE INDEX b ON biz(trade,lat);CREATE INDEX p ON places(norm)'); db.commit(); db.close()
    os.replace(tmp, DB)
    print(f'Saved {len(out):,} businesses and {len(places):,} place names')


# ---------- searching ----------
def query(sql, args=()):
    if not os.path.exists(DB): raise Oops('No database yet. Run setup first.', 503)
    db = sqlite3.connect('file:' + urllib.parse.quote(DB) + '?mode=ro', uri=True); db.row_factory = sqlite3.Row
    try: return [dict(r) for r in db.execute(sql, args)]
    finally: db.close()


def meta(): return {r['k']: r['v'] for r in query('SELECT * FROM meta')}


def miles(a, b, c, d):
    a, b, c, d = map(math.radians, (a, b, c, d))
    h = math.sin((c - a) / 2) ** 2 + math.cos(a) * math.cos(c) * math.sin((d - b) / 2) ** 2
    return 7917.5 * math.asin(min(1, math.sqrt(h)))


def search(city, trade, radius, no_site):
    info = meta(); region = info['region'].split('/')[-1]
    parts = [p.strip() for p in city.split(',')]
    if len(parts) > 1 and '/us/' in info['region']:
        st = norm(parts[1]).replace(' ', '-'); st = STATES.get(st, st)
        if st in STATES.values() and st != region: raise Oops(f'This database only covers {region}.', 404)
    hit = query('SELECT * FROM places WHERE norm=? ORDER BY rank,pop DESC LIMIT 1', (norm(parts[0]),))
    if not hit: raise Oops(f'"{parts[0]}" is not in the {region} data.', 404)
    c = hit[0]; dlat = radius / 69.0; dlon = dlat / max(.1, math.cos(math.radians(c['lat'])))
    found = query('SELECT * FROM biz WHERE trade=? AND lat BETWEEN ? AND ? AND lon BETWEEN ? AND ?', (trade, c['lat'] - dlat, c['lat'] + dlat, c['lon'] - dlon, c['lon'] + dlon))
    for r in found: r['distance'] = round(miles(c['lat'], c['lon'], r['lat'], r['lon']), 2)
    found = [r for r in found if r['distance'] <= radius]
    shown = sorted((r for r in found if not (no_site and r['website'])), key=lambda r: r['distance'])
    return {'city': c['name'], 'region': region, 'data_date': info['data_date'], 'total': len(found), 'with_website': sum(bool(r['website']) for r in found),
            'results': shown, 'attribution': '(c) OpenStreetMap contributors'}


lock, recent = threading.Lock(), deque()


def cache_db():
    db = sqlite3.connect(CACHE, timeout=10); db.execute('CREATE TABLE IF NOT EXISTS c(k TEXT PRIMARY KEY,v TEXT,t INT)'); return db


def cached_search(q):
    city, trade = q.get('city', '').strip(), q.get('trade', '')
    if not city or len(city) > 100: raise Oops('Add a city.')
    if trade not in TRADES: raise Oops('Trade must be one of: ' + ', '.join(TRADES))
    try: radius = float(q.get('radius', 10))
    except ValueError: raise Oops('Radius must be a number.')
    if not .5 <= radius <= 50: raise Oops('Radius must be 0.5 to 50 miles.')
    no_site = q.get('no_website', '1') != '0'
    key = json.dumps([meta()['built'], norm(city.split(',')[0]), norm(','.join(city.split(',')[1:])), trade, radius, no_site])
    with lock:
        now = time.time(); db = cache_db()
        try:
            row = db.execute('SELECT v FROM c WHERE k=? AND t>?', (key, now - CACHE_DAYS * 86400)).fetchone()
            if row: return dict(json.loads(row[0]), cached=True)
            while recent and recent[0] < now - RATE[1]: recent.popleft()
            if len(recent) >= RATE[0]: raise Oops('Too many searches at once. Wait a few seconds.', 429)
            recent.append(now); out = search(city, trade, radius, no_site)
            db.execute('DELETE FROM c WHERE t<?', (now - CACHE_DAYS * 86400,))
            db.execute('REPLACE INTO c VALUES(?,?,?)', (key, json.dumps(out), int(now))); db.commit()
        finally: db.close()
    return dict(out, cached=False)


def health():
    m = meta(); n = query('SELECT (SELECT count(*) FROM biz) b,(SELECT count(*) FROM places) p')[0]
    return {'ok': True, 'service': 'agency-lookup', 'pid': os.getpid(), 'region': m['region'], 'data_date': m['data_date'], 'businesses': n['b'], 'places': n['p']}


class Handler(BaseHTTPRequestHandler):
    def reply(self, code, body=None):
        data = json.dumps(body).encode() if body is not None else b''
        self.send_response(code); origin = self.headers.get('Origin')
        if origin in self.server.origins:
            self.send_header('Access-Control-Allow-Origin', origin)
            self.send_header('Access-Control-Allow-Methods', 'GET, OPTIONS')
            if self.headers.get('Access-Control-Request-Private-Network'): self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.send_header('Vary', 'Origin'); self.send_header('Content-Type', 'application/json'); self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(data))); self.end_headers(); self.wfile.write(data)

    def allowed(self):
        port = self.server.server_address[1]
        return self.headers.get('Host') in (f'127.0.0.1:{port}', f'localhost:{port}') and self.headers.get('Origin') in (None, *self.server.origins)

    def do_OPTIONS(self): self.reply(204 if self.allowed() else 403)

    def do_GET(self):
        if not self.allowed(): return self.reply(403, {'error': 'This page is not allowed to use the lookup.'})
        u = urllib.parse.urlsplit(self.path)
        try:
            if u.path == '/health': self.reply(200, health())
            elif u.path == '/search': self.reply(200, cached_search({k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}))
            else: self.reply(404, {'error': 'Not found'})
        except Oops as e: self.reply(e.code, {'error': str(e)})
        except sqlite3.Error as e: print('db error', e, flush=True); self.reply(500, {'error': 'Database problem. Check the log.'})


# ---------- commands ----------
def call(path):
    try:
        with urllib.request.urlopen(f'http://127.0.0.1:{PORT}{path}', timeout=10) as r: return json.load(r)
    except urllib.error.HTTPError as e: raise Oops(json.load(e).get('error', str(e)), e.code)


def running():
    try: h = call('/health')
    except (OSError, ValueError, Oops): return None
    return h if h.get('service') == 'agency-lookup' else None


def cmd_check(a): preflight(a.region); print('Good to go.')


def cmd_setup(a):
    preflight(a.region); os.makedirs(HOME, exist_ok=True)
    py = os.path.join(VENV, 'bin', 'python')
    if not os.path.exists(py): subprocess.run([sys.executable, '-m', 'venv', VENV], check=True)
    subprocess.run([py, '-m', 'pip', 'install', '-q', '--disable-pip-version-check', '--only-binary', ':all:', OSMIUM], check=True)
    pbf = download(a.region)
    subprocess.run([py, os.path.abspath(__file__), '_build', pbf, '--region', a.region], check=True)
    if not a.keep_download: os.remove(pbf)
    usage()


def cmd_start(a):
    if running(): return print(f'Already running on http://127.0.0.1:{PORT}')
    if not os.path.exists(DB): raise Oops('No database yet. Run setup first.')
    with open(LOG, 'a') as log:
        p = subprocess.Popen([sys.executable, os.path.abspath(__file__), 'serve', *sum((['--origin', o] for o in a.origin), [])], stdout=log, stderr=log, stdin=subprocess.DEVNULL, start_new_session=True)
    for _ in range(100):
        if p.poll() is not None: raise Oops(f'It did not start. The port may be in use. Log: {LOG}')
        if running(): return print(f'Running on http://127.0.0.1:{PORT}')
        time.sleep(.1)
    p.terminate(); raise Oops(f'It did not answer in time. Log: {LOG}')


def cmd_serve(a):
    s = ThreadingHTTPServer(('127.0.0.1', PORT), Handler); s.daemon_threads = True; s.origins = ORIGINS | set(a.origin)
    signal.signal(signal.SIGTERM, lambda *_: threading.Thread(target=s.shutdown).start()); s.serve_forever()


def cmd_stop(a):
    h = running()
    if not h: return print('Not running.')
    os.kill(h['pid'], signal.SIGTERM)
    for _ in range(100):
        if not running(): return print('Stopped.')
        time.sleep(.1)
    raise Oops('It did not stop.')


def usage():
    total = 0
    for d, _, fs in os.walk(HOME): total += sum(os.lstat(os.path.join(d, f)).st_size for f in fs)
    size = lambda p: os.path.getsize(p) / 1e6 if os.path.exists(p) else 0
    print(f'Disk       {total / 1e6:.1f} MB total (database {size(DB):.1f} MB, cache {size(CACHE):.1f} MB)\nFolder     {HOME}')


def cmd_status(a):
    h = running()
    print(f"Healthy    http://127.0.0.1:{PORT}\nRegion     {h['region']} ({h['data_date'][:10]})\nBusinesses {h['businesses']:,}" if h else 'Not running.'); usage()
    if not h: sys.exit(1)


def cmd_test(a):
    r = call('/search?' + urllib.parse.urlencode({'city': a.city, 'trade': a.trade, 'radius': a.radius}))
    print(f"{a.trade} within {a.radius:g} miles of {r['city']}: {r['total']} found, {r['with_website']} list a website, {len(r['results'])} do not. Cached: {r['cached']}")
    for x in r['results'][:10]: print(f"  {x['name']} | {x['phone'] or 'no phone'} | {x['distance']} mi")


def main():
    p = argparse.ArgumentParser(description='Local OpenStreetMap lookup for Agency OS'); sub = p.add_subparsers(dest='cmd', required=True)
    def add(n, f): s = sub.add_parser(n); s.set_defaults(f=f); return s
    for n, f in (('check', cmd_check), ('setup', cmd_setup)): add(n, f).add_argument('--region', default=REGION)
    sub.choices['setup'].add_argument('--keep-download', action='store_true')
    for n, f in (('start', cmd_start), ('serve', cmd_serve)): add(n, f).add_argument('--origin', action='append', default=[], help='another page allowed to use this service')
    add('stop', cmd_stop); add('status', cmd_status)
    t = add('test', cmd_test); t.add_argument('--city', default='Austin, TX'); t.add_argument('--trade', default='roofing', choices=TRADES); t.add_argument('--radius', type=float, default=25)
    b = add('_build', lambda a: build(a.pbf, a.region)); b.add_argument('pbf'); b.add_argument('--region')
    a = p.parse_args()
    try: a.f(a)
    except Oops as e: sys.exit(f'Error: {e}')
    except subprocess.CalledProcessError as e: sys.exit(f'Error: a setup step failed ({e.returncode})')
    except urllib.error.URLError as e: sys.exit(f'Error: could not connect ({e.reason}). If this is a search, run start first.')


if __name__ == '__main__': main()
