const T=[365,445,527,628,727,810,890], L=[350,430,505,588,675,750,815];
const PATH=[];
T.forEach(x=>PATH.push([x,140]));
[[890,225],[890,290],[955,345],[1030,350]].forEach(p=>PATH.push(p));
L.forEach(y=>PATH.push([1108,y]));
[[1030,815],[955,865],[890,935],[890,990]].forEach(p=>PATH.push(p));
[...T].reverse().forEach(x=>PATH.push([x,1050]));
[[365,990],[365,935],[300,865],[225,815]].forEach(p=>PATH.push(p));
[...L].reverse().forEach(y=>PATH.push([148,y]));
[[225,350],[305,345],[365,290],[365,222]].forEach(p=>PATH.push(p));
const N=PATH.length;
const ALL=[
 {name:"Fire",color:"#e53935",start:0,base:[[118,133],[245,133],[118,238],[245,238]]},
 {name:"Water",color:"#2f7bff",start:11,base:[[1012,133],[1142,133],[1012,238],[1142,238]]},
 {name:"Air",color:"#f5b400",start:22,base:[[1012,975],[1142,975],[1012,1080],[1142,1080]]},
 {name:"Earth",color:"#2fa84f",start:33,base:[[118,975],[245,975],[118,1080],[245,1080]]}
];
const ORDER={2:[0,2],3:[0,1,2],4:[0,1,2,3]};
const NS="http://www.w3.org/2000/svg";
let players,pieces,turn,roll,phase,chosen,busy,walls=[],lastList=[0,1,2,3],traps=[],skips={},aiSet=new Set(),aiRun=false,aiAct=false,ONL=null,rng=Math.random,remoteAct=false,REPLAY=false,TEAMMODE=false;
const $=id=>document.getElementById(id);
function S(n,...a){try{if(!REPLAY&&window.SFX&&SFX[n])SFX[n](...a)}catch(e){}}
function VB(p){try{if(!REPLAY&&window.SFX)SFX.vib(p)}catch(e){}}
const isMine=p=>ONL?p===ONL.el:!aiSet.has(p);
const teamOf=p=>TEAMMODE?p%2:p;                                  // in 2v2, Fire+Air are one team and Water+Earth the other
const ally=(a,b)=>teamOf(a)===teamOf(b);
const lastTeam=l=>l.length>0&&new Set(l.map(teamOf)).size===1;
const winLabel=l=>{const t=teamOf(l[0]),ps=TEAMMODE?players.filter(p=>teamOf(p)===t):[l[0]];return ps.map(p=>ONL?onlName(p):ALL[p].name).join(" & ")};
const isMineTeam=p=>ONL?ally(p,ONL.el):!aiSet.has(p);
const piecesG=$("pieces");

function el(tag,attrs,parent){const e=document.createElementNS(NS,tag);for(const k in attrs)e.setAttribute(k,attrs[k]);if(parent)parent.appendChild(e);return e}
function xy(pc){return pc.pos<0?ALL[pc.p].base[pc.i]:PATH[pc.pos]}
function place(pc){const [x,y]=xy(pc);pc.g.style.transform=`translate(${x}px,${y}px)`;pc.g.style.opacity=pc.dead?.25:pc.down?.45:1;
 const rg=pc.g.querySelector(".ring");if(rg){const f=pc.frozen>0,sh=pc.shield>0;rg.setAttribute("stroke",f?"#4fc3f7":sh?"#ffd54a":"none");rg.setAttribute("stroke-width",5);rg.setAttribute("stroke-dasharray",f?"9 6":"none")}}

function init(list){
 players=list;pieces=[];piecesG.innerHTML="";turn=0;roll=0;phase="roll";busy=false;walls=[];traps=[];skips={};lastList=list;["hlG","wallG","fxG"].forEach(k=>$(k).innerHTML="");$("win").style.display="none";
 players.forEach(p=>{for(let i=0;i<4;i++){
  const g=el("g",{class:"piece"},piecesG);
  art(g,p,i);
  const pc={p,i,pos:-1,dead:false,g,zones:new Set()};
  g.addEventListener("click",()=>pick(pc));
  pieces.push(pc);place(pc);
 }});
 ALL.forEach((a,k)=>setFace(diceEls[k].btn,0));
 ui();aiKick();
}
function cur(){return players[turn]}
function ui(){
 ALL.forEach((a,k)=>{const d=diceEls[k],inGame=players.includes(k),mine=inGame&&k===cur();
  const av=pieces.find(o=>o.p===k&&o.i===0);if(av){d.dots.forEach(x=>x.style.opacity=av.zones.has(x.dataset.e)?1:.25);d.wrap.classList.toggle("full",av.zones.size===4)}
  d.wrap.style.opacity=inGame?1:.25;d.wrap.classList.toggle("on",mine);d.btn.disabled=!(mine&&phase==="roll"&&!busy&&!aiSet.has(k)&&(!ONL||k===ONL.el))});
 $("menu").style.display=phase==="menu"&&!aiSet.has(cur())&&(!ONL||cur()===ONL.el)?"flex":"none";$("pchoice").style.display=phase==="choose"?"flex":"none";
 pieces.forEach(pc=>pc.g.classList.toggle("sel",(phase==="menu"||phase==="choose")&&pc===chosen));
 pieces.forEach(pc=>pc.g.classList.toggle("hl",(phase==="pick"||phase==="menu")&&pc.p===cur()&&!pc.dead&&!aiSet.has(cur())&&(!ONL||cur()===ONL.el)&&(canMove(pc)||canPower(pc))));
 if(phase==="roll")$("msg").textContent=ONL?(out(ONL.el)?"You are out. Watching "+onlName(cur())+" roll…":cur()===ONL.el?"Your turn. Tap your dice.":onlName(cur())+" is rolling…"):aiSet.has(cur())?ALL[cur()].name+" (AI) is thinking…":ALL[cur()].name+", tap your dice.";
 if(phase==="pick")$("msg").textContent=(ONL&&cur()!==ONL.el)?(out(ONL.el)?"You are out. ":"")+onlName(cur())+" rolled "+roll+".":"Rolled "+roll+". Tap one of your pieces.";
}
const diceEls=[];
function setFace(b,n){b.classList.toggle("idle",!n);if(!n){b.textContent="🎲";return}
 const P=[[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]][n-1];
 b.innerHTML=Array.from({length:9},(_,i)=>P.includes(i)?"<i></i>":"<b></b>").join("")}
