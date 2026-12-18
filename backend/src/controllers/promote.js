// Promote & Earn — campaigns, promoter links, enquiry/customer rewards, wallet, admin review.
// 1 credit = UGX 1,000. Money rules live in the database functions (pe_*), this file
// only checks who is asking and shapes the answers.
import crypto from 'crypto';
import { supabaseAdmin } from '../lib/supabaseClient.js';

const UGX_PER_CREDIT = 1000;
const FEE_SHARE = 0.10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Credits have one decimal place (0.1 credit = UGX 100); round sums to avoid 0.30000000000000004
const r1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
const toInt = (v) => {
  const n = Math.floor(Number(String(v ?? '').replace(/[^0-9.]/g, '')));
  return Number.isFinite(n) ? n : 0;
};
const monthStartIso = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
};
const slug = (s) => String(s || 'link').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 12) || 'link';
const code5 = () => crypto.randomBytes(4).toString('base64url').replace(/[^a-zA-Z0-9]/g, '').slice(0, 5).toLowerCase();
const fail = (res, err, msg, status = 500) => {
  console.error(msg, err);
  // database functions raise readable messages; pass those through
  const m = err?.message && !/violates|syntax|relation|column/i.test(err.message) ? err.message : msg;
  res.status(status).json({ error: m });
};

const settle = () => supabaseAdmin.rpc('pe_settle').then(() => {}, () => {});

async function getSettings() {
  const { data } = await supabaseAdmin.from('pe_settings').select('*').eq('id', 1).maybeSingle();
  return data || { enquiry_rewards: true, customer_bonuses: true, auto_fraud: true, nationwide: false, pilot_area: 'Entebbe', approve_hours: 72, attribution_days: 30, min_withdraw_credits: 10 };
}

async function isAdminUser(userId) {
  const { data } = await supabaseAdmin.from('user_roles').select('role').eq('user_id', userId);
  return (data || []).some((r) => r.role === 'admin' || r.role === 'finance_admin');
}

export const requirePromoteAdmin = async (req, res, next) => {
  try {
    if (await isAdminUser(req.user.id)) return next();
    res.status(403).json({ error: 'Admin role required' });
  } catch {
    res.status(500).json({ error: 'Role check failed' });
  }
};

async function people(ids) {
  const map = new Map();
  const list = Array.from(new Set(ids.filter(Boolean)));
  if (!list.length) return map;
  const { data } = await supabaseAdmin.from('profiles').select('id,full_name,avatar_url,town,district').in('id', list);
  (data || []).forEach((p) => map.set(p.id, p));
  return map;
}
const shortName = (full) => {
  const parts = String(full || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Tuungane member';
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
};

async function committedFor(campaignIds) {
  const map = new Map();
  if (!campaignIds.length) return map;
  const { data } = await supabaseAdmin.from('pe_rewards').select('campaign_id,credits,status,kind')
    .in('campaign_id', campaignIds);
  (data || []).forEach((r) => {
    const m = map.get(r.campaign_id) || { committed: 0, enquiries: 0, customers: 0 };
    if (['pending', 'approved', 'flagged'].includes(r.status)) m.committed = r1(m.committed + Number(r.credits));
    if (r.kind === 'enquiry' && r.status !== 'rejected' && r.status !== 'reversed') m.enquiries += 1;
    if (r.kind === 'customer' && r.status === 'approved') m.customers += 1;
    map.set(r.campaign_id, m);
  });
  return map;
}

function campaignCard(c, stats, owner, myLink) {
  const s = stats.get(c.id) || { committed: 0, enquiries: 0, customers: 0 };
  return {
    id: c.id,
    title: c.title,
    cover_url: c.cover_url,
    service_id: c.service_id,
    area: c.area,
    provider: { id: c.owner_user_id, name: owner?.full_name || 'Provider', avatar_url: owner?.avatar_url || null },
    reward_per_enquiry: c.reward_per_enquiry,
    bonus_per_customer: c.bonus_per_customer,
    pool_credits: c.pool_credits,
    credits_left: Math.max(0, r1(c.pool_credits - s.committed)),
    reward_ugx: Math.round(Number(c.reward_per_enquiry) * UGX_PER_CREDIT),
    ends_at: c.ends_at,
    status: c.status,
    end_reason: c.end_reason,
    my_link: myLink ? { id: myLink.id, code: myLink.code, visits: myLink.visits } : null,
  };
}

// ---------------------------------------------------------------------------
// Links & attribution
// ---------------------------------------------------------------------------

// POST /promote/visit/:code  (optional auth) — someone opened a promoter's link
export const visit = async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin.rpc('pe_visit', {
      p_code: String(req.params.code || '').slice(0, 40), p_customer: req.user?.id || null, p_count: true,
    });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return res.status(404).json({ error: 'Link not found' });
    res.json({ data: { campaign_id: row.r_campaign_id, service_id: row.r_service_id, status: row.r_status } });
  } catch (err) { fail(res, err, 'Could not open link'); }
};

