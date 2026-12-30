
window.DB={}; window.WRITES=0; window.LIST=[]; window.SUBS=[];
window.mk=(email,uid)=>({email,uid,displayName:email});
const snap=p=>({exists:()=>p in DB,id:p.split('/').pop(),data:()=>JSON.parse(JSON.stringify(DB[p]))});
window._fb={fbDb:{},fbAuth:{},doc:(d,...p)=>p.join('/'),collection:(d,...p)=>p.join('/'),
 getDoc:async p=>{ if(window.FAILREAD) throw {code:'unavailable',message:'offline'}; return snap(p)},
 setDoc:async(p,v,o)=>{WRITES++;DB[p]=o&&o.merge?{...(DB[p]||{}),...JSON.parse(JSON.stringify(v))}:JSON.parse(JSON.stringify(v));SUBS.filter(s=>s.p===p).forEach(s=>s.cb(snap(p)))},
 getDocs:async c=>({docs:Object.keys(DB).filter(k=>k.startsWith(c+'/')&&k.split('/').length===c.split('/').length+1).map(snap)}),
 onSnapshot:(p,cb)=>{SUBS.push({p,cb});},getRedirectResult:async()=>null,onAuthStateChanged:()=>{}};
