import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const source = readFileSync("src/lib/chat-order.ts","utf8");
const code = ts.transpileModule(source, {compilerOptions:{
  module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022
}}).outputText;
const api = {};
new Function("exports", code)(api);
const {mergeMessages}=api;

test("late history, realtime echo and slow profile lookups preserve server order",()=>{
  const rows = ["z","a","m"].map((id,i)=>({id,message_seq:i+1,created_at:"2026-12-28T01:00:00Z"}));
  const live = mergeMessages([], [rows[2], {...rows[1],sender:{username:"peer"}}]);
  const all = mergeMessages(live,rows.slice(0,2));
  assert.deepEqual(all.map(m=>m.id),["z","a","m"]);
  assert.equal(all[1].sender.username,"peer");
  assert.deepEqual(mergeMessages(all,rows),all);
  assert.deepEqual(live.map(m=>m.id),["a","m"]);
});
