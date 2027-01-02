import json,sys
from playwright.sync_api import sync_playwright
from pathlib import Path
import os
A=Path(__file__).parent/'apoio'; os.makedirs('/tmp/cronos',exist_ok=True)
html=(Path(__file__).parent.parent/'index.html').read_text(encoding='utf-8')
JZ=(A/'jszip.min.js').read_text(); FSV=(A/'FileSaver.min.js').read_text()
FB=(A/'firebase_falso.js').read_text(encoding='utf-8')
FB=FB.replace("onSnapshot:(p,cb)=>{SUBS.push({p,cb});}","onSnapshot:(p,cb)=>{const o={p,cb};SUBS.push(o);return()=>{SUBS=SUBS.filter(x=>x!==o)}}")
FB+='''
const _set=_fb.setDoc; _fb.setDoc=async(p,v,o)=>{ if(window.FAILWRITE) throw {code:'unavailable'}; const ant=DB[p]; if(o&&o.mergeFields){const f={...(ant||{})};for(const k of o.mergeFields){ if(v[k]===undefined) throw Error('campo ausente '+k); f[k]=v[k];} return _set(p,f)} return _set(p,v,o)};
_fb.deleteDoc=async p=>{WRITES++;delete DB[p]};
_fb.runTransaction=async(db,f)=>{ if(window.FAILWRITE) throw {code:'unavailable'}; const ops=[]; const r=await f({get:async p=>snap(p),set:(p,v,o)=>ops.push([p,v,o])}); for(const a of ops) await _fb.setDoc(...a); return r};
window.sleep=ms=>new Promise(r=>setTimeout(r,ms));
'''
def route(r):
    u=r.request.url
    if u.startswith('http://app.test/'): return r.fulfill(body=html,content_type='text/html; charset=utf-8')
    if 'jszip' in u: return r.fulfill(body=JZ,content_type='text/javascript')
    if 'FileSaver' in u: return r.fulfill(body=FSV,content_type='text/javascript')
    return r.abort()
SEED=r'''async()=>{
 const pes=i=>({name:'Pessoa '+String(i).padStart(2,'0'),role:i<8?'elder':i<14?'servant':i<20?'publisher':'female',reading:true,talks:true,unavail:[],restrict:['presidente','oração','tesouros','joias','leitura','fsm','nvc','ebc-dir','ebc-lei','campo','mec-audio']});
 const D={}; for(let i=0;i<30;i++)D['congregacoes/c1/pessoas/p'+i]=pes(i);
 D['congregacoes/c1/config/config']={nome:'Poloni',startTime:'19:00',admins:['adm@x'],ultimoMes:'2027-01',campoDias:[],events:[]};
 const wk=(d)=>({DATA:d,LEITURA_SEMANAL:'EZEQUIEL 13-14',PRESIDENTE:'p0',ORACAO_INICIAL:'p1',N_CANTICO1:'56',N_CANTICO2:'48',N_CANTICO3:'60',TESOURO_TEMA:'Um tema de exemplo para o discurso',TESOURO_NOME:'p2',JOIAS_NOME:'p3',LEITURA_SP:'p4',FSM1_TEMA:'Iniciando conversas',FSM1_DUR:'3',FSM1_DUPLA_SP:{a:'p20',b:'p21'},FSM2_TEMA:'Cultivando o interesse',FSM2_DUR:'4',FSM2_DUPLA_SP:{a:'p22',b:'p23'},FSM3_TEMA:'Fazendo discípulos',FSM3_DUR:'5',FSM3_DUPLA_SP:{a:'p24',b:'p25'},NVC1_TEMA:'Necessidades locais',NVC1_DUR:'15',NVC1_NOME:'p5',EBC_DIRIGENTE:'p6',EBC_LEITOR:'p7',ORACAO_FINAL:'p8'});
 D['congregacoes/c1/programacao/2027-01']={weeks:['4 a 10 de janeiro','11 a 17 de janeiro','18 a 24 de janeiro','25 a 31 de janeiro'].map(wk).concat([{}])};
 D['usuarios/u1']={congId:'c1',isAdmin:true};
 DB=D; currentUser=mk('adm@x','u1'); await loadUserCongregacao(currentUser); }'''
ok=fail=0
def ck(n,c,extra=''):
    global ok,fail
    if c: ok+=1; print('ok  ',n)
    else: fail+=1; print('FALHA',n,extra)
