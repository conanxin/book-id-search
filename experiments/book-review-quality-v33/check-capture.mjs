/** Offline smoke tests. Run with node experiments/book-review-quality-v33/check-capture.mjs. */
import { deepStrictEqual, equal, ok } from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const cwd = mkdtempSync(join(tmpdir(), "p27-capture-"));
const script = "experiments/book-review-quality-v33/", ai = "apps/api/src/ai/";
const fixture = (file, text) => writeFileSync(join(cwd, file), text);
const secret = "offline-secret-marker";
const runtime = [];
try { runtime.push("--import", import.meta.resolve("tsx")); } catch { /* native TypeScript on recent Node */ }

try {
  mkdirSync(join(cwd, script), { recursive: true });
  mkdirSync(join(cwd, ai), { recursive: true });
  fixture("package.json", '{"type":"module"}');
  fixture(script + "protocol.json", "{}");
  copyFileSync(new URL("./capture.ts", import.meta.url), join(cwd, script, "capture.ts"));
  fixture(ai + "book-web-research.js", "export class BookWebResearchError extends Error {}");
  fixture(script + "baseline.js", `
    import { createHash } from "node:crypto";
    const task = process.argv[2], order = ["P34","P33"];
    export const out = "out", plan = { tasks: [{task,order,query:"q",book_id:"b",expected_catalog:{id:"b"}}] };
    export const hash = input => createHash("sha256").update(input).digest("hex");
    globalThis.fetch = async () => {
      if (task === "pending") return new Promise(() => {});
      if (task === "catalog") throw Error(process.env.MOCK_KEY);
      return {ok:true,json:async()=>({items:[{id:"b"}]})};
    };
    const policy = name => deps => ({ async research() {
      const search = await deps.search([{content:task==="mismatch"?name:"query"}],{});
      if (!search.ok) throw Error(process.env.MOCK_KEY);
      if (task === "empty") return {source:"insufficient_sources"};
      const request = [{content:task==="two"?name:"select"},{content:"{}"}];
      try {
        const result = await deps.provider(request,{});
        if (task === "duplicate") await deps.provider(request,{});
        if (name==="P34" && ["extra","extraFail","third"].includes(task)) {
          await deps.provider([{content:"supplement"},{content:"{}"}],{});
          if(task==="third") await deps.provider(request,{});
        }
        if (result.ok) return {source:"web_research"};
      } catch {}
      return {source:"unselected_sources"};
    }});
    export const services = async () => ({P33:policy("P33"),P34:policy("P34")});
  `);
  fixture(ai + "minimax-web-search.js", `
    export async function searchMiniMaxWeb() {
      if (process.argv[2] === "early") process.exit(0);
      if (process.argv[2] === "search") return {ok:false,status:502,error:process.env.MOCK_KEY};
      return {ok:true,queries:["query"],searchCalls:1,results:[]};
    }
  `);
  fixture(ai + "minimax.js", `
    export const isAiEnabled = () => true;
    export const resolveMiniMaxConfig = () => ({wireApi:"anthropic",model:"test",apiKey:process.env.MOCK_KEY});
    export async function chatCompletion(messages) {
      if(process.argv[2]==="extraFail" && messages[0].content==="supplement") return {ok:false,status:503};
      if (process.argv[2] === "crash") throw Error(process.env.MOCK_KEY);
      if (process.argv[2] === "kill") process.kill(process.pid,"SIGKILL");
      if (process.argv[2] === "model") return {ok:false,status:503,error:process.env.MOCK_KEY};
      return {ok:true,content:"{}"};
    }
  `);
  const git = (...args) => execFileSync("git", args, {cwd,encoding:"utf8"}).trim();
  git("init","-q");
  git("-c","user.name=Test","-c","user.email=test@example.invalid","commit","--allow-empty","-qm","fixture");
  const head = git("rev-parse","HEAD");
  const run = (task, stage, search, selector, status = "failed", repeat = false) => {
    const child = spawnSync(process.execPath, [...runtime, script + "capture.ts", task],
      {cwd,env:{PATH:process.env.PATH,MOCK_KEY:secret},encoding:"utf8",timeout:90000});
    if (child.error) throw child.error;
    const dir = join(cwd,"out/live",task), receipt = join(dir,"receipt.json");
    const raw = existsSync(receipt) ? readFileSync(receipt,"utf8") : "";
    const state = readFileSync(join(dir,"stage.json"),"utf8");
    ok(!(raw + state + child.stdout + child.stderr).includes(secret));
    const counts = {catalog:1,search,selector};
    const policy = stage === "catalog" || stage === "finish" ? null : task === "mismatch" ? "P33" : "P34";
    deepStrictEqual(JSON.parse(state),{task,stage,status,counts,policy});
    if (status === "complete" && !repeat) {
      equal(child.status,0);
      deepStrictEqual(JSON.parse(child.stdout.trim()),{task,receipt,counts});
      const r = JSON.parse(raw);
      equal(r.head,head);
      deepStrictEqual(r.counts,counts);
      deepStrictEqual(Object.keys(r.selectors),["P34","P33"]);
      if (selector) equal(r.selectors.P33.reused, selector === 1 || task === "extra");
      return raw;
    }
    if (status === "running") equal(child.signal,"SIGKILL");
    else ok(child.status > 0);
    equal(child.stdout,"");
    return raw;
  };
  const first = run("same","finish",1,1,"complete");
  equal(run("same","finish",1,1,"complete",true),first);
  run("two","finish",1,2,"complete");
  const pair=JSON.parse(run("extra","finish",1,2,"complete"));
  equal(pair.selectors.P34.extra.reused,false);
  run("third","research",1,2);
  run("extraFail","selector",1,2);
  run("empty","finish",1,0,"complete");
  for (const task of ["catalog","pending"]) run(task,"catalog",0,0);
  for (const task of ["search","early"]) run(task,"search",1,0);
  run("mismatch","search",1,1);
  for (const task of ["crash","model"]) run(task,"selector",1,1);
  run("duplicate","research",1,1);
  run("kill","selector",1,1,"running");
  console.log("P34_OFFLINE_CAPTURE_OK");
} finally { rmSync(cwd, {recursive:true,force:true}); }
