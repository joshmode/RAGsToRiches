import test from "node:test"
import assert from "node:assert/strict"
import { createServer } from "node:http"
import { existsSync } from "node:fs"
import { mkdtemp,rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { execFile } from "node:child_process"
import { promisify } from "node:util"

// Run the actual bundle in a clean Chrome profile with synthetic, loopback-only data.
const chrome=process.env.CHROME_BIN || ["/usr/bin/google-chrome","/usr/bin/chromium"].find(p=>existsSync(p))
const row={id:"work1",section:"Experience",original:"Tested software.",rewritten:"Reduced errors by 18%.",new_claims:["18%"],framework_used:"STAR"}
const row2={id:"work2",section:"Experience",original:"Built internal tools.",rewritten:"Built internal tools for 4 teams.",framework_used:"STAR"}
const results={score:{total:72},sections:{Experience:[row.original,row2.original]},rewrites:{Experience:[row,row2]},raw_text:row.original,parsed_resume:{contact:{name:"Example"}}}
const responses={
    "/auth/me":{user:{id:1,role:"candidate",display_name:"Example"}},
    "/mentor/dashboard":{sessions:[],candidates:[{id:1,name:"Alex"},{id:2,name:"Blair"}]},
    "/mentor/candidates/1/history":{analyses:[{id:42,score_total:72}]},
    "/mentor/candidates/1/analyses/42":{id:42,score:72,results},
    "/analysis/42":{id:42,resume_id:9,results},
    "/analysis/42/decisions":{},
    "/notifications/summary":{unread_total:0,by_analysis_id:{},by_attempt_type:{},by_candidate_id:{}},
    "/generate/latest":{cv:{content:"Synthetic draft"}},
    "/mentor/feedback/inbox":[{...row,id:8,analysis_id:42,status:"open",feedback_type:"edit",suggestion_key:row.id,mentor_name:"Example mentor",original_text:row.original,suggested_text:"Tested the app.",created_at:"2026-01-01"}],
}

async function exercise() {
    const frame=document.querySelector("iframe")
    const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
    const doc=()=>frame.contentDocument
    async function waitFor(selector) {
        for(let n=0;n<150;n++){
            const el=doc()?.querySelector(selector)
            if(el) return el
            await sleep(40)
        }
        throw Error("Missing "+selector+" on "+frame.src+" "+doc()?.body.innerText.slice(0,180))
    }
    function type(el,text){
        const win=frame.contentWindow
        Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype,"value").set.call(el,text)
        el.dispatchEvent(new win.Event("input",{bubbles:true}))
    }
    const issues=[]
    for(const [path,selector] of Object.entries({"/welcome":".landing","/":".setup-desk","/coach":".mentor-table",review:".proof-decisions button:enabled","documents/cv":"textarea.doc-editor",mentor:".inbox-desk","job-fit":".report-desk",progress:".workspace-main .view-title, .workspace-main .paper-title"})) {
        frame.src=path.startsWith("/")?path:"/attempts/42/"+path
        await waitFor(selector)
        for(const width of [320,390,760,1099,1100,1280,1440]){
            frame.width=width
            await sleep(40)
            const root=doc().documentElement
            if(root.scrollWidth>root.clientWidth+1) issues.push(path+" "+width+"→"+root.scrollWidth)
        }
        if(path==="/coach"){
            doc().querySelector(".mentor-table button").click()
            ;(await waitFor(".mentor-history-table-wrap button")).click()
            ;(await waitFor(".suggest-edit-pill")).click()
            const draft=await waitFor('[aria-label="Suggested text"]')
            type(draft,"Unsent")
            await sleep(60)
            const back=doc().querySelector(".mentor-workspace .detail-head button")
            let prompted=false
            frame.contentWindow.confirm=()=>{prompted=true;return false}
            back.click()
            await sleep(60)
            if(!prompted || !draft.isConnected || draft.value!=="Unsent") throw Error("lost draft on cancelled exit")
            frame.contentWindow.confirm=()=>true
            back.click()
            await waitFor(".mentor-table")
            doc().querySelectorAll(".mentor-table button")[1].click()
            ;(await waitFor(".mentor-compose-fab")).click()
            const composer=await waitFor("dialog .composer")
            if(!composer.innerText.includes("Blair") || composer.querySelector("textarea").value) issues.push("wrong recipient")
        }
        if(path==="documents/cv"){
            type(doc().querySelector(selector),"Updated draft")
            await sleep(60)
            doc().querySelector('.doc-desk a[href$="/cover-letter"]').click()
            await waitFor(".empty-paper")
        }
        if(path==="review"){
            const win=frame.contentWindow
            win.dispatchEvent(new win.KeyboardEvent("keydown",{key:"a"}))
            const cancel=await waitFor("dialog[open] [data-initial]")
            if(doc().activeElement!==cancel) issues.push("missing Cancel focus")
            cancel.click()
            await sleep(60)
            doc().querySelector(".proof-decisions button").click()
            await sleep(80)
            if(!doc().querySelector(".suggestion-nav .btn-ghost").innerText.includes("2 / 2")) issues.push("did not advance")
            if(doc().querySelectorAll(".proof-note").length!==1) issues.push("previous suggestion left mounted")
            doc().querySelector(".proof-decisions button").click()
            await waitFor(".choice-state")
        }
    }
    document.body.textContent=issues.length?issues.join(", "):"browser passed"
}

