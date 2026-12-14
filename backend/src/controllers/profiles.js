import { supabaseAdmin } from '../lib/supabaseClient.js';

// ---- Private User Profile (profiles table) ----

export const getMyProfile = async (req, res) => {
  try {
    const userId = req.user.id;
    let { data, error } = await supabaseAdmin
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();

    if (error) throw error;

    const metaName = (req.user.user_metadata?.full_name || req.user.user_metadata?.name || '').trim() || null;
    const metaAvatar = req.user.user_metadata?.avatar_url || req.user.user_metadata?.picture || null;
    const metaPhone = (req.user.user_metadata?.phone || req.user.phone || '').trim() || null;

    if (!data) {
      const { data: newProfile, error: insertError } = await supabaseAdmin
        .from("profiles")
        .insert([{ id: userId, full_name: metaName, avatar_url: metaAvatar, phone: metaPhone }])
        .select()
        .single();
      
      if (insertError) throw insertError;
      data = newProfile;
    } else {
      const updates = {};
      const curName = (data.full_name || '').trim();
      const isPlaceholderName = !curName || ['anonymous user', 'unnamed user', 'unnamed', 'user'].includes(curName.toLowerCase());

      if (isPlaceholderName && metaName) {
        updates.full_name = metaName;
        data.full_name = metaName;
      }

      if (!data.avatar_url && metaAvatar) {
        updates.avatar_url = metaAvatar;
        data.avatar_url = metaAvatar;
      }

      if (!data.phone && metaPhone) {
        updates.phone = metaPhone;
        data.phone = metaPhone;
      }

      if (Object.keys(updates).length > 0) {
        await supabaseAdmin.from("profiles").update(updates).eq("id", userId);
      }
    }

    res.json({ data });
  } catch (err) {
    console.error('Error fetching my profile:', err);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
};

export const getMyRoles = async (req, res) => {
  try {
    const userId = req.user.id;
    const { data, error } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", userId);
    if (error) throw error;
    res.json({ data: (data || []).map(r => r.role) });
  } catch (err) {
    console.error('Error fetching my roles:', err);
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
};

export const getMyCounts = async (req, res) => {
  try {
    const userId = req.user.id;
    const [
      { count: notificationsCount },
      { count: activeRequestsCount },
      { data: unreadMessagesData }
    ] = await Promise.all([
      supabaseAdmin.from("notifications").select("*", { count: "exact", head: true }).eq("user_id", userId).eq("read", false),
      supabaseAdmin.from("service_requests").select("*", { count: "exact", head: true }).or(`customer_id.eq.${userId},provider_id.eq.${userId}`).not("status", "in", "(completed,cancelled,disputed)"),
      supabaseAdmin.rpc("get_unread_message_count", { _user_id: userId })
    ]);

    // Manually query conversations for unread counts
    const { data: convs } = await supabaseAdmin
      .from("conversations")
      .select("customer_id, provider_id, customer_unread_count, provider_unread_count")
      .or(`customer_id.eq.${userId},provider_id.eq.${userId}`);
      
    const unreadMessagesCount = (convs || []).reduce((acc, c) => {
      const count = c.customer_id === userId ? c.customer_unread_count : c.provider_unread_count;
      return acc + (count || 0);
    }, 0);

    res.json({
      data: {
        notifications: notificationsCount || 0,
        activeRequests: activeRequestsCount || 0,
        unreadMessages: unreadMessagesCount || 0
      }
    });
  } catch (err) {
    console.error('Error fetching my counts:', err);
    res.status(500).json({ error: 'Failed to fetch counts' });
  }
};

export const getMyPostAsOptions = async (req, res) => {
  try {
    const userId = req.user.id;
    const [{ data: me }, { data: sp }] = await Promise.all([
      supabaseAdmin.from("profiles").select("id,full_name,avatar_url").eq("id", userId).maybeSingle(),
      supabaseAdmin.from("service_profiles").select("user_id,business_name,cover_url").eq("user_id", userId).maybeSingle(),
    ]);
    res.json({ data: { me, sp, bp: [] } });
  } catch (err) {
    console.error('Error fetching post as options:', err);
    res.status(500).json({ error: 'Failed to fetch options' });
  }
};

export const getProviderContacts = async (req, res) => {
  try {
    const userId = req.user.id;
    const { data } = await supabaseAdmin
      .from("contact_logs")
      .select("customer_id,service_request_id,contact_method,clicked_at")
      .eq("provider_id", userId)
      .order("clicked_at", { ascending: false })
      .limit(100);

    const map = new Map();
    for (const r of (data || [])) {
      const key = r.customer_id;
      const existing = map.get(key);
      if (existing) {
        existing.methods.add(r.contact_method);
      } else {
        map.set(key, {
          customer_id: r.customer_id,
          service_request_id: r.service_request_id,
          last_at: r.clicked_at,
          methods: new Set([r.contact_method])
        });
      }
    }
    const list = Array.from(map.values());
    const ids = list.map((r) => r.customer_id);
    const { data: profs } = ids.length
      ? await supabaseAdmin.from("profiles").select("id,full_name,avatar_url").in("id", ids)
      : { data: [] };
    const pm = new Map((profs || []).map((p) => [p.id, { full_name: p.full_name, avatar_url: p.avatar_url }]));

    // Transform Sets to arrays for JSON serialization
    const finalData = list.map((r) => ({
      ...r,
      methods: Array.from(r.methods),
      profile: pm.get(r.customer_id)
    }));

    res.json({ data: finalData });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch contacts' });
  }
};

export const getCustomerContacts = async (req, res) => {
  try {
    const userId = req.user.id;
    const { limit = 5 } = req.query;

    const { data } = await supabaseAdmin
      .from("contact_logs")
      .select("provider_id,service_request_id,contact_method,clicked_at")
      .eq("customer_id", userId)
      .order("clicked_at", { ascending: false })
      .limit(parseInt(limit, 10) || 100);

    const map = new Map();
    for (const r of (data || [])) {
      const key = r.provider_id;
      const existing = map.get(key);
      if (existing) {
        existing.methods.add(r.contact_method);
      } else {
        map.set(key, {
          provider_id: r.provider_id,
          service_request_id: r.service_request_id,
          last_at: r.clicked_at,
          methods: new Set([r.contact_method])
        });
      }
    }
    const list = Array.from(map.values()).slice(0, parseInt(limit, 10) || 5);
    const ids = list.map((r) => r.provider_id);
    const { data: profs } = ids.length
      ? await supabaseAdmin.from("profiles").select("id,full_name,avatar_url").in("id", ids)
      : { data: [] };
    const pm = new Map((profs || []).map((p) => [p.id, { full_name: p.full_name, avatar_url: p.avatar_url }]));

    // Transform Sets to arrays for JSON serialization
    const finalData = list.map((r) => ({
      ...r,
      methods: Array.from(r.methods),
      profile: pm.get(r.provider_id)
    }));

    res.json({ data: finalData });
  } catch (err) {
    console.error('Error fetching customer contacts:', err);
    res.status(500).json({ error: 'Failed to fetch customer contacts' });
  }
};

export const getMyPublicProfiles = async (req, res) => {
  try {
    const userId = req.user.id;
    const { data: profiles, error: pError } = await supabaseAdmin
      .from("public_profiles")
      .select("id,name,profile_type,category_slug,subcategory,district,town,verified,avatar_url")
      .eq("owner_id", userId)
      .order("created_at", { ascending: true });

    if (pError) throw pError;

    const list = profiles || [];
    const enriched = await Promise.all(
      list.map(async (p) => {
        const [{ count: sc }, { count: pr }, { data: reviewsRes }] = await Promise.all([
          supabaseAdmin.from("profile_services").select("*", { count: "exact", head: true }).eq("profile_id", p.id),
          supabaseAdmin.from("service_requests").select("*", { count: "exact", head: true }).eq("public_profile_id", p.id).eq("status", "requested"),
          supabaseAdmin.from("reviews").select("rating").eq("public_profile_id", p.id),
        ]);
        const ratings = (reviewsRes || []).map((r) => r.rating).filter((n) => typeof n === "number");
        const avg = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;
        return {
          ...p,
          serviceCount: sc || 0,
          pendingRequests: pr || 0,
          rating: avg,
          reviewCount: ratings.length,
        };
      })
    );
    res.json({ data: enriched });
  } catch (err) {
    console.error('Error fetching my public profiles:', err);
    res.status(500).json({ error: 'Failed to fetch public profiles' });
  }
};

export const deletePublicProfile = async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    // Verify ownership
    const { data: existing, error: err1 } = await supabaseAdmin
      .from("public_profiles")
      .select("owner_id")
      .eq("id", id)
      .single();

    if (err1 || existing.owner_id !== userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    await supabaseAdmin.from("profile_services").delete().eq("profile_id", id);
    const { error } = await supabaseAdmin.from("public_profiles").delete().eq("id", id);

    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting public profile:', err);
    res.status(500).json({ error: 'Failed to delete public profile' });
  }
};

export const browseProfiles = async (req, res) => {
  try {
    const { data: publicProfiles, error: pError } = await supabaseAdmin
      .from("public_profiles")
      .select("id,owner_id,slug,name,profile_type,bio,avatar_url,cover_url,district,town,area,verified,is_featured,created_at")
      .eq("suspended", false)
      .order("is_featured", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100);

    if (pError) throw pError;

    // Fetch all active services and legacy directory listings
    const [{ data: ps, error: sError }, { data: vssRows }] = await Promise.all([
      supabaseAdmin
        .from("profile_services")
        .select("id,profile_id,user_profile_id,title,category_slug,subcategory,is_primary,price_type,price_fixed_ugx,price_min_ugx,price_max_ugx,price_currency,photos,created_at")
        .eq("active", true)
        .order("is_primary", { ascending: false })
        .order("sort_order")
        .limit(500),
      supabaseAdmin
        .from("v_search_services_enriched")
        .select("*"),
    ]);

    let services = ps || [];
    let profiles = publicProfiles || [];

    // Map existing public profile owners so we know if an owner already has a public profile
    const ownerToPublicProfile = new Map();
    const profileIdsSet = new Set();
    profiles.forEach(p => {
      profileIdsSet.add(p.id);
      if (p.owner_id) ownerToPublicProfile.set(p.owner_id, p);
    });

    // Re-map services that have no profile_id:
    // If the owner has a public profile, attach the service to that public profile!
    // If not, set s.profile_id to user_profile_id so it can be grouped under that user
    const seenServiceIds = new Set();
    services = services.map(s => {
      seenServiceIds.add(s.id);
      if (!s.profile_id && s.user_profile_id) {
        const pub = ownerToPublicProfile.get(s.user_profile_id);
        if (pub) {
          s.profile_id = pub.id;
        } else {
          s.profile_id = s.user_profile_id;
        }
      }
      return s;
    });

    // Include legacy/standalone directory services from v_search_services_enriched not already in profile_services
    for (const v of vssRows || []) {
      if (!v.service_id || seenServiceIds.has(v.service_id)) {
        continue;
      }
      seenServiceIds.add(v.service_id);
      const targetProfileId = profileIdsSet.has(v.service_id)
        ? v.service_id
        : (ownerToPublicProfile.get(v.user_id)?.id || v.user_id || v.service_id);
      services.push({
        id: v.service_id,
        profile_id: targetProfileId,
        user_profile_id: v.user_id || targetProfileId,
        title: v.business_name || v.subcategory || v.profile_full_name || "Service Listing",
        category_slug: v.category_slug || "other",
        subcategory: v.subcategory || "General",
        is_primary: false,
        price_type: v.price_type || null,
        price_fixed_ugx: v.price_fixed_ugx || null,
        price_min_ugx: v.price_min_ugx || null,
        price_max_ugx: v.price_max_ugx || null,
        price_currency: v.price_currency || "UGX",
        photos: v.media_urls || (v.cover_url ? [v.cover_url] : []),
        created_at: v.created_at || null,
      });
    }

    // Now find any user IDs that have services but DO NOT have a public profile
    const orphanUserIds = [...new Set(
      services
        .filter(s => s.profile_id === s.user_profile_id && !ownerToPublicProfile.has(s.user_profile_id))
        .map(s => s.user_profile_id)
    )];

    if (orphanUserIds.length > 0) {
      const { data: userProfiles } = await supabaseAdmin
        .from("profiles")
        .select("id,full_name,avatar_url,bio,district,town,area,is_provider,profile_identity")
        .in("id", orphanUserIds);

      if (userProfiles) {
        userProfiles.forEach(up => {
          profiles.push({
            id: up.id, 
            owner_id: up.id,
            slug: `user-${up.id.substring(0,8)}`,
            name: up.full_name || "Service Provider",
            profile_type: up.profile_identity || "individual",
            bio: up.bio || "",
            avatar_url: up.avatar_url,
            cover_url: null,
            district: up.district || null,
            town: up.town || null,
            area: up.area || null,
            verified: up.is_provider ? "verified" : "unverified",
            is_featured: false
          });
        });
      }
    }

    const ids = profiles.map((p) => p.id);
    const ownerIds = profiles.map((p) => p.owner_id).filter(Boolean);

    const mediaOrFilter = [];
    if (ids.length > 0) mediaOrFilter.push(`public_profile_id.in.(${ids.join(',')})`);
    if (ownerIds.length > 0) mediaOrFilter.push(`service_user_id.in.(${ownerIds.join(',')})`);

    if (mediaOrFilter.length > 0) {
      const { data: media } = await supabaseAdmin
        .from("service_media")
        .select("public_profile_id,service_user_id,url,thumbnail_url,kind,is_cover,sort_order")
        .or(mediaOrFilter.join(','))
        .order("is_cover", { ascending: false })
        .order("sort_order", { ascending: true });

      // Attach media from service_media if available, and if no cover_url
      if (media && media.length > 0) {
        profiles.forEach(p => {
          if (!p.cover_url) {
            const pMedia = media.filter(x => x.public_profile_id === p.id || (p.owner_id && x.service_user_id === p.owner_id));
            if (pMedia.length > 0) {
              // 1. Prefer marked cover that is an image
              const coverImg = pMedia.find(x => x.is_cover && (!x.kind || x.kind === 'photo') && !x.url.endsWith('.mp4'));
              // 2. Next prefer any photo
              const anyPhoto = pMedia.find(x => (!x.kind || x.kind === 'photo') && !x.url.endsWith('.mp4'));
              // 3. Next prefer video thumbnail
              const videoThumb = pMedia.find(x => x.thumbnail_url);
              
              const chosen = coverImg?.url || anyPhoto?.url || videoThumb?.thumbnail_url;
              if (chosen) {
                p.cover_url = chosen;
              }
            }
          }
        });
      }
    }

    // Fallback 1: If a profile still has no cover_url, check its services for photos
    profiles.forEach(p => {
      if (!p.cover_url) {
        const pSvcs = services.filter(s => s.profile_id === p.id);
        const withPhoto = pSvcs.find(s => s.photos && s.photos.length > 0);
        if (withPhoto && withPhoto.photos?.[0]) {
          p.cover_url = withPhoto.photos[0];
        }
      }
      // Fallback 2: If still no cover_url, use profile avatar_url (e.g. business flyers or logos)
      if (!p.cover_url && p.avatar_url) {
        p.cover_url = p.avatar_url;
      }
    });

    res.json({ data: { profiles, services } });
  } catch (err) {
    console.error('Error browsing profiles:', err);
    res.status(500).json({ error: 'Failed to browse profiles' });
  }
};

export const updateMyProfile = async (req, res) => {
  try {
    const userId = req.user.id;
    const patch = req.body;
    const { error } = await supabaseAdmin.from("profiles").update(patch).eq("id", userId);

    if (error) throw error;

    if (patch?.phone) {
      await Promise.allSettled([
        supabaseAdmin.from("service_profiles").update({ phone: patch.phone }).eq("user_id", userId).is("phone", null),
        supabaseAdmin.from("public_profiles").update({ phone: patch.phone }).eq("owner_id", userId).is("phone", null),
      ]);
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Error updating profile:', err);
    res.status(500).json({ error: 'Failed to update profile' });
  }
};

export const updateMyProfileFull = async (req, res) => {
  try {
    const userId = req.user.id;
    const pick = (obj, keys) => {
      if (!obj || typeof obj !== 'object') return undefined;
      const out = {};
      for (const k of keys) if (obj[k] !== undefined) out[k] = obj[k];
      return Object.keys(out).length ? out : undefined;
    };
    // Only fields a user may edit about themselves — never verification, roles or suspension flags.
    const profilePatch = pick(req.body.profilePatch, ['full_name', 'bio', 'town', 'district', 'area', 'avatar_url']);
    const serviceProfilePatch = pick(req.body.serviceProfilePatch, [
      'business_name', 'bio', 'town', 'district', 'phone', 'whatsapp', 'email', 'years_experience', 'availability',
      'areas_served', 'category_slug', 'subcategory', 'cover_url', 'header_url', 'price_type', 'price_fixed_ugx',
      'price_min_ugx', 'price_max_ugx', 'price_currency', 'price_note',
    ]);

    if (profilePatch) {
      const { error: e1 } = await supabaseAdmin.from("profiles").update(profilePatch).eq("id", userId);
      if (e1) throw e1;
    }

    if (serviceProfilePatch) {
      // 1. Update service_profiles
      const { error: e2 } = await supabaseAdmin.from("service_profiles").update(serviceProfilePatch).eq("user_id", userId);
      if (e2) throw e2;

      // 2. Also update public_profiles to keep them in sync
      const pubPatch = {};
      if (serviceProfilePatch.cover_url !== undefined) pubPatch.cover_url = serviceProfilePatch.cover_url;
      if (serviceProfilePatch.business_name !== undefined) pubPatch.name = serviceProfilePatch.business_name;
      if (serviceProfilePatch.bio !== undefined) pubPatch.bio = serviceProfilePatch.bio;
      if (serviceProfilePatch.category_slug !== undefined) pubPatch.category_slug = serviceProfilePatch.category_slug;
      if (serviceProfilePatch.subcategory !== undefined) pubPatch.subcategory = serviceProfilePatch.subcategory;
      if (serviceProfilePatch.district !== undefined) pubPatch.district = serviceProfilePatch.district;
      if (serviceProfilePatch.town !== undefined) pubPatch.town = serviceProfilePatch.town;

      if (Object.keys(pubPatch).length > 0) {
        const { error: e3 } = await supabaseAdmin
          .from("public_profiles")
          .update(pubPatch)
          .eq("owner_id", userId)
          .eq("profile_type", "individual");
        if (e3) throw e3;
      }
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Error updating full profile:', err);
    res.status(500).json({ error: 'Failed to update full profile' });
  }
};

export const getMyProfileDetails = async (req, res) => {
  try {
    const userId = req.user.id;
    let { data: p } = await supabaseAdmin.from("profiles").select("*").eq("id", userId).maybeSingle();

    if (!p) {
      const metaName = req.user.user_metadata?.full_name || req.user.user_metadata?.name || 'Anonymous User';
      const metaAvatar = req.user.user_metadata?.avatar_url || req.user.user_metadata?.picture || null;
      const { data: newProfile, error: insertError } = await supabaseAdmin
        .from("profiles")
        .insert([{ id: userId, full_name: metaName, avatar_url: metaAvatar }])
        .select()
        .single();
      
      if (insertError) throw insertError;
      p = newProfile;
    } else {
      let updated = false;
      let newName = p.full_name;
      let newAvatar = p.avatar_url;

      if (!newName || newName.trim() === '') {
        const metaName = req.user.user_metadata?.full_name || req.user.user_metadata?.name;
        if (metaName) {
          newName = metaName;
          updated = true;
        }
      }

      if (!newAvatar) {
        const metaAvatar = req.user.user_metadata?.avatar_url || req.user.user_metadata?.picture;
        if (metaAvatar) {
          newAvatar = metaAvatar;
          updated = true;
        }
      }

      if (updated) {
        await supabaseAdmin.from("profiles").update({ full_name: newName, avatar_url: newAvatar }).eq("id", userId);
        p.full_name = newName;
        p.avatar_url = newAvatar;
      }
    }

    const [
      { data: f },
      { data: s },
      { count: rc },
      { count: rec }
    ] = await Promise.all([
      supabaseAdmin.from("follows").select("provider_user_id").eq("follower_id", userId),
      supabaseAdmin.from("saved_providers").select("provider_user_id").eq("user_id", userId),
      supabaseAdmin.from("reviews").select("*", { count: "exact", head: true }).eq("user_id", userId),
      supabaseAdmin.from("provider_recommendations").select("*", { count: "exact", head: true }).eq("user_id", userId)
    ]);

    const fIds = (f || []).map(x => x.provider_user_id);
    let following = [];
    if (fIds.length) {
      const { data: ps } = await supabaseAdmin.from("profiles").select("id,full_name,avatar_url").in("id", fIds);
      following = ps || [];
    }

    const sIds = (s || []).map(x => x.provider_user_id);
    let saved = [];
    if (sIds.length) {
      const { data: ps } = await supabaseAdmin.from("profiles").select("id,full_name,avatar_url").in("id", sIds);
      saved = ps || [];
    }

    res.json({
      data: {
        profile: p,
        following,
        saved,
        reviewsCount: rc || 0,
        recsCount: rec || 0
      }
    });
  } catch (err) {
    console.error('Error fetching my profile details:', err);
    res.status(500).json({ error: 'Failed to fetch my profile details' });
  }
};

export const getPrivacySettings = async (req, res) => {
  try {
    const userId = req.user.id;
    const { data, error } = await supabaseAdmin
      .from('provider_privacy_settings')
      .select('contact_reveal_policy,phone_visibility')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;
    res.json({ data });
  } catch (err) {
    console.error('Error fetching privacy settings:', err);
    res.status(500).json({ error: 'Failed to fetch privacy settings' });
  }
};

export const updatePrivacySettings = async (req, res) => {
  try {
    const userId = req.user.id;
    // Only allow known fields with known values (prevents writing other users' rows)
    const PHONE = ['allow_calls', 'messages_first', 'logged_in_only', 'hidden'];
    const POLICY = ['after_request', 'after_accept', 'after_selected', 'never'];
    const patch = {};
    if (PHONE.includes(req.body?.phone_visibility)) patch.phone_visibility = req.body.phone_visibility;
    if (POLICY.includes(req.body?.contact_reveal_policy)) patch.contact_reveal_policy = req.body.contact_reveal_policy;
    if (Object.keys(patch).length === 0) return res.status(400).json({ error: 'Nothing to update' });
    const { data, error } = await supabaseAdmin
      .from('provider_privacy_settings')
      .upsert({ user_id: userId, ...patch }, { onConflict: "user_id" })
      .select()
      .single();

    if (error) throw error;
    res.json({ data });
  } catch (err) {
    console.error('Error updating privacy settings:', err);
    res.status(500).json({ error: 'Failed to update privacy settings' });
  }
};

export const getProviderTrustStats = async (req, res) => {
  try {
    const { id } = req.params;
    const { data, error } = await supabaseAdmin
      .from('provider_trust_stats')
      .select('*')
      .eq('provider_id', id)
      .maybeSingle();

    if (error) throw error;
    res.json({ data });
  } catch (err) {
    console.error('Error fetching provider trust stats:', err);
    res.status(500).json({ error: 'Failed to fetch trust stats' });
  }
};

// ---- Public Profiles (public_profiles table) ----

export const getProfileById = async (req, res) => {
  try {
    const { id } = req.params;
    const { data, error } = await supabaseAdmin
      .from('public_profiles')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Profile not found' });

    res.json({ data });
  } catch (err) {
    console.error('Error fetching profile:', err);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
};

import { createClient } from '@supabase/supabase-js';

const getSupabaseUserClient = (req) => {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
  const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
  const token = req.headers.authorization?.split(' ')[1];
  return createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
};

export const createBusinessProfile = async (req, res) => {
  try {
    const userId = req.user.id;
    const { name, slug, district, town, bio, avatar_url } = req.body;
    const supabaseUser = getSupabaseUserClient(req);

    // Ensure slug is unique, append random string if needed (already done in frontend but good to be safe)

    const payload = {
      owner_id: userId,
      profile_type: "business",
      name: name,
      slug: slug,
      category_slug: "other", // default required field
      subcategory: "General Business",
      district: district || null,
      town: town || null,
      bio: bio || "",
      avatar_url: avatar_url || null,
      active: true,
      verified: "unverified"
    };

    const { data: profile, error } = await supabaseUser
      .from("public_profiles")
      .insert(payload)
      .select()
      .single();

    if (error) throw error;

    res.status(201).json({ data: profile });
  } catch (err) {
    console.error('Error creating business profile:', err);
    res.status(500).json({ error: 'Failed to create business profile' });
  }
};

export const createPublicProfile = async (req, res) => {
  try {
    const userId = req.user.id;
    const { name, category_slug, subcategory, district, town, bio, promo_plan, price, price_unit, packages, images, attach_to } = req.body;
    const supabaseUser = getSupabaseUserClient(req);

    let profileId = null;
    let userProfileId = null;

    if (attach_to === 'individual') {
      userProfileId = userId;
    } else if (attach_to) {
      // Check if user owns this business profile
      const { data: businessProfile, error: eErr } = await supabaseUser
        .from('public_profiles')
        .select('id')
        .eq('id', attach_to)
        .eq('owner_id', userId)
        .single();

      if (eErr || !businessProfile) {
        throw new Error("Business profile not found or access denied");
      }
      profileId = businessProfile.id;
    } else {
      // Fallback: Check if they have an existing profile
      const { data: existingProfiles } = await supabaseUser
        .from('public_profiles')
        .select('id')
        .eq('owner_id', userId);

      if (existingProfiles && existingProfiles.length > 0) {
        profileId = existingProfiles[0].id;
      } else {
        userProfileId = userId;
      }
    }

    const cleanPackages = Array.isArray(packages)
      ? packages
          .map((p) => ({
            details: String(p?.details || "").trim(),
            price: Number(p?.price) || 0,
          }))
          .filter((p) => p.details.length > 0 || p.price > 0)
      : [];

    const pkgPrices = cleanPackages.map((p) => p.price).filter((n) => n > 0);
    const minPkgPrice = pkgPrices.length > 0 ? Math.min(...pkgPrices) : (price ? parseInt(price) : null);
    const maxPkgPrice = pkgPrices.length > 0 ? Math.max(...pkgPrices) : minPkgPrice;

    const resolvedPriceType =
      cleanPackages.length > 0
        ? (maxPkgPrice && minPkgPrice && maxPkgPrice > minPkgPrice ? "starting_from" : "fixed")
        : (price_unit === "contact" ? null : (price_unit || minPkgPrice ? "fixed" : null));

    const resolvedPriceNote =
      cleanPackages.length > 0
        ? JSON.stringify(cleanPackages)
        : ((price_unit && price_unit !== "contact") ? price_unit : null);

    // Create the service
    const servicePayload = {
      profile_id: profileId,
      user_profile_id: userProfileId,
      title: name,
      category_slug,
      subcategory,
      description: bio || "",
      district: district || null,
      town: town || null,
      active: true,
      price_type: resolvedPriceType,
      price_fixed_ugx: minPkgPrice,
      price_min_ugx: minPkgPrice,
      price_max_ugx: maxPkgPrice,
      price_currency: "UGX",
      price_note: resolvedPriceNote,
      photos: images && Array.isArray(images) ? images : [],
    };

    const { data: serviceRes, error: sErr } = await supabaseUser
      .from('profile_services')
      .insert(servicePayload)
      .select()
      .single();

    if (sErr) throw sErr;

    res.status(201).json({ data: { serviceId: serviceRes.id } });
  } catch (err) {
    console.error('Error creating public profile or service:', err);
    res.status(500).json({ error: 'Failed to create service' });
  }
};

export const updatePublicProfile = async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const payload = req.body;

    // Make sure the user owns the profile
    const { data: existing, error: err1 } = await supabaseAdmin
      .from('public_profiles')
      .select('owner_id')
      .eq('id', id)
      .single();

    if (err1 || existing.owner_id !== userId) {
      return res.status(403).json({ error: 'Unauthorized to update this profile' });
    }

    const { data, error } = await supabaseAdmin
      .from('public_profiles')
      .update(payload)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    res.json({ data });
  } catch (err) {
    console.error('Error updating public profile:', err);
    res.status(500).json({ error: 'Failed to update public profile' });
  }
};

export const getFullProfile = async (req, res) => {
  try {
    const { id } = req.params;
    const [profileRes, spRes, rawProfileRes, pubRes, trustRes] = await Promise.all([
      supabaseAdmin.rpc("get_profile_card", { _id: id }).maybeSingle(),
      supabaseAdmin.from("service_profiles").select("business_name,subcategory,bio,category_slug,district,town,verified,suspended,cover_url,header_url").eq("user_id", id).maybeSingle(),
      supabaseAdmin.from("profiles").select("id,full_name,avatar_url,bio,district,town,is_provider,registration_status").eq("id", id).maybeSingle(),
      supabaseAdmin.from("public_profiles").select("id,name,subcategory,bio,category_slug,district,town,verified,suspended,cover_url").eq("owner_id", id).limit(1).maybeSingle(),
      supabaseAdmin.from("profile_trust_status").select("trust_level").in("profile_id", [id]).limit(1).maybeSingle(),
    ]);

    const rawProf = rawProfileRes.data || {};
    const pub = pubRes.data;
    let trustLevel = trustRes.data?.trust_level || null;
    if (!trustLevel && pub?.id) {
      const { data: pubTrust } = await supabaseAdmin.from("profile_trust_status").select("trust_level").eq("profile_id", pub.id).maybeSingle();
      trustLevel = pubTrust?.trust_level || null;
    }

    const reconciledVerified =
      spRes.data?.verified === "featured" || pub?.verified === "featured"
        ? "featured"
        : spRes.data?.verified === "verified" ||
          pub?.verified === "verified" ||
          trustLevel === "verified" ||
          rawProf.registration_status === "verified"
        ? "verified"
        : "none";

    const reconciledSuspended = Boolean(
      spRes.data?.suspended ||
      pub?.suspended ||
      trustLevel === "suspended" ||
      rawProf.registration_status === "suspended"
    );

    let spData = spRes.data;
    if (!spData && pub) {
      spData = {
        business_name: pub.name,
        subcategory: pub.subcategory,
        bio: pub.bio,
        category_slug: pub.category_slug,
        district: pub.district,
        town: pub.town,
        verified: reconciledVerified,
        suspended: reconciledSuspended,
        cover_url: pub.cover_url,
        header_url: null,
      };
    } else if (!spData) {
      spData = {
        business_name: rawProf.full_name || null,
        subcategory: null,
        bio: rawProf.bio || null,
        category_slug: null,
        district: rawProf.district || null,
        town: rawProf.town || null,
        verified: reconciledVerified,
        suspended: reconciledSuspended,
        cover_url: null,
        header_url: null,
      };
    } else {
      spData = {
        ...spData,
        verified: reconciledVerified,
        suspended: reconciledSuspended,
      };
    }

    const baseProfile = profileRes.data || rawProf || null;
    const enrichedProfile = baseProfile
      ? {
          ...baseProfile,
          verified: reconciledVerified,
          suspended: reconciledSuspended,
        }
      : null;

    res.json({ data: { profile: enrichedProfile, sp: spData } });
  } catch (err) {
    console.error('Error fetching full profile:', err);
    res.status(500).json({ error: 'Failed to fetch full profile' });
  }
};

export const getPublicProfileBySlug = async (req, res) => {
  try {
    const { slug } = req.params;
    let p = null;

    // 1. Direct match on public_profiles.slug
    const { data: directSlug } = await supabaseAdmin
      .from("public_profiles")
      .select("*")
      .eq("slug", slug)
      .maybeSingle();

    if (directSlug) {
      p = directSlug;
    }

    // 2. Check if slug is a UUID matching public_profiles.id or public_profiles.owner_id
    if (!p) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slug);
      if (isUuid) {
        const { data: pById } = await supabaseAdmin
          .from("public_profiles")
          .select("*")
          .or(`id.eq.${slug},owner_id.eq.${slug}`)
          .maybeSingle();
        if (pById) p = pById;
      }
    }

    // 3. Check if slug starts with 'user-' or is an 8-character prefix or UUID
    if (!p) {
      let resolvedUserId = null;
      const clean = slug.replace(/^user-/, '');
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clean)) {
        resolvedUserId = clean;
      } else if (/^[0-9a-f]{8}$/i.test(clean)) {
        const minUuid = clean + '-0000-0000-0000-000000000000';
        const maxUuid = clean + '-ffff-ffff-ffff-ffffffffffff';
        const { data: u } = await supabaseAdmin
          .from('profiles')
          .select('id')
          .gte('id', minUuid)
          .lte('id', maxUuid)
          .maybeSingle();
        if (u) resolvedUserId = u.id;
      }

      if (resolvedUserId) {
        // Does this user have a public_profile?
        const { data: userPubProfile } = await supabaseAdmin
          .from("public_profiles")
          .select("*")
          .eq("owner_id", resolvedUserId)
          .maybeSingle();

        if (userPubProfile) {
          p = userPubProfile;
        } else {
          // Fallback to synthesizing a public profile from profiles
          const { data: up } = await supabaseAdmin
            .from("profiles")
            .select("*")
            .eq("id", resolvedUserId)
            .maybeSingle();

          if (up) {
            p = {
              id: up.id,
              owner_id: up.id,
              profile_type: up.profile_identity || "individual",
              slug: `user-${up.id.substring(0,8)}`,
              name: up.full_name || "Service Provider",
              category_slug: null,
              subcategory: null,
              bio: up.bio || "",
              avatar_url: up.avatar_url,
              cover_url: null,
              district: up.district,
              town: up.town,
              phone: up.phone,
              verified: up.is_provider ? "verified" : "unverified",
              suspended: false
            };
          }
        }
      }
    }

    if (!p) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    const [{ data: sp }, { data: ownerRow }, { data: mediaRows }, { data: s }, { data: t }, { count: c }] = await Promise.all([
      supabaseAdmin
        .from("service_profiles")
        .select("price_display,price_min,price_max,created_at,phone,whatsapp")
        .eq("user_id", p.owner_id)
        .maybeSingle(),
      supabaseAdmin
        .from("profiles")
        .select("id,full_name,avatar_url,phone")
        .eq("id", p.owner_id)
        .maybeSingle(),
      supabaseAdmin
        .from("service_media")
        .select("id,kind,url,thumbnail_url,is_cover,sort_order")
        .eq("public_profile_id", p.id)
        .order("is_cover", { ascending: false })
        .order("sort_order"),
      supabaseAdmin
        .from("profile_services")
        .select(
          "id,title,description,price_guidance_ugx,active,is_primary,price_type,price_fixed_ugx,price_min_ugx,price_max_ugx,price_currency,price_note,photos",
        )
        .or(`profile_id.eq.${p.id},user_profile_id.eq.${p.owner_id}`)
        .eq("active", true)
        .order("is_primary", { ascending: false })
        .order("sort_order"),
      supabaseAdmin
        .from("timeline_posts")
        .select("*")
        .or(`public_profile_id.eq.${p.id},provider_user_id.eq.${p.owner_id}`)
        .eq("hidden", false)
        .neq("post_type", "opportunity_shared")
        .order("created_at", { ascending: false })
        .limit(30),
      supabaseAdmin
        .from("service_requests")
        .select("*", { count: "exact", head: true })
        .or(`public_profile_id.eq.${p.id},provider_user_id.eq.${p.owner_id}`)
        .eq("status", "completed"),
    ]);

    let finalMedia = mediaRows || [];
    if (finalMedia.length === 0 && s && s.length > 0) {
      for (const svc of s) {
        if (svc.photos && svc.photos.length > 0) {
          finalMedia.push(...svc.photos.map((url, i) => ({ id: `${svc.id}-${i}`, url, is_cover: i === 0 })));
        }
      }
    }

    if (!p.phone && ownerRow?.phone) p.phone = ownerRow.phone;
    if (!p.phone && sp?.phone) p.phone = sp.phone;
    if (!p.whatsapp && sp?.whatsapp) p.whatsapp = sp.whatsapp;
    if (!p.whatsapp && p.phone) p.whatsapp = p.phone;

    res.json({
      data: {
        profile: p,
        extras: sp,
        owner: ownerRow,
        media: finalMedia,
        services: s || [],
        posts: t || [],
        completedCount: c || 0
      }
    });
  } catch (err) {
    console.error('Error fetching public profile by slug:', err);
    res.status(500).json({ error: 'Failed to fetch public profile by slug' });
  }
};