async function rollDice(){
 if(phase!=="roll"||busy)return;
 if(ONL){if(!remoteAct){if(cur()!==ONL.el)return;ONL.send({a:"roll"})}}
 busy=true;ui();
 const b=diceEls[cur()].btn;b.classList.add("roll");
 const end=Date.now()+900*SF();
 while(Date.now()<end){setFace(b,1+Math.floor(Math.random()*6));S("tick");await wait(80)}
 roll=1+Math.floor(rng()*6);setFace(b,roll);S("land",roll);if(isMine(cur()))VB(roll===1?[14,40,14]:12);
 b.classList.remove("roll");busy=false;phase="pick";ui();checkStuck();
}
const IC={
 fire:["M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z"],
 water:["M12 2C9 7 6 10 6 14a6 6 0 0 0 12 0c0-4-3-7-6-12z"],
 earth:["M12 3l8 6-3 11H7L4 9z"],
 air:["M4 9h10a3 3 0 1 0-3-3M3 14h14a3 3 0 1 1-3 3M6 19h6"],
 lightning:["M13 2L5 13h6l-1 9 9-12h-6z"],
 metal:["M12 2l8 4.5v9L12 20l-8-4.5v-9z"],
 nature:["M20 4C10 4 4 9 4 16c0 2 1 4 1 4 8 0 15-5 15-16z"],
 crown:["M3 18l-1-11 6 5 4-8 4 8 6-5-1 11z"]
};
const TEAM=[["fire","lightning","water"],["water","earth","air"],["air","metal","nature"],["earth","fire","lightning"]];
const ELEM=["fire","water","air","earth"];
function mix(h,c,a){const n=parseInt(h.slice(1),16);return"#"+[16,8,0].map(s=>{const v=(n>>s)&255;return Math.round(v+(c-v)*a).toString(16).padStart(2,"0")}).join("")}
let TFACE=[[],[],[],[]];
function art(g,p,i){
 const av=i===0,kd=av?ALL[p].name.toLowerCase():TEAM[p][i-1],col=ALL[p].color,svg=$("svg");
 let defs=svg.querySelector("defs");if(!defs)defs=el("defs",{},svg);
 if(!document.getElementById("cpB")){el("circle",{r:25},el("clipPath",{id:"cpB"},defs));el("circle",{r:35},el("clipPath",{id:"cpA"},defs))}
 const R=av?40:31;
 el("circle",{class:"ring",r:R+8,fill:"none",stroke:"none"},g);
 const pin=el("g",{class:"pin"},g),br=el("g",{class:"br",style:"animation-delay:-"+(Math.random()*3).toFixed(2)+"s"},pin);
 el("ellipse",{cx:0,cy:R*.82,rx:R*.8,ry:R*.2,fill:"#000","fill-opacity":.35},br);
 el("circle",{r:R,fill:av?"#ffd54a":"#fff"},br);if(av)el("circle",{class:"aura",r:R+4,fill:"none",stroke:"#ffd54a","stroke-width":4,opacity:0},br);el("circle",{r:R-(av?4:3),fill:col},br);
 const src=av?AVIMG[kd]:FACES[TFACE[p][i-1]];
 if(src){const im=el("image",{x:-(R-5),y:-(R-5),width:2*(R-5),height:2*(R-5),preserveAspectRatio:"xMidYMin slice","clip-path":"url(#"+(av?"cpA":"cpB")+")"},br);im.setAttribute("href",src)}
 el("ellipse",{cx:-R*.25,cy:-R*.62,rx:R*.38,ry:R*.15,fill:"#fff","fill-opacity":.22,transform:"rotate(-22 "+(-R*.25)+" "+(-R*.62)+")"},br);
 const bx=av?29:22,by=av?29:22,bs=av?12:11;
 el("circle",{cx:bx,cy:by,r:bs,fill:BCOL[kd],stroke:"#fff","stroke-width":3},br);
 const ic=el("g",{transform:"translate("+(bx-7)+","+(by-7)+") scale(.58)",fill:kd==="air"?"none":"#fff",stroke:kd==="air"?"#fff":"none","stroke-width":2.6,"stroke-linecap":"round","stroke-linejoin":"round"},br);
 IC[kd].forEach(d=>el("path",{d},ic));
 if(av)el("polygon",{points:"-14,"+(-R+6)+" -17,"+(-R-8)+" -7,"+(-R-2)+" 0,"+(-R-13)+" 7,"+(-R-2)+" 17,"+(-R-8)+" 14,"+(-R+6),fill:"#ffc828",stroke:"#7a5000","stroke-width":2.5,"stroke-linejoin":"round"},br);
}
function hop(pc){S("step",pc.pos>=0&&PATH[pc.pos]?PATH[pc.pos][0]:null);const p=pc.g.querySelector(".pin");if(p)p.animate([{transform:"translateY(0)"},{transform:"translateY(-11px)"},{transform:"translateY(0)"}],{duration:170})}
function lunge(pc,to){const p=pc.g.querySelector(".pin");if(!p)return Promise.resolve();const[x,y]=PATH[pc.pos],dx=(to[0]-x)*.35,dy=(to[1]-y)*.35;
 return p.animate([{transform:"translate(0,0) scale(1)"},{transform:"translate("+dx+"px,"+dy+"px) scale(1.18)",offset:.45},{transform:"translate(0,0) scale(1)"}],{duration:380}).finished}
function buildDice(){
 [[0,1,"top"],[3,2,"bot"]].forEach(([a,b,id])=>[a,b].forEach((k,j)=>{
  const w=document.createElement("div");w.className="pd"+(j?" r":"");w.dataset.k=k;w.style.setProperty("--c",ALL[k].color);
  const btn=document.createElement("button");btn.className="dice";btn.className="dice idle";btn.textContent="🎲";btn.onclick=rollDice;
  const s=document.createElement("span");s.textContent=ALL[k].name;
  const col=document.createElement("div"),zd=document.createElement("div");zd.className="zd";
  const dots=["fire","water","air","earth"].map(e=>{const b=document.createElement("b");b.dataset.e=e;b.style.background=ZCOL[e];zd.appendChild(b);return b});
  const th=document.createElement("img");th.className="th";col.append(s,zd);w.append(btn,th,col);$(id).appendChild(w);diceEls[k]={wrap:w,btn,dots,th};
 }));
}
const hlG=$("hlG"),wallG=$("wallG"),fxG=$("fxG");
const SF=()=>{if(REPLAY)return 0;try{return aiSet.has(cur())&&phase!=="over"?[1.6,1,.5,.2][SET.speed]:1}catch(e){return 1}};
const wait=ms=>REPLAY?Promise.resolve():new Promise(r=>setTimeout(r,ms*SF()));
const tween=(ms,f)=>REPLAY?(f(1),Promise.resolve()):new Promise(r=>{const t0=performance.now(),m=ms*SF();(function s(t){const k=Math.max(0,Math.min(1,(t-t0)/m));f(k);k<1?requestAnimationFrame(s):r()})(t0)});
const sq=i=>((i%N)+N)%N, dist=(a,b)=>{const d=Math.abs(a-b)%N;return Math.min(d,N-d)};
const wallAt=i=>walls.find(w=>w.idx===i), typeOf=pc=>pc.i?TEAM[pc.p][pc.i-1]:null;
const foes=(pc,i)=>pieces.filter(o=>!o.dead&&!ally(o.p,pc.p)&&o.pos===i);
const out=p=>pieces.find(o=>o.p===p&&o.i===0).dead;
function route(pc,n){const s=pc.pos<0?ALL[pc.p].start:pc.pos+1;return Array.from({length:n},(_,k)=>sq(s+k))}
const avOut=p=>{const a=pieces.find(o=>o.p===p&&o.i===0);return !!a&&a.pos>=0};
const canMove=pc=>!(pc.frozen>0)&&!(pc.i&&pc.pos<0&&(!avOut(pc.p)||(pc.down&&roll!==6)))&&!route(pc,roll).some(wallAt)&&!rShieldedAt(route(pc,roll)[roll-1],pc.p);
function prange(pc,t){const p=pc.pos;if(p<0||!t)return[];if(ROSTER[t])return rRange(pc,ROSTER[t]);
 if(t==="fire")return[1,2,3,4,5,6].map(k=>sq(p+k));if(t==="earth"){const s=wallSpot(pc);return s===null?[]:[s]}
 if(t==="metal"||t==="nature"){const s=trapSpot(pc);return s===null?[]:[s]}if(t==="lightning")return[1,2,3,4,5,6].map(k=>sq(p+k));
 if(t==="air")return[1,2,3,4,5,6].map(k=>sq(p+k));return[]}
function airTarget(pc){for(const i of prange(pc,"air")){if(wallAt(i))return null;const f=foes(pc,i);if(f.length)return f[0]}return null}
function rangeTarget(pc,n){for(let k=1;k<=n;k++){const i=sq(pc.pos+k);if(wallAt(i))return null;const f=foes(pc,i).find(o=>o.i);if(f)return f}return null}
const enemyNear=pc=>pieces.some(o=>!o.dead&&!ally(o.p,pc.p)&&o.pos>=0&&dist(o.pos,pc.pos)<=6);
function usable(pc,t){const p=pc.pos;if(!enemyNear(pc))return false;if(ROSTER[t])return rUsable(pc,ROSTER[t]);
 if(t==="fire")return!!rangeTarget(pc,6);
 if(t==="lightning")return!!rangeTarget(pc,6);
 if(t==="earth")return wallSpot(pc)!==null;
 if(t==="air")return!!airTarget(pc);if(t==="metal"||t==="nature")return trapSpot(pc)!==null;return false}
const ZONE={3:"fire",14:"water",25:"air",36:"earth"},ZCOL={fire:"#ff5a1f",water:"#4fc3f7",air:"#f5b400",earth:"#43a047"};
function powersOf(pc){if(pc.i)return[rFace(pc)||typeOf(pc)];const z=pc.zones,l=["fire","earth","air"].filter(e=>z.has(e));if(z.size===4)l.push("lightning","metal","nature");return l}
function canPower(pc){return roll===1&&pc.pos>=0&&!(pc.frozen>0)&&powersOf(pc).some(t=>usable(pc,t))}
function show(idx,col){hlG.innerHTML="";idx.forEach(i=>{const[x,y]=PATH[i];el("circle",{cx:x,cy:y,r:37,fill:col,"fill-opacity":.6,stroke:col,"stroke-width":5},hlG)})}
async function say(m,ms=900){$("msg").textContent=m;await wait(ms)}
async function ring(i,col,ms=500,r2=90){const[x,y]=PATH[i];const c=el("circle",{cx:x,cy:y,r:10,fill:"none",stroke:col,"stroke-width":8},fxG);
 await tween(ms,k=>{c.setAttribute("r",10+(r2-10)*k);c.setAttribute("stroke-opacity",1-k)});c.remove()}
async function fireball(a,b){const[x1,y1]=PATH[a],[x2,y2]=PATH[b];const c=el("circle",{r:20,fill:"#ff7a1a",stroke:"#ffd54a","stroke-width":6},fxG);
 await tween(500,k=>{const x=x1+(x2-x1)*k,y=y1+(y2-y1)*k;c.setAttribute("cx",x);c.setAttribute("cy",y);
  const s=el("circle",{cx:x,cy:y,r:13,fill:"#ffb300","fill-opacity":.7},fxG);tween(300,j=>{s.setAttribute("r",13*(1-j));s.setAttribute("fill-opacity",.7*(1-j))}).then(()=>s.remove())});
 c.remove();await ring(b,"#ff5a1f",450,80)}
