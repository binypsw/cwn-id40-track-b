const B='http://127.0.0.1:3450',K='hw-test-key';
const j=async(p,o={})=>{const r=await fetch(B+p,{...o,headers:{'content-type':'application/json',...(o.headers||{})},body:o.body&&JSON.stringify(o.body)});let d=null;try{d=await r.json()}catch{};return {r,d}};
await j('/api/test/reset',{method:'POST',headers:{'X-Test-Key':K},body:{}});
const l=await j('/api/login',{method:'POST',body:{username:'staff1',password:'Hw-test-pass'}});
const ck=l.r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
const texts=['[[neg:79]] x ช้า','[[neg:80]] ส่งช้า','[[neg:81]] ส่งช้า','[[pos:80]] ดีมาก','[[neu:80]] ดีมาก','[[pos:50]] ใช้ได้','[[neu:50]] ใช้ได้','[[pos:49]] ใช้ได้','[[pos:51]] ใช้ได้','[[neg:50]] ใช้ได้','[[q:50]] ใช้ได้','[[neg:90]] ส่งช้า fail1','[[neg:90]] ส่งช้า fail2','[[neg:90]] ส่งช้า fail3','[[neg:90]] ส่งช้า poison'];
for(const t of texts){const r=await j('/api/batches',{method:'POST',headers:{Cookie:ck},body:{text:t,urgent:false}});if(r.r.status!==201)console.log('submit',t,r.r.status,JSON.stringify(r.d))}
await new Promise(r=>setTimeout(r,15000));
const it=(await j('/api/results',{headers:{Cookie:ck}})).d.items;
for(const i of it.sort((a,b)=>a.seq-b.seq))console.log(i.seq,JSON.stringify(i.text||i.item),i.label,i.conf,i.status,'att',i.attempts);
await j('/api/test/reset',{method:'POST',headers:{'X-Test-Key':K},body:{}});
