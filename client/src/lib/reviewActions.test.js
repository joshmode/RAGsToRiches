import test from "node:test"
import assert from "node:assert/strict"
import {acceptIntent,nextOpen,shortcutIntent} from "./reviewActions.js"
import {uniqueMatch,pageText} from "./pdfText.js"
test("a shortcut cannot bypass claim confirmation or capture typing",()=>{
    assert.equal(acceptIntent({new_claims:["18%"]}),"confirm")
    assert.equal(acceptIntent({}),"accept")
    for (const override of [{repeat:true},{metaKey:true},{altKey:true},{ctrlKey:true},{isComposing:true},{target:{tagName:"INPUT"}},{target:{isContentEditable:true}}])
        assert.equal(shortcutIntent({key:"A",...override},false),null)
    assert.equal(shortcutIntent({key:"a"},true),null)
    assert.equal(shortcutIntent({key:"A"},false),"accept")
})
test("advance wraps once and stops",()=>{
    const ids=["a","b","c"]
    assert.equal(nextOpen(ids,"b",{a:true,b:false}),"c")
    assert.equal(nextOpen(ids,"c",{b:true,c:false}),"a")
    assert.equal(nextOpen(ids,"b",{a:true,b:false,c:true}),null)
})
test("ambiguous PDF matches fall back to parsed text",()=>{
    const text="Developed the checkout with customers"
    const page=pageText([{str:text}])
    assert.equal(uniqueMatch([page,page],text),null)
    assert.equal(uniqueMatch([pageText([{str:text+" "+text}])],text),null)
    assert.equal(uniqueMatch([page],text).index,0)
})
