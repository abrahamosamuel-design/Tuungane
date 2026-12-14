import { supabaseAdmin } from '../lib/supabaseClient.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// GET /api/saved/ids — the ids of everything the user has hearted (for heart state)
export const getSavedIds = async (req, res) => {
  try {
    const userId = req.user.id;
    const [{ data: s, error }, { data: p }] = await Promise.all([
      supabaseAdmin.from('saved_services').select('service_id').eq('user_id', userId),
      supabaseAdmin.from('saved_providers').select('provider_user_id').eq('user_id', userId),
    ]);
    if (error) throw error;
    res.json({ data: { services: (s || []).map((r) => r.service_id), providers: (p || []).map((r) => r.provider_user_id) } });
  } catch (err) {
    console.error('getSavedIds error:', err);
    res.status(500).json({ error: 'Failed to load saved items' });
  }
};

// PUT /api/saved/services/:id  and  DELETE /api/saved/services/:id
export const saveService = async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID.test(id)) return res.status(400).json({ error: 'Invalid service' });
    const { error } = await supabaseAdmin.from('saved_services')
      .upsert({ user_id: req.user.id, service_id: id }, { onConflict: 'user_id,service_id', ignoreDuplicates: true });
    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    console.error('saveService error:', err);
    res.status(500).json({ error: 'Could not save' });
  }
};
export const unsaveService = async (req, res) => {
  try {
    const { error } = await supabaseAdmin.from('saved_services').delete().eq('user_id', req.user.id).eq('service_id', req.params.id);
    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    console.error('unsaveService error:', err);
    res.status(500).json({ error: 'Could not remove' });
  }
};

// POST /api/saved/services/import { ids: [] } — moves hearts saved on a device into the account
export const importSavedServices = async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter((x) => typeof x === 'string' && UUID.test(x)).slice(0, 200) : [];
    if (ids.length) {
      const { error } = await supabaseAdmin.from('saved_services')
        .upsert(ids.map((service_id) => ({ user_id: req.user.id, service_id })), { onConflict: 'user_id,service_id', ignoreDuplicates: true });
      if (error) throw error;
    }
    res.json({ data: { imported: ids.length } });
  } catch (err) {
    console.error('importSavedServices error:', err);
    res.status(500).json({ error: 'Could not import saved services' });
  }
};

// GET /api/saved — full saved services and providers for the Saved screen
export const getSaved = async (req, res) => {
  try {
    const userId = req.user.id;
    const [{ data: rows, error }, { data: provRows }] = await Promise.all([
      supabaseAdmin.from('saved_services').select('service_id, created_at').eq('user_id', userId).order('created_at', { ascending: false }),
      supabaseAdmin.from('saved_providers').select('provider_user_id, created_at').eq('user_id', userId).order('created_at', { ascending: false }),
    ]);
    if (error) throw error;

    // Services: current listing data, active only; profile for location
    const ids = (rows || []).map((r) => r.service_id);
    let services = [];
    if (ids.length) {
      const { data: svcs } = await supabaseAdmin.from('profile_services')
        .select('id,title,photos,price_type,price_fixed_ugx,price_min_ugx,price_guidance_ugx,profile_id,user_profile_id,active')
        .in('id', ids);
      const live = (svcs || []).filter((s) => s.active !== false);
      const pubIds = Array.from(new Set(live.map((s) => s.profile_id).filter(Boolean)));
      const userIds = Array.from(new Set(live.filter((s) => !s.profile_id).map((s) => s.user_profile_id).filter(Boolean)));
      const [{ data: pubs }, { data: users }] = await Promise.all([
        pubIds.length ? supabaseAdmin.from('public_profiles').select('id,name,town,district,area').in('id', pubIds) : Promise.resolve({ data: [] }),
        userIds.length ? supabaseAdmin.from('profiles').select('id,full_name,town,district').in('id', userIds) : Promise.resolve({ data: [] }),
      ]);
      const pmap = new Map((pubs || []).map((p) => [p.id, p]));
      const umap = new Map((users || []).map((u) => [u.id, u]));
      const byId = new Map(live.map((s) => {
        const loc = s.profile_id ? pmap.get(s.profile_id) : umap.get(s.user_profile_id);
        return [s.id, {
          id: s.id, title: s.title, photo: (s.photos || [])[0] || null, price_type: s.price_type,
          price: s.price_min_ugx || s.price_fixed_ugx || s.price_guidance_ugx || null,
          location: loc ? ([loc.area, loc.town].filter(Boolean).join(', ') || loc.district || '') : '',
        }];
      }));
      // Legacy directory listings
      const missing = ids.filter((i) => !byId.has(i));
      if (missing.length) {
        const { data: legacy } = await supabaseAdmin.from('v_search_services_enriched')
          .select('service_id,business_name,subcategory,media_urls,cover_url,price_fixed_ugx,price_min_ugx,town,district')
          .in('service_id', missing);
        (legacy || []).forEach((v) => byId.set(v.service_id, {
          id: v.service_id, title: v.business_name || v.subcategory || 'Service', photo: (v.media_urls || [])[0] || v.cover_url || null,
          price_type: null, price: v.price_min_ugx || v.price_fixed_ugx || null, location: v.town || v.district || '',
        }));
      }
      services = ids.map((i) => byId.get(i)).filter(Boolean);
    }

    // Providers
    const provIds = (provRows || []).map((r) => r.provider_user_id);
    let providers = [];
    if (provIds.length) {
      const [{ data: ps }, { data: sps }] = await Promise.all([
        supabaseAdmin.from('profiles').select('id,full_name,avatar_url,town,district').in('id', provIds),
        supabaseAdmin.from('service_profiles').select('user_id,business_name,subcategory,verified').in('user_id', provIds),
      ]);
      const pm = new Map((ps || []).map((p) => [p.id, p]));
      const sm = new Map((sps || []).map((s) => [s.user_id, s]));
      providers = provIds.map((id) => {
        const p = pm.get(id); const s = sm.get(id);
        if (!p && !s) return null;
        return {
          id, name: s?.business_name || p?.full_name || 'Provider', avatar_url: p?.avatar_url || null,
          trade: s?.subcategory || null, location: p?.town || p?.district || '',
          verified: s?.verified === 'verified' || s?.verified === 'featured',
        };
      }).filter(Boolean);
    }

    res.json({ data: { services, providers } });
  } catch (err) {
    console.error('getSaved error:', err);
    res.status(500).json({ error: 'Failed to load saved items' });
  }
};
