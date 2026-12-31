'use strict';

// Pure, testable identity classifier. Never infer identity from phone number alone.
const normalize = value => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const mobile = value => String(value ?? '').trim().replace(/^\+91\s*/, '');
const identityKey = row => JSON.stringify([normalize(row.branch), mobile(row.mobile)]);
const valid = row => Boolean(normalize(row.branch) && normalize(row.name) && /^\d{10}$/.test(mobile(row.mobile)));

function evaluateGroup(appointments, patients, appointmentId) {
  const selected = appointments.find(row => row.id === appointmentId);
  if (!selected || !valid(selected)) return { ready:false, reason:'incomplete_identity' };
  const key = identityKey(selected);
  const rows = appointments.filter(row => identityKey(row) === key);
  const matches = patients.filter(row => identityKey(row) === key);
  if (rows.length > 100) return { ready:false, reason:'group_too_large' };
  const name = normalize(selected.name);
  const knownBranchIds = new Set([...rows, ...matches].map(r => String(r.branchId || '').trim()).filter(Boolean));
  if (matches.length > 1 || knownBranchIds.size > 1 ||
      rows.some(row => !valid(row) || normalize(row.name) !== name) ||
      matches.some(row => normalize(row.name) !== name) ||
      rows.some(row => row.patientId && (matches.length !== 1 || row.patientId !== matches[0].id))) {
    return { ready:false, reason:'identity_conflict' };
  }
  const patient = matches[0] || null;
  return {
    ready:true,
    action:patient ? 'link_existing':'create_patient',
    patientId:patient?.id || null,
    patient: {
      name:String(selected.name).trim(),
      nameSearch:normalize(selected.name),
      mobile:mobile(selected.mobile),
      branch:selected.branch,
      ...(selected.branchId ? {branchId:selected.branchId} : {}),
      age:selected.age ?? '',
      gender:selected.gender ?? '',
      category:selected.category ?? '',
      location:selected.location ?? ''
    },
    appointmentIds:rows.map(row => row.id),
    pendingIds:rows.filter(row => !patient || row.patientId !== patient.id).map(row => row.id)
  };
}

function planGroups(appointments, patients) {
  const byKey = new Map();
  const review = [];
  for (const row of appointments) {
    if (!valid(row)) { review.push({appointmentId:row.id, reason:'incomplete_identity'}); continue; }
    const key = identityKey(row);
    if (!byKey.has(key)) byKey.set(key, row.id);
  }
  const candidates = [];
  for (const appointmentId of byKey.values()) {
    const result = evaluateGroup(appointments, patients, appointmentId);
    if (result.ready) candidates.push({appointmentId, ...result});
    else review.push({appointmentId, reason:result.reason});
  }
  return { candidates, review };
}

module.exports = { normalize, mobile, identityKey, valid, evaluateGroup, planGroups };