// POST /promote/attribute { code } — a guest who opened a link has now signed in
export const attribute = async (req, res) => {
  try {
    const code = String(req.body?.code || '').slice(0, 40);
    if (!code) return res.json({ data: null });
    const { error } = await supabaseAdmin.rpc('pe_visit', { p_code: code, p_customer: req.user.id, p_count: false });
    if (error) throw error;
    res.json({ data: { ok: true } });
  } catch (err) { fail(res, err, 'Could not attach link'); }
};

// Called from contact actions (call / WhatsApp tap, start a chat). Never throws.
export async function recordEnquiry(customerId, providerId, method) {
  try {
    if (!customerId || !providerId || !UUID.test(String(providerId))) return;
    await supabaseAdmin.rpc('pe_record_enquiry', { p_customer: customerId, p_provider: providerId, p_method: method || 'other' });
  } catch (e) {
    console.error('recordEnquiry error:', e?.message || e);
  }
}

// ---------------------------------------------------------------------------
// Promoter
// ---------------------------------------------------------------------------

async function balanceOf(userId) {
  const { data } = await supabaseAdmin.rpc('pe_balance', { p_user: userId });
  const b = (Array.isArray(data) ? data[0] : data) || {};
  return { available: r1(b.available), pending: r1(b.pending), paying_out: r1(b.paying_out), earned_total: r1(b.earned_total) };
}

// GET /promote/summary — wallet card
export const getSummary = async (req, res) => {
  try {
    await settle();
    const uid = req.user.id;
    const [bal, { count: enquiries }, { data: links }] = await Promise.all([
      balanceOf(uid),
      supabaseAdmin.from('pe_rewards').select('id', { count: 'exact', head: true }).eq('promoter_id', uid).eq('kind', 'enquiry').in('status', ['pending', 'approved', 'flagged']),
      supabaseAdmin.from('pe_links').select('campaign_id, pe_campaigns!inner(status)').eq('promoter_id', uid).eq('pe_campaigns.status', 'active'),
    ]);
    res.json({ data: { ...bal, ugx_per_credit: UGX_PER_CREDIT, enquiries: enquiries || 0, active_campaigns: (links || []).length } });
  } catch (err) { fail(res, err, 'Failed to load summary'); }
};

// GET /promote/campaigns?area= — live campaigns to join
export const listCampaigns = async (req, res) => {
  try {
    await settle();
    const uid = req.user.id;
    let q = supabaseAdmin.from('pe_campaigns').select('*').eq('status', 'active').order('created_at', { ascending: false }).limit(60);
    const area = String(req.query.area || '').trim();
    if (area) q = q.ilike('area', `%${area}%`);
    const { data: camps, error } = await q;
    if (error) throw error;
    const ids = (camps || []).map((c) => c.id);
    const [stats, owners, { data: links }] = await Promise.all([
      committedFor(ids),
      people((camps || []).map((c) => c.owner_user_id)),
      ids.length ? supabaseAdmin.from('pe_links').select('id,campaign_id,code,visits').eq('promoter_id', uid).in('campaign_id', ids) : Promise.resolve({ data: [] }),
    ]);
    const myLinks = new Map((links || []).map((l) => [l.campaign_id, l]));
    let list = (camps || []).map((c) => campaignCard(c, stats, owners.get(c.owner_user_id), myLinks.get(c.id)))
      .filter((c) => c.credits_left > 0 && c.provider.id !== uid);
    const sort = String(req.query.sort || 'reward');
    if (sort === 'reward') list.sort((a, b) => (b.reward_per_enquiry + b.bonus_per_customer / 5) - (a.reward_per_enquiry + a.bonus_per_customer / 5));
    if (sort === 'ending') list.sort((a, b) => String(a.ends_at).localeCompare(String(b.ends_at)));
    res.json({ data: list });
  } catch (err) { fail(res, err, 'Failed to load campaigns'); }
};

// GET /promote/campaigns/:id
export const getCampaign = async (req, res) => {
  try {
    await settle();
    const uid = req.user.id;
    const { data: c } = await supabaseAdmin.from('pe_campaigns').select('*').eq('id', req.params.id).maybeSingle();
    if (!c || (c.status !== 'active' && c.owner_user_id !== uid)) {
      // promoters who joined can still see an ended campaign
      const { data: mine } = c ? await supabaseAdmin.from('pe_links').select('id').eq('campaign_id', c.id).eq('promoter_id', uid).maybeSingle() : { data: null };
      if (!c || !mine) return res.status(404).json({ error: 'Campaign not found' });
    }
    const [stats, owners, { data: link }, settings] = await Promise.all([
      committedFor([c.id]), people([c.owner_user_id]),
      supabaseAdmin.from('pe_links').select('id,code,visits').eq('campaign_id', c.id).eq('promoter_id', uid).maybeSingle(),
      getSettings(),
    ]);
    res.json({ data: {
      ...campaignCard(c, stats, owners.get(c.owner_user_id), link),
      rules: { approve_hours: settings.approve_hours, attribution_days: settings.attribution_days, min_withdraw_credits: settings.min_withdraw_credits, customer_bonuses: settings.customer_bonuses },
    } });
  } catch (err) { fail(res, err, 'Failed to load campaign'); }
};

