import crypto from 'crypto';
import { supabaseAdmin } from '../lib/supabaseClient.js';

const MIN_WITHDRAWAL = 20000;
const PLATFORMS = [
  ['tiktok', /(^|\.)tiktok\.com$/],
  ['instagram', /(^|\.)instagram\.com$/],
  ['facebook', /(^|\.)(facebook\.com|fb\.watch|fb\.com)$/],
  ['x', /(^|\.)(x\.com|twitter\.com)$/],
  ['youtube', /(^|\.)(youtube\.com|youtu\.be)$/],
];

const toInt = (v) => {
  const n = Math.floor(Number(String(v ?? '').replace(/[^0-9.]/g, '')));
  return Number.isFinite(n) ? n : 0;
};

const slugBase = (s) =>
  String(s || 'link').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 14) || 'link';

const randomCode = () => crypto.randomBytes(4).toString('base64url').replace(/[^a-zA-Z0-9]/g, '').slice(0, 5).toLowerCase();

const hashIp = (req) => {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = fwd || req.socket?.remoteAddress || '';
  if (!ip) return null;
  const salt = process.env.AFFILIATE_IP_SALT || process.env.SUPABASE_URL || 'tuungane';
  return crypto.createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 32);
};

const isAdminUser = async (userId) => {
  const { data } = await supabaseAdmin.from('user_roles').select('role').eq('user_id', userId);
  return (data || []).some((r) => r.role === 'admin' || r.role === 'finance_admin');
};

const monthStartIso = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
};

async function ownerNames(ownerIds) {
  const map = new Map();
  if (!ownerIds.length) return map;
  const { data } = await supabaseAdmin.from('profiles').select('id,full_name').in('id', ownerIds);
  (data || []).forEach((p) => map.set(p.id, { name: p.full_name }));
  const { data: sp } = await supabaseAdmin.from('service_profiles').select('user_id,business_name,verified').in('user_id', ownerIds);
  (sp || []).forEach((s) => {
    const cur = map.get(s.user_id) || {};
    map.set(s.user_id, { ...cur, business: s.business_name, verified: s.verified === 'verified' || s.verified === 'featured' });
  });
  return map;
}

async function balanceFor(userId) {
  const [{ data: links }, { data: payouts }, { data: posts }] = await Promise.all([
    supabaseAdmin.from('affiliate_links').select('id,earned_ugx,clicks,product_id').eq('user_id', userId),
    supabaseAdmin.from('affiliate_payouts').select('amount_ugx,status').eq('user_id', userId),
    supabaseAdmin.from('affiliate_social_posts').select('link_id,status,reported_views,verified_views,reviewed_at').eq('user_id', userId),
  ]);
  const earned = (links || []).reduce((s, l) => s + (l.earned_ugx || 0), 0);
  const out = (payouts || []).filter((p) => p.status !== 'rejected').reduce((s, p) => s + p.amount_ugx, 0);

  // Pending: reported-but-unverified views, valued at each product's cpv
  let pending = 0;
  const checking = (posts || []).filter((p) => p.status === 'checking');
  if (checking.length) {
    const productIds = Array.from(new Set((links || []).map((l) => l.product_id)));
    const { data: prods } = productIds.length
      ? await supabaseAdmin.from('affiliate_products').select('id,cpv_ugx').in('id', productIds)
      : { data: [] };
    const cpvByProduct = new Map((prods || []).map((p) => [p.id, p.cpv_ugx]));
    const productByLink = new Map((links || []).map((l) => [l.id, l.product_id]));
    pending = checking.reduce((s, p) => {
      const cpv = cpvByProduct.get(productByLink.get(p.link_id)) || 0;
      return s + Math.max(p.reported_views - p.verified_views, 0) * cpv;
    }, 0);
  }
  return { earned, available: Math.max(earned - out, 0), pending, links: links || [], posts: posts || [] };
}

// ---------- Public click tracking ----------

