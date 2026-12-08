import assert from "node:assert/strict";
import {resolve,join} from "node:path";
import {mkdtemp,cp,readFile,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {chromium} from "playwright";
import {startPilot} from "../scripts/pilot.mjs";
const server=await startPilot();
let browser;
const fixtureExtension=await mkdtemp(join(tmpdir(),"job-lens-test-"));
try{
 browser=await chromium.launchPersistentContext("",{channel:"chromium",headless:true,args:["--enable-unsafe-extension-debugging","--extension-install-auto-confirm-for-tests=accept"],ignoreDefaultArgs:["--disable-extensions"]});
 const cdp=await browser.browser().newBrowserCDPSession();
 // Headless Chrome cannot approve its native optional-origin prompt.
 // Grant only the local fixture in this disposable copy of the built package.
 await cp(resolve("dist"),fixtureExtension,{recursive:true});
 const manifestPath=join(fixtureExtension,"manifest.json");
 const manifest=JSON.parse(await readFile(manifestPath,"utf8"));
 assert.deepEqual(manifest.optional_host_permissions,["http://127.0.0.1/*"]);
 manifest.host_permissions=manifest.optional_host_permissions;
 delete manifest.optional_host_permissions;
 await writeFile(manifestPath,JSON.stringify(manifest));
 const {id}=await cdp.send("Extensions.loadUnpacked",{path:fixtureExtension});
 const root="chrome-extension://"+id+"/",url="http://127.0.0.1:41739/job-lens-pilot/jobs";
 const page=browser.pages()[0];await page.goto(root+"review.html");
 const source=await browser.newPage();await source.goto(url);
 const count=()=>page.evaluate(async()=>{const req=indexedDB.open("job-lens-opportunities");const db=await new Promise((ok,no)=>{req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error);});try{const r=db.transaction("jobs").objectStore("jobs").count();return await new Promise(ok=>r.onsuccess=()=>ok(r.result));}finally{db.close();}});
 assert.deepEqual(await page.evaluate(()=>chrome.scripting.getRegisteredContentScripts()),[]);
 const enabled=await page.evaluate(()=>chrome.runtime.sendMessage({type:"configure",enable:true}));assert.equal(enabled.ok,true,JSON.stringify(enabled));
 await source.bringToFront();
 await new Promise(ok=>setTimeout(ok,750));
 console.log("Pilot database count",await count());
 await page.waitForFunction(async()=>{const list=await indexedDB.databases();return list.some(db=>db.name==="job-lens-opportunities");},null,{timeout:8000,polling:100});
 await page.waitForFunction(async()=>{const req=indexedDB.open("job-lens-opportunities");return new Promise(ok=>{req.onsuccess=()=>{const db=req.result;const r=db.transaction("jobs").objectStore("jobs").count();r.onsuccess=()=>{db.close();ok(r.result===2);};};});},null,{polling:100,timeout:5000});
 assert.equal(await count(),2);
 console.log("PASS granted pilot discovery persists two distinct result cards");
}finally{await browser?.close();await new Promise(ok=>server.close(ok));await rm(fixtureExtension,{recursive:true,force:true});}