// POST /promote/campaigns/:id/join — get my link
export const joinCampaign = async (req, res) => {
  try {
    const uid = req.user.id;
    const { data: c } = await supabaseAdmin.from('pe_campaigns').select('id,title,status,owner_user_id').eq('id', req.params.id).maybeSingle();
    if (!c || c.status !== 'active') return res.status(400).json({ error: 'This campaign isn’t running' });
    if (c.owner_user_id === uid) return res.status(400).json({ error: 'You can’t promote your own campaign' });
    const { data: existing } = await supabaseAdmin.from('pe_links').select('id,code,visits').eq('campaign_id', c.id).eq('promoter_id', uid).maybeSingle();
    if (existing) return res.json({ data: existing });
    for (let i = 0; i < 5; i += 1) {
      const code = `${slug(c.title)}-${code5()}`;
      const { data, error } = await supabaseAdmin.from('pe_links').insert({ campaign_id: c.id, promoter_id: uid, code }).select('id,code,visits').single();
      if (!error) return res.json({ data });
      if (!/duplicate/i.test(error.message)) throw error;
      const { data: again } = await supabaseAdmin.from('pe_links').select('id,code,visits').eq('campaign_id', c.id).eq('promoter_id', uid).maybeSingle();
      if (again) return res.json({ data: again });
    }
    res.status(500).json({ error: 'Could not create a link, please try again' });
  } catch (err) { fail(res, err, 'Failed to join campaign'); }
};

// GET /promote/mine — my campaigns with stats
export const listMine = async (req, res) => {
  try {
    await settle();
    const uid = req.user.id;
    const { data: links, error } = await supabaseAdmin.from('pe_links').select('id,campaign_id,code,visits,created_at').eq('promoter_id', uid).order('created_at', { ascending: false });
    if (error) throw error;
    const ids = (links || []).map((l) => l.campaign_id);
    if (!ids.length) return res.json({ data: [] });
    const [{ data: camps }, { data: rewards }] = await Promise.all([
      supabaseAdmin.from('pe_campaigns').select('*').in('id', ids),
      supabaseAdmin.from('pe_rewards').select('campaign_id,kind,credits,status,reason,created_at').eq('promoter_id', uid).in('campaign_id', ids).order('created_at', { ascending: false }),
    ]);
    const [stats, owners] = await Promise.all([committedFor(ids), people((camps || []).map((c) => c.owner_user_id))]);
    const byId = new Map((camps || []).map((c) => [c.id, c]));
    const out = (links || []).map((l) => {
      const c = byId.get(l.campaign_id);
      if (!c) return null;
      const mine = (rewards || []).filter((r) => r.campaign_id === c.id);
      const latestRejected = mine.find((r) => r.status === 'rejected');
      return {
        ...campaignCard(c, stats, owners.get(c.owner_user_id), l),
        stats: {
          visits: l.visits,
          enquiries: mine.filter((r) => r.kind === 'enquiry' && r.status !== 'rejected').length,
          pending: r1(mine.filter((r) => ['pending', 'flagged'].includes(r.status)).reduce((s, r) => s + Number(r.credits), 0)),
          customers: mine.filter((r) => r.kind === 'customer' && r.status === 'approved').length,
          earned: r1(mine.filter((r) => r.status === 'approved').reduce((s, r) => s + Number(r.credits), 0)),
          not_approved: mine.filter((r) => r.status === 'rejected').length,
        },
        last_rejection: latestRejected ? { reason: latestRejected.reason, at: latestRejected.created_at } : null,
      };
    }).filter(Boolean);
    res.json({ data: out });
  } catch (err) { fail(res, err, 'Failed to load your campaigns'); }
};

// GET /promote/wallet
export const getWallet = async (req, res) => {
  try {
    await settle();
    const uid = req.user.id;
    const [bal, settings, { data: cw }, { data: rewards }, { data: wds }] = await Promise.all([
      balanceOf(uid), getSettings(),
      supabaseAdmin.from('credit_wallets').select('balance').eq('user_id', uid).maybeSingle(),
      supabaseAdmin.from('pe_rewards').select('id,campaign_id,kind,credits,status,reason,approve_after,created_at,decided_at').eq('promoter_id', uid).order('created_at', { ascending: false }).limit(40),
      supabaseAdmin.from('pe_withdrawals').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(20),
    ]);
    const campIds = Array.from(new Set((rewards || []).map((r) => r.campaign_id)));
    const { data: camps } = campIds.length ? await supabaseAdmin.from('pe_campaigns').select('id,title,owner_user_id').in('id', campIds) : { data: [] };
    const owners = await people((camps || []).map((c) => c.owner_user_id));
    const campName = new Map((camps || []).map((c) => [c.id, owners.get(c.owner_user_id)?.full_name || c.title]));
    const history = [
      ...(rewards || []).map((r) => ({
        id: r.id, type: r.kind, status: r.status, credits: r.credits, reason: r.reason,
        title: `${r.kind === 'customer' ? 'Customer bonus' : 'Enquiry'} · ${campName.get(r.campaign_id) || 'Campaign'}`,
        at: r.decided_at || r.created_at, approve_after: r.approve_after,
      })),
      ...(wds || []).map((w) => ({
        id: w.id, type: 'withdrawal', status: w.status, credits: -w.credits, reason: w.admin_note,
        title: `Withdrawal to ${w.method === 'mtn' ? 'MTN' : 'Airtel'} ·· ${String(w.account).slice(-4)}`, at: w.processed_at || w.created_at,
      })),
    ].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 40);
    const last = (wds || [])[0];
    res.json({ data: {
      ...bal, bought: cw?.balance || 0, ugx_per_credit: UGX_PER_CREDIT, min_withdraw_credits: settings.min_withdraw_credits,
      approve_hours: settings.approve_hours,
      paying_out_to: (wds || []).find((w) => w.status === 'processing') ? `${last.method === 'mtn' ? 'MTN' : 'Airtel'} ·· ${String(last.account).slice(-4)}` : null,
      last_account: last ? { method: last.method, account: last.account } : null,
      history,
    } });
  } catch (err) { fail(res, err, 'Failed to load wallet'); }
};