K='congregacoes/c1/programacao/2027-01'
with sync_playwright() as pw:
    b=pw.chromium.launch()
    def page(vp=None,seed=True,url='http://app.test/'):
        c=b.new_context(viewport=vp or {'width':1280,'height':900}); p=c.new_page(); p.errs=[]
        p.on('pageerror',lambda e:p.errs.append(str(e))); p.on('dialog',lambda d:d.accept())
        p.route('**/*',route); p.clock.set_fixed_time('2027-01-12T15:00:00'); p.goto(url); p.evaluate(FB)
        if seed: p.evaluate(SEED); p.wait_for_timeout(150)
        return p

    N=['Pessoa '+str(i+1).zfill(2) for i in range(30)]
    PREP="""(N)=>{document.getElementById('lock-screen').style.display='none';state.people.forEach(p=>{const i=+p.id.slice(1);p.name=N[i];if(p.role==='female')p.restrict=['fsm'];else p.restrict=[...p.restrict,'mec-palco','mec-mic','mec-ind']});state.people.find(p=>p.id==='p28').restrict=[];state.people.find(p=>p.id==='p18').ausencias=[{de:'2027-01-10',ate:'2027-01-24'}];
     state.congregacao='Poloni';state.startTime='19:30';state.diaReuniao='4';state.weeks.forEach((w,n)=>{if(!w.DATA)return;for(const t of ['ORACAO_INICIAL','TESOURO_NOME','JOIAS_NOME','LEITURA_SP','NVC1_NOME','EBC_DIRIGENTE','EBC_LEITOR','ORACAO_FINAL','PRESIDENTE'])w[t]=null;for(const k of [1,2,3])w['FSM'+k+'_DUPLA_SP']={a:null,b:null}});
     const D=['28 de dezembro','21 de dezembro','14 de dezembro','7 de dezembro','30 de novembro'];_passado.partes=[];for(let i=0;i<8;i++){const seg=maisDias('2026-12-28',-7*i);['PRESIDENTE','ORACAO_INICIAL','TESOURO_NOME','JOIAS_NOME','LEITURA_SP'].forEach((t,j)=>_passado.partes.push({id:'p'+((i*5+j)%16),tag:t,section:PARTS.find(p=>p.tag===t).section,seg,rot:rotuloParte({TESOURO_TEMA:'Tema do discurso'},PARTS.find(p=>p.tag===t))}));_passado.partes.push({id:'p'+(20+i%9),tag:'FSM1_DUPLA_SP',section:'Faça Seu Melhor no Ministério',seg,rot:'Iniciando conversas'});_passado.mec.push({id:'p'+(8+i%10),seg,rot:'Microfone'})}
     setTipoSemana(2,'visit');sugerirDesignacoes();sugerirMecanicas();const w=state.weeks[1];w.ORACAO_INICIAL=null;w.FSM2_DUPLA_SP={a:null,b:null};state.mecanicas[1].fds.indicador2=null;state.mecanicas[3].mds.palco=null;state.mecanicas[3].mds.audio=null;state.mecanicas[1].mds.palco=state.weeks[1].LEITURA_SP;state.events.push({name:'Assembleia de circuito',date:'2027-05-10',type:'cancel'},{name:'Celebração',date:'2027-03-22',type:'celebracao'});porF=1;_fichaId='p14';activeWeek=1;save();renderSchedule();document.getElementById('toast').style.display='none'}"""
    DB="""()=>{DB['congregacoes/c1/config/config'].equipe={'area@example.com':['mecanicas']};DB['congregacoes/c1/membros/u7']={pessoaId:'p20',email:'membro@example.com',desde:'2027-01-04T10:00:00Z'};DB['congregacoes/c1/convites/t']={pessoaId:'p21',nome:'Pessoa 22',usado:false,expiraEm:'2027-01-18T10:00:00Z'}}"""
    for tema in ('claro','escuro'):
      for nome,vp in (('pc',{'width':1440,'height':950}),('cel',{'width':390,'height':844})):
        p=page(vp); p.evaluate(DB); p.evaluate(PREP,N); p.wait_for_timeout(300)
        p.evaluate("t=>document.documentElement.setAttribute('data-theme',t)",'dark' if tema=='escuro' else 'light')
        def foto(x,full=False): p.wait_for_timeout(120); p.screenshot(path=f'/tmp/cronos/n_{tema}_{nome}_{x}.png',full_page=full); w=p.evaluate("document.documentElement.scrollWidth"); w>vp['width'] and print('LARGURA',nome,x,w)
        foto('sem'); p.evaluate("abrirPainel({t:'parte',n:1,tag:'ORACAO_INICIAL',par:null})"); foto('painel'); p.evaluate("fecharListas()")
        p.evaluate("switchView('mecanicas')"); foto('mec',nome=='cel'); p.evaluate("abrirPainel({t:'mec',n:3,r:'mds',f:'palco'})"); foto('mecpainel'); p.evaluate("fecharListas()")
        p.evaluate("switchView('people')"); foto('pes'); p.evaluate("abrirFicha('p14')"); foto('ficha',True)
        p.evaluate("switchView('escala')"); foto('esc')
        for c in ('reuniao','mecanicas','datas','acesso','dados'): p.evaluate("c=>{switchView('settings');abrirCfg(c)}",c); p.wait_for_timeout(100); foto('cfg_'+c)
        p.evaluate("""()=>{state.campoDias=[[3,'Manhã','08:15'],[3,'Tarde','17:45'],[4,'Manhã','08:15'],[5,'Tarde','17:45'],[6,'Manhã','08:30'],[0,'Manhã','08:30']].map(([dia,periodo,hora],i)=>({dia,periodo,hora,locais:{'2027-01':i===4?'Rural':'Centro'}}));state.campoLocais=[{nome:'Centro',dias:[]},{nome:'Rural',dias:[6],hora:'07:45'}];state.campoDatasPontuais=[{data:'2027-01-19',periodo:'Tarde',hora:'15:00',key:'2027-01-19-Tarde'}];state.campoDesignacoes={};sugerirCampo();const t=state.campoDesignacoes;t['2027-01-23-Manhã'].local='Centro';t['2027-01-21-Manhã'].dirigente=null;t['2027-01-15-Tarde'].dirigente=t['2027-01-14-Manhã'].dirigente}""")
        p.evaluate("switchView('campo')"); foto('campo_topo'); p.evaluate("abrirPainel({t:'campo',key:'2027-01-21-Manhã',field:'dirigente'})"); foto('campo_painel'); p.evaluate("fecharListas();openCampoConfig()"); foto('campo_cfg'); p.evaluate("closeCampoConfig()")
        for v in ('campo','limpeza'): p.evaluate("v=>switchView(v)",v); foto(v)
        print(p.errs, p.evaluate("""()=>{const r=[];document.querySelectorAll('.view.active button').forEach(e=>{const b=e.getBoundingClientRect();if(b.height&&b.height<43)r.push(e.className+Math.round(b.height))});return r.slice(0,5)}"""))
    b.close()