// POST /api/affiliate/click/:code — records a click and returns where to send the visitor.
export const trackClick = async (req, res) => {
  try {
    const code = String(req.params.code || '').toLowerCase().slice(0, 40);
    const { data, error } = await supabaseAdmin.rpc('record_affiliate_click', {
      p_code: code,
      p_ip_hash: hashIp(req),
      p_user_agent: String(req.headers['user-agent'] || ''),
      p_referer: String(req.body?.referrer || req.headers.referer || ''),
    });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return res.status(404).json({ error: 'Link not found' });
    res.json({ data: { destination: row.destination_url, counted: !!row.counted } });
  } catch (err) {
    console.error('Affiliate click error:', err);
    res.status(500).json({ error: 'Could not record click' });
  }
};

// ---------- Affiliate (promoter) side ----------

export const getSummary = async (req, res) => {
  try {
    const userId = req.user.id;
    const b = await balanceFor(userId);
    const linkIds = b.links.map((l) => l.id);
    let monthClicks = 0;
    let monthEarned = 0;
    if (linkIds.length) {
      const { data: clicks } = await supabaseAdmin
        .from('affiliate_clicks').select('amount_ugx,counted')
        .in('link_id', linkIds).gte('created_at', monthStartIso());
      (clicks || []).forEach((c) => { if (c.counted) { monthClicks += 1; monthEarned += c.amount_ugx; } });
    }
    // View earnings verified this month (approximation: verified views × cpv of the post's product)
    const monthPosts = b.posts.filter((p) => p.status === 'verified' && p.reviewed_at && p.reviewed_at >= monthStartIso());
    if (monthPosts.length) {
      const productIds = Array.from(new Set(b.links.map((l) => l.product_id)));
      const { data: prods } = await supabaseAdmin.from('affiliate_products').select('id,cpv_ugx').in('id', productIds);
      const cpv = new Map((prods || []).map((p) => [p.id, p.cpv_ugx]));
      const productByLink = new Map(b.links.map((l) => [l.id, l.product_id]));
      monthPosts.forEach((p) => { monthEarned += p.verified_views * (cpv.get(productByLink.get(p.link_id)) || 0); });
    }
    const verifiedViews = b.posts.reduce((s, p) => s + (p.verified_views || 0), 0);
    res.json({
      data: {
        earned_total: b.earned,
        earned_month: monthEarned,
        available: b.available,
        pending: b.pending,
        clicks_total: b.links.reduce((s, l) => s + (l.clicks || 0), 0),
        clicks_month: monthClicks,
        views_verified: verifiedViews,
        links_active: b.links.length,
        min_withdrawal: MIN_WITHDRAWAL,
      },
    });
  } catch (err) {
    console.error('Affiliate summary error:', err);
    res.status(500).json({ error: 'Failed to load affiliate summary' });
  }
};

export const listProducts = async (req, res) => {
  try {
    const userId = req.user.id;
    const sort = req.query.sort === 'recent' ? 'recent' : 'pay';
    const { data: prods, error } = await supabaseAdmin
      .from('affiliate_products').select('*').eq('status', 'active').order('created_at', { ascending: false }).limit(100);
    if (error) throw error;
    const live = (prods || []).filter((p) => p.budget_ugx - p.spent_ugx > 0);
    const { data: myLinks } = await supabaseAdmin.from('affiliate_links').select('id,product_id,code').eq('user_id', userId);
    const linkByProduct = new Map((myLinks || []).map((l) => [l.product_id, l]));
    const owners = await ownerNames(Array.from(new Set(live.map((p) => p.owner_user_id))));
    const rows = live.map((p) => {
      const o = owners.get(p.owner_user_id) || {};
      return {
        ...p,
        budget_left_ugx: p.budget_ugx - p.spent_ugx,
        owner_name: p.brand_name || o.business || o.name || 'Tuungane provider',
        owner_verified: !!o.verified,
        is_mine: p.owner_user_id === userId,
        my_link: linkByProduct.get(p.id) || null,
      };
    });
    if (sort === 'pay') rows.sort((a, b) => (b.cpc_ugx * 25 + b.cpv_ugx * 1000) - (a.cpc_ugx * 25 + a.cpv_ugx * 1000));
    res.json({ data: rows });
  } catch (err) {
    console.error('Affiliate products error:', err);
    res.status(500).json({ error: 'Failed to load products' });
  }
};