test("browser: review claim, keep original and check responsive attempt tabs",{skip:!chrome?"Chrome unavailable":!existsSync("node_modules/vite")?"Install client dependencies first":false},async()=>{
    const {build}=await import("vite")
    const {output}=await build({logLevel:"error",build:{write:false,minify:false}})
    const files=new Map(output.map(file=>["/"+file.fileName,file.code??file.source]))
    const writes=[],saves=[]
    const server=createServer((req,res)=>{
        const path=req.url.split("?")[0]
        if(path.startsWith("/api/")){
            if(path==="/api/auth/me" && req.headers.referer?.endsWith("/welcome")) return res.end("{}")
            if(path==="/api/auth/me" && req.headers.referer?.endsWith("/coach")) return res.end(JSON.stringify({user:{id:3,role:"mentor",display_name:"Test mentor"}}))
            if(req.method==="PUT" || path==="/api/generate/save") {
                let body=""
                req.on("data",part=>{body+=part})
                req.on("end",()=>(req.method==="PUT"?writes:saves).push(JSON.parse(body)))
            }
            res.setHeader("Content-Type","application/json")
            res.end(JSON.stringify(responses[path.slice(4)]??[]))
            return
        }
        if(files.has(path) && path.startsWith("/assets/")){
            res.setHeader("Content-Type",path.endsWith(".css")?"text/css":"text/javascript")
            res.end(files.get(path))
            return
        }
        res.setHeader("Content-Type","text/html")
        res.end(path==="/probe" ? '<iframe height="900"></iframe><script>('+exercise.toString()+')().catch(e=>document.body.textContent=e.message)</script>' :
            Buffer.from(files.get("/index.html")).toString().replace(/<link[^>]+https:[^>]+>/g,""))
    })
    const profile=await mkdtemp(join(tmpdir(),"proof-"))
    try {
        await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve))
        const {stdout}=await promisify(execFile)(chrome,["--headless","--disable-background-networking","--disable-gpu","--user-data-dir="+profile,"--dump-dom","--virtual-time-budget=45000","http://127.0.0.1:"+server.address().port+"/probe"],{timeout:60000})
        assert.ok(stdout.includes("<body>browser passed</body>"),stdout.slice(0,500))
        assert.deepEqual(writes,[{decision:false},{decision:false}])
        assert.deepEqual(saves.map(x=>[x.analysis_id,x.document_type,x.content]),[[42,"cv","Updated draft"]])
    } finally {
        server.close()
        await rm(profile,{recursive:true,force:true,maxRetries:3})
    }
})
