const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Resolve each field against the exact snapshot from which editing started.
export function reconcile(base, local, remote, resolve) {
  function mergeRows(name, key) {
    function index(rows) {
      const map = new Map(rows.map(row => [key(row), row]));
      if (map.size !== rows.length) throw new Error('Duplicate inventory identity');
      return map;
    }
    const before = index(base[name] || []);
    const mine = index(local[name]);
    const theirs = index(remote[name] || []);
    const result = [];
    for (const id of new Set([...theirs.keys(), ...mine.keys()])) {
      const old = before.get(id);
      const a = mine.get(id);
      const b = theirs.get(id);
      let row;
      if (same(a, old)) row = b;
      else if (same(b, old) || same(a, b)) row = a;
      else if (!a || !b || !old) row = resolve(id, 'entry', a, b);
      else {
        row = { ...b };
        for (const field of new Set([...Object.keys(old), ...Object.keys(a)])) {
          if (field === 'lastModified' || same(a[field], old[field])) continue;
          let value = a[field];
          if (!same(b[field], old[field]) && !same(a[field], b[field])) {
            if (field === 'history') {
              const additions = (a.history || []).filter(item => !old.history?.some(x => same(item, x)));
              value = [...(b.history || []), ...additions].slice(-20);
            } else if (field !== 'updatedAt') {
              value = resolve(id, field, a[field], b[field]);
            }
          }
          if (value === undefined) delete row[field];
          else row[field] = value;
        }
      }
      if (row) result.push(row);
    }
    return result;
  }
  const networks = mergeRows('networks', n => n.id);
  const data = mergeRows('data', row => (row.networkId || 'net-1') + '/' + row.ip);
  const ids = new Set(networks.map(n => n.id));
  if (data.some(row => !ids.has(row.networkId || 'net-1'))) {
    throw new Error('Network changed. Review before saving.');
  }
  return { networks, data };
}
