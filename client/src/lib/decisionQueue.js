// Absolute choices make replay safe even when the previous response was lost.
export function createDecisionQueue(write,onStatus) {
    let id, running, failed=false, disposed=false
    const pending=[]
    async function drain() {
        onStatus("saving")
        try {
            while (!disposed && pending.length) {
                await write(id,pending[0])
                pending.shift()
            }
            if (!disposed) onStatus("saved")
            return !disposed
        } catch {
            failed=true
            if (!disposed) onStatus("unsaved")
            return false
        } finally { running=null }
    }
    function flush() {
        if (disposed || failed) return Promise.resolve(false)
        if (!pending.length) return Promise.resolve(true)
        if (!id) { onStatus("waiting"); return Promise.resolve(false) }
        return running ||= drain()
    }
    return {
        enqueue(op) { if (!disposed) pending.push(op); return flush() },
        bind(key) { id=key; return flush() },
        retry() { failed=false; return flush() },
        flush,
        dispose() { disposed=true; pending.length=0 },
    }
}