// POST /promote/withdrawals { credits, method, account }
export const requestWithdrawal = async (req, res) => {
  try {
    const credits = r1(req.body?.credits);
    const method = req.body?.method === 'airtel' ? 'airtel' : 'mtn';
    const account = String(req.body?.account || '').replace(/[^0-9+]/g, '').slice(0, 16);
    if (account.replace(/\D/g, '').length < 9) return res.status(400).json({ error: 'Enter your Mobile Money number' });
    const { data, error } = await supabaseAdmin.rpc('pe_request_withdrawal', { p_user: req.user.id, p_credits: credits, p_method: method, p_account: account });
    if (error) return fail(res, error, 'Could not request withdrawal', 400);
    res.json({ data: { id: data } });
  } catch (err) { fail(res, err, 'Could not request withdrawal'); }
};

// GET /promote/leaderboard?scope=area|all|campaign&campaign=
export const getLeaderboard = async (req, res) => {
  try {
    await settle();
    const uid = req.user.id;
    const scope = ['area', 'all', 'campaign'].includes(req.query.scope) ? req.query.scope : 'area';
    let q = supabaseAdmin.from('pe_rewards').select('promoter_id,credits,kind,campaign_id').eq('status', 'approved').gte('created_at', monthStartIso());
    if (scope === 'campaign' && UUID.test(String(req.query.campaign || ''))) q = q.eq('campaign_id', req.query.campaign);
    const { data: rows, error } = await q.limit(5000);
    if (error) throw error;
    const agg = new Map();
    (rows || []).forEach((r) => {
      const a = agg.get(r.promoter_id) || { credits: 0, customers: 0 };
      a.credits = r1(a.credits + Number(r.credits)); if (r.kind === 'customer') a.customers += 1;
      agg.set(r.promoter_id, a);
    });
    if (!agg.has(uid)) agg.set(uid, { credits: 0, customers: 0 });
    const ppl = await people(Array.from(agg.keys()));
    const me = ppl.get(uid);
    const myArea = (me?.town || me?.district || '').trim();
    let list = Array.from(agg.entries()).map(([id, a]) => ({ id, ...a, p: ppl.get(id) }));
    if (scope === 'area' && myArea) {
      const lc = myArea.toLowerCase();
      list = list.filter((x) => x.id === uid || [x.p?.town, x.p?.district].some((v) => String(v || '').toLowerCase() === lc));
    }
    list.sort((a, b) => b.credits - a.credits || b.customers - a.customers);
    const ranked = list.map((x, i) => ({
      rank: i + 1, id: x.id, me: x.id === uid, name: x.id === uid ? 'You' : shortName(x.p?.full_name),
      avatar_url: x.p?.avatar_url || null, area: x.p?.town || x.p?.district || '', credits: x.credits, customers: x.customers,
    }));
    const mine = ranked.find((r) => r.me);
    const above = mine && mine.rank > 1 ? ranked[mine.rank - 2] : null;

    // Level from all-time confirmed customers
    const { count: allCustomers } = await supabaseAdmin.from('pe_rewards').select('id', { count: 'exact', head: true })
      .eq('promoter_id', uid).eq('kind', 'customer').eq('status', 'approved');
    const n = allCustomers || 0;
    const level = n >= 10 ? { name: 'Top promoter', next: null, need: 0, progress: 1 }
      : n >= 3 ? { name: 'Trusted promoter', next: 'Top promoter', need: 10 - n, progress: (n - 3) / 7 }
        : { name: 'Promoter', next: 'Trusted promoter', need: 3 - n, progress: n / 3 };

    res.json({ data: {
      scope, area: myArea || null, top: ranked.slice(0, 20), me: mine || null,
      behind_next: above ? r1(above.credits - (mine?.credits || 0)) : 0, level,
    } });
  } catch (err) { fail(res, err, 'Failed to load rankings'); }
};

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

