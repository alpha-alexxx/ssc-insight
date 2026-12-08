import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import ts from "typescript";
import { z } from "zod";
import { JournalSaveQueue } from "../src/lib/journal/save-queue";
import { EMPTY_JOURNAL, assertJournalDate, capsuleIsDue, journalContentSchema, journalBackupSchema, journalHasContent, normalizeQuestion, questionTooSimilar, summarizeJournal } from "../src/lib/journal/core";
import * as core from "../src/lib/journal/core";
import * as crypto from "../src/lib/journal/crypto-core";
import { JOURNAL_PROMPTS } from "../src/lib/journal/prompts";
import { istDateKey } from "../src/lib/format";
import * as format from "../src/lib/format";
import * as trash from "../src/lib/trash-core";
import { buildBackup, parseBackup, parseImportRequest } from "../src/lib/backup";
import { EMPTY_TARGETS } from "../src/lib/target-settings";
import type { JournalEntry as EntryView } from "../src/lib/journal/core";

const ring = { active:"a", keys:{a:randomBytes(32).toString("hex")} };
const ctx = ["alice","entry",JSON.stringify(["record","2000-01-01"])] as const;
test("journal AEAD uses fresh nonces and binds owner, record, purpose, and dates", () => {
  const a=crypto.encryptJournal("private",ring,...ctx), b=crypto.encryptJournal("private",ring,...ctx);
  assert.notEqual(a,b); assert.equal(crypto.decryptJournal(a,ring,...ctx),"private");
  for(const altered of [["bob",ctx[1],ctx[2]],[ctx[0],"capsule",ctx[2]],[ctx[0],ctx[1],"different-record-or-date"]]) {
    assert.throws(()=>crypto.decryptJournal(a,ring,altered[0],altered[1],altered[2]),crypto.JournalCryptoError);
  }
  const parts=a.split(".");parts[4]=Buffer.from("tampered").toString("base64url");
  assert.throws(()=>crypto.decryptJournal(parts.join("."),ring,...ctx),crypto.JournalCryptoError);
  assert.throws(()=>crypto.decryptJournal(a,{active:"b",keys:{b:randomBytes(32).toString("hex")}},...ctx));
});
test("rotation retains old reads and writes with the new active key",()=>{
  const old=crypto.encryptJournal("before",ring,...ctx), rotated={active:"b",keys:{...ring.keys,b:randomBytes(32).toString("hex")}};
  assert.equal(crypto.decryptJournal(old,rotated,...ctx),"before");
  assert.match(crypto.encryptJournal("after",rotated,...ctx),/^v1\.b\./);
  for(const bad of [undefined,"{}",JSON.stringify({active:"a",keys:{a:"short"}})])assert.throws(()=>crypto.parseJournalKeyRing(bad));
});
test("rating zero is meaningful, blank stays blank, invalid moods and ratings are refused",()=>{
  assert.equal(journalHasContent(EMPTY_JOURNAL),false);
  assert.equal(journalHasContent({...EMPTY_JOURNAL,rating:0}),true);
  assert.equal(journalContentSchema.parse({...EMPTY_JOURNAL,rating:0}).rating,0);
  for(const rating of [-1,11,1.5,"5"])assert.equal(journalContentSchema.safeParse({...EMPTY_JOURNAL,rating}).success,false);
  assert.equal(journalContentSchema.safeParse({...EMPTY_JOURNAL,mood:"invented"}).success,false);
  assert.equal(journalContentSchema.safeParse({...EMPTY_JOURNAL,thoughts:"x".repeat(20_001)}).success,false);
});
test("IST dates, future rejection, release boundaries, and leap days",()=>{
  assert.equal(istDateKey("2026-12-07T18:29:59Z"),"2026-12-07");
  assert.equal(istDateKey("2026-12-07T18:30:00Z"),"2026-12-08");
  assert.equal(assertJournalDate("2024-02-29","2026-12-08"),"2024-02-29");
  assert.throws(()=>assertJournalDate("2025-02-29","2026-12-08"));
  assert.throws(()=>assertJournalDate("2026-12-09","2026-12-08"));
  assert.equal(capsuleIsDue("2026-12-09","2026-12-08"),false);
  assert.equal(capsuleIsDue("2026-12-08","2026-12-08"),true);
});
test("wellbeing averages omit missing values and moods remain categorical",()=>{
  const summary=summarizeJournal([{date:"2000-01-01",rating:0,mood:"sad"},{date:"2000-01-02",rating:null,mood:"calm"},{date:"2000-01-03",rating:10,mood:"calm"}]);
  assert.equal(summary.average,5);assert.equal(summary.ratedDays,2);assert.deepEqual(summary.moodCounts,{sad:1,calm:2});
  assert.equal(summarizeJournal([]).average,null);
});
test("400 distinct reviewed prompt intents and normalized wording",()=>{
  assert.equal(JOURNAL_PROMPTS.length,400);
  assert.equal(new Set(JOURNAL_PROMPTS.map(p=>p.id)).size,400);
  assert.equal(new Set(JOURNAL_PROMPTS.map(p=>normalizeQuestion(p.question))).size,400);
  assert.ok(JOURNAL_PROMPTS.every(p=>p.question.length<=180 && p.question.endsWith("?")));
  assert.equal(questionTooSimilar("Which small comfort helped you recharge?",["WHICH small comfort helped you recharge!"]),true);
  assert.equal(questionTooSimilar("Which conversation would you continue?",["What made the evening sky memorable?"]),false);
});
function entry(thoughts:string,version:number):EntryView{return {...EMPTY_JOURNAL,id:"entry",date:"2000-01-01",thoughts,version,updatedAt:new Date().toISOString()};}
test("save queue serializes writes and preserves typing made during a save",async()=>{
  const calls:{text:string;version:number}[]=[],resolvers:((e:EntryView)=>void)[]=[];
  const q=new JournalSaveQueue({...EMPTY_JOURNAL},0,async(content,version)=>{calls.push({text:content.thoughts,version});return new Promise(resolve=>resolvers.push(resolve));});
  q.edit({...EMPTY_JOURNAL,thoughts:"first"});const first=q.flush();
  q.edit({...EMPTY_JOURNAL,thoughts:"newer"});assert.equal(q.flush(),first);assert.equal(calls.length,1);
  resolvers[0](entry("first",1));await new Promise(r=>setImmediate(r));
  assert.deepEqual(calls,[{text:"first",version:0},{text:"newer",version:1}]);
  resolvers[1](entry("newer",2));assert.equal(await first,true);assert.equal(q.snapshot().dirty,false);assert.equal(q.snapshot().version,2);
});
test("failed saves retain drafts; conflicts pause automatic overwrite",async()=>{
  let count=0;
  const q=new JournalSaveQueue({...EMPTY_JOURNAL},0,async()=>{count++;throw Object.assign(new Error("conflict"),{status:409});});
  q.edit({...EMPTY_JOURNAL,thoughts:"keep me"});assert.equal(await q.flush(),false);
  q.edit({...EMPTY_JOURNAL,thoughts:"still mine"});assert.equal(await q.flush(),false);assert.equal(count,1);assert.equal(q.snapshot().dirty,true);
  let fail=true;const retry=new JournalSaveQueue({...EMPTY_JOURNAL},0,async c=>{if(fail)throw new Error("offline");return entry(c.thoughts,1);});
  retry.edit({...EMPTY_JOURNAL,thoughts:"retry"});assert.equal(await retry.flush(),false);fail=false;assert.equal(await retry.flush(),true);
});

