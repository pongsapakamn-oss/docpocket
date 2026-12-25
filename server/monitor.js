// Do not persist request URLs, invitation codes or full addresses.
export function networkInfo(headers) {
  const read = key => headers.get ? headers.get(key) : headers[key];
  let city = null;
  try { city = decodeURIComponent(read('x-vercel-ip-city') || '').slice(0,80) || null } catch {}
  const country = (read('x-vercel-ip-country') || '').slice(0,2) || null;
  const ip = read('x-vercel-forwarded-for') || '';
  const v4 = ip.match(/^(\d{1,3}\.\d{1,3}\.\d{1,3})\.\d{1,3}$/);
  const v6 = ip.match(/^([a-f\d]{1,4}:[a-f\d]{1,4}):/i);
  const network = v4 ? v4[1]+'.x' : v6 ? v6[1]+'::/32' : null;
  return {city,country,network};
}

export async function record(headers,host,event,installation=null) {
  try {
    const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
    await fetch(process.env.SUPABASE_URL+'/rest/v1/dp_events',{
      method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({site_host:host,event,installation,...networkInfo(headers)}),
      signal:AbortSignal.timeout(1800)
    });
  } catch { /* Monitoring failures never authorize or prevent a claim. */ }
}
