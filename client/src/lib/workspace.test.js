import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const source = path => readFileSync(new URL('../'+path,import.meta.url),'utf8')
test('workspace width is independent of page scrolling and score is reachable',()=>{
    assert.doesNotMatch(String(source('App.jsx').includes('window.scrollY')),/true/)
    assert.match(source('components/AttemptBar.jsx'),/Original score/)
    assert.match(source('components/AppChrome.jsx'),/Skip to content/)
})
