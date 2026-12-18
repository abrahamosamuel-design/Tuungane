// Reviews written from a service page ("Write a review" after Call / WhatsApp).
import { supabaseAdmin } from '../lib/supabaseClient.js';
import { flushServiceCache } from './services.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const REVIEW_TAGS = ['On time', 'Quality work', 'Fair price', 'Friendly', 'Clean & tidy', 'Easy to reach'];
const HIRED = ['yes', 'not_yet', 'no'];

// Postgres "column does not exist" (before the review_details migration is applied)
const missingColumn = (e) => e && (e.code === '42703' || e.code === 'PGRST204' || /column .* does not exist|Could not find the '.*' column/i.test(e.message || ''));

// GET /service-reviews/status?provider=<user id>
// Has this signed-in user contacted the provider by call / WhatsApp, and have they reviewed them?
export const getStatus = async (req, res) => {
  try {
    const userId = req.user.id;
    const provider = String(req.query.provider || '');
    if (!UUID.test(provider)) return res.status(400).json({ error: 'Invalid provider' });
    const [{ data: contact }, { data: review }] = await Promise.all([
      supabaseAdmin.from('contact_logs').select('contact_method, created_at')
        .eq('customer_id', userId).eq('provider_id', provider)
        .in('contact_method', ['call', 'phone', 'whatsapp'])
        .order('created_at', { ascending: false }).limit(1).maybeSingle(),
      supabaseAdmin.from('reviews').select('*').eq('provider_user_id', provider).eq('user_id', userId).maybeSingle(),
    ]);
    res.json({ data: {
      contacted: contact ? { method: contact.contact_method === 'phone' ? 'call' : contact.contact_method, at: contact.created_at } : null,
      review: review ? (() => {
        const raw = String(review.text || '');
        const m = raw.match(/\[MEDIA\](.*?)\[\/MEDIA\]/s);
        let legacyMedia = [];
        try { legacyMedia = m ? JSON.parse(m[1]) : []; } catch { legacyMedia = []; }
        return {
          id: review.id, rating: review.rating, text: raw.replace(/\n*\[MEDIA\].*?\[\/MEDIA\]/s, '').trim(),
          hired: review.hired ?? null, tags: review.tags ?? [],
          media_urls: review.media_urls?.length ? review.media_urls : legacyMedia, created_at: review.created_at,
        };
      })() : null,
    } });
  } catch (err) {
    console.error('service review status error:', err);
    res.status(500).json({ error: 'Failed to load review status' });
  }
};

// POST /service-reviews  { provider_user_id, public_profile_id?, service_id?, rating, text, hired, tags[], media_urls[] }
export const submitReview = async (req, res) => {
  try {
    const userId = req.user.id;
    const b = req.body || {};
    const provider = String(b.provider_user_id || '');
    if (!UUID.test(provider)) return res.status(400).json({ error: 'Invalid provider' });
    if (provider === userId) return res.status(400).json({ error: 'You can’t review your own service' });
    const rating = Math.round(Number(b.rating));
    if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ error: 'Choose a rating from 1 to 5 stars' });
    const text = String(b.text || '').trim().slice(0, 500);
    const hired = HIRED.includes(b.hired) ? b.hired : null;
    const tags = Array.isArray(b.tags) ? b.tags.filter((t) => REVIEW_TAGS.includes(t)).slice(0, 6) : [];
    const media = Array.isArray(b.media_urls) ? b.media_urls.filter((u) => typeof u === 'string' && /^https:\/\//.test(u)).slice(0, 4) : [];
    const publicProfileId = UUID.test(String(b.public_profile_id || '')) ? b.public_profile_id : null;
    const serviceId = UUID.test(String(b.service_id || '')) ? b.service_id : null;

    // The provider must exist (also guards against reviewing random ids)
    const { data: prov } = await supabaseAdmin.from('profiles').select('id').eq('id', provider).maybeSingle();
    if (!prov) return res.status(404).json({ error: 'Provider not found' });

    const base = { provider_user_id: provider, user_id: userId, rating, public_profile_id: publicProfileId };
    let { error } = await supabaseAdmin.from('reviews').upsert(
      { ...base, text, service_id: serviceId, hired, tags, media_urls: media, updated_at: new Date().toISOString() },
      { onConflict: 'provider_user_id,user_id' },
    );
    if (error && missingColumn(error)) {
      // Database not migrated yet: keep the review, store photos the old way
      const legacyText = media.length ? `${text}\n\n[MEDIA]${JSON.stringify(media)}[/MEDIA]` : text;
      ({ error } = await supabaseAdmin.from('reviews').upsert({ ...base, text: legacyText }, { onConflict: 'provider_user_id,user_id' }));
    }
    if (error) throw error;
    flushServiceCache();
    res.json({ data: { ok: true } });
  } catch (err) {
    console.error('submit review error:', err);
    res.status(500).json({ error: 'Couldn’t post your review. Please try again.' });
  }
};