async function bolt(a,b){const[x1,y1]=PATH[a],[x2,y2]=PATH[b];
 for(let n=0;n<3;n++){let d="M"+x1+" "+y1;for(let k=1;k<6;k++)d+=" L"+(x1+(x2-x1)*k/6+(Math.random()-.5)*34)+" "+(y1+(y2-y1)*k/6+(Math.random()-.5)*34);d+=" L"+x2+" "+y2;
  const q=el("path",{d,fill:"none",stroke:"#a855f7","stroke-width":20,"stroke-opacity":.5},fxG),p=el("path",{d,fill:"none",stroke:"#f3e8ff","stroke-width":8,"stroke-linejoin":"round"},fxG);
  await wait(90);p.remove();q.remove();await wait(50)}
 await ring(b,"#fff",300,70)}
function drawWall(w){const[x,y]=PATH[w.idx];const g=el("g",{},wallG);w.g=g;
 el("rect",{x:x-34,y:y-34,width:68,height:68,rx:8,fill:"#8b5a2b",stroke:"#4e3010","stroke-width":5},g);
 el("path",{d:`M${x-34} ${y} h68 M${x-12} ${y-34} v34 M${x+12} ${y} v34`,stroke:"#4e3010","stroke-width":4,fill:"none"},g);return g}
async function raise(w){S("raise",PATH[w.idx][0]);const g=drawWall(w);debris(w.idx);await tween(450,k=>{g.style.opacity=k;g.setAttribute("transform",`translate(0 ${(1-k)*40})`)})}
async function crumble(w){S("crumble",PATH[w.idx][0]);await tween(400,k=>{w.g.style.opacity=1-k});w.g.remove()}
async function block(i){const w={idx:i};await raise(w);await wait(350);await crumble(w)}
async function slideBack(o,n){for(let k=0;k<n;k++){o.pos=sq(o.pos-1);place(o);await wait(100)}}
function kill(o){S("capture",o.pos>=0&&PATH[o.pos]?PATH[o.pos][0]:null);if(isMine(o.p))VB([50,30,90]);else if(isMine(cur()))VB(25);if(o.i){o.down=true;o.pos=-1}else{o.dead=true;o.pos=-1}place(o)}
function back(a,from){a.pos=from;place(a)}
function earthSpot(pc){for(let k=1;k<=3;k++){const i=sq(pc.pos+k);if(wallAt(i))return null;if(!pieces.some(o=>!o.dead&&o.pos===i)&&!traps.some(x=>x.idx===i))return i}return null}
function wallSpot(pc){for(let k=1;k<=3;k++){const i=sq(pc.pos-k);if(wallAt(i))return null;if(pieces.some(o=>!o.dead&&!ally(o.p,pc.p)&&o.pos===i))return null;if(!pieces.some(o=>!o.dead&&o.pos===i)&&!traps.some(x=>x.idx===i))return i}return null}
function trapSpot(pc){return earthSpot(pc)}
function powerWhy(pc){const l=powersOf(pc);if(!l.length)return"the Avatar has no power yet. Visit the Element Zones.";const t=l[0];if(pc.pos<0)return"move this piece onto the board first.";if(!enemyNear(pc))return"no enemy within 6 squares.";if(ROSTER[t])return rWhy(pc,ROSTER[t]);
 if(t==="earth")return"no free square behind it for a wall, or an enemy is right behind it.";if(t==="metal"||t==="nature")return"no free square within 3 ahead for a trap.";if(t==="air")return"no enemy within 6 squares ahead.";
 if(t==="fire"||t==="lightning")return"no enemy fighter within 6 squares ahead.";return"that power isn’t switched on yet."}
async function sparks(i,col,n=7,up=70){const[x,y]=PATH[i];await Promise.all(Array.from({length:n},(_,k)=>{const dx=(k-(n-1)/2)*11,c=el("circle",{cx:x+dx,cy:y+15,r:6,fill:col},fxG);
 return wait(k*60).then(()=>tween(600,u=>{c.setAttribute("cy",y+15-up*u);c.setAttribute("fill-opacity",1-u)})).then(()=>c.remove())}))}
async function healWater(i){await Promise.all([ring(i,"#4fc3f7",600,100),wait(180).then(()=>ring(i,"#81d4fa",600,100)),wait(360).then(()=>ring(i,"#b3e5fc",600,100)),sparks(i,"#4fc3f7")])}
async function healNature(i){const[x,y]=PATH[i];S("heal","nature",x);await Promise.all([ring(i,"#66bb6a",600,100),wait(200).then(()=>ring(i,"#a5d6a7",600,100)),
 ...Array.from({length:6},(_,k)=>{const a=k*1.05,l=el("ellipse",{cx:x,cy:y,rx:11,ry:5,fill:"#66bb6a"},fxG);
  return tween(700,u=>{const r=15+55*u;l.setAttribute("cx",x+Math.cos(a)*r);l.setAttribute("cy",y+Math.sin(a)*r-30*u);l.setAttribute("transform",`rotate(${u*240} ${x+Math.cos(a)*r} ${y+Math.sin(a)*r-30*u})`);l.setAttribute("fill-opacity",1-u)}).then(()=>l.remove())})])}
function trapG(i){const[x,y]=PATH[i],g=el("g",{},wallG);
 el("rect",{x:x-30,y:y-30,width:60,height:60,rx:6,fill:"#6b7280",stroke:"#e5e7eb","stroke-width":4},g);
 el("path",{d:`M${x-22} ${y} L${x} ${y-22} L${x+22} ${y} L${x} ${y+22}Z`,fill:"#374151",stroke:"#e5e7eb","stroke-width":3},g);return g}
async function metalTrap(i){const[x,y]=PATH[i],g=trapG(i);
 await tween(350,k=>{g.style.opacity=k;g.setAttribute("transform",`translate(${x} ${y}) scale(${2-k}) translate(${-x} ${-y})`)});
 S("clang",x);await Promise.all([ring(i,"#e5e7eb",350,70),sparks(i,"#cbd5e1",5,40)]);return g}
async function vinePlace(i){const[x,y]=PATH[i],g=el("g",{},wallG);S("vine",x);
 const ps=[[-30,30,-8,-30],[30,30,8,-30],[0,34,0,-34]].map(([ax,ay,bx,by])=>el("path",{d:`M${x+ax} ${y+ay} Q${x+ax*-1} ${y} ${x+bx} ${y+by}`,fill:"none",stroke:"#2e7d32","stroke-width":8,"stroke-linecap":"round",pathLength:1,"stroke-dasharray":1,"stroke-dashoffset":1},g));
 await tween(600,k=>ps.forEach(p=>p.setAttribute("stroke-dashoffset",1-k)));return g}
async function vinePull(o,n=3){S("vinePull");const[x,y]=PATH[o.pos],c=el("circle",{cx:x,cy:y,r:50,fill:"none",stroke:"#2e7d32","stroke-width":10,"stroke-dasharray":"14 8"},fxG);
 await tween(400,k=>{c.setAttribute("r",50-22*k);c.setAttribute("stroke-opacity",.4+.6*k)});await slideBack(o,n);c.remove()}
async function attack(att,av,from){
 const i=av.pos,D=pieces.filter(o=>ally(o.p,av.p)&&!o.dead&&o.i&&o.pos>=0&&dist(o.pos,i)<=3),has=t=>D.some(o=>typeOf(o)===t);
 const r6=()=>{const n=1+Math.floor(rng()*6),ok=n===1||n===6;S(ok?"good":"bad");return[n,ok]};
 S("alarm");if(isMine(av.p))VB([90,50,90,50,180]);await say("The "+ALL[av.p].name+" Avatar is under attack!");
 if(has("earth")){const[n,ok]=r6();await say("Earth block roll: "+n+(ok?". Blocked!":". Failed."),500);if(ok){await block(i);back(att,from);return}}
 if(has("air")){const[n,ok]=r6();await say("Air push roll: "+n+(ok?". Pushed back!":". Failed."),500);if(ok){await whirl(i);await slideBack(att,5);return}}
 if(has("water")||has("nature")){const[n,ok]=r6();await say("Heal roll: "+n+(ok?". Healed!":". Failed."),500);
  if(ok){await(has("water")?healWater(i):healNature(i));back(att,from);return}}
 pieces.filter(o=>o.p===av.p).forEach(o=>{o.dead=true;o.pos=-1;place(o);o.g.style.display="none"});
 S("fall");if(isMine(av.p))VB(420);if(ONL&&av.p===ONL.el)banner("You are out! Keep watching and talking.","#ff5a1f");await say("The "+ALL[av.p].name+" Avatar fell.",1000);
 const left=players.filter(p=>!out(p));
 if(lastTeam(left)){{const inf=recordWin(left[0]);$("wt").innerHTML=winLabel(left)+(TEAMMODE?" win!":" wins!")+(inf?"<br><small style=\"font-size:14px;font-weight:600\">"+inf+"</small>":"")}$("win").style.display="flex";phase="over";S(isMineTeam(left[0])?"win":"lose");if(isMineTeam(left[0]))VB([60,50,60,50,260]);return"over"}
}
function tickStatus(p){pieces.filter(o=>o.p===p&&(o.frozen>0||o.shield>0)).forEach(o=>{if(o.frozen>0)o.frozen--;if(o.shield>0)o.shield--;place(o)})}
function endTurn(){
 tickStatus(cur());
 walls.filter(w=>w.owner===cur()).forEach(w=>{if(w.fresh)w.fresh=false;else w.left--});
 walls.filter(w=>w.left<=0).forEach(crumble);walls=walls.filter(w=>w.left>0);
 turn=(turn+1)%players.length;const sk=[];
 while(out(cur())||skips[cur()]>0){if(!out(cur())){skips[cur()]--;tickStatus(cur());sk.push(ALL[cur()].name)}turn=(turn+1)%players.length}
 phase="roll";busy=false;hlG.innerHTML="";ui();aiKick();if(isMine(cur())&&(ONL||aiSet.size)){S("turn");VB(25)}
 if(sk.length)$("msg").textContent=sk.join(", ")+" misses a turn. "+ALL[cur()].name+", tap your dice."}