async function ownsService(userId, serviceId) {
  const { data: s } = await supabaseAdmin.from('profile_services').select('id,title,photos,profile_id,user_profile_id,active').eq('id', serviceId).maybeSingle();
  if (!s) return null;
  if (s.user_profile_id === userId) return s;
  if (s.profile_id) {
    const { data: pp } = await supabaseAdmin.from('public_profiles').select('owner_id').eq('id', s.profile_id).maybeSingle();
    if (pp?.owner_id === userId) return s;
  }
  return null;
}

async function myCampaign(req, res) {
  const { data: c } = await supabaseAdmin.from('pe_campaigns').select('*').eq('id', req.params.id).maybeSingle();
  if (!c || c.owner_user_id !== req.user.id) { res.status(404).json({ error: 'Campaign not found' }); return null; }
  return c;
}

// GET /promote/provider/settings — what the create form needs
export const getProviderSettings = async (_req, res) => {
  try {
    const s = await getSettings();
    res.json({ data: { nationwide: s.nationwide, pilot_area: s.pilot_area, customer_bonuses: s.customer_bonuses, approve_hours: s.approve_hours, ugx_per_credit: UGX_PER_CREDIT, fee_share: FEE_SHARE } });
  } catch (err) { fail(res, err, 'Failed to load settings'); }
};

// POST /promote/provider/campaigns
export const createCampaign = async (req, res) => {
  try {
    const uid = req.user.id;
    const b = req.body || {};
    const settings = await getSettings();
    const svc = UUID.test(String(b.service_id || '')) ? await ownsService(uid, b.service_id) : null;
    if (!svc) return res.status(400).json({ error: 'Pick one of your services' });
    if (svc.active === false) return res.status(400).json({ error: 'Turn this service on before promoting it' });
    const budget = toInt(b.budget_ugx);
    if (budget < 20000 || budget % UGX_PER_CREDIT !== 0) return res.status(400).json({ error: 'Budget must be at least UGX 20,000, in thousands' });
    if (budget > 20000000) return res.status(400).json({ error: 'Budget is too large' });
    // Reward per enquiry in UGX: from 100, in steps of 100, up to 10,000 (0.1–10 credits)
    const rewardUgx = b.reward_per_enquiry_ugx != null ? toInt(b.reward_per_enquiry_ugx) : Math.round(Number(b.reward_per_enquiry) * UGX_PER_CREDIT);
    if (!(rewardUgx >= 100 && rewardUgx <= 10000) || rewardUgx % 100 !== 0) {
      return res.status(400).json({ error: 'Reward per enquiry must be UGX 100 to 10,000, in steps of 100' });
    }
    const reward = rewardUgx / UGX_PER_CREDIT;
    const bonus = settings.customer_bonuses ? toInt(b.bonus_per_customer) : 0;
    if (bonus < 0 || bonus > 50) return res.status(400).json({ error: 'Customer bonus must be 0–50 credits' });
    const duration = [7, 14, 30].includes(toInt(b.duration_days)) ? toInt(b.duration_days) : 30;
    const area = String(b.area || '').trim().slice(0, 80);
    if (!area) return res.status(400).json({ error: 'Choose where promoters should share' });
    if (!settings.nationwide && !area.toLowerCase().includes(String(settings.pilot_area || '').toLowerCase())) {
      return res.status(400).json({ error: `Promote & Earn is only running in ${settings.pilot_area} for now` });
    }
    const total = budget / UGX_PER_CREDIT;
    const fee = r1(total * FEE_SHARE);
    const pool = r1(total - fee);
    if (pool < reward + bonus) return res.status(400).json({ error: 'Budget is too small for these rewards' });
    const { data, error } = await supabaseAdmin.from('pe_campaigns').insert({
      owner_user_id: uid, service_id: svc.id, title: svc.title, cover_url: (svc.photos || [])[0] || null,
      area, radius_km: Math.min(100, Math.max(1, toInt(b.radius_km) || 15)),
      budget_ugx: budget, pool_credits: pool, fee_credits: fee, reward_per_enquiry: reward, bonus_per_customer: bonus,
      duration_days: duration, status: 'pending_payment',
    }).select('*').single();
    if (error) throw error;
    res.json({ data: { ...data, payment_reference: `PE-${String(data.id).slice(0, 6).toUpperCase()}` } });
  } catch (err) { fail(res, err, 'Could not create campaign'); }
};

// GET /promote/provider/campaigns
export const listProviderCampaigns = async (req, res) => {
  try {
    await settle();
    const { data: camps, error } = await supabaseAdmin.from('pe_campaigns').select('*').eq('owner_user_id', req.user.id).order('created_at', { ascending: false });
    if (error) throw error;
    const stats = await committedFor((camps || []).map((c) => c.id));
    res.json({ data: (camps || []).map((c) => ({ ...c, ...(stats.get(c.id) || { committed: 0, enquiries: 0, customers: 0 }), payment_reference: `PE-${String(c.id).slice(0, 6).toUpperCase()}` })) });
  } catch (err) { fail(res, err, 'Failed to load campaigns'); }
};