export const createLink = async (req, res) => {
  try {
    const userId = req.user.id;
    const productId = String(req.body?.product_id || '');
    const { data: prod } = await supabaseAdmin.from('affiliate_products').select('id,title,status,owner_user_id').eq('id', productId).maybeSingle();
    if (!prod || prod.status !== 'active') return res.status(404).json({ error: 'This product is not available' });
    if (prod.owner_user_id === userId) return res.status(400).json({ error: 'You cannot promote your own product' });

    const { data: existing } = await supabaseAdmin.from('affiliate_links').select('*').eq('user_id', userId).eq('product_id', productId).maybeSingle();
    if (existing) return res.json({ data: existing });

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = `${slugBase(prod.title)}-${randomCode()}`;
      const { data, error } = await supabaseAdmin.from('affiliate_links').insert({ user_id: userId, product_id: productId, code }).select().single();
      if (!error) return res.status(201).json({ data });
      if (error.code !== '23505') throw error; // retry on unique clash only
      const { data: again } = await supabaseAdmin.from('affiliate_links').select('*').eq('user_id', userId).eq('product_id', productId).maybeSingle();
      if (again) return res.json({ data: again });
    }
    res.status(500).json({ error: 'Could not generate a link, please try again' });
  } catch (err) {
    console.error('Affiliate create link error:', err);
    res.status(500).json({ error: 'Could not generate link' });
  }
};

export const listMyLinks = async (req, res) => {
  try {
    const userId = req.user.id;
    const { data: links, error } = await supabaseAdmin.from('affiliate_links').select('*').eq('user_id', userId).order('created_at', { ascending: false });
    if (error) throw error;
    const productIds = Array.from(new Set((links || []).map((l) => l.product_id)));
    const linkIds = (links || []).map((l) => l.id);
    const [{ data: prods }, { data: posts }] = await Promise.all([
      productIds.length ? supabaseAdmin.from('affiliate_products').select('*').in('id', productIds) : Promise.resolve({ data: [] }),
      linkIds.length ? supabaseAdmin.from('affiliate_social_posts').select('link_id,verified_views,reported_views,status').in('link_id', linkIds) : Promise.resolve({ data: [] }),
    ]);
    const owners = await ownerNames(Array.from(new Set((prods || []).map((p) => p.owner_user_id))));
    const pmap = new Map((prods || []).map((p) => [p.id, p]));
    res.json({
      data: (links || []).map((l) => {
        const p = pmap.get(l.product_id) || null;
        const lp = (posts || []).filter((x) => x.link_id === l.id);
        const o = p ? owners.get(p.owner_user_id) || {} : {};
        return {
          ...l,
          product: p && { ...p, owner_name: p.brand_name || o.business || o.name || 'Tuungane provider', budget_left_ugx: p.budget_ugx - p.spent_ugx },
          views_verified: lp.reduce((s, x) => s + x.verified_views, 0),
          posts_count: lp.length,
          posts_checking: lp.filter((x) => x.status === 'checking').length,
        };
      }),
    });
  } catch (err) {
    console.error('Affiliate links error:', err);
    res.status(500).json({ error: 'Failed to load links' });
  }
};

export const getLink = async (req, res) => {
  try {
    const userId = req.user.id;
    const { data: link } = await supabaseAdmin.from('affiliate_links').select('*').eq('id', req.params.id).maybeSingle();
    if (!link || link.user_id !== userId) return res.status(404).json({ error: 'Link not found' });
    const since = new Date(Date.now() - 7 * 86400000);
    since.setUTCHours(0, 0, 0, 0);
    const [{ data: prod }, { data: posts }, { data: clicks }] = await Promise.all([
      supabaseAdmin.from('affiliate_products').select('*').eq('id', link.product_id).maybeSingle(),
      supabaseAdmin.from('affiliate_social_posts').select('*').eq('link_id', link.id).order('created_at', { ascending: false }),
      supabaseAdmin.from('affiliate_clicks').select('created_at,counted').eq('link_id', link.id).gte('created_at', since.toISOString()),
    ]);
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      days.push({ date: d.toISOString().slice(0, 10), clicks: 0 });
    }
    (clicks || []).forEach((c) => {
      if (!c.counted) return;
      const day = days.find((d) => d.date === c.created_at.slice(0, 10));
      if (day) day.clicks += 1;
    });
    const owners = prod ? await ownerNames([prod.owner_user_id]) : new Map();
    const o = prod ? owners.get(prod.owner_user_id) || {} : {};
    res.json({
      data: {
        ...link,
        product: prod && { ...prod, owner_name: prod.brand_name || o.business || o.name || 'Tuungane provider' },
        posts: posts || [],
        views_verified: (posts || []).reduce((s, p) => s + p.verified_views, 0),
        daily: days,
      },
    });
  } catch (err) {
    console.error('Affiliate link detail error:', err);
    res.status(500).json({ error: 'Failed to load link' });
  }
};