async function checkStuck(){
 if(!pieces.some(o=>o.p===cur()&&!o.dead&&(canMove(o)||canPower(o)))){busy=true;await say("No move possible. Turn passes.",1100);endTurn()}}
function pick(pc){
 if(aiSet.has(cur())&&!aiAct)return;
 if(ONL&&cur()!==ONL.el)return;
 if((phase!=="pick"&&phase!=="menu")||busy||pc.p!==cur()||pc.dead)return;
 const pw=roll===1;
 if(phase==="menu"&&pc===chosen){if(!pw)doMove();return}
 if(!canMove(pc)&&!canPower(pc)){$("msg").textContent=pc.frozen>0?"This fighter is frozen and cannot move.":pc.i&&pc.pos<0&&!avOut(pc.p)?"Your Avatar must come out of its base first.":pc.i&&pc.pos<0&&pc.down&&roll!==6?"A captured fighter can only come back out with a 6.":"That piece can’t move. A wall blocks it.";return}
 if(!aiAct)S("select");chosen=pc;show(route(pc,roll),ALL[pc.p].color);phase="menu";ui();
 $("mMove").disabled=!canMove(pc);$("mPow").style.display=pw?"":"none";$("mPow").disabled=!canPower(pc);
 $("msg").textContent=pw?(canPower(pc)?"Move or use "+(rInfo(pc)?rInfo(pc).m:"its power")+"?":"No power now: "+powerWhy(pc)):"Tap Move, or tap another piece.";
}
$("mMove").onclick=()=>{if(aiSet.has(cur()))return;if(phase==="menu")doMove()};
$("mPow").onclick=()=>{if(phase!=="menu"||aiSet.has(cur()))return;const l=powersOf(chosen).filter(t=>usable(chosen,t));
 if(l.length===1)return usePower(chosen,l[0]);
 const m=$("pchoice");m.innerHTML="";phase="choose";ui();
 l.forEach(t=>{const b=document.createElement("button");b.className="b";b.textContent=t[0].toUpperCase()+t.slice(1);b.onclick=()=>usePower(chosen,t);b.onpointerenter=()=>show(prange(chosen,t),ALL[chosen.p].color);m.appendChild(b)});
 const x=document.createElement("button");x.className="b";x.textContent="Back";x.onclick=()=>{phase="menu";ui()};m.appendChild(x);$("msg").textContent="Pick a power."};
$("again").onclick=()=>ONL?onlBack():init(lastList);
async function doMove(){
 if(ONL&&!remoteAct){if(cur()!==ONL.el)return;ONL.send({a:"move",p:chosen.p,i:chosen.i})}
 busy=true;phase="moving";ui();
 await movePiece(chosen,roll)}
async function movePiece(pc,n){
 const from=pc.pos;let steps=n;
 if(pc.pos<0){pc.down=false;pc.pos=ALL[pc.p].start;steps=n-1;place(pc);hop(pc);await wait(200)}
 for(let s=0;s<steps;s++){pc.pos=sq(pc.pos+1);place(pc);hop(pc);await wait(180)}
 await landed(pc,from)}
async function landed(pc,from){
 const newZ=[];
 {const z=pc.i===0&&ZONE[pc.pos];if(z&&!pc.zones.has(z)){pc.zones.add(z);newZ.push(z);ring(pc.pos,ZCOL[z],600,100);ui()}}
 for(const z of newZ){const msg=ALL[pc.p].name+" Avatar has learnt a new element: "+cap(z)+"!";banner(msg,ZCOL[z]);await Promise.all([elemFx(z,pc.pos),say(msg,1500)])}
 if(newZ.length&&pc.zones.size===4){pc.g.classList.add("full");S("full");if(isMine(pc.p))VB([30,40,30,40,120]);banner(ALL[pc.p].name+" Avatar has learnt all four elements. Full Avatar!","#ffd54a");await Promise.all([sparks(pc.pos,"#ffd54a",9,90),ring(pc.pos,"#ffd54a",700,110),say("Full Avatar! All powers unlocked.",1500)])}
 const tr=traps.find(x=>x.idx===pc.pos&&!ally(x.owner,pc.p));
 if(tr){traps=traps.filter(x=>x!==tr);
  if(tr.kind==="metal"){S("clang",PATH[tr.idx][0]);if(isMine(pc.p))VB([70,40,70]);await ring(tr.idx,"#e5e7eb",350,70);tr.g.remove();skips[pc.p]=(skips[pc.p]||0)+1;await say(ALL[pc.p].name+" hit a metal trap and misses the next turn.",1100)}
  else if(tr.kind==="blade"){S("clang",PATH[tr.idx][0]);await ring(tr.idx,"#ef4444",350,70);tr.g.remove();
   if(pc.i){kill(pc);await say("A blade trap cut down "+(rInfo(pc)?rInfo(pc).n:"a fighter")+".",1100);endTurn();return}
   skips[pc.p]=(skips[pc.p]||0)+1;await say(ALL[pc.p].name+" hit a blade trap and misses the next turn.",1100)}
  else{await vinePull(pc,3);tr.g.remove();await say(ALL[pc.p].name+" was pulled back 3 squares by vines.",1100);endTurn();return}}
 const here=foes(pc,pc.pos),gone=here.filter(o=>o.i),av=here.find(o=>!o.i);
 gone.forEach(kill);if(gone.length)await say("Captured "+gone.length+" fighter"+(gone.length>1?"s":"")+".",700);
 if(av&&await attack(pc,av,from)==="over")return;
 endTurn()}
async function usePower(pc,t){
 if(ONL&&!remoteAct){if(cur()!==ONL.el)return;ONL.send({a:"power",p:pc.p,i:pc.i,t})}
 busy=true;phase="moving";ui();show(prange(pc,t),ALL[pc.p].color);S("power",PATH[pc.pos][0]);if(isMine(pc.p))VB(30);await wait(500);hlG.innerHTML="";
 const p=pc.pos;{const R=ROSTER[t];if(R){await say(R.n+" uses "+R.m+"!",600);await lunge(pc,PATH[sq(p+(R.k==="wallBehind"?-1:1))]);if(await rUse(pc,R)!=="ended")endTurn();return}}
 await lunge(pc,PATH[sq(p+(t==="earth"?-1:1))]);
 if(t==="fire"){const o=rangeTarget(pc,6);await fireball(p,o.pos);kill(o)}
 if(t==="lightning"){const o=rangeTarget(pc,6);await bolt(p,o.pos);kill(o)}
 if(t==="earth"){const w={idx:wallSpot(pc),owner:cur(),left:3,fresh:true};walls.push(w);await raise(w)}
 if(t==="metal"||t==="nature"){const i=trapSpot(pc),tr={idx:i,owner:pc.p,kind:t};tr.g=await(t==="metal"?metalTrap(i):vinePlace(i));traps.push(tr)}
 if(t==="air"){const o=airTarget(pc);await whirl(o.pos);await slideBack(o,5)}
 endTurn()}
