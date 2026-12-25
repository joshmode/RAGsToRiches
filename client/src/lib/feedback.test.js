import test from "node:test"
import assert from "node:assert/strict"
import { groupFeedback, latestRequest } from "./feedback.js"

test("only the selected attempt's open, effective edits need a decision",()=>{
    const edit={analysis_id:1,status:"open",section:"Work",feedback_type:"edit"}
    const groups=groupFeedback([edit,{...edit,analysis_id:2},{...edit,status:"accepted",feedback_type:"section_edit"},
        {...edit,section:"Skills"},{...edit,analysis_id:null,feedback_type:"comment"},{...edit,attempt_type:"cover_letter_only"}],1,"resume")
    assert.deepEqual(groups.map(g=>g.items.length),[1,1,2,1])
    assert.equal(groups[0].items[0].section,"Skills")
    assert.equal(groups[2].items[0].superseded,true)
})
test("delayed candidate or attempt cannot replace the next workspace",()=>{
    const begin=latestRequest()
    const first=begin(),next=begin()
    assert.equal(first(),false)
    assert.equal(next(),true)
})