type Row=Record<string,unknown>;
function fakeDatabase(){
  const tables:{entries:Row[];capsules:Row[];questions:Row[]}={entries:[],capsules:[],questions:[]};
  const matches=(row:Row,where:Row={}):boolean=>Object.entries(where).every(([key,value])=>{
    if(key==="userId_date")return matches(row,value as Row);
    if(value && typeof value==="object" && !(value instanceof Date)){
      const v=value as Row;
      if("not" in v && row[key]===v.not)return false;
      if("lte" in v && !(String(row[key])<=String(v.lte)))return false;
      if("gte" in v && !(String(row[key])>=String(v.gte)))return false;
      if("in" in v && !(v.in as unknown[]).includes(row[key]))return false;
      return true;
    }
    return row[key]===value;
  });
  const table=(rows:Row[])=>({
    findUnique:async({where}:{where:Row})=>{const row=rows.find(r=>matches(r,where));return row?{...row}:null;},
    findFirst:async({where}:{where:Row})=>{const row=rows.find(r=>matches(r,where));return row?{...row}:null;},
    findMany:async({where}:{where:Row})=>rows.filter(r=>matches(r,where)).map(r=>({...r})),
    create:async({data}:{data:Row})=>{if(rows.some(r=>r.userId===data.userId&&r.date===data.date))throw Object.assign(new Error("duplicate"),{code:"P2002"});const row={id:randomBytes(8).toString("hex"),version:1,createdAt:new Date(),updatedAt:new Date(),deletedAt:null,openedAt:null,...data};rows.push(row);return {...row};},
    createMany:async({data}:{data:Row[]})=>{let count=0;for(const row of data)if(!rows.some(r=>r.userId===row.userId&&r.date===row.date)){rows.push({version:1,deletedAt:null,openedAt:null,updatedAt:new Date(),...row});count++;}return {count};},
    updateMany:async({where,data}:{where:Row;data:Row})=>{let count=0;for(const row of rows.filter(r=>matches(r,where))){for(const [key,value]of Object.entries(data)){row[key]=value&&typeof value==="object"&&"increment"in value?Number(row[key])+Number(value.increment):value;}count++;}return{count};},
  });
  const db={journalEntry:table(tables.entries),journalCapsule:table(tables.capsules),journalQuestion:table(tables.questions)};
  return {tables,db};
}
class RequestError extends Error{constructor(message:string,public status=400){super(message);}}
function serviceHarness(){
  const {tables,db}=fakeDatabase();
  const code=ts.transpileModule(readFileSync("src/lib/journal/service.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const compiled={exports:{}};
  const required:Record<string,unknown>={"server-only":{},"node:crypto":createRequire(import.meta.url)("node:crypto"),"zod":{z},"../db":{database:()=>db},"../env":{serverEnv:()=>({JOURNAL_ENCRYPTION_KEYS:JSON.stringify(ring)})},"../api":{RequestError},"../format":format,"../trash-core":trash,"./core":core,"./crypto-core":crypto};
  const wrapper=vm.runInThisContext("(function(require,module,exports){"+code+"\n})");
  wrapper((name:string)=>{if(!(name in required))throw new Error("Unexpected dependency "+name);return required[name];},compiled,compiled.exports);
  // Source is compiled in memory; no production provider, credentials, or DB is used.
  return {tables,db,service:compiled.exports as typeof import("../src/lib/journal/service")};
}
test("real journal service encrypts fields, scopes owners, and rejects stale concurrent writes",async()=>{
  const {service:s,tables}=serviceHarness();
  const written=await s.saveJournalEntry("alice",{...EMPTY_JOURNAL,thoughts:"private words",mood:"calm",rating:0,date:"2000-01-01",version:0});
  assert.equal(written?.version,1);assert.equal(JSON.stringify(tables.entries).includes("private words"),false);
  assert.equal((await s.loadJournalDay("bob","2000-01-01")).entry,null);
  await assert.rejects(()=>s.saveJournalEntry("alice",{...EMPTY_JOURNAL,date:"2000-01-01",version:0}),e=>e instanceof RequestError&&e.status===409);
  const writes=await Promise.allSettled([s.saveJournalEntry("alice",{...EMPTY_JOURNAL,thoughts:"one",date:"2000-01-01",version:1}),s.saveJournalEntry("alice",{...EMPTY_JOURNAL,thoughts:"two",date:"2000-01-01",version:1})]);
  assert.equal(writes.filter(r=>r.status==="fulfilled").length,1);
});
test("sealed letter service refuses early and foreign reads and reveals due letters only explicitly",async()=>{
  const {service:s,tables}=serviceHarness();
  const id="capsule";const opensOn="2999-01-01",date="2000-01-01";
  tables.capsules.push({id,userId:"alice",date,opensOn,deletedAt:null,openedAt:null,ciphertext:crypto.encryptJournal("secret letter",ring,"alice","capsule",s.capsuleBinding(id,date,opensOn))});
  const day=await s.loadJournalDay("alice",date);assert.equal(JSON.stringify(day).includes("secret letter"),false);
  await assert.rejects(()=>s.openCapsule("alice",id),e=>e instanceof RequestError&&e.status===403);
  await assert.rejects(()=>s.openCapsule("bob",id),e=>e instanceof RequestError&&e.status===404);
  await assert.rejects(()=>s.deleteCapsule("bob",id),e=>e instanceof RequestError&&e.status===404);
  tables.capsules[0].opensOn="2001-01-01";
  await assert.rejects(()=>s.openCapsule("alice",id)); // changing a date cannot bypass the seal
  tables.capsules[0].ciphertext=crypto.encryptJournal("due letter",ring,"alice","capsule",s.capsuleBinding(id,date,"2001-01-01"));
  assert.equal((await s.openCapsule("alice",id)).letter,"due letter");
});
test("portable capsules hide letter and date, reject tampering, and rebind to the destination owner",async()=>{
  const {service:s,tables,db}=serviceHarness();
  const date="2000-01-01",opensOn="2999-01-01",id="letter";
  tables.capsules.push({id,userId:"alice",date,opensOn,deletedAt:null,ciphertext:crypto.encryptJournal("capsule secret",ring,"alice","capsule",s.capsuleBinding(id,date,opensOn))});
  const backup=await s.exportJournal("alice");assert.equal(JSON.stringify(backup).includes("capsule secret"),false);assert.equal(JSON.stringify(backup).includes("2999-01-01"),false);assert.equal(JSON.stringify(backup).includes("alice"),false);
  assert.equal(s.decodePortableCapsule(backup.capsules[0]).opensOn,opensOn);
  assert.throws(()=>s.decodePortableCapsule({...backup.capsules[0],date:"2000-01-02"}));
  await s.importJournal(db as never,"bob",backup);
  const bob=tables.capsules.find(r=>r.userId==="bob")!;assert.notEqual(bob.ciphertext,tables.capsules[0].ciphertext);
  await assert.rejects(()=>s.openCapsule("bob",String(bob.id)),e=>e instanceof RequestError&&e.status===403);
  const again=await s.importJournal(db as never,"bob",backup);assert.equal(again.capsules,0);assert.equal(again.conflicts,1);
});
test("deleted content stays encrypted and question history survives entry deletion",async()=>{
  const {service:s,tables}=serviceHarness();
  await s.saveJournalEntry("alice",{...EMPTY_JOURNAL,thoughts:"trash secret",date:"2000-01-01",version:0});
  tables.questions.push({userId:"alice",date:"2000-01-01",text:"What matters today?",source:"library",intentId:"value-1",status:"ready"});
  await s.deleteJournalEntry("alice","2000-01-01",1);
  const day=await s.loadJournalDay("alice","2000-01-01");assert.equal(day.trashed,true);assert.equal(day.entry,null);assert.equal(day.question?.text,"What matters today?");assert.equal(JSON.stringify(tables.entries).includes("trash secret"),false);
});
test("v7 journal backup is opt-in, validates fields, preserves v6 compatibility and requires import selection",()=>{
  const backup=buildBackup([],{activeExamId:"cgl",activeTierId:"tier2",enabledTiers:["cgl:tier2"],targets:EMPTY_TARGETS},[]);
  assert.equal(backup.formatVersion,7);assert.equal("journal"in backup,false);assert.equal(parseBackup({...backup,formatVersion:6}).version,6);
  const withJournal={...backup,journal:{entries:[{...EMPTY_JOURNAL,date:"2000-01-01",rating:0}],questions:[],capsules:[]}};
  assert.equal(parseBackup(withJournal).journal?.entries[0].rating,0);
  assert.equal(parseImportRequest({backup:withJournal}).options.applyJournal,false);
  assert.equal(parseImportRequest({backup:withJournal,applyJournal:true}).options.applyJournal,true);
  assert.equal(journalBackupSchema.safeParse({...withJournal.journal,entries:[withJournal.journal.entries[0],withJournal.journal.entries[0]]}).success,false);
});

function questionHarness(options: { fail?: boolean; configured?: boolean; block?: boolean }={}) {
  const {tables,db:base}=fakeDatabase();
  let tail=Promise.resolve(), calls=0;
  let release: (()=>void) | undefined;
  const gate=options.block?new Promise<void>(resolve=>{release=resolve;}):Promise.resolve();
  const inputs:unknown[]=[];
  const questionTable={
    ...base.journalQuestion,
    create:async({data}:{data:Row})=>base.journalQuestion.create({data:{status:"pending",source:"library",assignedAt:new Date(),...data}}),
    findMany:async({where}:{where:Row})=>tables.questions.filter(q=>q.userId===where.userId && (!where.assignedAt || new Date(q.assignedAt as string).getTime()>=new Date((where.assignedAt as Row).gte as string).getTime())).map(q=>({...q})),
    update:async({where,data}:{where:Row;data:Row})=>{await base.journalQuestion.updateMany({where,data});return base.journalQuestion.findUnique({where});},
    findUniqueOrThrow:async({where}:{where:Row})=>{const row=await base.journalQuestion.findUnique({where});if(!row)throw new Error("missing");return row;},
  };
  const tx={journalQuestion:questionTable,$executeRaw:async()=>0};
  const db={...tx,$transaction:async(fn:(transaction:typeof tx)=>Promise<unknown>)=>{
    const result=tail.then(()=>fn(tx));tail=result.then(()=>{},()=>{});return result;
  }};
  const code=ts.transpileModule(readFileSync("src/lib/journal/questions.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const compiled={exports:{}};
  const dependencies:Record<string,unknown>={
    "server-only":{},"node:crypto":createRequire(import.meta.url)("node:crypto"),
    "../db":{database:()=>db},"../api":{RequestError},
    "../ai/resolve":{resolveAiConfig:async()=>options.configured===false?null:{source:"user",config:{model:"fixture",provider:"fixture",protocol:"fixture"}}},
    "../ai/provider":{createAiProvider:()=>({complete:async(input:{messages:{content:string}[]})=>{calls++;inputs.push(input);await gate;if(options.fail)throw new Error("provider failed");return{text:input.messages[1].content,usage:{inputTokens:12,outputTokens:15,totalTokens:27,estimated:false},providerCalls:1};}})},
    "../ai/server":{aiLimits:()=>({})},
    "../ai/usage":{reserveAiUsage:async()=>({id:"usage",reservedTokens:800}),settleSafely:async()=>true},
    "../rate-limit":{consumeRateLimit:async()=>({outcome:"allowed"}),requestIdentity:()=>({})},
    "./prompts":{JOURNAL_PROMPTS},"./core":core,"./service":{journalKeys:()=>ring},
  };
  const wrapper=vm.runInThisContext("(function(require,module,exports){"+code+"\n})");
  wrapper((name:string)=>{if(!(name in dependencies))throw new Error("Unexpected dependency "+name);return dependencies[name];},compiled,compiled.exports);
  return{service:compiled.exports as typeof import("../src/lib/journal/questions"),tables,inputs,get calls(){return calls;},release:()=>release?.()};
}
test("concurrent question requests share one reservation and one provider call",async()=>{
  const h=questionHarness({block:true}),request=new Request("https://example.test/api/journal/question");
  const pending=h.service.assignJournalQuestion("alice","2000-01-01",request);
  await new Promise(resolve=>setImmediate(resolve));
  const other=await h.service.assignJournalQuestion("alice","2000-01-01",request);
  assert.equal(other.pending,true);assert.equal(other.question,null);assert.equal(h.calls,1);
  h.release();const ready=await pending;const again=await h.service.assignJournalQuestion("alice","2000-01-01",request);
  assert.deepEqual(again.question,ready.question);assert.equal(h.calls,1);
  assert.equal(JSON.stringify(h.inputs).includes("thoughts"),false);
});
test("question generation falls back honestly and provider input contains only the generic intent",async()=>{
  const h=questionHarness({fail:true}),request=new Request("https://example.test/api/journal/question");
  const result=await h.service.assignJournalQuestion("alice","2000-01-01",request);
  assert.equal(result.question?.source,"library");assert.equal(h.calls,1);
  const json=JSON.stringify(h.inputs);assert.equal(json.includes("alice"),false);assert.equal(json.includes("2000-01-01"),false);assert.equal(json.includes("rating"),false);assert.equal(json.includes("mood"),false);
  const none=questionHarness({configured:false});assert.equal((await none.service.assignJournalQuestion("bob","2000-01-01",request)).question?.source,"library");assert.equal(none.calls,0);
});
test("365-day exclusions survive backfill; exhaustion leaves writing available",async()=>{
  const h=questionHarness({configured:false});
  for(let i=0;i<JOURNAL_PROMPTS.length;i++){
    const p=JOURNAL_PROMPTS[i];
    h.tables.questions.push({id:"used-"+i,userId:"alice",date:"1999-"+i,intentId:p.id,text:p.question,source:"library",status:"ready",assignedAt:new Date()});
  }
  const request=new Request("https://example.test/api/journal/question");
  const result=await h.service.assignJournalQuestion("alice","2000-01-01",request);
  assert.equal(result.exhausted,true);assert.equal(result.question,null);
  h.tables.questions[0].assignedAt=new Date(Date.now()-366*86_400_000);
  const next=await h.service.assignJournalQuestion("alice","2000-01-01",request);
  assert.equal(next.question?.intentId,JOURNAL_PROMPTS[0].id);
});
test("generated questions reject repeated wording, unsafe markup, advice, and off-topic output",()=>{
  const {service:s}=questionHarness(),fallback="Which small comfort helped you recharge?";
  assert.equal(s.validGeneratedQuestion(fallback,fallback,[fallback]),false);
  assert.equal(s.validGeneratedQuestion("<script>comfort?</script>",fallback,[]),false);
  assert.equal(s.validGeneratedQuestion("What is the capital of France?",fallback,[]),false);
  assert.equal(s.validGeneratedQuestion("Should you seek a diagnosis for your comfort?",fallback,[]),false);
  assert.equal(s.validGeneratedQuestion("Which comfort made a pause feel restorative?",fallback,[]),true);
});