$("chg").onclick=()=>ONL?onlVoiceBtn():openSel();
const cap=s=>s[0].toUpperCase()+s.slice(1);
const BCOL={fire:"#e53935",water:"#2f7bff",air:"#f5b400",earth:"#2fa84f",lightning:"#a855f7",metal:"#8d99ae",nature:"#66bb6a"};
const EI={fire:0,water:1,air:2,earth:3};
const AD="Starts with one element and no power. Visit all four Element Zones to become the Full Avatar. If he falls, you lose.";
const BEND=[["water","Healer","Saves the Avatar when he’s attacked, if within 3 squares. Needs a 1 or 6 on the heal roll."],
["air","Pusher","Pushes an enemy up to 6 squares ahead back 5 squares. Also guards the Avatar from within 3 squares."],
["earth","Blocker","Raises a wall right behind it that stops every piece for 3 turns, so attacks from behind hit the wall. Also blocks attacks on the Avatar."],
["fire","Killer","Burns an enemy fighter up to 6 squares ahead."],
["lightning","Killer","Strikes an enemy fighter up to 6 squares ahead."],
["metal","Trapper","Places a metal trap. The next enemy to land there misses a turn."],
["nature","Healer and trapper","Heals the Avatar like Water, or plants a vine trap that pulls enemies back 3 squares."]];
const CHARS=[...["fire","water","air","earth"].map(e=>({id:"a-"+e,k:"a",e,name:cap(e)+" Avatar",role:"The king",d:AD})),...BEND.map(([e,role,d])=>({id:"b-"+e,k:"b",e,name:cap(e)+" fighter",role,d}))];
function icon(e,c){c=c||"#fff";const a=e==="air"?'fill="none" stroke="'+c+'" stroke-width="2.2" stroke-linecap="round"':'fill="'+c+'"';return'<svg viewBox="0 0 24 24" '+a+'>'+IC[e].map(d=>'<path d="'+d+'"/>').join("")+'</svg>'}
const crownSvg='<svg class="cr" viewBox="0 0 24 24"><path d="'+IC.crown[0]+'" fill="#ffd54a"/></svg>';
const RW={fire:["#6d0a08","#e53935","#ff5a1f"],water:["#0a2a8f","#2f7bff","#4fc3f7"],air:["#bda878","#f3e5c0","#ffe9a0"],earth:["#14601c","#3bbf3b","#9dff6a"],metal:["#4a4d52","#cfd2d6","#ffffff"],nature:["#1d5a2a","#66bb6a","#a5d6a7"],lightning:["#23065e","#a855f7","#d8b4fe"]};
const OA=["fire","water","air","earth"],OB=["fire","water","air","earth","metal","nature","lightning"];
let sl={n:4,k:0,st:"a",teams:[],focus:"fire-0",ai:true};
const elOf=id=>id.split("-")[0];
function resetTeams(){sl.teams=Array.from({length:sl.n},()=>({av:null,bn:[]}));sl.k=0;sl.st="a";sl.focus="fire-0"}
function faceOwner(id){for(let j=0;j<sl.teams.length;j++)if(sl.teams[j].bn.includes(id))return{k:j};return null}
function tapAv(el){const tm=sl.teams[sl.k],ot=sl.teams.findIndex((x,j)=>j!==sl.k&&x.av===el);sl.focus=el;let m="";
 if(ot>=0)m="Player "+(ot+1)+" already has the "+cap(el)+" Avatar.";else tm.av=tm.av===el?null:el;renderSel(m)}
function tapFace(id){const el=elOf(id),tm=sl.teams[sl.k],o=faceOwner(id);sl.focus=id;let m="";
 if(o&&o.k!==sl.k)m="Taken by Player "+(o.k+1)+".";
 else if(tm.bn.includes(id))tm.bn=tm.bn.filter(x=>x!==id);
 else{const sm=tm.bn.findIndex(x=>elOf(x)===el);if(sm>=0)tm.bn[sm]=id;else if(tm.bn.length<3)tm.bn.push(id);else m="You have 3 characters. Tap one to remove it."}
 renderSel(m)}
function renderSel(m){
 const tm=sl.teams[sl.k],A=sl.st==="a";
 if(A&&sl.focus.includes("-"))sl.focus=elOf(sl.focus);if(!A&&!sl.focus.includes("-"))sl.focus+="-0";
 $("sp").style.borderColor=tm.av?BCOL[tm.av]:"#fff";
 $("sp").textContent=(ONL?"Your team":sl.ai?"You vs "+(sl.n-1)+" AI":"Player "+(sl.k+1)+" of "+sl.n)+" · "+(A?"Avatar":"team "+tm.bn.length+"/3");
 $("sbar").textContent=A?"Choose your Avatar":"Choose your team";
 $("s2pc").style.display=$("s2md").style.display=(!ONL&&sl.k===0&&A)?"flex":"none";
 const fe=elOf(sl.focus),fi=CHARS.find(c=>c.e===fe&&c.k===(A?"a":"b"));
 $("prev").style.background="linear-gradient(135deg,"+RW[fe][0]+","+RW[fe][1]+")";
 $("pvimg").innerHTML=A?(AVIMG[fe]?'<div class="avp"><img src="'+AVIMG[fe]+'" alt=""></div>':'<div class="pva" style="background:linear-gradient(160deg,'+RW[fe][1]+','+RW[fe][0]+')">'+icon(fe)+crownSvg+'</div>'):'<img src="'+FACES[sl.focus]+'" alt="">';
 const RI=!A&&ROSTER[sl.focus];
 $("pvh").textContent=RI?RI.n:cap(fe)+(A?" Avatar":" fighter");$("pvr").textContent=A?"The king":RI?RI.m+" · "+cap(fe):fi.role;$("pvd").textContent=RI?RI.d+(PASSIVE[fe]?" "+PASSIVE[fe]:""):fi.d;
 if(A){
  $("rows").innerHTML='<div class="avg">'+OA.map(el=>{const[c1,c2,gl]=RW[el],dk=el==="air",ot=sl.teams.findIndex((x,j)=>j!==sl.k&&x.av===el),mine=tm.av===el;
   return'<div class="ac'+(mine?" on":"")+(ot>=0?" tk":"")+'" data-e="'+el+'" style="--c1:'+c1+';--c2:'+c2+';--gl:'+gl+';--tx:'+(dk?"#2a1f0a":"#fff")+'">'+(AVIMG[el]?'<img src="'+AVIMG[el]+'" alt="">':icon(el,dk?"#2a1f0a":"#fff")+'<small>Avatar art coming</small>')+crownSvg+'<span>'+cap(el)+'</span>'+(mine?'<b class="tg">P'+(sl.k+1)+'</b>':ot>=0?'<b class="tg">P'+(ot+1)+'</b>':"")+'</div>'}).join("")+'</div>';
  document.querySelectorAll("#rows .ac").forEach(e=>e.onclick=()=>tapAv(e.dataset.e));
 }else{
  const full=tm.bn.length===3;
  $("rows").innerHTML=OB.map(el=>{const[c1,c2,gl]=RW[el],dk=el==="air"||el==="metal";
   let h='<div class="rw" style="--c1:'+c1+';--c2:'+c2+';--gl:'+gl+';--tx:'+(dk?"#2a1f0a":"#fff")+'"><div class="rn">'+icon(el,dk?"#2a1f0a":"#fff")+'<span>'+cap(el)+'</span></div><div class="rf">';
   for(let i=0;i<4;i++){const id=el+"-"+i,o=faceOwner(id),mine=o&&o.k===sl.k,tk=o&&!mine,lk=full&&!tm.bn.some(x=>elOf(x)===el);
    h+='<div class="fc'+(mine?" on":"")+(tk?" tk":"")+(lk?" lk":"")+'" data-id="'+id+'"><img src="'+FACES[id]+'" alt=""><i class="fn">'+ROSTER[id].n+'</i>'+(o?'<b class="tg">P'+(o.k+1)+'</b>':"")+'</div>'}
   return h+'</div></div>'}).join("");
  document.querySelectorAll("#rows .fc").forEach(e=>e.onclick=()=>tapFace(e.dataset.id));
 }
 const sg=id=>id?'<div class="sl2" style="border-color:'+BCOL[elOf(id)]+'"><img src="'+FACES[id]+'" alt=""></div>':'<div class="sl2">?</div>';
 $("slots").innerHTML=A?'<div class="sl2" style="width:64px;border-color:'+(tm.av?BCOL[tm.av]:"#fff6")+'">'+(tm.av?(AVIMG[tm.av]?'<img src="'+AVIMG[tm.av]+'" alt="">':icon(tm.av)):"?")+'</div>':[0,1,2].map(j=>sg(tm.bn[j])).join("");
 const last=!ONL&&(sl.ai||sl.k===sl.n-1),ok=A?!!tm.av:tm.bn.length===3;
 $("sok").textContent=A?"Confirm Avatar":(last?"Start game":"Confirm team");$("sok").disabled=!ok;
 $("sback").textContent=ONL?(A?"Room":"Back"):(A&&sl.k===0)?"Home":"Back";$("sback").style.display="";
 $("smsg").textContent=m||(A?(tm.av?"Avatar chosen.":"Tap an element to choose your Avatar."):(ok?"Team ready.":"Pick "+(3-tm.bn.length)+" more character"+(3-tm.bn.length>1?"s":"")+", one per element."))}
