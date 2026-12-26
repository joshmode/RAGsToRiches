// A queue belongs to one active document. A failed revision stays in memory until
// retry. New typing replaces that revision only with the user's more recent text.
export function createDraftQueue(save,onState,clock=globalThis) {
    let scope, text, timer, running, disposed=false, failed=false, dirty=false
    function notify(status) { if (!disposed) onState(status) }
    function cancelTimer() { clock.clearTimeout(timer); timer=null }
    async function drain() {
        notify("saving")
        try {
            while (dirty && !disposed) {
                if (!text.trim()) {notify("empty");return false}
                const snapshot=text
                await save(scope,snapshot)
                if (text===snapshot) dirty=false
            }
            notify("saved")
            return !disposed
        } catch {
            failed=true
            notify("error")
            return false
        } finally { running=null }
    }
    function flush() {
        cancelTimer()
        if (disposed || failed) return Promise.resolve(false)
        if (running) return running
        if (!dirty) return Promise.resolve(true)
        if (!text.trim()) {notify("empty");return Promise.resolve(false)}
        return running=drain()
    }
    async function hydrate(key,value) {
        if ((dirty || running) && !await flush()) return false
        if (disposed) return false
        scope=key
        text=value
        notify("idle")
        return true
    }
    function edit(value) {
        if (disposed || !scope) return
        text=value
        dirty=true
        cancelTimer()
        if (!value.trim()) {notify("empty");return}
        if (failed) {notify("error");return}
        notify("saving")
        timer=clock.setTimeout(flush,1500)
    }
    return {hydrate,edit,flush,retry(){ failed=false; return flush() },
        dispose(){disposed=true;cancelTimer()},isDirty:()=>dirty && !!String(text || "").trim()}
}
