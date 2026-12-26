import test from "node:test"
import assert from "node:assert/strict"
import {createDecisionQueue} from "./decisionQueue.js"
test("a failed early choice holds later writes until explicit retry",async()=>{
    const calls=[],states=[]
    const q=createDecisionQueue(async(id,op)=>{ calls.push([id,op.value]); if(calls.length===1) throw Error() },s=>states.push(s))
    q.enqueue({key:"b",value:true})
    assert.equal(states.at(-1),"waiting")
    q.bind(42)
    q.enqueue({key:"b",value:false})
    assert.equal(await q.flush(),false)
    assert.deepEqual(calls,[[42,true]])
    assert.equal(states.at(-1),"unsaved")
    await q.retry()
    q.enqueue({key:"b",value:null})
    await q.flush()
    assert.deepEqual(calls,[[42,true],[42,true],[42,false],[42,null]])
    assert.equal(states.at(-1),"saved")
})
test("disposed sessions ignore late results",async()=>{
    let finish
    const states=[]
    const q=createDecisionQueue(()=>new Promise(resolve=>{finish=resolve}),s=>states.push(s))
    q.bind(9);q.enqueue({key:"x",value:false})
    const done=q.flush()
    q.dispose();finish();await done
    assert.equal(states.at(-1),"saving")
})