function openSel(){go("sel");resetTeams();renderSel();$("sel").scrollTop=0}
document.querySelectorAll("#s2pc .b[data-n]").forEach(b=>b.onclick=()=>{document.querySelectorAll("#s2pc .b[data-n]").forEach(x=>x.classList.remove("sel"));b.classList.add("sel");sl.n=+b.dataset.n;resetTeams();renderSel()});
$("sok").onclick=()=>{if(ONL)return onlSok();const tm=sl.teams[sl.k];
 if(sl.st==="a"){if(!tm.av)return;sl.st="b";sl.focus="fire-0"}
 else{if(tm.bn.length<3)return;if(sl.ai)return aiFill();if(sl.k<sl.n-1){sl.k++;sl.st="a";sl.focus="fire"}else return startGame()}
 renderSel();$("sel").scrollTop=0};
$("sback").onclick=()=>{if(ONL)return onlSback();if(sl.st==="a"&&sl.k===0)return showHome();if(sl.st==="b")sl.st="a";else if(sl.k>0){sl.k--;sl.st="b"}renderSel();$("sel").scrollTop=0};
$("rnd").onclick=()=>{const used=new Set(),pick=el=>{let i;do{i=Math.floor(Math.random()*4)}while(used.has(el+"-"+i));used.add(el+"-"+i);return el+"-"+i};
 const els=[...OA].sort(()=>Math.random()-.5);
 sl.teams=sl.teams.map((_,k)=>({av:els[k],bn:[]}));
 sl.teams.forEach(x=>[...OB].sort(()=>Math.random()-.5).slice(0,3).forEach(e=>x.bn.push(pick(e))));startGame()};
function startGame(){
 aiSet=new Set(sl.ai?sl.teams.slice(1).map(x=>EI[x.av]):[]);
 const list=sl.teams.map(x=>EI[x.av]).sort((a,b)=>a-b);
 sl.teams.forEach(x=>{const e=EI[x.av];TEAM[e]=x.bn.map(elOf);TFACE[e]=x.bn.slice();if(AVIMG[x.av])diceEls[e].th.src=AVIMG[x.av]});
 diceEls.forEach((d,k)=>d.th.style.display=(list.includes(k)&&AVIMG[ALL[k].name.toLowerCase()])?"block":"none");
 diceEls.forEach((d,k)=>{d.wrap.querySelector("span").textContent=ALL[k].name+(aiSet.has(k)?" · AI":"")});
 S("start");go("app");init(list)}
document.querySelectorAll("#s2md .b").forEach(b=>b.onclick=()=>{document.querySelectorAll("#s2md .b").forEach(x=>x.classList.remove("sel"));b.classList.add("sel");sl.ai=b.dataset.m==="ai";renderSel()});
function aiFill(){
 const used=new Set(sl.teams[0].bn);
 const freeEls=["fire","water","air","earth"].filter(e=>e!==sl.teams[0].av).sort(()=>Math.random()-.5);
 const pk=el=>{const idx=[0,1,2,3].filter(i=>!used.has(el+"-"+i));const i=idx[Math.floor(Math.random()*idx.length)];used.add(el+"-"+i);return el+"-"+i};
 for(let k=1;k<sl.n;k++){const ez=SET.diff===0,hd=SET.diff===2,heal=ez?["water","nature","fire","lightning","air","metal"][Math.floor(Math.random()*6)]:hd?"water":(Math.random()<.6?"water":"nature"),oth=["fire","lightning","air","metal","nature","water"].filter(e=>e!==heal).sort(()=>Math.random()-.5);
  sl.teams[k]={av:freeEls[k-1],bn:[pk(heal),pk("earth"),pk(oth[0])]}}
 startGame()}
const TOUGH=["water","nature","earth","air"];
function aiChoose(){
 const me=cur(),mine=pieces.filter(o=>o.p===me&&!o.dead),others=pieces.filter(o=>!ally(o.p,me)&&!o.dead&&o.pos>=0),pw=roll===1;let best=null;
 const F=[.6,1,1.4][SET.diff],opts=[];
 const consider=(sc,pc,power)=>{sc+=Math.random()*[40,4,.5][SET.diff];opts.push({sc,pc,power});if(!best||sc>best.sc)best={sc,pc,power}};
 const killP=av=>{const d=pieces.filter(o=>ally(o.p,av.p)&&!o.dead&&o.i&&o.pos>=0&&dist(o.pos,av.pos)<=3).map(typeOf);let k=1;
  if(d.includes("earth"))k*=2/3;if(d.includes("air"))k*=2/3;if(d.includes("water")||d.includes("nature"))k*=2/3;return k};
 for(const pc of mine){
  if(canMove(pc)){
   const dest=pc.pos<0?sq(ALL[pc.p].start+roll-1):sq(pc.pos+roll);let sc=roll*.6+(pc.pos<0?2:0);
   pieces.filter(o=>!o.dead&&!ally(o.p,me)&&o.pos===dest).forEach(o=>{sc+=o.i?40+(TOUGH.includes(typeOf(o))?15:0):800*killP(o)+30});
   const tr=traps.find(x=>x.idx===dest&&!ally(x.owner,me));if(tr)sc-=33*F;
   const av=mine.find(o=>o.i===0);
   if(pc.i){const hunter=["fire","lightning","metal","nature"].includes(typeOf(pc));
    const dn=av&&av.pos>=0?dist(dest,av.pos):9,dold=av&&av.pos>=0&&pc.pos>=0?dist(pc.pos,av.pos):9;
    sc+=(dold-dn)*(hunter?.5:2.5)+(dn<=3?(hunter?2:6):0);
    const from=pc.pos<0?sq(ALL[pc.p].start-1):pc.pos,tg=others.filter(o=>o.i===0).map(o=>o.pos);
    if(tg.length){const b0=Math.min(...tg.map(x=>sq(x-from))),b1=Math.min(...tg.map(x=>sq(x-dest)));if(roll<b0)sc+=(b0-b1)*(hunter?1.3:.4)}}
   else{{const z=ZONE[route(pc,roll)[roll-1]];if(z&&!pc.zones.has(z))sc+=30}
    const need=Object.keys(ZONE).filter(i=>!pc.zones.has(ZONE[i])).map(Number);
    if(need.length&&pc.pos>=0){const d0=Math.min(...need.map(i=>sq(i-pc.pos))),d1=Math.min(...need.map(i=>sq(i-dest)));if(roll<d0)sc+=(d0-d1)*.8}
    const near=mine.filter(o=>o.i&&o.pos>=0&&dist(o.pos,dest)<=3).length,thr=others.filter(o=>{const d=sq(dest-o.pos);return d>=1&&d<=6}).length;
    sc+=near*5-(near?0:10)-thr*(near?4:12)*F}
   consider(sc,pc,null)}
  if(pw&&pc.pos>=0)for(const t of powersOf(pc)){if(!usable(pc,t))continue;
   let sc=ROSTER[t]?ROSTER[t].ai:({fire:60,lightning:62,air:30,earth:12,metal:16,nature:16}[t]||10);
   if(t==="air"){const o=airTarget(pc);if(o)sc+=o.i?25:(TOUGH.includes(typeOf(o))?6:0)}
   if(t==="fire"||t==="lightning"){const o=rangeTarget(pc,6);if(o&&TOUGH.includes(typeOf(o)))sc+=18}
   consider(sc,pc,t)}
 }
 if(SET.diff===0&&opts.length&&Math.random()<.3)best=opts[Math.floor(Math.random()*opts.length)];
 return best}
function aiKick(){if(aiSet.has(cur())&&phase==="roll"&&!busy)setTimeout(aiTurn,800*[1.6,1,.5,.2][SET.speed])}
async function aiTurn(){
 if(aiRun||!aiSet.has(cur())||phase!=="roll"||busy)return;aiRun=true;aiAct=true;
 try{await rollDice();if(busy||phase!=="pick")return;
  const a=aiChoose();if(!a)return;
  pick(a.pc);await wait(650);if(phase!=="menu")return;
  if(a.power)await usePower(a.pc,a.power);else await doMove()}
 finally{aiRun=false;aiAct=false}}