// GET /promote/provider/campaigns/:id — results + enquiries to check
export const getProviderCampaign = async (req, res) => {
  try {
    await settle();
    const c = await myCampaign(req, res); if (!c) return;
    const [{ data: links }, { data: rewards }] = await Promise.all([
      supabaseAdmin.from('pe_links').select('id,promoter_id,visits').eq('campaign_id', c.id),
      supabaseAdmin.from('pe_rewards').select('*').eq('campaign_id', c.id).order('created_at', { ascending: false }).limit(300),
    ]);
    const ppl = await people([...(rewards || []).map((r) => r.customer_id), ...(rewards || []).map((r) => r.promoter_id)]);
    const bonusFor = new Map((rewards || []).filter((r) => r.kind === 'customer').map((r) => [r.enquiry_id, r]));
    const enquiries = (rewards || []).filter((r) => r.kind === 'enquiry' && r.status !== 'rejected').map((r) => ({
      id: r.id, status: r.status, reason: r.reason, method: r.method, created_at: r.created_at, approve_after: r.approve_after,
      customer: { name: shortName(ppl.get(r.customer_id)?.full_name), avatar_url: ppl.get(r.customer_id)?.avatar_url || null },
      promoter: { name: shortName(ppl.get(r.promoter_id)?.full_name) },
      customer_bonus: bonusFor.has(r.id) ? { credits: bonusFor.get(r.id).credits, sale_type: bonusFor.get(r.id).sale_type } : null,
    }));
    const committed = r1((rewards || []).filter((r) => ['pending', 'approved', 'flagged'].includes(r.status)).reduce((s, r) => s + Number(r.credits), 0));
    res.json({ data: {
      ...c, committed,
      payment_reference: `PE-${String(c.id).slice(0, 6).toUpperCase()}`,
      stats: {
        promoters: (links || []).length,
        visits: (links || []).reduce((s, l) => s + l.visits, 0),
        enquiries: enquiries.length,
        customers: (rewards || []).filter((r) => r.kind === 'customer' && r.status === 'approved').length,
      },
      enquiries,
    } });
  } catch (err) { fail(res, err, 'Failed to load campaign'); }
};

// GET /promote/provider/campaigns/:id/report
export const getProviderReport = async (req, res) => {
  try {
    await settle();
    const c = await myCampaign(req, res); if (!c) return;
    const [{ data: links }, { data: rewards }] = await Promise.all([
      supabaseAdmin.from('pe_links').select('id,promoter_id,visits').eq('campaign_id', c.id),
      supabaseAdmin.from('pe_rewards').select('promoter_id,kind,credits,status').eq('campaign_id', c.id),
    ]);
    const live = (rewards || []).filter((r) => ['pending', 'approved', 'flagged'].includes(r.status));
    const enquiries = live.filter((r) => r.kind === 'enquiry').length;
    const customers = live.filter((r) => r.kind === 'customer' && r.status === 'approved').length;
    const spentCredits = r1((rewards || []).filter((r) => r.status === 'approved').reduce((s, r) => s + Number(r.credits), 0));
    const visits = (links || []).reduce((s, l) => s + l.visits, 0);
    const byPromoter = new Map();
    live.forEach((r) => {
      const a = byPromoter.get(r.promoter_id) || { enquiries: 0, customers: 0, credits: 0 };
      if (r.kind === 'enquiry') a.enquiries += 1; else a.customers += 1;
      a.credits = r1(a.credits + Number(r.credits));
      byPromoter.set(r.promoter_id, a);
    });
    const ppl = await people(Array.from(byPromoter.keys()));
    const best = Array.from(byPromoter.entries()).map(([id, a]) => ({ name: shortName(ppl.get(id)?.full_name), avatar_url: ppl.get(id)?.avatar_url || null, ...a }))
      .sort((x, y) => y.customers - x.customers || y.enquiries - x.enquiries).slice(0, 5);
    const totalSpendUgx = Math.round((spentCredits + c.fee_credits * (spentCredits / Math.max(0.1, c.pool_credits))) * UGX_PER_CREDIT);
    res.json({ data: {
      title: c.title, starts_at: c.starts_at, ends_at: c.ends_at, status: c.status,
      visits, enquiries, customers,
      spent_ugx: spentCredits * UGX_PER_CREDIT, pool_ugx: c.pool_credits * UGX_PER_CREDIT,
      cost_per_enquiry_ugx: enquiries ? Math.round(totalSpendUgx / enquiries) : null,
      cost_per_customer_ugx: customers ? Math.round(totalSpendUgx / customers) : null,
      conversion: enquiries ? customers / enquiries : null,
      best_promoters: best,
    } });
  } catch (err) { fail(res, err, 'Failed to load report'); }
};