export const addSocialPost = async (req, res) => {
  try {
    const userId = req.user.id;
    const { data: link } = await supabaseAdmin.from('affiliate_links').select('id,user_id').eq('id', req.params.id).maybeSingle();
    if (!link || link.user_id !== userId) return res.status(404).json({ error: 'Link not found' });

    let url;
    try {
      url = new URL(String(req.body?.url || '').trim());
      if (!/^https?:$/.test(url.protocol)) throw new Error('bad protocol');
    } catch {
      return res.status(400).json({ error: 'Paste a full link, e.g. https://www.tiktok.com/@you/video/…' });
    }
    const host = url.hostname.toLowerCase();
    const platform = (PLATFORMS.find(([, re]) => re.test(host)) || ['other'])[0];
    if (platform === 'other') return res.status(400).json({ error: 'Only TikTok, Instagram, Facebook, X or YouTube links are supported' });
    const reported = Math.min(toInt(req.body?.reported_views), 100000000);

    const { data, error } = await supabaseAdmin.from('affiliate_social_posts')
      .insert({ link_id: link.id, user_id: userId, platform, url: url.toString().slice(0, 600), reported_views: reported })
      .select().single();
    if (error) {
      if (error.code === '23505') return res.status(409).json({ error: 'You already added this post' });
      throw error;
    }
    res.status(201).json({ data });
  } catch (err) {
    console.error('Affiliate add post error:', err);
    res.status(500).json({ error: 'Could not add post' });
  }
};

export const updateSocialPostViews = async (req, res) => {
  try {
    const userId = req.user.id;
    const { data: post } = await supabaseAdmin.from('affiliate_social_posts').select('id,user_id,status').eq('id', req.params.postId).maybeSingle();
    if (!post || post.user_id !== userId) return res.status(404).json({ error: 'Post not found' });
    const reported = Math.min(toInt(req.body?.reported_views), 100000000);
    const { data, error } = await supabaseAdmin.from('affiliate_social_posts')
      .update({ reported_views: reported, status: post.status === 'rejected' ? 'rejected' : 'checking' })
      .eq('id', post.id).select().single();
    if (error) throw error;
    res.json({ data });
  } catch (err) {
    console.error('Affiliate update post error:', err);
    res.status(500).json({ error: 'Could not update views' });
  }
};

export const listPayouts = async (req, res) => {
  try {
    const userId = req.user.id;
    const [{ data, error }, b] = await Promise.all([
      supabaseAdmin.from('affiliate_payouts').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
      balanceFor(userId),
    ]);
    if (error) throw error;
    res.json({ data: { payouts: data || [], available: b.available, pending: b.pending, earned_total: b.earned, min_withdrawal: MIN_WITHDRAWAL } });
  } catch (err) {
    console.error('Affiliate payouts error:', err);
    res.status(500).json({ error: 'Failed to load payouts' });
  }
};