let SET={speed:1,diff:1,snd:1,vib:1,vol:1};try{const s=JSON.parse(localStorage.getItem("denied_set")||"null");if(s)SET={speed:+s.speed||0,diff:+s.diff||0,snd:s.snd===0?0:1,vib:s.vib===0?0:1,vol:s.vol==null?1:Math.max(0,Math.min(2,+s.vol||0))}}catch(e){}
function saveSet(){try{localStorage.setItem("denied_set",JSON.stringify(SET))}catch(e){}try{if(window.SFX)SFX.reload()}catch(e){}}
function syncSet(){document.querySelectorAll("#sgSpd .b").forEach(b=>b.classList.toggle("sel",+b.dataset.v===SET.speed));document.querySelectorAll("#sgDif .b").forEach(b=>b.classList.toggle("sel",+b.dataset.v===SET.diff));document.querySelectorAll("#sgSnd .b").forEach(b=>b.classList.toggle("sel",+b.dataset.v===SET.snd));document.querySelectorAll("#sgVol .b").forEach(b=>b.classList.toggle("sel",+b.dataset.v===SET.vol));document.querySelectorAll("#sgVib .b").forEach(b=>b.classList.toggle("sel",+b.dataset.v===SET.vib))}
document.querySelectorAll("#sgSpd .b").forEach(b=>b.onclick=()=>{SET.speed=+b.dataset.v;saveSet();syncSet()});
document.querySelectorAll("#sgDif .b").forEach(b=>b.onclick=()=>{SET.diff=+b.dataset.v;saveSet();syncSet()});
document.querySelectorAll("#sgSnd .b").forEach(b=>b.onclick=()=>{SET.snd=+b.dataset.v;saveSet();syncSet();S("good")});
document.querySelectorAll("#sgVol .b").forEach(b=>b.onclick=()=>{SET.vol=+b.dataset.v;saveSet();syncSet();S("land",6)});
document.querySelectorAll("#sgVib .b").forEach(b=>b.onclick=()=>{SET.vib=+b.dataset.v;saveSet();syncSet();VB([40,40,40])});
const openSet=()=>{syncSet();$("stm").style.display="flex"};
$("setb1").onclick=openSet;$("setb2").onclick=openSet;$("stx").onclick=()=>{$("stm").style.display="none"};
function banner(txt,col){if(REPLAY)return;const b=$("bn");b.textContent=txt;b.style.borderColor=col;b.classList.remove("show");void b.offsetWidth;b.classList.add("show")}
function spine(a,b){const n=((b-a)%N+N)%N,pts=[];for(let k=0;k<=n;k++)pts.push(PATH[sq(a+k)]);return pts}
function along(pts,k){const f=k*(pts.length-1),i=Math.min(pts.length-2,Math.floor(f)),u=f-i;return[pts[i][0]+(pts[i+1][0]-pts[i][0])*u,pts[i][1]+(pts[i+1][1]-pts[i][1])*u]}
async function fireball(a,b){S("fire",PATH[a][0],PATH[b][0],250+spine(a,b).length*110);const pts=spine(a,b),c=el("circle",{r:19,fill:"#ff7a1a",stroke:"#ffd54a","stroke-width":6},fxG),core=el("circle",{r:8,fill:"#fff3b0"},fxG);
 await tween(250+pts.length*110,k=>{const[x,y]=along(pts,k);[c,core].forEach(e=>{e.setAttribute("cx",x);e.setAttribute("cy",y)});c.setAttribute("r",18+Math.sin(k*60)*2.5);
  for(let q=0;q<2;q++){const s=el("circle",{cx:x+(Math.random()-.5)*14,cy:y+(Math.random()-.5)*14,r:11,fill:Math.random()<.5?"#ffb300":"#ff5a1f","fill-opacity":.75},fxG);tween(380,j=>{s.setAttribute("cy",y-18*j);s.setAttribute("r",11*(1-j));s.setAttribute("fill-opacity",.75*(1-j))}).then(()=>s.remove())}});
 c.remove();core.remove();await Promise.all([ring(b,"#ff5a1f",450,85),ring(b,"#ffd54a",350,55),sparks(b,"#ff7a1a",8,60)])}
async function bolt(a,b){S("bolt",PATH[b][0]);const pts=spine(a,b);
 for(let n=0;n<4;n++){let d="M"+pts[0][0]+" "+pts[0][1];
  for(let i=1;i<pts.length;i++){const q=pts[i-1],p=pts[i];for(let k=1;k<=4;k++){const u=k/4,j=k<4?30:0;d+=" L"+(q[0]+(p[0]-q[0])*u+(Math.random()-.5)*j)+" "+(q[1]+(p[1]-q[1])*u+(Math.random()-.5)*j)}}
  const g=el("path",{d,fill:"none",stroke:"#a855f7","stroke-width":18,"stroke-opacity":.45,"stroke-linejoin":"round"},fxG),h=el("path",{d,fill:"none",stroke:"#f3e8ff","stroke-width":7,"stroke-linejoin":"round"},fxG);
  await wait(75);g.remove();h.remove();await wait(40)}
 await Promise.all([ring(b,"#fff",300,75),sparks(b,"#d8b4fe",8,50)])}
async function waterFlow(i,ms=1200){S("water",PATH[i][0],ms);const[x,y]=PATH[i],ps=Array.from({length:34},(_,j)=>el("circle",{r:4+(j%3)*1.6,fill:["#4fc3f7","#2f7bff","#b3e5fc"][j%3]},fxG)),pool=el("ellipse",{cx:x,cy:y+24,rx:5,ry:2,fill:"#4fc3f7","fill-opacity":.45},fxG);
 await tween(ms,k=>{ps.forEach((c,j)=>{const a=j*.62+k*11,r=70-34*k+7*Math.sin(j+k*14);c.setAttribute("cx",x+Math.cos(a)*r);c.setAttribute("cy",y+24-k*58-j*1.1*(1-k)+Math.sin(a)*r*.32);c.setAttribute("fill-opacity",Math.min(1,(1-k)*2.2))});
  const e=Math.sin(Math.min(1,k*1.4)*Math.PI/2);pool.setAttribute("rx",5+60*e);pool.setAttribute("ry",2+17*e);pool.setAttribute("fill-opacity",.45*(1-k*.8))});
 ps.forEach(c=>c.remove());pool.remove();await ring(i,"#b3e5fc",350,80)}
async function healWater(i){S("heal","water",PATH[i][0]);await waterFlow(i,1200)}
async function whirl(i,ms=900,col="#ffffff"){S("whirl",PATH[i][0],ms);const[x,y]=PATH[i],ps=[0,1,2,3].map(()=>el("path",{fill:"none",stroke:col,"stroke-width":5,"stroke-linecap":"round"},fxG));
 await tween(ms,k=>ps.forEach((p,q)=>{let d="";for(let s=0;s<=18;s++){const u=s/18,a=q*1.57+u*7+k*10,r=6+52*u*(.5+k);d+=(s?" L":"M")+(x+Math.cos(a)*r)+" "+(y+Math.sin(a)*r*.38-u*34*k)}p.setAttribute("d",d);p.setAttribute("stroke-opacity",.85*(1-k*.7))}));
 ps.forEach(p=>p.remove())}
async function debris(i){S("debris",PATH[i][0]);const[x,y]=PATH[i],ps=Array.from({length:10},(_,j)=>({e:el("rect",{width:6,height:6,fill:j%2?"#8b5a2b":"#a07040"},fxG),vx:(Math.random()-.5)*60,vy:-40-Math.random()*40}));
 await tween(650,k=>ps.forEach(p=>{p.e.setAttribute("x",x+p.vx*k);p.e.setAttribute("y",y+p.vy*k+80*k*k);p.e.setAttribute("opacity",1-k*.8)}));ps.forEach(p=>p.e.remove())}
async function elemFx(z,i){S("zone",z,PATH[i][0]);
 if(z==="fire"){S("power",PATH[i][0]);await Promise.all([ring(i,"#ff5a1f",600,100),sparks(i,"#ff7a1a",10,80)])}
 else if(z==="water")await waterFlow(i,1100);
 else if(z==="air")await whirl(i,1100);
 else await Promise.all([debris(i),ring(i,"#9dff6a",600,100)])}
(function buildZones(){const zg=$("zoneG");
 Object.entries(ZONE).forEach(([idx,z])=>{const[x,y]=PATH[+idx],g=el("g",{transform:"translate("+x+" "+y+")"},zg);
  if(z==="water")[0,.85,1.7].forEach(d=>el("circle",{class:"rip",r:16,fill:"none",stroke:"#bfeaff","stroke-width":4,style:"animation-delay:"+d+"s"},g));
  if(z==="air"){const sp=el("g",{class:"spn"},g);[0,120,240].forEach(a=>el("path",{d:"M0 -26 A26 26 0 0 1 22 -13",fill:"none",stroke:"#fff","stroke-width":4,"stroke-linecap":"round","stroke-opacity":.75,transform:"rotate("+a+")"},sp))}
  if(z==="fire")[-16,-5,6,17].forEach((dx,q)=>el("path",{class:"flm",d:"M0 -9 Q6 -1 4 5 Q0 9 -4 5 Q-6 -1 0 -9Z",fill:q%2?"#ffb300":"#ff5a1f",transform:"translate("+dx+" 10)",style:"animation-delay:"+q*.42+"s"},g));
  if(z==="earth"){el("circle",{class:"zg",r:28,fill:"none",stroke:"#9dff6a","stroke-width":3},g);[[-15,-3],[0,6],[15,-4]].forEach(([dx,dy],q)=>el("polygon",{class:"peb",points:"-5,3 -3,-4 4,-5 6,2 0,6",fill:"#9a6a35",stroke:"#4e3010","stroke-width":1.5,transform:"translate("+dx+" "+dy+")",style:"animation-delay:"+q*.5+"s"},g))}
 })})();
