import {test} from "node:test"
import assert from "node:assert/strict"
import {previousFull,compareSections} from "./comparison.js"
test("historical comparisons follow the selected upload",()=>{
    const list=[{id:3},{id:2},{id:9,attempt_type:"cover_letter_only"},{id:1}]
    assert.equal(previousFull(list,2).id,1)
    assert.equal(previousFull(list,1),null)
    assert.equal(previousFull(list,4),null)
    const rows=compareSections({Experience:{quality:78},Skills:{quality:100,bullet_count:0}},{Experience:{quality:62}})
    assert.deepEqual(rows.map(r=>r.delta),[16,null])
})