export const requestPayout = async (req, res) => {
  try {
    const userId = req.user.id;
    const amount = toInt(req.body?.amount);
    const method = String(req.body?.method || '');
    const account = String(req.body?.account || '').trim().slice(0, 64);
    if (!['mtn', 'airtel', 'bank'].includes(method)) return res.status(400).json({ error: 'Choose where to send the money' });
    if (!account) return res.status(400).json({ error: 'Add the account to send to' });
    if (method !== 'bank' && !/^\+?[0-9 ]{9,15}$/.test(account)) return res.status(400).json({ error: 'Enter a valid mobile money number' });
    if (amount < MIN_WITHDRAWAL) return res.status(400).json({ error: `Minimum withdrawal is UGX ${MIN_WITHDRAWAL.toLocaleString()}` });

    const { data, error } = await supabaseAdmin.rpc('request_affiliate_payout', {
      p_user_id: userId, p_amount: amount, p_method: method, p_account: account,
    });
    if (error) {
      if (/insufficient_balance/.test(error.message)) return res.status(400).json({ error: 'That’s more than your available balance' });
      if (/minimum_withdrawal/.test(error.message)) return res.status(400).json({ error: `Minimum withdrawal is UGX ${MIN_WITHDRAWAL.toLocaleString()}` });
      throw error;
    }
    res.status(201).json({ data: { id: data } });
  } catch (err) {
    console.error('Affiliate payout request error:', err);
    res.status(500).json({ error: 'Could not request withdrawal' });
  }
};

// ---------- Product owner side ----------

export const listMyProducts = async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin.from('affiliate_products').select('*').eq('owner_user_id', req.user.id).order('created_at', { ascending: false });
    if (error) throw error;
    const ids = (data || []).map((p) => p.id);
    const { data: links } = ids.length ? await supabaseAdmin.from('affiliate_links').select('product_id,clicks').in('product_id', ids) : { data: [] };
    res.json({
      data: (data || []).map((p) => {
        const pl = (links || []).filter((l) => l.product_id === p.id);
        return { ...p, affiliates: pl.length, clicks: pl.reduce((s, l) => s + l.clicks, 0), budget_left_ugx: p.budget_ugx - p.spent_ugx };
      }),
    });
  } catch (err) {
    console.error('Affiliate my products error:', err);
    res.status(500).json({ error: 'Failed to load your products' });
  }
};

export const createProduct = async (req, res) => {
  try {
    const userId = req.user.id;
    const b = req.body || {};
    const cpc = toInt(b.cpc_ugx);
    const cpv = toInt(b.cpv_ugx);
    const budget = toInt(b.budget_ugx);
    if (cpc <= 0 && cpv <= 0) return res.status(400).json({ error: 'Set a pay per click or per view' });
    if (budget < 10000) return res.status(400).json({ error: 'Budget must be at least UGX 10,000' });

    let title = String(b.title || '').trim().slice(0, 100);
    let description = String(b.description || '').trim().slice(0, 1000);
    let image = b.image_url ? String(b.image_url).slice(0, 600) : null;
    let destination = String(b.destination_url || '').trim();
    let serviceId = b.service_id ? String(b.service_id) : null;

    if (serviceId) {
      const { data: svc } = await supabaseAdmin.from('profile_services').select('id,title,description,photos,profile_id,user_profile_id').eq('id', serviceId).maybeSingle();
      if (!svc) return res.status(404).json({ error: 'Service not found' });
      let owns = svc.user_profile_id === userId;
      if (!owns && svc.profile_id) {
        const { data: pp } = await supabaseAdmin.from('public_profiles').select('owner_id').eq('id', svc.profile_id).maybeSingle();
        owns = pp?.owner_id === userId;
      }
      if (!owns) return res.status(403).json({ error: 'You can only promote your own services' });
      title = title || svc.title;
      description = description || svc.description || '';
      image = image || (Array.isArray(svc.photos) ? svc.photos[0] : null) || null;
      destination = `/service/${svc.id}`;
    } else {
      try {
        const u = new URL(destination);
        if (u.protocol !== 'https:') throw new Error('https only');
      } catch {
        return res.status(400).json({ error: 'Add a valid https:// product link or pick one of your services' });
      }
    }
    if (!title) return res.status(400).json({ error: 'Product name is required' });

    const { data, error } = await supabaseAdmin.from('affiliate_products').insert({
      owner_user_id: userId,
      service_id: serviceId,
      title,
      description,
      image_url: image,
      destination_url: destination,
      brand_name: b.brand_name ? String(b.brand_name).slice(0, 80) : null,
      cpc_ugx: cpc,
      cpv_ugx: cpv,
      budget_ugx: budget,
      status: 'pending', // goes live once Tuungane confirms the budget payment
    }).select().single();
    if (error) throw error;
    res.status(201).json({ data });
  } catch (err) {
    console.error('Affiliate create product error:', err);
    res.status(500).json({ error: 'Could not create product' });
  }
};

