import { useCallback, useEffect, useRef, useState } from 'react';
import { Item, blank, same } from './store';
import { supabase } from './supabase';

export type Prefs = {
  name: string;
  avatar: string;
  light?: boolean;
  deleted?: string[];
  night?: boolean;
};

export type SyncState = {
  status: string;
  syncing: boolean;
  lastSynced: string | null;
  syncNow: () => void;
};

export type LegacyProfile = {
  key: string;
  name: string;
  items: Item[];
  prefs: Partial<Prefs> | null;
};

const requireClient = () => {
  if (!supabase) {
    throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  return supabase;
};

export async function signInWithEmail(email: string, password: string) {
  const client = requireClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signUpWithEmail(email: string, password: string, name?: string) {
  const client = requireClient();
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: window.location.origin,
      data: name?.trim() ? { full_name: name.trim() } : undefined,
    },
  });
  if (error) throw error;
  return data;
}

export async function resetPassword(email: string) {
  const client = requireClient();
  const { error } = await client.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin,
  });
  if (error) throw error;
}

export async function signOut() {
  if (!supabase) return;
  await supabase.auth.signOut();
}

function mergeItem(local: Item, remote: Item): Item {
  const mergedLog = Array.from(new Set([...(remote.log ?? []), ...(local.log ?? [])])).sort();
  // Newest edit wins, so a lowered episode count or removed note stays that way
  if (local.updated || remote.updated) {
    const newest = (local.updated ?? 0) >= (remote.updated ?? 0) ? local : remote;
    return { ...blank(), ...newest, log: mergedLog };
  }
  const preferLocal =
    local.current > remote.current ||
    (local.current === remote.current && mergedLog.length === (local.log?.length ?? 0));
  const base = preferLocal ? { ...remote, ...local } : { ...local, ...remote };
  return {
    ...blank(),
    ...base,
    log: mergedLog,
    fav: preferLocal ? local.fav : remote.fav,
    rating: base.rating || local.rating || remote.rating,
    notes: base.notes || local.notes || remote.notes,
    overview: base.overview || local.overview || remote.overview,
    poster: base.poster || local.poster || remote.poster,
    started: base.started || local.started || remote.started,
    completed: base.completed || local.completed || remote.completed,
  };
}

export function mergeItems(localItems: Item[], remoteItems: Item[]): Item[] {
  const out = localItems.map((l) => {
    const match = remoteItems.find((r) => r.id === l.id || same(l, r));
    return match ? mergeItem(l, match) : { ...blank(), ...l };
  });
  for (const r of remoteItems) {
    if (!out.some((m) => m.id === r.id || same(m, r))) {
      out.push({ ...blank(), ...r });
    }
  }
  return out;
}

function mergeBoth(local: { items: Item[]; prefs: Prefs }, items: Item[], prefs: Prefs) {
  const deleted = [...new Set([...(prefs.deleted ?? []), ...(local.prefs.deleted ?? [])])];
  return {
    items: mergeItems(local.items, items).filter((i) => !deleted.includes(i.id)),
    prefs: { ...prefs, ...local.prefs, deleted },
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function findLegacyProfiles(currentUserId: string): LegacyProfile[] {
  const found: LegacyProfile[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith('cv:data:') || k.endsWith(':prefs')) continue;
      const name = k.slice('cv:data:'.length);
      if (!name || name === currentUserId || UUID_RE.test(name)) continue;
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) continue;
      if (!parsed.every((x) => typeof x?.title === 'string')) continue;
      let prefs: Partial<Prefs> | null = null;
      try {
        const rawPrefs = localStorage.getItem(`${k}:prefs`);
        if (rawPrefs) prefs = JSON.parse(rawPrefs);
      } catch {
        prefs = null;
      }
      found.push({
        key: k,
        name,
        items: parsed.map((x) => ({ ...blank(), ...x })),
        prefs,
      });
    }
  } catch {
    return [];
  }
  return found;
}

type SyncRow = {
  user_id: string;
  items: Item[];
  prefs: Prefs;
  rev: number;
  updated_at?: string;
};

