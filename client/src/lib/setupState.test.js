import test from "node:test"
import assert from "node:assert/strict"
import { setupState } from "./setupState.js"
test("a missing key or file never looks like work in progress", () => {
    for (const [flags,mode] of [[{needsKey:true},"blocked"],[{file:null},"blocked"],[{uploading:true},"reading"],[{busy:true},"analysing"],[{quickBusy:true},"letter"],[{},"ready"]]) {
        assert.deepEqual(setupState({file:{},...flags}), {disabled:mode!=="ready",mode})
    }
})
