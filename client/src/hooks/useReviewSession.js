import { useEffect, useRef, useState } from "react"
import api from "../api/client"
import { createDecisionQueue } from "../lib/decisionQueue"
import { eligible, overriddenKeys, pinKey, hydrateChoices, reviewRows } from "../lib/reviewSession"

const blank = () => ({rows:[],decisions:{},activeKey:null,status:"idle",feedback:[],reopened:[],previous:null})
function write(id,op) {
    const url = "/analysis/"+id+"/decisions"
    return op.decisions ? api.post(url,op) : api.put(url+"/"+encodeURIComponent(op.key),{decision:op.value})
}

export function useReviewSession() {
    const [state,setState] = useState(blank)
    const live = useRef(state)
    const run = useRef(null)
    function patch(changes) {
        live.current = {...live.current,...changes}
        setState(live.current)
    }
    function begin() {
        run.current?.queue.dispose()
        const current = {queue:createDecisionQueue(write,status=>patch({status})), snapshots:new Map(), sequence:0}
        run.current=current
        patch({...blank(),feedbackError:false,loading:false,dirty:false})
        return current
    }
    useEffect(()=>()=>{run.current?.queue.dispose(); run.current=null},[])
    function stage(result) {
        const rows=reviewRows(result)
        patch({rows,activeKey:pinKey(live.current.activeKey,rows.map(x=>x.id))})
    }
    async function refreshFeedback(current=run.current) {
        if (!current?.id) return
        const seq=++current.sequence
        try {
            const res=await api.get("/mentor/feedback/inbox")
            if (run.current===current && seq===current.sequence)
                patch({feedback:res.data.filter(x=>x.analysis_id===current.id), feedbackError:false})
        } catch { if (run.current===current && seq===current.sequence) patch({feedbackError:true}) }
    }
    async function hydrate(result,id,current=run.current) {
        if (!current || current!==run.current) return
        current.result=result
        current.id=id
        stage(result)
        patch({loading:true,status:"loading"})
        const feedback=refreshFeedback(current)
        try {
            const {data}=await api.get("/analysis/"+id+"/decisions")
            await feedback
            if (run.current!==current) return
            const {rows,decisions:local}=live.current
            const {decisions,ops,reopened}=hydrateChoices(data,[...current.snapshots.values()],rows,local)
            const last=live.current.previous
            const previous=ops.length && !reopened.length && last ? {key:last.key,value:data[last.key]??null} : null
            patch({decisions,reopened,status:"saved",loading:false,previous})
            for (const op of ops) current.queue.enqueue(op)
            await current.queue.bind(id)
            if (run.current===current) return live.current
        } catch {
            if (run.current===current) patch({status:"load-error",loading:false})
        }
    }
    function update(op,previous=null) {
        const current=run.current, now=live.current
        if (!current || now.loading || now.status==="load-error") return
        const decisions=op.decisions || {...now.decisions}
        if (!op.decisions) {
            if (op.value==null) delete decisions[op.key]
            else decisions[op.key]=op.value
            if (!current.id) current.snapshots.set(op.key,now.rows.find(row=>row.id===op.key))
        }
        patch({decisions,previous,dirty:true,reopened:now.reopened.filter(k=>k!==op.key)})
        if (current.id) return current.queue.enqueue(op)
        patch({status:Object.keys(decisions).length ? "waiting" : "idle"})
    }
    function decide(key,value) {
        const now=live.current
        if (overriddenKeys(now.rows,now.feedback,run.current?.id).has(key)) return
        return update({key,value},{key,value:now.decisions[key]??null})
    }
    function bulk() {
        const now=live.current
        if (!run.current?.id || now.feedbackError) return
        const decisions={...now.decisions}
        for (const key of eligible(now.rows,decisions,overriddenKeys(now.rows,now.feedback,run.current.id))) {
            if (!now.reopened.includes(key)) decisions[key]=true
        }
        return update({decisions},{decisions:now.decisions})
    }
    const blocked=["loading","waiting","load-error","saving","unsaved"].includes(state.status)
    useEffect(()=>{
        if (!blocked) return
        function warn(event) { event.preventDefault(); event.returnValue=true }
        window.addEventListener("beforeunload",warn)
        return ()=>window.removeEventListener("beforeunload",warn)
    },[blocked])
    return {...state,blocked,needsReview:state.reopened.some(key=>state.rows.some(row=>row.id===key) && !overriddenKeys(state.rows,state.feedback,run.current?.id).has(key)),begin,stage,hydrate,refreshFeedback,decide,bulk,
        overridden:overriddenKeys(state.rows,state.feedback,run.current?.id),
        select:activeKey=>patch({activeKey}),
        undo:()=>{const op=live.current.previous; if(op){update(op);if(op.key)patch({activeKey:op.key})}},
        clear:()=>update({decisions:{}},{decisions:live.current.decisions}),
        retry:()=>state.status==="load-error" ? hydrate(run.current.result,run.current.id) : run.current.queue.retry(),
        flush:()=>run.current?.queue.flush(),
        snapshot:()=>live.current,
        isCurrent:token=>run.current===token,
    }
}
