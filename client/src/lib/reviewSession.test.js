import test from "node:test"
import assert from "node:assert/strict"
import {pinKey,reconcile,eligible,overriddenKeys} from "./reviewSession.js"
const b={id:"b",original:"Tested",rewritten:"Ran tests",section:"Work",framework_used:"STAR"}
test("stable selection and provisional decisions follow the evidence",()=>{
    assert.equal(pinKey(null,["b"]),"b")
    assert.equal(pinKey("b",["a","b"]),"b")
    for (const final of [[],[{...b,new_claims:["18%"]}],[{...b,rewritten:"Led"}]]) {
        assert.deepEqual(reconcile([b],final,{b:true}),{decisions:{},reopened:["b"]})
    }
    assert.deepEqual(reconcile([b],[b],{b:false}).decisions,{b:false})
})
test("only unresolved, unflagged and unsuperseded items qualify",()=>{
    assert.deepEqual(eligible([{...b,id:"a"},{...b,new_claims:["18%"]},{...b,id:"c"}],{a:false},new Set(["c"])),[])
    const feedback={analysis_id:8,status:"accepted",feedback_type:"section_edit",section:"Work"}
    assert.deepEqual([...overriddenKeys([b],[feedback],8)],["b"])
    assert.equal(overriddenKeys([b],[feedback],7).size,0)
    assert.equal(overriddenKeys([b],[{...feedback,status:"open"}],8).size,0)
})
test("changed provisional evidence never deletes a decision saved for the final wording",async()=>{
    const {hydrateChoices}=await import("./reviewSession.js")
    const saved={b:false,c:true}
    const merged=hydrateChoices(saved,[b],[{...b,rewritten:"Updated"}],{b:true})
    assert.deepEqual(merged,{decisions:saved,ops:[],reopened:["b"]})
})
