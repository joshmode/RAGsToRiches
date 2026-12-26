import { useEffect, useRef, useState } from "react"
import api from "../api/client"
import { createDraftQueue } from "../lib/draftQueue"

export function useDocumentDraft(userId,analysisId,tab) {
    const [docs,setDocs]=useState({cv:"",cover_letter:""})
    const [states,setStates]=useState({})
    const [revision,bump]=useState(0)
    const [generating,setGenerating]=useState(false)
    const queues=useRef(new Map())
    const prefix=userId+":"+analysisId+":"
    const key=type=>prefix+type

    function edit(type,value,company) {
        if (!analysisId) return
        const scope=key(type)
        if (!queues.current.has(scope)) {
            const queue=createDraftQueue((_,content)=>api.post("/generate/save",{
                analysis_id:analysisId,document_type:type,content,company,
            }),status=>{
                setStates(prev=>({...prev,[scope]:status}))
                if (status==="saved") bump(n=>n+1)
            })
            queue.hydrate(scope,docs[type])
            queues.current.set(scope,queue)
        }
        queues.current.get(scope).edit(value)
        setDocs(prev=>({...prev,[type]:value}))
    }
    function replace(type,value) {
        const scope=key(type)
        queues.current.get(scope)?.dispose()
        queues.current.delete(scope)
        setStates(prev=>({...prev,[scope]:"saved"}))
        setDocs(prev=>({...prev,[type]:value}))
        bump(n=>n+1)
    }
    function dirty() { return [...queues.current.values()].some(q=>q.isDirty()) }
    function flush() { return Promise.all([...queues.current.values()].filter(q=>q.isDirty()).map(q=>q.flush())).then(ok=>ok.every(Boolean)) }
    useEffect(()=>{
        const current=queues.current
        return ()=>{ for(const queue of current.values()) queue.flush() }
    },[tab])
    useEffect(()=>{
        const current=queues.current
        const warn=e=>{if(generating || [...current.values()].some(q=>q.isDirty())) {e.preventDefault();e.returnValue=true}}
        window.addEventListener("beforeunload",warn)
        return ()=>window.removeEventListener("beforeunload",warn)
    },[generating])
    useEffect(()=>{
        const current=queues.current
        return ()=>{for(const q of current.values())q.dispose(); current.clear()}
    },[analysisId])
    return {docs,setDocs,edit,replace,dirty,flush,revision,generating,setGenerating,
        status:type=>states[key(type)] || "idle",retry:type=>queues.current.get(key(type))?.retry()}
}
