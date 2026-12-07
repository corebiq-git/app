export function branchDisplayId(branch = {}, documentId = '', fallbackIndex = 0) {
    const candidates = [branch.branchId, branch.id, documentId];
    for (const candidate of candidates) {
        const value = String(candidate || '').trim();
        const match = value.match(/^(?:BRN|BRA|B)[-_ ]*0*(\d+)$/i);
        if (match) return `B${Number(match[1])}`;
    }
    return `B${fallbackIndex + 1}`;
}
