import { supabaseAdmin } from "../lib/supabaseClient.js";
import { getSupabaseUserClient } from "./messages.js";

export async function getPackages(req, res) {
  try {
    const { data, error } = await supabaseAdmin
      .from("credit_packages")
      .select("*")
      .eq("active", true)
      .order("sort_order");

    if (error) throw error;
    res.json({ data: data || [] });
  } catch (error) {
    console.error("Error fetching credit packages:", error);
    res.status(500).json({ error: error.message });
  }
}

export async function getPersonal(req, res) {
  try {
    const userId = req.user.id;
    const [ { data: txs, error: txsError }, { data: reqs, error: reqsError } ] = await Promise.all([
      supabaseAdmin
        .from("credit_transactions")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(50),
      supabaseAdmin
        .from("credit_purchase_requests")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(20)
    ]);

    if (txsError) throw txsError;
    if (reqsError) throw reqsError;

    res.json({
      data: {
        transactions: txs || [],
        requests: reqs || []
      }
    });
  } catch (error) {
    console.error("Error fetching personal credit data:", error);
    res.status(500).json({ error: error.message });
  }
}

export async function getWallet(req, res) {
  try {
    const userId = req.user.id;
    const { data, error } = await supabaseAdmin
      .from("credit_wallets")
      .select("balance")
      .eq("user_id", userId)
      .maybeSingle();
      
    if (error) throw error;
    res.json({ data: data || { balance: 0 } });
  } catch (error) {
    console.error("Error fetching credit wallet balance:", error);
    res.status(500).json({ error: error.message });
  }
}

export async function requestPurchase(req, res) {
  try {
    const userId = req.user.id;
    const { package_id } = req.body;

    // Price and credits always come from the package on file, never from the client.
    const { data: pkg, error: pkgErr } = await supabaseAdmin
      .from("credit_packages")
      .select("id, name, credits, amount_ugx, active")
      .eq("id", package_id)
      .maybeSingle();
    if (pkgErr) throw pkgErr;
    if (!pkg || pkg.active === false) return res.status(400).json({ error: "That credit pack isn't available" });

    const { data: pending } = await supabaseAdmin
      .from("credit_purchase_requests")
      .select("id")
      .eq("user_id", userId)
      .eq("package_id", pkg.id)
      .eq("status", "pending")
      .limit(1);
    if (pending && pending.length) return res.status(409).json({ error: "You already have a pending request for this pack" });

    const { data, error } = await supabaseAdmin
      .from("credit_purchase_requests")
      .insert({
        user_id: userId,
        package_id: pkg.id,
        package_name: pkg.name,
        credits_requested: pkg.credits,
        amount_ugx: pkg.amount_ugx,
        status: "pending"
      })
      .select("*")
      .single();

    if (error) throw error;
    res.json({ data });
  } catch (error) {
    console.error("Error submitting purchase request:", error);
    res.status(500).json({ error: error.message });
  }
}

export async function cancelRequest(req, res) {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    const { data, error } = await supabaseAdmin
      .from("credit_purchase_requests")
      .update({ status: "cancelled" })
      .eq("id", id)
      .eq("user_id", userId) // Ensure user owns it
      .select("*")
      .single();

    if (error) throw error;
    res.json({ data });
  } catch (error) {
    console.error("Error cancelling purchase request:", error);
    res.status(500).json({ error: error.message });
  }
}

export const getBoostPricing = async (req, res) => {
  try {
    const { type } = req.query;
    let query = supabaseAdmin
      .from('boost_pricing')
      .select('*')
      .eq('active', true)
      .order('sort_order');

    if (type) {
      query = query.eq('boost_type', type);
    }

    const { data, error } = await query;
    if (error) throw error;

    res.json({ data });
  } catch (err) {
    console.error('Error fetching boost pricing:', err);
    res.status(500).json({ error: 'Failed to fetch boost pricing' });
  }
};

export const getActiveBoosts = async (req, res) => {
  try {
    const { entity_type, entity_id } = req.query;
    if (!entity_id) return res.json({ data: [] });

    const { data, error } = await supabaseAdmin
      .from('active_boosts_public')
      .select('id,boost_type,entity_type,entity_id,starts_at,expires_at,status')
      .eq('entity_type', entity_type)
      .eq('entity_id', entity_id)
      .eq('status', 'active')
      .gt('expires_at', new Date().toISOString());

    if (error) throw error;
    res.json({ data });
  } catch (err) {
    console.error('Error fetching active boosts:', err);
    res.status(500).json({ error: 'Failed to fetch active boosts' });
  }
};

export const getBoostedSet = async (req, res) => {
  try {
    const { entity_type, types } = req.query;
    const boostTypes = types ? types.split(',') : [];
    if (!boostTypes.length) return res.json({ data: [] });

    const { data, error } = await supabaseAdmin
      .from('active_boosts_public')
      .select('entity_id')
      .eq('entity_type', entity_type)
      .in('boost_type', boostTypes)
      .eq('status', 'active')
      .gt('expires_at', new Date().toISOString());

    if (error) throw error;
    res.json({ data });
  } catch (err) {
    console.error('Error fetching boosted set:', err);
    res.status(500).json({ error: 'Failed to fetch boosted set' });
  }
};

export const activateBoost = async (req, res) => {
  try {
    const { pricingId, entityType, entityId } = req.body;
    const userId = req.user.id;

    // You can only boost your own listings.
    if (entityType === 'profile_service') {
      const { data: svc } = await supabaseAdmin.from('profile_services')
        .select('id, profile_id, user_profile_id').eq('id', entityId).maybeSingle();
      if (!svc) return res.status(404).json({ error: 'Service not found' });
      let owns = svc.user_profile_id === userId;
      if (!owns && svc.profile_id) {
        const { data: pp } = await supabaseAdmin.from('public_profiles').select('owner_id').eq('id', svc.profile_id).maybeSingle();
        owns = pp?.owner_id === userId;
      }
      if (!owns) return res.status(403).json({ error: 'You can only boost your own services' });
    }

    // create_boost reads auth.uid() to know who pays, so it must run as the signed-in
    // user (with their token), not with the service-role key — that gave "not authenticated".
    const supabaseUser = getSupabaseUserClient(req);
    const { data, error } = await supabaseUser.rpc('create_boost', {
      _pricing_id: pricingId,
      _entity_type: entityType,
      _entity_id: entityId,
    });

    if (error) {
      const msg = (error.message || "").toLowerCase();
      if (msg.includes("boost_requires_verification")) {
        return res.status(403).json({ error: "Boosts are currently limited to verified profiles. Request verification from your profile to unlock boosting." });
      }
      if (msg.includes("profile_suspended")) {
        return res.status(403).json({ error: "This profile is suspended and cannot be boosted. Contact support for help." });
      }
      if (msg.includes("insufficient_funds")) {
        return res.status(400).json({ error: "Insufficient credits" });
      }
      throw error;
    }
    
    res.json({ data });
  } catch (err) {
    console.error('Error activating boost:', err);
    res.status(500).json({ error: err.message || 'Failed to activate boost' });
  }
};