type SyncMeta = {
  rev: number;
  dirty: boolean;
};

function readMeta(key: string): SyncMeta {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.rev === 'number' && typeof parsed?.dirty === 'boolean') {
        return parsed;
      }
    }
  } catch {
    // ignore invalid cache
  }
  return { rev: -1, dirty: false };
}

export function useSync(
  userId: string,
  items: Item[],
  prefs: Prefs,
  setItems: (i: Item[]) => void,
  setPrefs: (p: Prefs) => void
): SyncState {
  const metaKey = `cv:sync:${userId}`;
  const [status, setStatus] = useState(supabase ? 'Connecting to cloud sync…' : 'Cloud sync is not configured yet.');
  const [syncing, setSyncing] = useState(false);
  const [lastSynced, setLastSynced] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const now = JSON.stringify({ items, prefs });
  const meta = useRef<SyncMeta>(readMeta(metaKey));
  const synced = useRef<string>(meta.current.dirty ? '' : now);
  const latest = useRef<string>(now);
  const hasPulled = useRef(false);
  const busy = useRef(false);
  const queued = useRef(false);

  latest.current = now;

  const remember = useCallback(() => {
    try {
      localStorage.setItem(metaKey, JSON.stringify(meta.current));
    } catch {
      // storage full: will resync next load
    }
  }, [metaKey]);

  // Reset refs if signed-in user changes
  useEffect(() => {
    meta.current = readMeta(metaKey);
    synced.current = meta.current.dirty ? '' : latest.current;
    hasPulled.current = false;
  }, [metaKey]);

  const run = useCallback(async () => {
    const client = supabase;
    if (!client || !userId) return;
    if (busy.current) {
      queued.current = true;
      return;
    }

    busy.current = true;
    setSyncing(true);

    try {
      const { data: remote, error: fetchError } = await client
        .from('user_data')
        .select('user_id, items, prefs, rev, updated_at')
        .eq('user_id', userId)
        .maybeSingle<SyncRow>();

      if (fetchError) throw fetchError;

      const localSnapshot = latest.current;
      const localState = JSON.parse(localSnapshot) as { items: Item[]; prefs: Prefs };
      const isInitialPull = !hasPulled.current;
      hasPulled.current = true;

      if (remote) {
        const remoteItems = Array.isArray(remote.items)
          ? remote.items.map((x) => ({ ...blank(), ...x }))
          : [];
        const remotePrefs = remote.prefs && typeof remote.prefs === 'object'
          ? { ...localState.prefs, ...remote.prefs }
          : localState.prefs;
        const remoteSnapshot = JSON.stringify({ items: remoteItems, prefs: remotePrefs });
        const hasLocalChanges =
          meta.current.dirty || (!isInitialPull && localSnapshot !== synced.current);

        if (remote.rev !== meta.current.rev) {
          let nextItems: Item[];
          let nextPrefs: Prefs;
          let shouldPush = false;

          if (hasLocalChanges && meta.current.rev >= 0) {
            // Both local and remote changed since last sync: merge to keep both sides' work
            ({ items: nextItems, prefs: nextPrefs } = mergeBoth(localState, remoteItems, remotePrefs));
            const mergedSnapshot = JSON.stringify({ items: nextItems, prefs: nextPrefs });
            shouldPush = mergedSnapshot !== remoteSnapshot;
          } else if (isInitialPull && meta.current.rev === -1 && localState.items.length > 0) {
            // First time this device connects with an existing local cache + existing cloud row
            ({ items: nextItems, prefs: nextPrefs } = mergeBoth(localState, remoteItems, remotePrefs));
            const mergedSnapshot = JSON.stringify({ items: nextItems, prefs: nextPrefs });
            shouldPush = mergedSnapshot !== remoteSnapshot;
          } else {
            // Clean remote update (e.g. from another device, including deletions)
            nextItems = remoteItems;
            nextPrefs = remotePrefs;
          }

          const nextSnapshot = JSON.stringify({ items: nextItems, prefs: nextPrefs });
          synced.current = shouldPush ? '' : nextSnapshot;
          latest.current = nextSnapshot;
          meta.current = { rev: remote.rev, dirty: shouldPush };

          if (nextSnapshot !== localSnapshot) {
            setItems(nextItems);
            setPrefs(nextPrefs);
          }

          if (shouldPush) {
            const nextRev = remote.rev + 1;
            const { data: updated, error: updateError } = await client
              .from('user_data')
              .update({ items: nextItems, prefs: nextPrefs, rev: nextRev })
              .eq('user_id', userId)
              .eq('rev', remote.rev)
              .select('rev')
              .maybeSingle();

            if (updateError) throw updateError;
            if (!updated) {
              // Concurrent write from another device; re-run immediately to merge cleanly
              queued.current = true;
            } else {
              meta.current = { rev: updated.rev, dirty: false };
              synced.current = nextSnapshot;
            }
          }
        } else if (localSnapshot !== synced.current) {
          // Local edits on top of the latest known remote revision
          const nextRev = remote.rev + 1;
          const { data: updated, error: updateError } = await client
            .from('user_data')
            .update({ items: localState.items, prefs: localState.prefs, rev: nextRev })
            .eq('user_id', userId)
            .eq('rev', remote.rev)
            .select('rev')
            .maybeSingle();

          if (updateError) throw updateError;
          if (!updated) {
            queued.current = true;
          } else {
            meta.current = { rev: updated.rev, dirty: false };
            synced.current = localSnapshot;
          }
        }
      } else {
        // First ever sync for this account: create the row in Supabase
        const { data: inserted, error: insertError } = await client
          .from('user_data')
          .upsert(
            { user_id: userId, items: localState.items, prefs: localState.prefs, rev: 1 },
            { onConflict: 'user_id' }
          )
          .select('rev')
          .maybeSingle();

        if (insertError) throw insertError;
        meta.current = { rev: inserted?.rev ?? 1, dirty: false };
        synced.current = localSnapshot;
      }

      remember();
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setLastSynced(time);
      setStatus(`Synced · Last synced at ${time}`);
    } catch (err) {
      const msg = (err as { message?: string })?.message ?? '';
      if (msg.includes('relation') || msg.includes('user_data')) {
        setStatus('Database table missing. Run supabase/schema.sql in your Supabase SQL Editor.');
      } else {
        setStatus('Offline or could not sync. Changes are saved locally and will retry.');
      }
    } finally {
      busy.current = false;
      setSyncing(false);
      if (queued.current) {
        queued.current = false;
        void run();
      }
    }
  }, [remember, setItems, setPrefs, userId]);

  const syncNow = useCallback(() => {
    setTick((t) => t + 1);
  }, []);

  // Debounced sync when local data changes or manual/interval tick fires
  useEffect(() => {
    if (!supabase || !userId) return;
    if (hasPulled.current && now !== synced.current) {
      meta.current.dirty = true;
      remember();
    }
    const timer = setTimeout(() => {
      void run();
    }, hasPulled.current ? 700 : 0);
    return () => clearTimeout(timer);
  }, [now, tick, userId, remember, run]);

  // Realtime cross-device updates via Supabase Postgres Changes
  useEffect(() => {
    const client = supabase;
    if (!client || !userId) return;

    const channel = client
      .channel(`user_data:${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_data',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const nextRev = (payload.new as Partial<SyncRow> | undefined)?.rev;
          if (typeof nextRev === 'number' && nextRev !== meta.current.rev) {
            void run();
          }
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [userId, run]);

  // Re-sync when returning to tab, coming back online, or periodically as fallback
  useEffect(() => {
    if (!supabase || !userId) return;
    const onWake = () => setTick((t) => t + 1);
    const interval = setInterval(onWake, 30000);
    window.addEventListener('focus', onWake);
    window.addEventListener('online', onWake);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onWake);
      window.removeEventListener('online', onWake);
    };
  }, [userId]);

  return { status, syncing, lastSynced, syncNow };
}