let PROG={name:"Player",wins:0};try{const s=JSON.parse(localStorage.getItem("denied_prog")||"null");if(s)PROG={name:String(s.name||"Player").slice(0,14),wins:+s.wins||0}}catch(e){}
const saveProg=()=>{try{localStorage.setItem("denied_prog",JSON.stringify(PROG))}catch(e){}};
function go(id){["home","chars","howto","room"].forEach(k=>$(k).style.display=k===id?(k==="home"||k==="room"?"flex":"block"):"none");$("sel").style.display=id==="sel"?"flex":"none";$("app").classList.toggle("on",id==="app");["home","chars","howto","room"].forEach(k=>{if(k===id)$(k).scrollTop=0})}
function refreshProfile(){const lv=Math.floor(PROG.wins/5),left=5-PROG.wins%5;$("hname").textContent=PROG.name;$("hlv").textContent="Lv. "+lv;$("hbar").style.width=(PROG.wins%5)*20+"%";$("hwn").textContent=left+" win"+(left>1?"s":"")+" to level "+(lv+1)}
function showHome(){if(ONL&&!onlLeave())return;aiSet=new Set();go("home");refreshProfile()}
function recordWin(p){if(ONL){if(!ally(p,ONL.el))return""}else if(!(sl.ai&&!aiSet.has(p)))return"";PROG.wins++;saveProg();return PROG.wins%5===0?"Level up! You are now level "+Math.floor(PROG.wins/5)+".":(PROG.wins%5)+" of 5 wins to the next level."}
function soon(title,body){$("soonT").textContent=title;$("soonB").innerHTML=body||"Coming soon.";$("soon").style.display="flex"}
$("soonX").onclick=()=>{$("soon").style.display="none"};
function openName(){$("nin").value=PROG.name;$("namem").style.display="flex";setTimeout(()=>$("nin").focus(),50)}
$("pf").onclick=openName;$("pn").onclick=openName;$("ncan").onclick=()=>{$("namem").style.display="none"};
$("nsave").onclick=()=>{const v=$("nin").value.trim().slice(0,14);if(v)PROG.name=v;saveProg();refreshProfile();$("namem").style.display="none"};
$("bplay").onclick=()=>openSel();$("bchars").onclick=()=>go("chars");$("bhow").onclick=()=>go("howto");
$("bset").onclick=()=>openSet();$("hgear").onclick=()=>openSet();
$("bcred").onclick=()=>soon("Credits");$("bach").onclick=()=>soon("Achievements");
$("cback").onclick=showHome;$("hback").onclick=showHome;$("homeb").onclick=showHome;$("winhome").onclick=showHome;
function buildHome(){
 document.getElementById("boardimg").setAttribute("href",BOARD);
 $("artimg").src=HOME.ART;$("pfp").src=AVIMG.air;$("ic1").src=HOME.IC_chars;$("ic2").src=HOME.IC_book;$("ic3").src=HOME.IC_gear;$("ic4").src=HOME.IC_trophy;
 document.querySelectorAll(".hbg").forEach(e=>e.style.backgroundImage="url("+HOME.BG+")");
 const AW=941,AH=932,Y0=118,pc=(x,y)=>[+(x/AW*100).toFixed(2),+((y-Y0)/AH*100).toFixed(2)];
 const lys=$("lys");
 [["air",450,270,190,190,780,3.8,0,"breathe"],["earth",190,560,170,250,800,4.2,.6,"breathe"],["water",770,610,170,230,800,3.6,1.1,"breathe"],["fire",440,600,240,230,800,3.4,.3,"breathe"],["isl1",810,230,150,120,330,5.5,0,"flt"],["isl2",70,250,110,110,330,6.5,1,"flt"]].forEach(([k,cx,cy,rx,ry,oy,dur,dl,an])=>{
  const d=document.createElement("div");d.className="ly";const[l,tp]=pc(cx,cy),rw=(rx/AW*100).toFixed(1),rh=(ry/AH*100).toFixed(1),ob=pc(0,oy)[1],m="radial-gradient(ellipse "+rw+"% "+rh+"% at "+l+"% "+tp+"%,#000 52%,transparent 100%)";
  d.style.cssText="background-image:url("+HOME.ART+");-webkit-mask-image:"+m+";mask-image:"+m+";transform-origin:"+l+"% "+ob+"%;animation:"+an+" "+dur+"s ease-in-out "+dl+"s infinite";lys.appendChild(d)});
 const fx=$("fxp"),R=(a,b)=>a+Math.random()*(b-a);
 const add=(cls,x,y,vars,sz)=>{const e=document.createElement("i");e.className=cls;const[l,tp]=pc(x,y);e.style.left=l+"%";e.style.top=tp+"%";if(sz){e.style.width=sz[0]+"%";e.style.height=sz[1]+"%"}for(const k in vars)e.style.setProperty(k,vars[k]);fx.appendChild(e)};
 add("gl",440,610,{"--dl":"0s",background:"radial-gradient(#ff7a1a,#ff2d00 60%,transparent 72%)"},[34,32]);fx.lastChild.style.transform="translate(-50%,-50%)";
 add("gl",770,600,{"--dl":".6s",background:"radial-gradient(#4fc3f7,#1b5cff 60%,transparent 72%)"},[28,26]);
 add("gl",450,250,{"--dl":"1.1s",background:"radial-gradient(#fff3b0,#f5b400 60%,transparent 72%)"},[26,22]);
 add("gl",190,560,{"--dl":".3s",background:"radial-gradient(#ffb347,#a0561a 60%,transparent 72%)"},[24,30]);
 fx.querySelectorAll(".gl").forEach(e=>{e.style.marginLeft="-"+parseFloat(e.style.width)/2+"%";e.style.marginTop="-"+parseFloat(e.style.height)/2+"%"});
 for(let i=0;i<18;i++)add("em",R(330,610),R(560,790),{"--dx":R(-25,25)+"px","--d":R(2,3.6)+"s","--dl":R(0,3)+"s"});
 for(let i=0;i<14;i++)add("dr",R(650,880),R(520,780),{"--dx":R(-20,20)+"px","--d":R(2.4,3.6)+"s","--dl":R(0,3)+"s"});
 for(let i=0;i<12;i++)add("wp",R(330,590),R(140,430),{"--dx":R(10,40)+"px","--d":R(2.4,3.8)+"s","--dl":R(0,3)+"s"});
 [[70,330,14],[40,520,10],[100,700,18],[250,300,12],[300,470,9],[20,640,12],[330,640,10]].forEach(([x,y,s],i)=>add("rk",x,y,{"--d":(2.4+i*.35)+"s","--dl":i*.3+"s"},[s/941*100*1.4,s/932*100*1.4]));
 [[430,735],[505,748],[468,722],[300,420],[700,500]].forEach(([x,y],i)=>add("st",x,y,{"--dl":i*.45+"s"}));
}
function buildChars(){
 const soonN={fire:3,water:3,air:3,earth:3,metal:3,nature:3,lightning:2};
 let h='<div class="csec"><div class="cht">Avatars</div><div class="cg">'+["fire","water","air","earth"].map(e=>'<div class="cc" data-k="a-'+e+'" style="--c:'+BCOL[e]+'"><img src="'+AVIMG[e]+'" alt=""><span>'+cap(e)+'</span></div>').join("")+'</div></div>';
 OB.forEach(e=>{h+='<div class="csec"><div class="cht" style="color:'+BCOL[e]+'">'+icon(e,BCOL[e])+cap(e)+'<small>4 unlocked · '+soonN[e]+' coming</small></div><div class="cg">';
  for(let i=0;i<4;i++)h+='<div class="cc" data-k="'+e+'-'+i+'" style="--c:'+BCOL[e]+'"><img src="'+FACES[e+"-"+i]+'" alt=""><span>'+ROSTER[e+"-"+i].n+'</span></div>';
  for(let j=0;j<soonN[e];j++)h+='<div class="cc q"><span>?</span></div>';
  h+='</div></div>'});
 $("clist").innerHTML=h;
 document.querySelectorAll("#clist .cc[data-k]").forEach(c=>c.onclick=()=>{const k=c.dataset.k,a=k[0]==="a"&&k[1]==="-",e=a?k.slice(2):k.split("-")[0];
  soon(a?cap(e)+" Avatar":ROSTER[k].n,'<img src="'+(a?AVIMG[e]:FACES[k])+'" alt=""><div style="font-size:13px;opacity:.9">'+(a?"The king. Protect him.":"<b>"+ROSTER[k].m+"</b> · "+cap(e)+"<br>"+ROSTER[k].d+(PASSIVE[e]?"<br><i>"+PASSIVE[e]+"</i>":""))+'</div>')})}

buildDice();buildHome();buildChars();showHome();
