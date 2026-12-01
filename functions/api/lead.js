// Cloudflare Pages Function: receives the estimate form submission and
// upserts the lead into the client's GoHighLevel subaccount via the v2 API.
// Required env vars (set in Cloudflare Pages > Settings > Environment variables):
//   GHL_API_TOKEN            Private Integration token, scopes: contacts.write, locations/customFields.readonly
//   GHL_LOCATION_ID          Sub-account (location) id
//   ESTIMATE_TURNSTILE_SITE_KEY   Public sitekey for the main website widget
//   ESTIMATE_TURNSTILE_SECRET     Secret for the main website widget
// Optional env vars (only sent if the field exists in GHL and the id is set):
//   GHL_FIELD_ID_PROJECT_TYPE
//   GHL_FIELD_ID_ZIP
//   GHL_FIELD_ID_DETAILS
//   GHL_LEAD_TAG             Tag applied to the contact (defaults to "website-lead")

const GHL_API_BASE = 'https://services.leadconnectorhq.com';
const GHL_API_VERSION = '2021-07-28';
const TURNSTILE_ACTION = 'estimate_request';
const PROJECT_TYPES = new Set(['Bathroom Remodel', 'Kitchen Remodel', 'Shower Conversion', 'Other']);

export function onRequestGet({ env }) {
  if (!env.ESTIMATE_TURNSTILE_SITE_KEY || !env.ESTIMATE_TURNSTILE_SECRET) {
    return jsonResponse({ ok: false, error: 'verification_unavailable' }, 503);
  }
  return jsonResponse({ siteKey: env.ESTIMATE_TURNSTILE_SITE_KEY });
}

export async function onRequestPost(context) {
  const { request, env } = context;

  let data;
  try {
    const form = await request.formData();
    data = Object.fromEntries(form.entries());
  } catch (err) {
    return jsonResponse({ ok: false, error: 'invalid_form_data' }, 400);
  }

  // Honeypot: silently drop bot submissions without hitting the GHL API.
  if (data._honey) {
    return jsonResponse({ ok: true });
  }

  const fullName = formText(data['Name']);
  const phone = formText(data['Phone']);
  const email = formText(data['Email']);
  const projectType = formText(data['Project Type']);
  const zip = formText(data['Zip Code']);
  const details = formText(data['Project Details']);
  if (!fullName || fullName.length > 200 || !/^[+\d\s().-]+$/.test(phone) ||
      !/^1?\d{10}$/.test(phone.replace(/\D/g, '')) ||
      (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email))) ||
      !PROJECT_TYPES.has(projectType) || !/^\d{5}$/.test(zip) ||
      details.length > 2000 || (projectType === 'Other' && !details)) {
    return jsonResponse({ ok: false, error: 'invalid_fields' }, 400);
  }

  const token = data['cf-turnstile-response'];
  if (typeof token !== 'string' || !token || token.length > 2048) {
    return jsonResponse({ ok: false, error: 'verification_failed' }, 403);
  }
  if (!env.ESTIMATE_TURNSTILE_SITE_KEY || !env.ESTIMATE_TURNSTILE_SECRET) {
    return jsonResponse({ ok: false, error: 'verification_unavailable' }, 503);
  }
  try {
    if (!await verifyTurnstile(request, env.ESTIMATE_TURNSTILE_SECRET, token)) {
      return jsonResponse({ ok: false, error: 'verification_failed' }, 403);
    }
  } catch {
    console.error('Estimate Turnstile verification unavailable');
    return jsonResponse({ ok: false, error: 'verification_unavailable' }, 503);
  }

  const [firstName, ...lastName] = fullName.split(/\s+/);
  const customFields = buildCustomFields({ 'Project Type': projectType, 'Zip Code': zip, 'Project Details': details }, env);

  const upsertBody = {
    locationId: env.GHL_LOCATION_ID,
    firstName,
    lastName: lastName.join(' '),
    name: fullName,
    phone,
    email: email || undefined,
    country: 'US',
    source: 'saywhencontracting.com — Estimate Form',
    customFields: customFields.length ? customFields : undefined,
  };

  try {
    const upsertRes = await fetch(`${GHL_API_BASE}/contacts/upsert`, {
      method: 'POST',
      headers: ghlHeaders(env),
      body: JSON.stringify(upsertBody),
    });

    if (!upsertRes.ok) {
      console.error('GHL upsert failed', upsertRes.status, await upsertRes.text());
      return jsonResponse({ ok: false, error: 'ghl_upsert_failed' }, 502);
    }

    const upsertJson = await upsertRes.json();
    const contactId = upsertJson.contact && upsertJson.contact.id;

    if (contactId) {
      const tag = env.GHL_LEAD_TAG || 'website-lead';
      const tagRes = await fetch(`${GHL_API_BASE}/contacts/${contactId}/tags`, {
        method: 'POST',
        headers: ghlHeaders(env),
        body: JSON.stringify({ tags: [tag] }),
      });
      if (!tagRes.ok) {
        // Non-fatal: the contact was still created/updated in GHL.
        console.error('GHL add-tag failed', tagRes.status, await tagRes.text());
      }
    }

    return jsonResponse({ ok: true });
  } catch (err) {
    console.error('GHL request threw', err);
    return jsonResponse({ ok: false, error: 'network_error' }, 502);
  }
}

function formText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

async function verifyTurnstile(request, secret, token) {
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      secret,
      response: token,
      remoteip: request.headers.get('CF-Connecting-IP') || undefined,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Turnstile Siteverify failed');
  const result = await response.json();
  return result.success === true && result.action === TURNSTILE_ACTION &&
    result.hostname === new URL(request.url).hostname;
}

function ghlHeaders(env) {
  return {
    'Authorization': `Bearer ${env.GHL_API_TOKEN}`,
    'Version': GHL_API_VERSION,
    'Content-Type': 'application/json',
  };
}

function buildCustomFields(data, env) {
  const fields = [];
  const map = [
    ['Project Type', env.GHL_FIELD_ID_PROJECT_TYPE],
    ['Zip Code', env.GHL_FIELD_ID_ZIP],
    ['Project Details', env.GHL_FIELD_ID_DETAILS],
  ];
  for (const [formKey, fieldId] of map) {
    if (data[formKey] && fieldId) {
      fields.push({ id: fieldId, field_value: data[formKey] });
    }
  }
  return fields;
}

function jsonResponse(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
