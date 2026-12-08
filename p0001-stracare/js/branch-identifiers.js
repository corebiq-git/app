export function branchDisplayId(branch = {}, documentId = '', fallbackIndex = 0) {
    // The Firestore document ID is canonical; legacy documents may still carry
    // duplicate `id` / `branchId` fields, which are intentionally ignored.
    const candidates = [documentId, branch.branchId, branch.id];
    for (const candidate of candidates) {
        const value = String(candidate || '').trim();
        const match = value.match(/^(?:BRN|BRA|B)[-_ ]*0*(\d+)$/i);
        if (match) return `B${Number(match[1])}`;
    }
    return `B${fallbackIndex + 1}`;
}