// PATCH /promote/provider/campaigns/:id { action: pause | resume | end }
export const updateProviderCampaign = async (req, res) => {
  try {
    const c = await myCampaign(req, res); if (!c) return;
    const action = req.body?.action;
    if (action === 'pause' && c.status === 'active') {
      await supabaseAdmin.from('pe_campaigns').update({ status: 'paused', updated_at: new Date().toISOString() }).eq('id', c.id);
    } else if (action === 'resume' && c.status === 'paused') {
      await supabaseAdmin.from('pe_campaigns').update({ status: 'active', updated_at: new Date().toISOString() }).eq('id', c.id);
    } else if (action === 'end' && ['active', 'paused'].includes(c.status)) {
      const { error } = await supabaseAdmin.rpc('pe_close_campaign', { p_campaign: c.id, p_reason: 'owner' });
      if (error) throw error;
    } else if (action === 'cancel' && c.status === 'pending_payment') {
      await supabaseAdmin.from('pe_campaigns').update({ status: 'rejected', end_reason: 'owner', updated_at: new Date().toISOString() }).eq('id', c.id);
    } else {
      return res.status(400).json({ error: 'That change isn’t possible right now' });
    }
    res.json({ data: { ok: true } });
  } catch (err) { fail(res, err, 'Could not update campaign'); }
};

// POST /promote/provider/rewards/:id/report { note }
export const reportReward = async (req, res) => {
  try {
    const { error } = await supabaseAdmin.rpc('pe_report', { p_provider: req.user.id, p_reward: req.params.id, p_note: String(req.body?.note || '').slice(0, 500) });
    if (error) return fail(res, error, 'Could not report', 400);
    res.json({ data: { ok: true } });
  } catch (err) { fail(res, err, 'Could not report'); }
};

// POST /promote/provider/rewards/:id/confirm { sale_type, amount_ugx, receipt_url }
export const confirmCustomer = async (req, res) => {
  try {
    const saleType = ['booked', 'paid', 'other'].includes(req.body?.sale_type) ? req.body.sale_type : 'booked';
    const amount = toInt(req.body?.amount_ugx) || null;
    const receipt = /^https:\/\//.test(String(req.body?.receipt_url || '')) ? String(req.body.receipt_url).slice(0, 500) : null;
    const { data, error } = await supabaseAdmin.rpc('pe_confirm_customer', { p_provider: req.user.id, p_enquiry: req.params.id, p_sale_type: saleType, p_amount: amount, p_receipt: receipt });
    if (error) return fail(res, error, 'Could not confirm', 400);
    res.json({ data: { id: data } });
  } catch (err) { fail(res, err, 'Could not confirm'); }
};

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

const REASON_LABEL = {
  new_account: 'New account', burst: 'Many at once', pair_pattern: 'Pair pattern',
  provider_report: 'Provider report', self_referral: 'Self-referral', already_customer: 'Already a customer',
};

// GET /promote/admin/overview
export const adminOverview = async (_req, res) => {
  try {
    await settle();
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    const [settings, { data: held }, { data: recent }, { data: allRewards }, { data: wds }, { data: pendingCamps }, { data: payouts }] = await Promise.all([
      getSettings(),
      supabaseAdmin.from('pe_rewards').select('*').eq('status', 'flagged').order('created_at', { ascending: true }).limit(200),
      supabaseAdmin.from('pe_rewards').select('status,reason').gte('created_at', since).limit(10000),
      supabaseAdmin.from('pe_rewards').select('credits,status').in('status', ['pending', 'approved', 'flagged']).limit(50000),
      supabaseAdmin.from('pe_withdrawals').select('credits,status').in('status', ['processing', 'paid']).limit(50000),
      supabaseAdmin.from('pe_campaigns').select('*').eq('status', 'pending_payment').order('created_at', { ascending: true }),
      supabaseAdmin.from('pe_withdrawals').select('*').eq('status', 'processing').order('created_at', { ascending: true }),
    ]);
    const ppl = await people([
      ...(held || []).flatMap((r) => [r.promoter_id, r.provider_id, r.customer_id]),
      ...(pendingCamps || []).map((c) => c.owner_user_id), ...(payouts || []).map((w) => w.user_id),
    ]);
    const campIds = Array.from(new Set((held || []).map((r) => r.campaign_id)));
    const { data: camps } = campIds.length ? await supabaseAdmin.from('pe_campaigns').select('id,title').in('id', campIds) : { data: [] };
    const title = new Map((camps || []).map((c) => [c.id, c.title]));
    const decided = (recent || []).filter((r) => ['approved', 'rejected'].includes(r.status));
    const rejectedFraud = (recent || []).filter((r) => r.status === 'rejected' && !['already_customer'].includes(r.reason)).length;
    const owed = r1((allRewards || []).filter((r) => r.status === 'approved').reduce((s, r) => s + Number(r.credits), 0)
      - (wds || []).reduce((s, w) => s + Number(w.credits), 0));
    res.json({ data: {
      settings,
      totals: {
        held_credits: r1((held || []).reduce((s, r) => s + Number(r.credits), 0)),
        approval_rate: decided.length ? decided.filter((r) => r.status === 'approved').length / decided.length : null,
        owed_credits: Math.max(0, owed),
        fraud_rate: (recent || []).length ? rejectedFraud / recent.length : null,
      },
      queue: (held || []).map((r) => ({
        id: r.id, kind: r.kind, credits: r.credits, reason: r.reason, reason_label: REASON_LABEL[r.reason] || r.reason,
        provider_report: r.provider_report, created_at: r.created_at,
        promoter: shortName(ppl.get(r.promoter_id)?.full_name), provider: ppl.get(r.provider_id)?.full_name || '—',
        customer: shortName(ppl.get(r.customer_id)?.full_name), campaign: title.get(r.campaign_id) || 'Campaign',
      })),
      campaigns_awaiting_payment: (pendingCamps || []).map((c) => ({
        id: c.id, title: c.title, budget_ugx: c.budget_ugx, area: c.area, created_at: c.created_at,
        owner: ppl.get(c.owner_user_id)?.full_name || '—', payment_reference: `PE-${String(c.id).slice(0, 6).toUpperCase()}`,
      })),
      withdrawals: (payouts || []).map((w) => ({
        id: w.id, credits: Number(w.credits), ugx: Math.round(Number(w.credits) * UGX_PER_CREDIT), method: w.method, account: w.account, created_at: w.created_at,
        user: ppl.get(w.user_id)?.full_name || '—',
      })),
    } });
  } catch (err) { fail(res, err, 'Failed to load admin overview'); }
};

