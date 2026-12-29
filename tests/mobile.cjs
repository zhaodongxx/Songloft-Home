const {chromium}=require("playwright-core"),fs=require("node:fs"),assert=require("assert")
;(async()=>{
fs.mkdirSync("artifacts",{recursive:true})
const browser=await chromium.launch({channel:"msedge",headless:true})
try{
const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
p.setDefaultTimeout(4500)
let errors=[]
p.on("pageerror",x=>errors.push(x.message))
const catalog=[{id:1,title:"小星星",artist:"演示",tags:"儿歌",duration:120}]
const mock={init:{publishing:false,prefs:{roles:[{name:"小智",on:true,prompt:"讲故事",desc:"家庭助手"},...Array.from({length:12},(_,i)=>({name:"角色"+i,desc:"我是一个角色",on:false}))],prices:[2,.04,8],budget:10},spent:1,policies:{test:{mode:"family",triggers:["小智"]}},devices:[{name:"Xiaomi 智能音箱 Pro",device_id:"test"}],lists:[{name:"收藏",type:"normal",id:1,song_count:0}],commands:[],voice:false,listen:false,chat:true},status:{player:{volume:22},timer:{}},catalog,history:{history:[{user:"为什么",role:"小智",assistant:"测试",created_at:Date.now()}]},jobs:[],recent:[],config:{today:"2026-12-27",spent:1},stats:{started:"2026-12-27",items:catalog,calls:[{n:2,role:"小智",chats:1,cost:1,model:"deepseek-flash"}],plays:[{song:1,n:2,day:"2026-12-27",hour:12,secs:133,done:1}],routes:[{route:"miss",word:"测试点播",n:2}],wanted:[]},family:{policy:{mode:"family",triggers:["小智"]},history:[],steps:[],route:"native",reason:"交给小米"}}
mock.init.lists.push({id:16,type:"normal",name:"成都",song_count:0},{id:17,type:"normal",name:"音频",song_count:29})
mock.members={ids:[1]}
mock.create={id:42}
catalog.push({id:2,title:"饥饿的毛毛虫",tags:"绘本",duration:316})
mock.init.folders=[17]
mock.listening={recent:[catalog[1]],counts:{2:10},scores:{17:10}}
mock.family.songs=catalog
const sent=[]

mock.track={song:{...catalog[0],title:"饥饿的毛毛虫",format:"M4A",aliases:"毛毛虫",tags:"绘本",duration:316},tags:["绘本","英语","故事"],lists:[{id:1,name:"收藏"},{id:10,name:"中文绘本小故事",count:12,selected:true},{id:11,name:"英语启蒙小故事",count:12}]}
await p.route("https://home.test/home/**",r=>{const file=r.request().url().split('/').pop()||"index.html";if(file.startsWith("upload?")){const u=new URL(r.request().url());mock.jobs=[{key:u.searchParams.get("key"),track:1,busy:false}];return r.fulfill({json:{offset:u.searchParams.has("probe")?0:3}})}
if(file==="voice"){mock.init.voice=mock.init.listen=r.request().postDataJSON().on;return r.fulfill({json:{}})}
if(file==="publish"){mock.init.publishing=r.request().postDataJSON().enabled;return r.fulfill({json:{enabled:mock.init.publishing}})}
if(["queue","mode","control","deleteTrack","create","add","newtag"].includes(file))sent.push([file,r.request().postDataJSON()])
if(file.startsWith("art?"))return r.fulfill({path:"frontend/land.svg"})
return fs.existsSync("frontend/"+file)?r.fulfill({path:"frontend/"+file}):r.fulfill({json:mock[file]||{}})})
const managed=mock.init.devices
mock.init.devices=[]
mock.init.hostStatus="empty"
await p.goto("https://home.test/home/")
await p.waitForSelector('[data-a="checkSpeaker"]')
assert((await p.locator("#view").innerText()).includes("localhost"))
mock.init.devices=managed
mock.init.hostStatus="ok"
await p.click('[data-a="checkSpeaker"]')
await p.click('[data-a="pickSpeaker:0"]')
assert(!await p.isChecked("#listenSetup"))
await p.check("#listenSetup")
await p.click('[data-a="syncSetup"]')
await p.waitForSelector('[data-a="finish:1"]')
assert(mock.init.publishing && mock.init.listen)
mock.init.publishing=false
await p.click('[data-a="later"]')
await p.waitForSelector("#player .idle")
const click=a=>p.click('[data-a="'+a+'"]')
const tap=a=>p.click('#tray [data-t="'+a+'"]')
await click("tab3");await click("publishing");await click("setPublishing:1");
await p.waitForSelector("#modal",{state:"hidden"})
assert(mock.init.publishing && mock.init.listen)
await click("publishing");await click("setPublishing:0");await p.waitForSelector("#modal",{state:"hidden"})
assert(!mock.init.publishing);await click("tab0")
assert.equal(await p.locator("nav > button").count(),3)
assert.equal(await p.locator("[data-a=upload]").count(),0)
await click("hub"); await click("list:17");await click("album");await click("pin:17")
await click("tab0");await p.waitForSelector(".mix")
assert(await p.locator(".featured").innerText().then(x=>x.includes("置顶")))
catalog.push(...["小熊宝宝","三只小猪","彩虹色的花","小蓝和小黄","猜猜我有多爱你","小兔子乖乖","晚安，月亮","小马过河","小蝌蚪找妈妈","春天在哪里"].map((title,i)=>({title,id:3+i,duration:184,tags:["绘本，睡前","绘本，故事","绘本，睡前","绘本，启蒙","绘本，睡前","儿歌，英语","绘本，睡前","故事，经典","绘本，动物","儿歌，睡前"][i]})))
await click("tab1");await click("facet:tags");await click("filter:2")
await p.waitForSelector(".trackTitle")
assert.equal(await p.locator(".trackTitle").count(),8)
assert.equal(await p.locator(".filters button").count(),9)
assert.equal(await p.locator("#search:visible").count(),0)
console.log("first title",await p.locator(".trackTitle").first().boundingBox())
assert((await p.locator(".trackTitle").first().boundingBox()).y<200)
await p.evaluate(()=>{document.querySelector("#toast").hidden=true})
await p.screenshot({path:"artifacts/tags110.png"})
await click("expandTags");await tap("filter:8")
await p.waitForSelector(".trackTitle")
assert.equal(await p.locator(".trackTitle").count(),1)
await click("filter:0");await p.waitForSelector(".trackTitle")
await click("findTracks");await p.fill("#search","月亮");await p.press("#search","Enter")
await p.waitForSelector(".trackTitle")
assert.equal(await p.locator(".trackTitle").count(),1)
await click("clear");await p.waitForSelector(".trackTitle")
assert.equal(await p.locator(".trackTitle").count(),12)
catalog.splice(2)
await click("tab1");await click("sortSongs");await tap("plays");await p.waitForSelector(".trackTitle")
assert((await p.locator(".trackTitle").first().innerText()).includes("毛毛虫"))
await click("heart:2");assert(sent.some(x=>x[0]==="add"&&x[1].id===1))
mock.status.player={current_song:catalog[1],is_playing:true,volume:22}
await p.evaluate(()=>refresh())
await click("nowQueue");await click("close")
mock.status.player.duration=316
await click("tab0");await p.waitForSelector("#player .songInfo")
await p.screenshot({path:"artifacts/active109.png"})
assert(await p.locator(".mix").first().evaluate(el=>el.getBoundingClientRect().bottom<document.querySelector("nav").getBoundingClientRect().top))
await click("details");await p.waitForSelector("#upNext .row")
await p.screenshot({path:"artifacts/full109.png"})
await click("close");await click("volume");await tap("20")
await p.waitForFunction(()=>document.querySelector("#tray output").textContent==="20%")
assert(sent.some(x=>x[0]==="control"&&x[1].action==="mina/volume"&&x[1].params.volume===20))
await tap("dismiss")
await click("tab2");await p.waitForSelector('[data-a="persona:0"]');await click("tab0");await p.waitForSelector("#player .songInfo")
await click("cycleMode");await click("timer");await tap("m15")
mock.status.player={volume:22};await p.evaluate(()=>refresh());await click("tab1");await click("facet:tags");await click("filter:2")
await p.waitForSelector("[data-a=playAll]")
assert.equal(await p.locator("#filterSelect,#view [data-a=upload]").count(),0)
await p.screenshot({path:"artifacts/tagview.png"})
await click("collect:0");await p.waitForTimeout(300)
await p.screenshot({path:"artifacts/collect.png"})
await tap("new");await p.fill("#newCollection","精选");await tap("done")
await p.waitForSelector("#tray",{state:"hidden"})
await click("playAll");await p.waitForSelector("#player")
assert.deepEqual(sent.find(x=>x[0]==="queue")[1].ids,[2])
assert(!sent.find(x=>x[0]==="create")[1].folder)
assert(sent.find(x=>x[0]==="mode")[1].mode==="loop")
await click("tab1");await click("batch");await click("bulkChoice:delete");await click("markall");await click("savebulk")
await p.waitForTimeout(300)
for(const [width,height] of [[390,844],[320,568],[667,375],[390,844]]){
  await p.setViewportSize({width,height})
  for(const action of ["dismiss","delete"]){
    const visible=await p.locator("#tray .sheetBody [data-t="+action+"]").evaluate(el=>{
      const box=el.getBoundingClientRect(), parent=el.closest(".sheetBody").getBoundingClientRect()
      return box.left>=parent.left-1 && box.right<=parent.right+1 && box.top>=parent.top-1 && box.bottom<=parent.bottom+1
    })
    assert(visible,action+" clipped at "+width)
  }
}
await p.locator("#tray .sheetBody [data-t=dismiss]").click()
assert(!sent.some(x=>x[0]==="deleteTrack"))
await click("savebulk");await tap("delete");await p.waitForSelector("#tray",{state:"hidden"});await p.waitForSelector("#libMain")
assert.equal(sent.filter(x=>x[0]==="deleteTrack").length,2)
for(let width of [390,320,960]){
 await p.setViewportSize({width,height:width===390?844:754})
 for(const a of ["tab0","tab1","upload","close","facet:tags","expandTags","manageTags","markall","close","hub","manageLists","markall","close","list:17","batch","markall","close","hub","facet:tags","more:0","savetrack","batch","close","tab3","tab2","persona:0","close","history","stats","section:1","section:2","budget","close","tab3","commands","rule:-1","addstep","close","voice","preview","example","close"]){
 if(errors.length)throw Error(errors)
 if(a==="manageTags") await tap(a)
 else await p.locator('[data-a="'+a+'"]:visible').first().click()
 await p.waitForTimeout(90)
 if(a==="stats"||a==="budget"||a==="persona:0"){
 await p.evaluate(()=>document.querySelector("dialog>.stack").scrollTop=1000)
 assert((await p.locator('[data-a=close]').boundingBox()).y>=0)
 }
 if(await p.evaluate(()=>document.body.scrollWidth>innerWidth||[...document.querySelectorAll("dialog[open]>.stack")].some(x=>x.scrollWidth>x.clientWidth+2))) console.log("overflow",width,a)
 if(width===390&&["tab0","batch","more:0","tab1","stats","tab2","section:2"].includes(a))await p.screenshot({path:"artifacts/"+a.replace(":","")+".png"})
 }
}
await p.click("nav [data-a=tab1]")
await p.click("[data-a=batch]");await p.click("[data-a=markall]")
await p.click('[data-a="bulkChoice:minus"]');await p.click("#minus0")
await p.click("[data-a=savebulk]");await p.waitForSelector("#libMain")
assert(await p.locator("#libMain").isVisible())
for(const count of [1,2]){
 await p.click("nav [data-a=tab1]")
 await p.click("[data-a=upload]")
 await p.setInputFiles("#files",Array.from({length:count},(_,i)=>({name:i+"a.mp4",mimeType:"video/mp4",buffer:Buffer.from("abc")})))
 await p.click("[data-a=start]")
 if(count===1){await p.waitForSelector("#songName");await p.fill("#songAliases","小虫子");await p.locator(".pick").last().click();await p.click("[data-a=savetrack]");await p.waitForSelector("#libMain")}
 else{await p.waitForTimeout(500);assert(await p.locator("#progress").isVisible());assert.equal(await p.locator("#songName").count(),0)}
}
assert(!errors.length);console.log("UI passed")
}finally{await browser.close()}
})()