export const getProviderAuxData = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user?.id; // Optional if public

    let contact = null;
    if (userId) {
      const { data: c } = await getSupabaseUserClient(req).rpc("get_provider_contact", { _provider: id }).maybeSingle();
      contact = c || {};
    }

    let services = [];
    let ownerPublicProfileId = null;
    const { data: pubProfiles } = await supabaseAdmin.from("public_profiles").select("id").eq("owner_id", id);
    const pubIds = (pubProfiles || []).map((p) => p.id);
    ownerPublicProfileId = pubIds[0] || null;

    let query = supabaseAdmin
      .from("profile_services")
      .select("id,title,description,active,is_primary,price_type,price_fixed_ugx,price_min_ugx,price_max_ugx,price_currency,price_note,price_guidance_ugx,photos,category_slug,subcategory");

    if (pubIds.length > 0) {
      query = query.or(`profile_id.in.(${pubIds.join(',')}),user_profile_id.eq.${id}`);
    } else {
      query = query.eq("user_profile_id", id);
    }

    const { data: svcRows } = await query
      .order("is_primary", { ascending: false })
      .order("sort_order", { ascending: true });

    services = userId === id ? (svcRows || []) : (svcRows || []).filter((r) => r.active);

    const { data: psRaw } = await supabaseAdmin.from("timeline_posts").select("*").eq("provider_user_id", id).eq("hidden", false).neq("post_type", "opportunity_shared").order("created_at", { ascending: false });
    const { data: userProfile } = await supabaseAdmin.from("profiles").select("id,full_name,avatar_url").eq("id", id).maybeSingle();
    
    const serviceTitleMap = new Map((svcRows || []).map(s => [s.id, s.title]));
    const ps = (psRaw || []).map(p => ({
      ...p,
      author: userProfile ? { ...userProfile, is_provider: true } : null,
      service_title: p.service_id ? (serviceTitleMap.get(p.service_id) || null) : null
    }));

    const [fcRes, rRes, vRes] = await Promise.all([
      supabaseAdmin.rpc("get_provider_follower_count", { _provider: id }),
      supabaseAdmin.from("provider_recommendations").select("id,service,message,rating,created_at,user_id").eq("provider_user_id", id).eq("hidden", false).order("created_at", { ascending: false }),
      supabaseAdmin.from("reviews").select("id,rating,text,created_at,user_id").eq("provider_user_id", id).eq("hidden", false).order("created_at", { ascending: false }),
    ]);

    const followers = typeof fcRes.data === "number" ? fcRes.data : 0;
    const ids = Array.from(new Set([...(rRes.data || []).map((r) => r.user_id), ...(vRes.data || []).map((r) => r.user_id)]));

    let pm = new Map();
    if (ids.length) {
      const { data: ps2 } = await supabaseAdmin.from("profiles").select("id,full_name,avatar_url").in("id", ids);
      (ps2 || []).forEach(pp => pm.set(pp.id, { full_name: pp.full_name, avatar_url: pp.avatar_url }));
    }

    const recs = (rRes.data || []).map((r) => ({ ...r, profile: pm.get(r.user_id) }));
    const reviews = (vRes.data || []).map((r) => ({ ...r, profile: pm.get(r.user_id) }));

    const { data: fbRes } = await supabaseAdmin.from("service_feedback")
      .select("id,rating,review_text,service_provided,created_at,customer_id,would_recommend")
      .eq("provider_id", id).eq("is_visible", true).order("created_at", { ascending: false });

    const fbList = fbRes || [];
    const fbIds = Array.from(new Set(fbList.map((f) => f.customer_id).filter((x) => !pm.has(x))));

    if (fbIds.length) {
      const { data: ps3 } = await supabaseAdmin.from("profiles").select("id,full_name,avatar_url").in("id", fbIds);
      (ps3 || []).forEach((p) => pm.set(p.id, { full_name: p.full_name, avatar_url: p.avatar_url }));
    }
    const feedback = fbList.map((f) => ({ ...f, profile: pm.get(f.customer_id) }));

    let canReview = false;
    if (userId && userId !== id) {
      const { count: completedCount } = await supabaseAdmin
        .from("service_requests")
        .select("id", { count: "exact", head: true })
        .eq("customer_id", userId)
        .eq("provider_id", id)
        .eq("status", "completed");
      canReview = (completedCount || 0) > 0;
    }

    let jobsDone = 0;
    const { count: totalCompletedReqs } = await supabaseAdmin
      .from("service_requests")
      .select("id", { count: "exact", head: true })
      .eq("provider_id", id)
      .eq("status", "completed");

    const { count: totalCompletedDbs } = await supabaseAdmin
      .from("direct_bookings")
      .select("id", { count: "exact", head: true })
      .eq("provider_id", id)
      .eq("status", "completed");

    jobsDone = (totalCompletedReqs || 0) + (totalCompletedDbs || 0);

    res.json({
      data: {
        contact, services, posts: ps || [], followers, recs, reviews, feedback, canReview, ownerPublicProfileId, jobsDone
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch aux data' });
  }
};

export const submitProfileReport = async (req, res) => {
  try {
    const userId = req.user.id;
    const { profile_kind, profile_id, reason, description } = req.body;

    const { error } = await supabaseAdmin.from("profile_reports").insert({
      profile_kind,
      profile_id,
      reporter_id: userId,
      reason,
      description: description || null,
    });

    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    console.error('Error submitting profile report:', err);
    res.status(500).json({ error: 'Failed to submit profile report' });
  }
};

export const getSuspendedStatus = async (req, res) => {
  try {
    const userId = req.user.id;
    const [{ data: sp }, { data: prof }, { data: pub }, { data: trust }] = await Promise.all([
      supabaseAdmin.from("service_profiles").select("suspended").eq("user_id", userId).maybeSingle(),
      supabaseAdmin.from("profiles").select("registration_status").eq("id", userId).maybeSingle(),
      supabaseAdmin.from("public_profiles").select("suspended").eq("owner_id", userId).limit(1).maybeSingle(),
      supabaseAdmin.from("profile_trust_status").select("trust_level").eq("profile_id", userId).maybeSingle(),
    ]);
    const isSuspended = Boolean(
      sp?.suspended ||
      pub?.suspended ||
      prof?.registration_status === "suspended" ||
      trust?.trust_level === "suspended"
    );
    res.json({ suspended: isSuspended });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch suspended status' });
  }
};

export const submitClaimRequest = async (req, res) => {
  try {
    const userId = req.user.id;
    const {
      service_profile_user_id, full_name, phone_number, whatsapp_number,
      email, relationship_to_profile, explanation, supporting_file_url
    } = req.body;

    const { error: insertError } = await supabaseAdmin.from("profile_claim_requests").insert({
      service_profile_user_id,
      requester_user_id: userId,
      full_name,
      phone_number,
      whatsapp_number: whatsapp_number || null,
      email: email || null,
      relationship_to_profile,
      explanation,
      supporting_file_url: supporting_file_url || null,
    });
    if (insertError) throw insertError;

    const { error: updateError } = await supabaseAdmin.from("service_profiles")
      .update({ seeded_status: "claim_pending" })
      .eq("user_id", service_profile_user_id);
    if (updateError) throw updateError;

    res.json({ success: true });
  } catch (err) {
    console.error('Error submitting claim request:', err);
    res.status(500).json({ error: 'Failed to submit claim request' });
  }
};
