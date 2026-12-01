import { supabaseAdmin } from '../lib/supabaseClient.js';

// GET /api/provider-reviews/me — every review the signed-in provider has received,
// from both `reviews` and `service_feedback`, with the provider's reply (if any)
// and endorsements (provider_recommendations).
export const getMyReviews = async (req, res) => {
  try {
    const userId = req.user.id;
    const [rRes, fRes, recRes] = await Promise.all([
      supabaseAdmin.from('reviews').select('id,rating,text,created_at,user_id')
        .eq('provider_user_id', userId).eq('hidden', false).order('created_at', { ascending: false }),
      supabaseAdmin.from('service_feedback').select('id,rating,review_text,service_provided,created_at,customer_id')
        .eq('provider_id', userId).eq('is_visible', true).order('created_at', { ascending: false }),
      supabaseAdmin.from('provider_recommendations').select('id,service,message,rating,created_at,user_id')
        .eq('provider_user_id', userId).eq('hidden', false).order('created_at', { ascending: false }),
    ]);
    if (rRes.error) throw rRes.error;

    const reviews = (rRes.data || []).map((r) => ({
      source: 'review', id: r.id, rating: r.rating, text: r.text || '', service: null,
      created_at: r.created_at, author_id: r.user_id,
    }));
    const feedback = (fRes.data || []).map((f) => ({
      source: 'feedback', id: f.id, rating: f.rating, text: f.review_text || '', service: f.service_provided || null,
      created_at: f.created_at, author_id: f.customer_id, verified_job: true,
    }));
    const all = [...reviews, ...feedback].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));

    const recs = recRes.data || [];
    const authorIds = Array.from(new Set([...all.map((r) => r.author_id), ...recs.map((r) => r.user_id)].filter(Boolean)));
    const pm = new Map();
    if (authorIds.length) {
      const { data: ps } = await supabaseAdmin.from('profiles').select('id,full_name,avatar_url').in('id', authorIds);
      (ps || []).forEach((p) => pm.set(p.id, { full_name: p.full_name, avatar_url: p.avatar_url }));
    }

    let replies = [];
    if (all.length) {
      const { data: rp, error: rpErr } = await supabaseAdmin
        .from('review_replies').select('review_source,review_id,text,created_at')
        .eq('provider_user_id', userId);
      if (!rpErr) replies = rp || [];
    }
    const rmap = new Map(replies.map((r) => [`${r.review_source}:${r.review_id}`, r]));

    res.json({
      data: {
        reviews: all.map((r) => ({
          ...r,
          author: pm.get(r.author_id) || null,
          reply: rmap.get(`${r.source}:${r.id}`) || null,
        })),
        endorsements: recs.map((r) => ({ ...r, author: pm.get(r.user_id) || null })),
      },
    });
  } catch (err) {
    console.error('Error fetching my reviews:', err);
    res.status(500).json({ error: 'Failed to fetch reviews' });
  }
};

// PUT /api/provider-reviews/:source/:id/reply  { text }
export const replyToReview = async (req, res) => {
  try {
    const userId = req.user.id;
    const { source, id } = req.params;
    const text = String(req.body?.text || '').trim();
    if (!['review', 'feedback'].includes(source)) return res.status(400).json({ error: 'Invalid review source' });
    if (!text || text.length > 1000) return res.status(400).json({ error: 'Reply must be 1–1000 characters' });

    const table = source === 'review' ? 'reviews' : 'service_feedback';
    const ownerCol = source === 'review' ? 'provider_user_id' : 'provider_id';
    const { data: row, error: rowErr } = await supabaseAdmin.from(table).select(`id, ${ownerCol}`).eq('id', id).maybeSingle();
    if (rowErr) throw rowErr;
    if (!row) return res.status(404).json({ error: 'Review not found' });
    if (row[ownerCol] !== userId) return res.status(403).json({ error: 'You can only reply to your own reviews' });

    const { data, error } = await supabaseAdmin
      .from('review_replies')
      .upsert({ review_source: source, review_id: id, provider_user_id: userId, text, updated_at: new Date().toISOString() },
        { onConflict: 'review_source,review_id' })
      .select()
      .single();
    if (error) throw error;
    res.json({ data });
  } catch (err) {
    console.error('Error replying to review:', err);
    res.status(500).json({ error: 'Failed to post reply' });
  }
};
