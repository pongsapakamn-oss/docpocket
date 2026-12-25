// Restore the original DocPocket sample entries for installations which
// previously saved the PR #7 archival reference defaults in local storage.
// These IDs identify the built-in examples only, not user-created notices.
const legacyIds = [
  'archive-election-20260206',
  'archive-sms-20230723',
  'archive-bora-20230513',
  'archive-services-20230426',
  'archive-name-20230314',
  'archive-password-20230120'
];

export function restoreDemoAnnouncements(saved, defaults) {
  if (!Array.isArray(saved)) return defaults;
  if (!saved.some(a=>a?.archive && legacyIds.includes(a.id))) return saved;
  const occupied = new Set(saved.filter(a=>!a?.archive || !legacyIds.includes(a.id)).map(a=>a?.id));
  const restored = [];
  for (const a of saved) {
    const i = a?.archive ? legacyIds.indexOf(a.id) : -1;
    if (i === -1) { restored.push(a); continue; }
    const replacement = defaults[i];
    if (replacement && !occupied.has(replacement.id)) {
      restored.push({...replacement});
      occupied.add(replacement.id);
    }
  }
  return restored.sort((a,b)=>(b?.d||'').localeCompare(a?.d||''));
}