// PATCH /promote/admin/settings
export const adminUpdateSettings = async (req, res) => {
  try {
    const b = req.body || {};
    const patch = {};
    ['enquiry_rewards', 'customer_bonuses', 'auto_fraud', 'nationwide'].forEach((k) => { if (typeof b[k] === 'boolean') patch[k] = b[k]; });
    if (typeof b.pilot_area === 'string' && b.pilot_area.trim()) patch.pilot_area = b.pilot_area.trim().slice(0, 60);
    if (!Object.keys(patch).length) return res.status(400).json({ error: 'Nothing to change' });
    patch.updated_at = new Date().toISOString();
    const { data, error } = await supabaseAdmin.from('pe_settings').update(patch).eq('id', 1).select('*').single();
    if (error) throw error;
    res.json({ data });
  } catch (err) { fail(res, err, 'Could not save settings'); }
};

// POST /promote/admin/rewards/:id { approve, reason }
export const adminDecide = async (req, res) => {
  try {
    const { error } = await supabaseAdmin.rpc('pe_decide', {
      p_reward: req.params.id, p_approve: !!req.body?.approve, p_admin: req.user.id,
      p_reason: req.body?.reason ? String(req.body.reason).slice(0, 60) : null,
    });
    if (error) return fail(res, error, 'Could not save decision', 400);
    res.json({ data: { ok: true } });
  } catch (err) { fail(res, err, 'Could not save decision'); }
};

// POST /promote/admin/campaigns/:id { action: activate | reject, payment_ref }
export const adminCampaign = async (req, res) => {
  try {
    const { data: c } = await supabaseAdmin.from('pe_campaigns').select('*').eq('id', req.params.id).maybeSingle();
    if (!c) return res.status(404).json({ error: 'Campaign not found' });
    const now = new Date();
    if (req.body?.action === 'activate' && c.status === 'pending_payment') {
      const { error } = await supabaseAdmin.from('pe_campaigns').update({
        status: 'active', payment_ref: String(req.body?.payment_ref || '').slice(0, 80) || null,
        starts_at: now.toISOString(), ends_at: new Date(now.getTime() + c.duration_days * 864e5).toISOString(), updated_at: now.toISOString(),
      }).eq('id', c.id).eq('status', 'pending_payment');
      if (error) throw error;
    } else if (req.body?.action === 'reject' && c.status === 'pending_payment') {
      await supabaseAdmin.from('pe_campaigns').update({ status: 'rejected', end_reason: 'admin', updated_at: now.toISOString() }).eq('id', c.id);
    } else if (req.body?.action === 'end' && ['active', 'paused'].includes(c.status)) {
      const { error } = await supabaseAdmin.rpc('pe_close_campaign', { p_campaign: c.id, p_reason: 'admin' });
      if (error) throw error;
    } else {
      return res.status(400).json({ error: 'That change isn’t possible right now' });
    }
    res.json({ data: { ok: true } });
  } catch (err) { fail(res, err, 'Could not update campaign'); }
};

// POST /promote/admin/withdrawals/:id { status: paid | rejected, note }
export const adminWithdrawal = async (req, res) => {
  try {
    const status = req.body?.status === 'paid' ? 'paid' : req.body?.status === 'rejected' ? 'rejected' : null;
    if (!status) return res.status(400).json({ error: 'Choose paid or rejected' });
    const { data, error } = await supabaseAdmin.from('pe_withdrawals').update({
      status, admin_note: req.body?.note ? String(req.body.note).slice(0, 300) : null, processed_at: new Date().toISOString(),
    }).eq('id', req.params.id).eq('status', 'processing').select('id');
    if (error) throw error;
    if (!data?.length) return res.status(400).json({ error: 'Already processed' });
    res.json({ data: { ok: true } });
  } catch (err) { fail(res, err, 'Could not update withdrawal'); }
};
