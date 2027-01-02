// Keep the counter and attendance record together. A stale counter can
// point at an occupied ID that the signed-in branch cannot read.
export async function createBranchAttendance(db, payload, {doc, runTransaction, serverTimestamp}, stage) {
    const counterRef = doc(db, 'id_counters', 'daily_attendance');
    for (const step of [1, 2, 8, 64, 256, 500]) {
        try {
            return await runTransaction(db, async tx => {
                stage('reading the attendance ID counter');
                const counter = await tx.get(counterRef);
                if (!counter.exists()) throw Error('Sequential IDs for daily_attendance are not initialized.');
                const last = counter.data().lastIssued;
                if (!Number.isSafeInteger(last) || last < 0 || !Number.isSafeInteger(last + step))
                    throw Error('Invalid attendance counter. Ask an administrator to reconcile attendance IDs.');
                const id = 'ATT-' + String(last + step).padStart(4, '0');
                const ref = doc(db, 'daily_attendance', id);
                stage('checking the next attendance ID');
                let existing;
                try {
                    existing = await tx.get(ref);
                } catch (error) {
                    if (error.code !== 'permission-denied' || step === 500) throw error;
                    throw new OccupiedId();
                }
                if (existing.exists()) throw new OccupiedId();
                stage('saving attendance and its ID');
                tx.update(counterRef, {lastIssued:last + step, updatedAt:serverTimestamp()});
                tx.set(ref, {...payload, id, createdAt:serverTimestamp(), updatedAt:serverTimestamp()});
                return id;
            });
        } catch (error) {
            if (!(error instanceof OccupiedId)) throw error;
        }
    }
    throw Error('Attendance IDs are occupied. Ask an administrator to reconcile the counter.');
}

class OccupiedId extends Error {}

// Commit small groups under branch rules. Never advance an ID before its row commits.
async function saveBranchRosterGroup(db, rows, api, stage, committed) {
    const {doc,runTransaction,serverTimestamp}=api;
    for(let offset=0;offset<rows.length;offset+=3){
        const group=rows.slice(offset,offset+3);
        const count=group.filter(row=>!row.id).length;
        let done=false;
        const skips=count && group.length===1 ? [0,1,3,12,48,192,499] : [0];
        for(const skip of skips){
            let writing=false;
            try{
                await runTransaction(db,async tx=>{
                    writing=false;
                    const counter=doc(db,'id_counters','daily_attendance');
                    let next=0;
                    if(count){
                        stage('reading the attendance ID counter');
                        const snap=await tx.get(counter);
                        const last=snap.data()?.lastIssued;
                        if(!Number.isSafeInteger(last)||last<0||!Number.isSafeInteger(last+skip+count))
                            throw Error('Attendance ID counter unavailable. Ask an administrator to check it.');
                        next=last+skip;
                    }
                    const pending=[];
                    for(const row of group){
                        const id=row.id||'ATT-'+String(++next).padStart(4,'0');
                        const ref=doc(db,'daily_attendance',id);
                        // Only edits read a mark. New IDs are guarded at commit by
                        // the server-time create rule, including same-branch collisions.
                        if(row.id){
                            stage('checking saved attendance');
                            const snap=await tx.get(ref);
                            if(!snap.exists()||snap.data().branch!==row.data.branch||snap.data().status!==row.original)
                                throw Error('Attendance changed elsewhere. Reopen the roster to review the saved marks.');
                        }
                        pending.push({ref,id,row});
                    }
                    stage(count?'creating attendance and updating its ID counter':'updating saved attendance');
                    writing=true;
                    if(count)tx.update(counter,{lastIssued:next,updatedAt:serverTimestamp()});
                    for(const {ref,id,row} of pending){
                        if(row.id)tx.update(ref,{status:row.data.status,branchId:row.data.branchId,updatedAt:serverTimestamp()});
                        else tx.set(ref,{...row.data,id,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
                    }
                });
                done=true;
                break;
            }catch(error){
                // A rejected transaction changes neither the counter nor the group.
                if(!writing || !count || error.code!=='permission-denied' || skip===skips[skips.length-1])throw error;
            }
        }
        if(!done)throw Error('Attendance IDs are occupied. Ask an administrator to reconcile the counter.');
        committed(group);
    }
}

// Historical corrections must not depend on creating missing attendance rows.
// Keep branch authorization and transaction guarantees unchanged.
export async function saveBranchRoster(db, rows, api, stage, committed) {
    const edits=rows.filter(row=>row.id);
    const creates=rows.filter(row=>!row.id);
    for(const list of [edits,creates]){
        for(let offset=0;offset<list.length;offset+=3){
            const group=list.slice(offset,offset+3);
            try{
                await saveBranchRosterGroup(db,group,api,stage,committed);
            }catch(error){
                if(error.code!=='permission-denied'||group.length===1)throw error;
                // A failed group commits nothing. Retry independently to isolate
                // permission-budget failures and occupied candidate IDs.
                for(const row of group)
                    await saveBranchRosterGroup(db,[row],api,stage,committed);
            }
        }
    }
}
