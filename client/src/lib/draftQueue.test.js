import {test} from "node:test"
import assert from "node:assert/strict"
import {createDraftQueue} from "./draftQueue.js"

test("first edit waits 1500ms, hydration never writes, switching flushes old scope",async()=>{
    let now=0, timer
    const clock={setTimeout(fn,delay){timer={fn,at:now+delay}},clearTimeout(){timer=null}}
    const advance=async ms=>{now+=ms;if(timer && timer.at<=now) await timer.fn()}
    const writes=[]
    const q=createDraftQueue(async(...args)=>{writes.push(args)},()=>{},clock)
    await q.hydrate("1:42:cv","old")
    q.edit("new")
    await advance(1499)
    assert.deepEqual(writes,[])
    await advance(1)
    assert.deepEqual(writes,[["1:42:cv","new"]])
    q.edit("last")
    await advance(100)
    await q.hydrate("1:42:cover_letter","letter")
    assert.deepEqual(writes.at(-1),["1:42:cv","last"])
})
test("a failed write retains text and blocks replacement until retry",async()=>{
    let fail=true
    const calls=[]
    const q=createDraftQueue(async(k,v)=>{calls.push([k,v]); if(fail)throw Error()},()=>{})
    await q.hydrate("a","old"); q.edit("draft")
    assert.equal(await q.hydrate("b","other"),false)
    fail=false
    assert.equal(await q.retry(),true)
    assert.deepEqual(calls,[["a","draft"],["a","draft"]])
})
test("serialize subsequent input and suppress stale save indicators",async()=>{
    const writes=[],states=[]
    let resolve
    const q=createDraftQueue(async(k,v)=>{writes.push(v);if(v==="x")await new Promise(r=>{resolve=r})},s=>states.push(s))
    await q.hydrate("a","")
    q.edit("x"); const first=q.flush()
    q.edit("xy"); resolve(); await first
    assert.deepEqual(writes,["x","xy"])
    assert.equal(states.at(-1),"saved")
    q.edit(""); assert.equal(await q.flush(),false)
    assert.equal(q.isDirty(),false)
    assert.equal(states.at(-1),"empty")
})
