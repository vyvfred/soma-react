// Base Supabase simulée en mémoire pour les essais d'affichage de bout en bout.
// Le vrai code d'accès (budgetApi, reperesApi, adminApi…) tourne dessus comme en production.
export function creerBase(tables) {
  const db = JSON.parse(JSON.stringify(tables));
  const ecrits = [];
  function from(nom) {
    if (!db[nom]) db[nom] = [];
    const etat = { filtres: [], op: 'select', valeur: null, unique: null, limite: null };
    const lignes = () => db[nom].filter((r) => etat.filtres.every((f) => f(r)));
    const executer = () => {
      if (etat.op === 'update') { const l = lignes(); l.forEach((r) => Object.assign(r, JSON.parse(JSON.stringify(etat.valeur)))); ecrits.push({ table: nom, op: 'update', n: l.length }); return { data: l, error: null }; }
      if (etat.op === 'insert' || etat.op === 'upsert') {
        const v = Array.isArray(etat.valeur) ? etat.valeur : [etat.valeur];
        v.forEach((x) => { const r = { id: x.id || 'id-' + Math.random().toString(36).slice(2), ...JSON.parse(JSON.stringify(x)) }; db[nom].push(r); });
        ecrits.push({ table: nom, op: etat.op, n: v.length });
        return { data: etat.unique ? v[0] : v, error: null };
      }
      if (etat.op === 'delete') { const avant = db[nom].length; db[nom] = db[nom].filter((r) => !etat.filtres.every((f) => f(r))); return { data: null, error: null, count: avant - db[nom].length }; }
      let l = lignes().map((r) => JSON.parse(JSON.stringify(r)));
      if (etat.limite) l = l.slice(0, etat.limite);
      if (etat.unique === 'single') return l.length ? { data: l[0], error: null } : { data: null, error: { code: 'PGRST116', message: 'no rows' } };
      if (etat.unique === 'maybe') return { data: l[0] || null, error: null };
      return { data: l, error: null };
    };
    const q = {
      select() { return q; }, order() { return q; }, range() { return q; },
      limit(n) { etat.limite = n; return q; },
      eq(c, v) { etat.filtres.push((r) => r[c] === v); return q; },
      neq(c, v) { etat.filtres.push((r) => r[c] !== v); return q; },
      in(c, v) { etat.filtres.push((r) => v.includes(r[c])); return q; },
      gte(c, v) { etat.filtres.push((r) => r[c] >= v); return q; },
      lte(c, v) { etat.filtres.push((r) => r[c] <= v); return q; },
      is(c, v) { etat.filtres.push((r) => (r[c] ?? null) === v); return q; },
      ilike() { return q; }, not() { return q; }, or() { return q; },
      single() { etat.unique = 'single'; return q; },
      maybeSingle() { etat.unique = 'maybe'; return q; },
      update(v) { etat.op = 'update'; etat.valeur = v; return q; },
      insert(v) { etat.op = 'insert'; etat.valeur = v; return q; },
      upsert(v) { etat.op = 'upsert'; etat.valeur = v; return q; },
      delete() { etat.op = 'delete'; return q; },
      then(res, rej) { try { return Promise.resolve(executer()).then(res, rej); } catch (e) { return Promise.reject(e).then(res, rej); } }
    };
    return q;
  }
  const sb = {
    from,
    rpc: async () => ({ data: null, error: null }),
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signInWithPassword: async () => ({ data: null, error: null }), signOut: async () => ({}),
      resetPasswordForEmail: async () => ({}), updateUser: async () => ({ data: null, error: null }), setSession: async () => ({})
    },
    storage: { from: () => ({ upload: async () => ({}), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
    functions: { invoke: async () => ({ data: null, error: null }) }
  };
  return { sb, db, ecrits };
}