export const updateMyProductStatus = async (req, res) => {
  try {
    const { data: p } = await supabaseAdmin.from('affiliate_products').select('id,owner_user_id,status').eq('id', req.params.id).maybeSingle();
    if (!p || p.owner_user_id !== req.user.id) return res.status(404).json({ error: 'Product not found' });
    const next = String(req.body?.status || '');
    // Owners may pause/resume a live product or end it; activation from pending is admin-only.
    const allowed = { active: ['paused', 'ended'], paused: ['active', 'ended'], pending: ['ended'] };
    if (!(allowed[p.status] || []).includes(next)) return res.status(400).json({ error: 'That change is not allowed' });
    const { data, error } = await supabaseAdmin.from('affiliate_products').update({ status: next, updated_at: new Date().toISOString() }).eq('id', p.id).select().single();
    if (error) throw error;
    res.json({ data });
  } catch (err) {
    console.error('Affiliate product status error:', err);
    res.status(500).json({ error: 'Could not update product' });
  }
};

// ---------- Admin (finance) actions — for the admin console ----------

export const requireAffiliateAdmin = async (req, res, next) => {
  try {
    if (await isAdminUser(req.user.id)) return next();
    res.status(403).json({ error: 'Admin role required' });
  } catch (err) {
    res.status(500).json({ error: 'Role check failed' });
  }
};

export const adminOverview = async (_req, res) => {
  try {
    const [{ data: products }, { data: posts }, { data: payouts }] = await Promise.all([
      supabaseAdmin.from('affiliate_products').select('*').order('created_at', { ascending: false }).limit(200),
      supabaseAdmin.from('affiliate_social_posts').select('*').eq('status', 'checking').order('created_at').limit(200),
      supabaseAdmin.from('affiliate_payouts').select('*').eq('status', 'processing').order('created_at').limit(200),
    ]);
    res.json({ data: { products: products || [], posts_to_check: posts || [], payouts_to_process: payouts || [] } });
  } catch (err) {
    console.error('Affiliate admin overview error:', err);
    res.status(500).json({ error: 'Failed to load affiliate admin data' });
  }
};

export const adminSetProductStatus = async (req, res) => {
  try {
    const status = String(req.body?.status || '');
    if (!['pending', 'active', 'paused', 'ended'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
    const patch = { status, updated_at: new Date().toISOString() };
    if (req.body?.budget_ugx != null) patch.budget_ugx = toInt(req.body.budget_ugx);
    const { data, error } = await supabaseAdmin.from('affiliate_products').update(patch).eq('id', req.params.id).select().single();
    if (error) throw error;
    res.json({ data });
  } catch (err) {
    console.error('Affiliate admin product error:', err);
    res.status(500).json({ error: 'Could not update product' });
  }
};

export const adminReviewPost = async (req, res) => {
  try {
    if (req.body?.reject) {
      const { data, error } = await supabaseAdmin.from('affiliate_social_posts')
        .update({ status: 'rejected', admin_note: req.body?.note || null, reviewed_at: new Date().toISOString() })
        .eq('id', req.params.id).select().single();
      if (error) throw error;
      return res.json({ data });
    }
    const { data, error } = await supabaseAdmin.rpc('verify_affiliate_post', {
      p_post_id: req.params.id, p_views: toInt(req.body?.views), p_note: req.body?.note || null,
    });
    if (error) throw error;
    res.json({ data: { paid_ugx: data } });
  } catch (err) {
    console.error('Affiliate admin post error:', err);
    res.status(500).json({ error: 'Could not review post' });
  }
};

export const adminProcessPayout = async (req, res) => {
  try {
    const status = String(req.body?.status || '');
    if (!['paid', 'rejected'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
    const { data, error } = await supabaseAdmin.from('affiliate_payouts')
      .update({ status, admin_note: req.body?.note || null, processed_at: new Date().toISOString() })
      .eq('id', req.params.id).eq('status', 'processing').select().single();
    if (error) throw error;
    res.json({ data });
  } catch (err) {
    console.error('Affiliate admin payout error:', err);
    res.status(500).json({ error: 'Could not update payout' });
  }
};
