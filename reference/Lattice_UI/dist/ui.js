const $=s=>document.querySelector(s), app=$('#app'), modal=$('#modal')
const icons={table:'M3 4h18v16H3z M3 9h18M3 14h18M10 9v11M16 9v11',analysis:'M3 3v18h18M7 15l4-6 4 3 6-8M7 19v-1M12 19v-4M17 19v-3',fig:'M3 4h18v16H3zM3 16l5-5 4 4 4-6 5 7M8 8h.1',write:'M5 3h10l4 4v14H5zM14 3v6h5M9 12h6M9 16h6',lib:'M4 4v16M8 4v16M12 6v14M16 4l4 16',search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',down:'M6 9l6 6 6-6',next:'M9 6l6 6-6 6',folder:'M3 5h7l2 3h9v11H3z',check:'M4 12l5 5L20 6',save:'M7 18H6a4.5 4.5 0 0 1-1-9 7 7 0 0 1 13-1 5 5 0 0 1 1 10h-1M9 14l2 2 5-5',time:'M3 5v5h5M3.5 10a9 9 0 1 1 2 8M12 7v5l4 2',plus:'M5 12h14M12 5v14',minus:'M5 12h14',edit:'M4 16L16 4l4 4L8 20l-5 1zM14 6l4 4',link:'M10 13a4 4 0 0 0 6 .5l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6-.5l-4 4a4 4 0 0 0 6 6l2-2',eye:'M2 12Q12 -3 22 12 12 27 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',blind:'M3 3l18 18M9 5q8-1 13 7l-3 4M5 8l-3 4q5 8 13 7',dl:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',review:'M5 5h14v15H5zM9 3h6v4H9zM9 13l2 2 4-4',cursor:'M4 3l16 9-7 2-3 7z',move:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',text:'M4 7V4h16v3M12 4v16M9 20h6',undo:'M4 10h10a6 6 0 0 1 6 6v2M9 5l-5 5 5 5',redo:'M20 10H10a6 6 0 0 0-6 6v2M15 5l5 5-5 5',fit:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',settings:'M4 6h7m4 0h5M4 12h2m4 0h10M4 18h10m4 0h2M11 4v4h4V4zM6 10v4h4v-4zM14 16v4h4v-4z',help:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2M12 17h.1',close:'M6 6l12 12M6 18L18 6',axis:'M4 3v17h17M8 6h3M8 11h3M8 16h3M14 16v-3M19 16v-3',split:'M3 4h18v16H3zM14 4v16',copy:'M9 9h12v12H9zM5 15H3V3h12v2',circle:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5M12 8h.1',expand:'M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6',chart:'M3 3v18h18M7 16l5-7 4 3 5-8'}
const ic=(k,size=18)=>icons[k]?`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`:''
const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(ac,k,l,cls='',txt='',ex='')=>`<button class="${cls}" data-act="${ac}" aria-label="${esc(l)}" title="${esc(l)}" ${ex}>${ic(k)}${txt}</button>`
const action=(ac,l,k='',cls='btn')=>btn(ac,k,l,cls,esc(l))
const jump=(ac,k,l,d)=>btn(ac,k,l,'jump',`<span>${esc(l)}<small>${esc(d)}</small></span>`)
const sel=(key,opts,val)=>`<select class="select" aria-label="${key}" data-change="${key}">${opts.map(o=>`<option ${o==val?'selected':''}>${o}</option>`).join('')}</select>`
const row=(l,val)=>`<div class="field"><span>${l}</span>${val}</div>`
const grid=(l,html,after='')=>`<div class="block"><div class="section">${l}${after}</div>${html}</div>`
const colors=['#087aff','#fa553e','#009b82'],series=['Gel A · 15%','Gel B · 10%','Gel C · 5%'],names=['Stress–strain curves','Peak stress','Stress by strain']
const initial=[[0,36,60,76,86,96,108,120,137,159,189],[0,22,38,49,57,65,74,85,99,115,135],[0,11,20,26,32,39,44,51,60,70,84]]
const fresh=()=>({data:structuredClone(initial),draft:[0,10,204],figs:names.slice(),viz:names.map((_,i)=>({plot:['Line + point','Bar','Scatter'][i],lines:'Solid',grid:true,points:true,legend:true,error:'±1 SD',size:'Double column',hide:[],note:'',caption:'',palette:colors.slice()})),history:[],title:'Hydrogel mechanics',note:'',cites:[]})
let state=fresh(),page=2,fig=0,tab=0,drawer=false,zoom=100,mode='cursor',hist=[],future=[],focus=null,source=false,toastID,libraryTerm='',choice=0
try{state=JSON.parse(localStorage.getItem('latticeV3'))||fresh()}catch{}
const v=()=>state.viz[fig],mean=d=>d.reduce((a,b)=>a+b,0)/d.length
const pages=['Data','Analyze','Figures','Write','Library'],glyphs=['table','analysis','fig','write','lib']
const vals=(draft=false)=>{let a=structuredClone(state.data);if(draft&&state.draft){let [i,j,n]=state.draft;a[i][j]=n}return a}
const logo=`<svg viewBox="0 0 32 32"><path fill="#63e0ca" d="M1 10 16 2l15 8-15 8z"/><path fill="#35bea9" d="m1 16 5-2.7L16 19l10-5.7 5 2.7-15 8z"/><path fill="#1a958b" d="m1 22 5-2.7L16 25l10-5.7 5 2.7-15 8z"/><path d="M10 10l6-3 6 3-6 3z" fill="#142e37"/></svg>`
function toast(t){$('#toast').textContent=t;$('#toast').style.display='block';clearTimeout(toastID);toastID=setTimeout(()=>$('#toast').style.display='none',3000)}
function save(){try{localStorage.setItem('latticeV3',JSON.stringify(state))}catch{toast('Changes are available for this session.')}render()}
function mutate(f){hist.push(structuredClone(state));future=[];f();save()}
const err=(n,type)=>n*(type==='±1 SD'?.045:type==='±1 SE'?.026:type==='95% CI'?.112:0)
function caption(i=fig){let a=state.viz[i];return `<b>Fig. ${i+1}.</b> ${esc(a.caption||['Stress–strain response of hydrogels at three polymer concentrations.','Peak tensile stress by polymer concentration.','Measured stress at each strain increment.'][i%3])} ${a.error==='None'?'Mean values from three replicates.':'Error bars show '+a.error+' (n = 3).'}`}
function dimensions(){let w=v().size==='Single column'?85:v().size==='Double column'?180:120;return w+' × '+Math.round(w*473/708)+' mm'}
const refs=[['Highly stretchable and tough hydrogels','Sun et al. · Nature · 2012','Sun2012'],['Double-network hydrogels with extremely high mechanical strength','Gong et al. · Advanced Materials · 2003','Gong2003'],['Hydrogels for tissue engineering applications','Drury & Mooney · Biomaterials · 2003','Drury2003']]
function prose(){return 'Peak stresses for gels A, B and C were '+state.data.map((d,i)=>(i===2?'and ':'')+Math.max(...d)).join(', ')+' kPa, respectively.'}





let dock=false,details=true,tree=true,selected=0,folds={},viewMode='Split',bib=0,folder='All references',lineSync=null,showGrid=true
let tabNames=['Worksheet','Analysis','Graph','Manuscript','Library']
Object.assign(icons,{pin:'M8 3h8l-1 8 3 4H6l3-4zM12 15v6',savefile:'M4 3h13l4 4v14H3V3zM8 3v6h8V3M7 21v-8h10v8',bars:'M3 3v18h19M7 17V9h3v8zM13 17V4h3v13zM19 17v-6h2v6z',sigma:'M18 6V4H5l8 8-8 8h13v-2',scatter:'M3 3v18h18M8 15h1v1H8zM10 10h1v1h-1zM15 13h1v1h-1zM18 6h1v1h-1zM13 7h1v1h-1z',addfile:'M5 3h10l4 4v14H5zM14 3v5h5M12 11v6M9 14h6',collapse:'M5 14l7-7 7 7',layer:'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',stack:'M3 4h18v16H3zM3 14h18',axes:'M3 3v18h18M3 7h3M3 12h3M8 18v3M13 18v3M18 18v3',curve:'M3 3v18h18M6 16C13 16 10 6 21 6M8 9h.1M13 15h.1M17 4h.1',grid:'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18',pen:'M4 16L16 4l4 4L8 20l-5 1zM14 6l4 4',zoom:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6M7 10h6M10 7v6',zoomout:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6M7 10h6',error:'M5 3h14M5 21h14M12 3v6M12 15v6M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',pane:'M3 4h18v16H3zM9 4v16',pointer:'M2 12h6M16 12h6M12 2v6M12 16v6M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0',tag:'M3 4h8l10 10-7 7L3 10zM8 8h.5',book:'M12 5Q7 2 2 4v15q5-2 10 1 5-3 10-1V4q-5-2-10 1v15',refresh:'M4 11A8 8 0 0 1 18 6l2 3M20 3v6h-6M20 13a8 8 0 0 1-14 5l-2-3M4 21v-6h6'})
const pathIcon=(d,color,w=1.6)=>`<path stroke="${color}" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="${w}" d="${d}"/>`


let wideWindow=false,parked='',previousDock=null
Object.assign(icons,{
 pane:'M5 4h14q3 0 3 3v10q0 3-3 3H5q-3 0-3-3V7q0-3 3-3zM9 4v16M5 8h1M5 11h1',
 split:'M5 4h14q3 0 3 3v10q0 3-3 3H5q-3 0-3-3V7q0-3 3-3zM15 4v16M18 8h1M18 11h1',
 folder:'M2 6q0-2 2-2h5l2.5 2.5H20q2 0 2 2V18q0 2-2 2H4q-2 0-2-2zM2 9h20',
 table:'M5 4H19q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2zM3 9h18M3 14.5h18M9 9v11M15 9v11',
 fig:'M3 4v14q0 2 2 2h16M6 14l4-5 4 3 7-8M17 4h4v4',
 chart:'M3 5v13q0 2 2 2h16M6 15l5-6 4 3 6-8',
 write:'M6 2.5h8l5 5V19q0 2-2 2H6q-2 0-2-2V4.5q0-2 2-2zM13 3v5h5M8 12h7M8 16h6',
 lib:'M4 4v16M8 4v16M12 6v14M16 4l4 16M4 7h4M4 17h4',
 analysis:'M3 20h18M5 16v-5h2v5zM11 16V4h2v12zM17 16V8h2v8z',
 move:'M8.5 12V5a1.6 1.6 0 0 1 3.2 0v6M11.7 10V3.8a1.6 1.6 0 0 1 3.2 0V11M14.9 6a1.6 1.6 0 0 1 3.2 0v6M18.1 9a1.6 1.6 0 0 1 3.2 0v5c0 5-3 8-7 8h-1c-3 0-5-2-7-5l-3-5q-1-2 1-2t4.2 4',
 cursor:'M4 3l16 9-7 1-2 7z',
 export:'M8 9H6q-2 0-2 2v8q0 2 2 2h12q2 0 2-2v-8q0-2-2-2h-2M12 15V2M8 6l4-4 4 4',
 review:'M7 3h10q2 0 2 2v14q0 2-2 2H7q-2 0-2-2V5q0-2 2-2zM9 8h6M9 12h6M9 16h3',
 undo:'M9 4L3 10l6 6M4 10h10q7 0 7 6t-7 6',
 redo:'M15 4l6 6-6 6M20 10H10q-7 0-7 6t7 6',
 more:'M5 12h.01M12 12h.01M19 12h.01',
 sidebarAdd:'M12 5v14M5 12h14',
 close:'M6 6l12 12M6 18L18 6',
 menu:'M3 6h18M3 12h18M3 18h18',
 keyboard:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2zM6 9h.3M10 9h.3M14 9h.3M18 9h.3M6 12h.3M10 12h.3M14 12h.3M18 12h.3M8 15h8',
 focus:'M4 10V5q0-1 1-1h5M14 4h5q1 0 1 1v5M20 14v5q0 1-1 1h-5M10 20H5q-1 0-1-1v-5'
})
function glyph(k,n=18){return `<span class="glyph g-${k}">${ic(k,n)}</span>`}
function topChrome(){
 const lamps = `<div class="lights">${btn('park:closed','close','Close project window','red')+btn('park:minimized','minus','Minimize window','gold')+btn('wide','expand',wideWindow?'Restore window':'Zoom window','green')}</div>`
 const title = btn('project','', 'Project details','projectname',`<span class="truncate">${esc(state.title)}</span>${ic('down',14)}`)
 return `<header>${logo}${action('project','Lattice','','brand')}${Object.keys(menu).map(n=>action('menu:'+n,n,'','menuItem')).join('')}<div class="grow"></div>${btn('history','time','Measurement history')+btn('search','search','Search project (⌘ K)')+btn('help','help','Workspace guide')}</header>`+
 `<div class="strip"><div class="railTop">${lamps}<div class="grow"></div>${tool('tree','pane','Toggle project pane')}${(page===4?tool('lb:new','plus','New item in library'):tool('create','plus','New graph'))}</div>
 <div class="actionRow">${title}<div class="grow"></div><div class="undoPair">${tool('undo','undo','Undo',false,!hist.length)+tool('redo','redo','Redo',false,!future.length)}</div>
 ${btn('review','review','Review changes','reviewBtn','<span>Review changes</span>'+(state.draft?'<b>1</b>':''))}
 ${btn('export','export','Export','primary','<span>Export</span>')}
 ${page===3?'':tool('details','split','Toggle inspector')}</div></div>`
}





function recoverWindow(){
 return `<button class="reopen" data-act="restoreview">${logo}<span><b>${esc(state.title)}</b><small>${parked==='closed'?'Reopen project':'Restore window'}</small></span></button>`
}

const tool=(a,k,l,on=false,disable=false)=>btn(a,'',l,'tool '+(on?'on':''),glyph(k,19),disable?'disabled':'')
const split='<i class="sep"></i>'
const keys=['B','D','F']
const shapeNames=['Circle','Square','Triangle','Diamond']
function markSymbol(i,x,y,c,r,a){
 const t=a.shapes[i],m=t==='Square'?`<rect x="-${r}" y="-${r}" width="${2*r}" height="${2*r}"/>`:t==='Triangle'?`<path d="M0 -${r*1.25} L${r*1.22} ${r} H-${r*1.22}z"/>`:t==='Diamond'?`<path d="M0 -${r*1.25}L${r*1.25} 0 0 ${r*1.25} -${r*1.25} 0z"/>`:`<circle r="${r}"/>`
 return `<g transform="translate(${x},${y})" fill="${a.open[i]?'white':c}" stroke="${c}" stroke-width="1.35">${m}</g>`
}
function sw(i){let a=v(),c=a.palette[i];return `<svg width="32" height="17" viewBox="0 0 32 17"><path d="M0 8.5H32" stroke="${c}" stroke-width="2.3"/>${markSymbol(i,16,8.5,c,3.8,a)}</svg>`}
function chart(index=fig,interactive=true,preview=false){
 const a=state.viz[index],d=vals(preview),bar=a.plot==='Bar',max=Math.max(...d.flat()),limit=Math.max(220,Math.ceil(max*1.14/20)*20)
 const X=j=>87+j*58,Y=n=>405-n/limit*368
 let s=`<svg class="chart" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 708 473" role="img" aria-label="${esc(state.figs[index])}" font-family="${a.font}" font-size="16" fill="#242833"><rect width="708" height="473" fill="white"/>`
 let step=limit<=240?40:Math.ceil(limit/120)*20
 for(let n=0;n<=limit;n+=step/4){let y=Y(n),major=n%step===0,r=major?7:3.5
 if(major&&a.grid)s+=pathIcon(`M87 ${y}H667`,'#e2e6ec',.85)
 s+=pathIcon(`M87 ${y}h${r}M667 ${y}h-${r}`,'#34383e',1.25)
 if(major)s+=`<text x="76" y="${y+5.4}" text-anchor="end">${n}</text>`}
 for(let j=0;j<=(bar?2:20);j++){let x=bar?184+j*193:X(j/2),major=bar||j%2===0,r=major?7:3.5
 if(major&&a.grid&&!bar)s+=pathIcon(`M${x} 37V405`,'#e2e6ec',.85)
 s+=pathIcon(`M${x} 405v-${r}M${x} 37v${r}`,'#34383e',1.25)
 if(major)s+=`<text x="${x}" y="428" text-anchor="middle">${bar?series[j]:j*5}</text>`}
 s+=`<rect x="87" y="37" width="580" height="368" fill="none" stroke="#34383e" stroke-width="1.25"/><g text-anchor="middle" font-weight="500" font-size="19"><text transform="translate(30,221) rotate(-90)">${esc(a.ylabel||(bar?'Peak stress (kPa)':'Stress (kPa)'))}</text><text x="377" y="457">${esc(a.xlabel||(bar?'Gel formulation':'Strain (%)'))}</text></g>`
 let ly=0
 d.forEach((arr,i)=>{
 if(a.hide.includes(i))return
 const c=a.palette[i],peak=Math.max(...arr),p=arr.map((n,j)=>[X(j),Y(n)]),dash=a.pattern[i]==='Dashed'?'10 5':a.pattern[i]==='Dotted'?'2 5':'none'
 if(!bar&&a.plot!=='Scatter'){
 if(a.band&&a.error!=='None'){let edge=f=>arr.map((n,j)=>[X(j),Y(n+f*err(n,a.error))]);s+=`<polygon points="${[...edge(1),...edge(-1).reverse()].join(' ')}" fill="${c}" opacity=".13"/>`}
 s+=connected(p,c,a,i,dash)
 }
 arr.forEach((n,j)=>{
 if(bar&&j!==arr.indexOf(peak))return
 const x=bar?184+i*193:X(j),y=Y(n),e=err(n,a.error)*368/limit
 if(bar)s+=`<rect x="${x-47}" y="${y}" width="94" height="${405-y}" fill="${c}" opacity=".9"/>`
 const tip=series[i]+'  ·  '+j*10+'% strain  ·  '+n+' kPa'
 s+=`<g class="mark" ${interactive?`data-act="pick:${i}:${j}" tabindex="0" data-tip="${tip}" role="button" aria-label="${tip}"`:''}>${e?`<path d="M${x} ${y-e}v${2*e}m-5 0h10m0 -${2*e}h-10" fill="none" stroke="${bar?'#1d3943':c}" stroke-width="1.5"/>`:''}${!bar&&(a.points||a.plot==='Scatter')?markSymbol(i,x,y,c,parseFloat(a.radius[i])*.64,a):''}<circle class="halo" cx="${x}" cy="${y}" r="11" fill="${c}" opacity="${interactive&&focus===i+'-'+j?.2:0}"><title>${tip}</title></circle></g>`
 })
 if(a.legend&&!bar){let y=67+ly*27;ly++
 s+=`<g ${interactive?`data-act="series:${i}"`:''}><rect x="106" y="${y-13}" width="161" height="27" fill="#fff"/>${a.plot==='Scatter'?'':`<path d="M114 ${y}h42" stroke="${c}" stroke-width="2.5" stroke-dasharray="${dash}"/>`}${a.points||a.plot==='Scatter'?markSymbol(i,135,y,c,4.3,a):''}<text x="165" y="${y+5.3}" font-size="16">${series[i]}</text></g>`}
 })
 if(a.note)s+=`<text x="666" y="26" text-anchor="end" font-size="15">${esc(a.note)}</text>`
 return s+'</svg>'
}
function setup(){
 for(let a of state.viz){
 let defaults={pattern:['Solid','Solid','Solid'],width:['2.0 pt','2.0 pt','2.0 pt'],radius:['6 pt','6 pt','6 pt'],shapes:shapeNames.slice(0,3),open:[false,false,false],band:false,font:'Arial'}
 for(let k in defaults)if(a[k]===undefined)a[k]=defaults[k]
 }
}

const menu={
 File:[['Create graph','create','addfile'],['Project details','project','folder'],['Save project','store','savefile'],['Export…','export','dl']],
 Edit:[['Undo','undo','undo'],['Redo','redo','redo'],['Search project','search','search'],['Rename graph','rename','pen']],
 View:[['Project explorer','tree','pane'],['Inspector','details','split'],['Linked worksheet','dock','stack'],['Fit graph to window','fit','fit']],
 Worksheet:[['Open Book1','page:0','table'],['Go to linked sheet','dockopen','link'],['Export CSV','out:csv','dl']],
 Plot:[['Line + symbol','plot:0','chart'],['Scatter','plot:2','scatter'],['Column','plot:1','bars'],['Create new graph','create','addfile']],
 Analysis:[['Descriptive statistics','page:1','sigma'],['Find peak stress','analysis:peak','curve'],['Integrate curves','analysis:area','analysis']],
 Graph:[['Plot details','props:0','settings'],['Axes & legend','props:1','axes'],['Add text','note','text'],['Edit caption','caption','pen']],
 Tools:[['Review changes','review','review'],['Measurement history','history','time'],['Find in project','search','search']],
 Window:[['Worksheet','page:0','table'],['Graph','page:2','fig'],['Analysis','page:1','analysis'],['Manuscript','page:3','write'],['Library','page:4','lib']],
 Help:[['Workspace guide','help','help'],['About this project','project','info']]
}

const head=(title,more='')=>`<div class="head">${title}<span class="grow"></span>${more}</div>`
const chevron=(id)=>ic(folds[id]?'next':'down',13)
function leaf(l,k,act,depth=1,on=false,ext=''){return btn(act,'',l,'leaf '+(on?'chosen':''),`<i style="width:${depth*15+10}px"></i>${glyph(k,16)}<span class="truncate">${esc(l)}</span>${ext}`)}
function branch(l,k,id,content,depth=0){return btn('fold:'+id,'',l,'branch',`<i style="width:${depth*15}px"></i>${chevron(id)}${glyph(k,16)}<span class="truncate">${esc(l)}</span>`)+(folds[id]?'':content)}
function explorer(){
 const x=btn('tree','close','Hide left pane','hideSide')
 if(page===4)return libraryTree(x)
 if(page===3)return manuscriptTree(x)
 return projectPane(x)


}
function check(n,l,b=v()[n]){return `<label class="check"><input type="checkbox" data-check="${n}" ${b?'checked':''}>${l}</label>`}
function group(title,s){return `<div class="group">${btn('fold:'+title,'',title,'section',chevron(title)+title)}${folds[title]?'':'<div class="props">'+s+'</div>'}</div>`}
function inspector(){
 let a=v(),i=selected
 let line=group('Line',row('Connect',sel('connect',['Straight','Spline','Step'],a.connect||'Straight'))+row('Style',sel('pattern',['Solid','Dashed','Dotted'],a.pattern[i]))+row('Color',btn('color:'+i,'','Line color','picker',`<i style="background:${a.palette[i]}"></i>${a.palette[i].toUpperCase()} ${ic('down',13)}`))+row('Width',sel('width',['1.0 pt','1.5 pt','2.0 pt','2.5 pt','3.0 pt','4.0 pt'],a.width[i])))
 let marker=group('Symbol',row('Shape',sel('shapes',shapeNames,a.shapes[i]))+row('Size',sel('radius',['4 pt','5 pt','6 pt','7 pt','8 pt','9 pt'],a.radius[i]))+check('open','Hollow symbol',a.open[i])+check('points','Show symbols'))
 let axes=group('Axes',row('Font',sel('font',['Arial','Georgia','Times New Roman'],a.font))+row('Horizontal',action('axis:x',a.xlabel||'Strain (%)','','inputBtn'))+row('Vertical',action('axis:y',a.ylabel||'Stress (kPa)','','inputBtn'))+check('grid','Major grid lines')+check('legend','Show legend'))+group('Page',row('Width',sel('size',['Single column','Double column','Custom 120 mm'],a.size))+row('Size',dimensions())+action('caption','Edit figure caption','pen','btn wide'))
 let er=group('Y error bars',row('Type',sel('error',['±1 SD','±1 SE','95% CI','None'],a.error))+check('band','Shade uncertainty band')+'<div class="hint">Applies to all series. Sample SD is 4.5% of each mean, n = 3. The 95% confidence interval uses a t distribution.</div>')+group('Columns',row('X','A · Strain (%)')+row('Y',keys[i]+' · Stress (kPa)')+row('yEr±',String.fromCharCode(67+2*i)+' · SD (kPa)')+action('page:0','Source worksheet','table','btn wide'))
 return head('Plot Details',btn('details','close','Hide inspector','hideSide'))+`<div class="serpick">${sw(i)}${sel('series',series,series[i])}</div><div class="subtabs">${['Plot','Axes','Error bars'].map((n,i)=>action('props:'+i,n,'',tab===i?'now':'')).join('')}</div><div class="grow scrollY">${tab===1?axes:tab===2?er:group('Plot type',sel('plot',['Line + point','Bar','Scatter'],a.plot))+(a.plot==='Bar'?group('Columns',row('Fill',btn('color:'+i,'','Column color','picker',sw(i)+a.palette[i]))):(a.plot==='Scatter'?'':line)+marker)+group('Display',check('legend','Show legend')+check('grid','Grid lines'))}</div><div class="inspectFoot">${action('page:3','Used in main.tex','link','wide')}</div>`
}





refs.push(
 ['Tough bonding of hydrogels to diverse non-porous surfaces','Yuk et al. · Nature Materials · 2016','Yuk2016a'],
 ['Hydrogels for Soft Machines','Calvert · Advanced Materials · 2009','Calvert2009'],
 ['Muscle-like fatigue-resistant hydrogels by mechanical training','Lin et al. · PNAS · 2019','Lin2019'],
 ['Stretchable Hydrogel Electronics and Devices','Lin et al. · Advanced Materials · 2016','Lin2016'],
 ['Hydrogel bioelectronics','Yuk et al. · Chemical Society Reviews · 2019','Yuk2019'],
 ['Skin-inspired hydrogel-elastomer hybrids with robust interfaces and functional microstructures','Yuk et al. · Nature Communications · 2016','Yuk2016b'],
 ['Tough adhesives for diverse wet surfaces','Li et al. · Science · 2017','Li2017'])










function readout(){return page===0?columnInfo():analysisInfo()}












function render(){
 if(latexEditor){sourceTop=latexEditor.view.scrollDOM.scrollTop;latexEditor.view.destroy();latexEditor=null}
 setup()
 syncLibrary()
 if(state.paper){state.paper.source=tex();state.paper.parts=linkedParts()}
 fig=Math.min(fig,state.figs.length-1)
 tabNames[2]='Graph'
 app.className='mode'+page+(dock?' docked':'')+(tree?' treeOn':'')+(details?' propsOn':'')
 let body=[()=>worksheet(true),report,newdraw,writer,bibPane][page]()
 let tabs=[0,2,1,3,4].map(i=>btn('page:'+i,'',tabNames[i],'tab '+(page===i?'current':''),glyph(glyphs[i],17)+'<span>'+tabNames[i]+'</span>')).join('')
 document.body.classList.toggle('zoomWindow',wideWindow);document.body.classList.toggle('parked',!!parked);if(parked){app.innerHTML=recoverWindow()+'<div class="tooltip"></div>';return}
 app.innerHTML=topChrome()+`<div class="workspace"><nav>${explorer()}</nav><div class="splitter" data-resize="left"></div><main><div class="tabs">${btn('tree','pane','Explorer','mobile')}${tabs}<span class="grow"></span>${btn('details','split','Inspector','mobile')}</div><div class="work">${body}</div></main>${page===3?'':`<div class="splitter" data-resize="right"></div><aside>${page===2?inspector():page===4?bibInfo():readout()}</aside>`}</div><footer><span class="ready"></span>Ready<span class="bar"></span><span class="statusInfo">${page===2?'Graph'+(fig+1)+' / Layer 1   ·   '+(3-v().hide.length)+' series':page===3?'Manuscript preview   ·   '+state.cites.length+' citations':page===4?'My Library  ·  '+libList.filter(r=>!r.trash).length+' references':page===1?sheetReports[reportId]+'  ·  '+(hi-lo+1)+' rows':'Book1 / Sheet1   ·   11 rows  ×  7 columns'}</span><div class="grow"></div>${page===2?`<span>${dimensions()}</span>${btn('minus','minus','Reduce zoom')}${action('fit',zoom+'%','','')}${btn('plus','plus','Increase zoom')}<span class="bar"></span>`:''} ${ic('save',15)} Saved locally · Rev. ${state.history.length+1}</footer><div class="tooltip"></div>`
 onLibraryRender()
 if(page<=2)refreshLab()
 if(page===3)startPaper()
 const cells=$('.cells')
 if(cells&&(page===2||activeRow>0)){let show=()=>{let cur=cells.querySelector('.current');if(cur)cells.scrollTop=Math.max(0,cur.parentNode.offsetTop+cur.offsetHeight-cells.clientHeight)};show();requestAnimationFrame(show)}
}
function hideMenus(){$('.drop')?.remove();$('.pressed')?.classList.remove('pressed')}
function openMenu(n){
 let el=document.querySelector('[data-act="menu:'+n+'"]'),b=el.getBoundingClientRect()
 if(el.classList.contains('pressed'))return hideMenus()
 hideMenus();el.classList.add('pressed')
 let d=document.createElement('div');d.className='drop';d.style.left=Math.max(4,Math.min(innerWidth-228,b.left))+'px';d.style.top=(b.bottom+2)+'px'
 d.innerHTML=menu[n].map(([s,ac,k])=>btn(ac,'',s,'',glyph(k,16)+s)).join('')
 app.append(d)
}
function go(ac){
 let [k,n,z]=ac.split(':'),i=Number(n),j=Number(z)
 if(k==='park'){parked=n;return render()}
 if(k==='restoreview'){parked='';return render()}
 if(k==='wide'){wideWindow=!wideWindow;return render()}
 if(k==='menu')return openMenu(n)
 if(['page','fig'].includes(k)&&innerWidth>=940&&tree===false&&details===false&&dock===false&&!previousDock)tree=details=true
 hideMenus()
 if(k==='lab'&&n==='report'&&previousDock){[tree,details,dock]=previousDock;previousDock=null}
 if(k==='lab')return labAction(n,z)
 if(k==='move'||k==='cursor'||k==='page'||k==='fig')reader=false
 if(k==='pick'&&reader)return readData(i,j)
 if(k==='point'){activeCol=2*i+1;activeRow=j}
 if(k==='reset'){activeCol=1;activeRow=0;lo=0;hi=10;picked=[true,true,true];reportId=0;dock=false;reader=false}
 if((k==='page'||k==='point'||k==='fig')&&previousDock){[tree,details,dock]=previousDock;previousDock=null}
 if(k==='page'&&n==='0'&&focus){activeCol=selected*2+1;activeRow=+focus.split('-')[1]}

 if(k==='ms')return manuscriptAction(n,j)
 if(k==='fold'){folds[n]=!folds[n];return render()}
 if(k==='store'){save();return toast('Saved on this device')}
 if(k==='tree'||k==='details'){
 if(k==='tree'){tree=!tree;if(innerWidth<940)details=false}
 else{details=!details;if(innerWidth<940)tree=false}
 return render()
 }
 if(k==='dock'||k==='dockopen'||k==='solo'){if(k==='solo'){if(previousDock){[tree,details,dock]=previousDock;previousDock=null}else{previousDock=[tree,details,dock];tree=details=dock=false}}else dock=k==='dockopen'||page!==2||!dock;page=2;return render()}
 if(k==='props'){page=2;details=true;if(innerWidth<940)tree=false;tab=i;return render()}
 if(k==='series'){selected=i;focus=i+'-'+(focus?.split('-')[1]||10);if(![0,1].includes(page))page=2;details=innerWidth>=940;return render()}
 if(k==='pick'&&mode==='cursor'){
 selected=i;focus=i+'-'+j;page=2;dock=true;render();let cell=$('[data-cell="'+focus+'"]');cell?.focus({preventScroll:true});cell?.select();return
 }
 if(k==='axis'){let key=n+'label';return edit('Axis label',v()[key]||(n==='x'?'Strain (%)':'Stress (kPa)'),x=>v()[key]=x)}
 if(k==='plot'){page=2;return mutate(()=>setStyle([2,3,1][i]))}
 if(k==='analysis')return labAction('report',n==='area'?2:3)
 if(k==='lb')return libAction(n,z)


 if(k==='color'&&page===2){selected=i}
 if(['page','fig','point','create','add'].includes(k)&&innerWidth<940)details=tree=false
 if(['fit','move','cursor','minus','plus','note','toggle','rename','caption'].includes(k)&&page!==2){page=2;render()}
 if(k==='help')return pop('Lattice workspace','<p>Select a plot point to find it in the linked worksheet. Edit its value, then review the pending correction. Select Manuscript to inspect the paper.</p>'+row('Search project','⌘ K / Ctrl K')+row('Undo / redo','⌘ Z / ⌘ ⇧ Z')+row('Resize panes','Drag the divider')+jump('project','folder','Sample project','Rename or reset the local example'))
 legacy(ac)
}

document.addEventListener('input',e=>{
 if(e.target.id==='bibnote'){

 state.bibnotes??={};state.bibnotes[bib]=e.target.value
 try{localStorage.setItem('latticeV3',JSON.stringify(state))}catch{}
 }
})
document.addEventListener('keydown',e=>{if(e.key==='Escape'){hideMenus();if(parked){parked='';render()}else if(wideWindow&&!modal.open){wideWindow=false;render()}};if(e.key==='Enter'&&e.target.closest('.books tr[data-act]'))go(e.target.closest('tr').dataset.act)})
document.addEventListener('click',e=>{if(!e.target.closest('.menuItem,.drop'))hideMenus()})
document.addEventListener('change',e=>{
 let key=e.target.dataset.change
 if(key==='plot'){e.stopImmediatePropagation();return mutate(()=>{v().plot=e.target.value;v().connect='Straight';v().points=true})}
 if(e.target.dataset.check){e.stopImmediatePropagation();let field=e.target.dataset.check;return mutate(()=>{if(field==='open')v().open[selected]=e.target.checked;else v()[field]=e.target.checked})}
 if(!key)return
 if(['series','layout','shapes','pattern','width','radius'].includes(key)){
 e.stopImmediatePropagation();if(key==='layout'){viewMode=e.target.value;return render()}if(key==='series'){selected=e.target.selectedIndex;focus=selected+'-'+(focus?.split('-')[1]||10);return render()}
 return mutate(()=>v()[key][selected]=e.target.value)
 }
})
let resizing=''
document.addEventListener('pointerdown',e=>{if(e.target.dataset.resize){resizing=e.target.dataset.resize;e.preventDefault();e.target.setPointerCapture(e.pointerId)}})
document.addEventListener('pointermove',e=>{
 if(!resizing)return
 let b=$('.workspace').getBoundingClientRect(),s=resizing==='sheet',dist=s?b.bottom-e.clientY:resizing==='left'?e.clientX-b.left:b.right-e.clientX
 app.style.setProperty('--'+resizing,Math.min((s?innerHeight*.6:innerWidth*.36),Math.max(s?130:175,dist))+'px')
})
document.addEventListener('pointerup',()=>resizing='')
if(innerWidth<940)tree=details=false
function pop(title,body,actions=''){
 modal.innerHTML=`<h2 class="row between">${esc(title)} ${btn('close','close','Close')}</h2>${body}${actions?`<div class="row actions">${actions}</div>`:''}`
 if(!modal.open)modal.showModal()
}
function edit(title,val,fn,multi=false){
 pop(title,multi?`<textarea id="entry" rows="4" maxlength="400">${esc(val)}</textarea>`:`<input id="entry" maxlength="38" value="${esc(val)}">`,action('close','Cancel')+action('save','Save','','btn primary'))
 $('#entry').focus();$('#entry').select()
 $('#entry').onkeydown=e=>{if(!multi&&e.key==='Enter')$('[data-act=save]').click()}
 $('[data-act=save]').onclick=e=>{e.stopPropagation();let x=$('#entry').value.trim();if(x||multi){modal.close();mutate(()=>fn(x))}}
}
const confirmBtn=(ac,label)=>action(ac,label,'','btn primary')
function review(){
 if(!state.draft){pop('Review changes','<p>All corrections have been reviewed. Edit the data table to preview another change.</p>',action('history','View history')+confirmBtn('page:0','Open data'));return}
 let [i,j,n]=state.draft,a=state.data[i],b=vals(true)[i],changed=Math.max(...a)!==Math.max(...b)
 let cmp=(l,a,b)=>`<div class="row compare"><span class="grow">${l}</span><span>${a} kPa</span>${ic('next',15)}<b>${b} kPa</b></div>`
 pop('Review changes',`<p>${series[i]} · ${j*10}% strain · tensile_test.csv</p>${cmp('Measurement',a[j],n)}${cmp('Mean stress',mean(a).toFixed(2),mean(b).toFixed(2))}${cmp('Peak stress',Math.max(...a),Math.max(...b))}<div class="row" style="margin-top:17px"><div class="grow"><small>Approved</small>${chart(0,false)}</div><div class="grow"><small>Proposed</small>${chart(0,false,true)}</div></div><p>${changed?'The peak changes in the Results paragraph and Table 1.':'The peak in the manuscript stays the same.'} Linked plots will refresh together.</p><small>The current revision stays intact until approval.</small>`,action('reject','Discard')+action('point:'+i+':'+j,'Inspect')+confirmBtn('approve','Approve changes'))
}
function searchList(q=''){return [...pages.map((n,i)=>[n,'Open workspace','page:'+i,glyphs[i]]),...state.figs.map((n,i)=>[n,'Figure '+(i+1),'fig:'+i,'fig']),['tensile_test.csv','Dataset','page:0','table'],['Review changes','Linked values','review','review'],...refs.flatMap((r,i)=>libList[i].trash?[]:[[r[0],r[1],'lb:locate:'+i,'lib']])].filter(x=>x.join(' ').toLowerCase().includes(q.toLowerCase())).map(([l,d,a,k])=>jump(a,k,l,d)).join('')||'<p>No matches</p>'}
function download(name,blob){let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);modal.close();toast(name+' exported')}
function output(fmt){
 let id='fig'+(fig+1)
 if(fmt==='csv')return download('tensile_test.csv',new Blob([['Strain (%),Gel A (kPa),Gel B (kPa),Gel C (kPa)',...initial[0].map((_,j)=>[10*j,...state.data.map(d=>d[j])].join(','))].join('\n')],{type:'text/csv'}))
 if(fmt==='tex')return download('main.tex',new Blob([tex()],{type:'text/plain'}))
 let mm=parseInt(dimensions()),svg=chart(fig,false).replace('<svg ',`<svg width="${mm}mm" height="${mm*473/708}mm" `)
 let data=new Blob([svg],{type:'image/svg+xml'})
 if(fmt==='svg')return download(id+'.svg',data)
 let im=new Image(),url=URL.createObjectURL(data);im.onload=()=>{let t=document.createElement('canvas');t.width=Math.round(mm/25.4*600);t.height=Math.round(t.width*473/708);t.getContext('2d').drawImage(im,0,0,t.width,t.height);URL.revokeObjectURL(url);t.toBlob(b=>download(id+'.png',b))};im.src=url
}
function legacy(ac){
 let [k,num,a]=ac.split(':'),i=Number(num),j=Number(a)
 if(['page','fig','point','close','review','history','approve','reject','cite','reset','colorSet','add','restore'].includes(k))modal.close()
 if(k==='close')return
 if(k==='page'||k==='fig'){page=k==='fig'?2:i;if(k==='fig')fig=i;drawer=false;zoom=100;tab=0;mode='cursor';focus=null;render();return}
 if(k==='drawer'){drawer=!drawer;$('aside').classList.toggle('show',drawer);return}
 if(k==='tab'){tab=i;drawer=true;render();return}
 if(k==='source'){source=!source;render();return}
 if(k==='point'){page=0;selected=i;focus=i+'-'+j;drawer=false;render();let el=$('[data-cell="'+focus+'"]');el.focus();el.select();return}
 if(k==='toggle')return mutate(()=>v()[num]=!v()[num])
 if(k==='eye'){let h=v().hide;if(h.length===2&&!h.includes(i))return toast('Keep at least one series visible');return mutate(()=>v().hide=h.includes(i)?h.filter(n=>n!==i):[...h,i])}
 if(k==='undo'||k==='redo'){let [from,to]=k==='undo'?[hist,future]:[future,hist];if(from.length){to.push(state);state=from.pop();fig=Math.min(fig,state.figs.length-1);save()}return}
 if(['minus','plus','fit','resetzoom','move','cursor'].includes(k)){if(k==='cursor'||k==='move'){mode=k;if(k==='move'&&zoom<=100)zoom=140}else zoom=k==='plus'?Math.min(240,zoom+20):k==='minus'?Math.max(60,zoom-20):100;render();let c=$('.canvas');c.scrollTo((c.scrollWidth-c.clientWidth)/2,(c.scrollHeight-c.clientHeight)/2);return}
 if(k==='review')return review()
 if(k==='approve'){let [s,p,n]=state.draft;mutate(()=>{state.history.push({data:structuredClone(state.data),msg:series[s]+' at '+(10*p)+'% strain, '+state.data[s][p]+' to '+n+' kPa'});state.data[s][p]=n;state.draft=null});toast('Approved · Plots and manuscript updated');return}
 if(k==='reject'){mutate(()=>state.draft=null);toast('Correction discarded');return}
 if(k==='restore'){mutate(()=>{let old=state.history[i].data;state.history.push({data:structuredClone(state.data),msg:'Restored revision '+(i+1)});state.data=structuredClone(old);state.draft=null});toast('Measurements restored');return}
 if(k==='history')return pop('Measurement history',`<p>Revision ${state.history.length+1} · Current</p>`+(state.draft?jump('review','review','Pending correction','Review before updating the manuscript'):'')+state.history.map((h,i)=>jump('restore:'+i,'time','Restore measurements from revision '+(i+1),h.msg)).reverse().join('')+'<small>Restoring creates a new revision and clears pending edits.</small>')
 if(k==='cite'){mutate(()=>state.cites=state.cites.includes(i)?state.cites.filter(x=>x!==i):[...state.cites,i]);toast('Manuscript references updated');return}
 if(k==='caption')return edit('Figure caption',v().caption||['Stress–strain response of hydrogels at three polymer concentrations.','Peak tensile stress by polymer concentration.','Measured stress at each strain increment.'][fig%3],x=>v().caption=x,true)
 if(k==='note')return edit('Figure annotation',v().note,x=>v().note=x)
 if(k==='rename')return edit('Rename figure',state.figs[fig],x=>state.figs[fig]=x)
 if(k==='paragraph')return edit('Add text after linked values',state.note,x=>state.note=x,true)
 if(k==='project')return pop('Local project',`<p>${esc(state.title)}</p><small>Interactive design concept · Illustrative data</small>`+jump('title','edit','Rename project','Change the title on this device')+jump('resetCheck','time','Reset demo','Return to the original sample data and layout'))
 if(k==='title')return edit('Project name',state.title,x=>state.title=x)
 if(k==='resetCheck')return pop('Reset this demo?','<p>This clears your local edits and restores the example correction.</p>',action('close','Cancel')+confirmBtn('reset','Reset demo'))
 if(k==='reset'){hist=[];future=[];state=fresh();fig=0;go('page:2');save();return}
 if(k==='color'||k==='palette'){choice=k==='palette'?0:i;return pop('Series colors',series.map((n,q)=>`<label>${n}</label><div class="row">${[...colors,'#da497c','#2f70cf','#748f33','#263746'].map(c=>`<button style="background:${c};color:white;width:32px;height:32px;border-radius:50%" data-act="colorSet:${q}:${c}" aria-label="${c}">${v().palette[q]===c?ic('check'):''}</button>`).join('')}</div>`).join(''),action('colors','Reset palette'))}
 if(k==='colorSet')return mutate(()=>v().palette[i]=a)
 if(k==='colors'){modal.close();return mutate(()=>v().palette=colors.slice())}
 if(k==='figlist')return pop('Project figures',state.figs.map((n,i)=>jump('fig:'+i,'fig',n,'Figure '+(i+1))).join(''),action('create','Create figure','plus'))
 if(k==='create')return pop('Create figure','<p>Choose a plot for the tensile test dataset.</p>'+['Line + point','Bar','Scatter'].map((n,i)=>jump('add:'+i,'chart',n,names[i])).join(''))
 if(k==='add'){fig=state.figs.length;page=2;zoom=100;tab=0;mutate(()=>{state.figs.push('Figure '+(fig+1));state.viz.push(fresh().viz[i]);v().caption=['Stress–strain response of polymer hydrogels.','Peak tensile stress by polymer concentration.','Measured stress at each strain increment.'][i]});return}
 if(k==='export')return pop('Export',`<p>${esc(state.figs[fig])} · ${dimensions()}</p>`+jump('out:svg','fig','SVG figure','Scalable vector graphic')+jump('out:png','fig','PNG figure',Math.round(parseInt(dimensions())/25.4*600)+' pixels wide')+jump('out:csv','table','CSV data','Approved stress measurements')+jump('out:tex','write','LaTeX source','Download PNG figures separately')+(state.draft?jump('review','info','One correction pending','Downloads use the last approved values.'):'<p class="hint">Current measurements approved.</p>'))
 if(k==='out')return output(num)
 if(k==='help')return pop('Explore Lattice','<p>Select a point on a curve to inspect its source. Edit one measurement and review its impact before approving it. Open Write to see the linked paper.</p>'+row('Search project','Ctrl K')+row('Undo / redo','Ctrl Z / Ctrl Y')+row('Close dialog','Esc')+jump('project','folder','Demo project','Rename or reset the local example'))
 if(k==='search'){pop('Search project','<input id="query" placeholder="Find a dataset, figure or paper…" autocomplete="off"><div id="hits">'+searchList()+'</div>');$('#query').focus();$('#query').oninput=e=>$('#hits').innerHTML=searchList(e.target.value)}
}
let moving=null,dragged=false
document.addEventListener('pointerdown',e=>{dragged=false;if(mode==='move'&&e.target.closest('.canvas')){let c=$('.canvas');moving=[e.clientX,e.clientY,c.scrollLeft,c.scrollTop]}})
document.addEventListener('pointermove',e=>{if(!moving)return;let [x,y,l,t]=moving;dragged=true;$('.canvas').scrollTo(l+x-e.clientX,t+y-e.clientY)})
document.addEventListener('pointerup',()=>moving=null)
document.addEventListener('click',e=>{if(dragged)return;let el=e.target.closest('[data-act]');if(el)go(el.dataset.act);else if(e.target===modal){let b=modal.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)modal.close()}})

document.addEventListener('change',e=>{let el=e.target
 if(el.dataset.change){mutate(()=>v()[el.dataset.change]=el.value);return}
 if(el.dataset.cell){
 let [i,j]=el.dataset.cell.split('-').map(Number),n=Number(el.value)
 if(!el.value||n<0||n>10000){toast('Enter a stress from 0 to 10,000 kPa');render();return}
 let apply=()=>{selected=i;focus=i+'-'+j;mutate(()=>state.draft=state.data[i][j]===n?null:[i,j,n]);toast('Edit staged for review')}
 if(state.draft&&(state.draft[0]!==i||state.draft[1]!==j)){render();pop('Replace pending edit?','<p>This demo reviews one correction at a time. Replace the pending edit or review it first.</p>',action('review','Review existing')+confirmBtn('replace','Replace edit'));$('[data-act=replace]').onclick=e=>{e.stopPropagation();modal.close();apply()}}else apply()
 }})
document.addEventListener('keydown',e=>{
 
 if(e.key==='Enter'&&e.target.dataset.cell)e.target.blur()
 if(e.key==='Enter'&&e.target.dataset.tip)go(e.target.dataset.act)
 if(e.ctrlKey||e.metaKey){if(e.key==='k'){e.preventDefault();go('search')}else if(!modal.open&&!e.target.closest('input,textarea,[contenteditable],.cm-editor')&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();go(e.key==='z'&&!e.shiftKey?'undo':'redo')}}
})
document.addEventListener('mouseover',e=>{let pt=e.target.closest('[data-tip]'),t=$('.tooltip');if(pt&&mode!=='move'){t.textContent=pt.dataset.tip;t.style.cssText=`display:block;left:${Math.max(4,Math.min(innerWidth-279,e.clientX+12))}px;top:${e.clientY-49}px`}else t.style.display='none'})
initLibrary()
initScience()
let scientificPages=['#worksheet','#analysis','#graph']
if(scientificPages.includes(location.hash))page=scientificPages.indexOf(location.hash)
window.addEventListener('hashchange',()=>{if(scientificPages.includes(location.hash))go('page:'+scientificPages.indexOf(location.hash))})
if(location.hash==='#library')page=4
if(location.hash==='#manuscript')page=3
window.addEventListener('hashchange',()=>{if(location.hash==='#manuscript')go('page:3');if(location.hash==='#library')go('page:4')})
render()
function ficon(i){return ({Bar:'bars',Scatter:'scatter','Line + point':'chart'})[state.viz[i].plot]}
// Fit complete rows below the sticky worksheet headings on first display.
function fitDockRows(){
 const sheet=$('.worksheet:not(.full)'), cells=$('.cells')
 if(!sheet||!cells||resizing||app.style.getPropertyValue('--sheet'))return
 sheet.style.height=''
 const row=cells.querySelector('tbody tr'),header=cells.querySelector('thead')
 if(!row||!header)return
 const height=row.getBoundingClientRect().height
 const space=cells.clientHeight-header.getBoundingClientRect().height
 if(!height||space<height)return
 const target=Math.max(1,Math.round(space/height))*height
 sheet.style.height=Math.round(sheet.getBoundingClientRect().height+target-space)+'px'
 const cur=cells.querySelector('.current')
 if(cur)cells.scrollTop=Math.max(0,cur.parentNode.offsetTop+cur.offsetHeight-cells.clientHeight)
}
const resizeView=new ResizeObserver(()=>{if(!resizing)fitDockRows()})
resizeView.observe(app)
const newView=new MutationObserver(()=>{if(!resizing)fitDockRows()})
newView.observe(app,{childList:true})
window.matchMedia('(max-width:939px)').addEventListener('change',e=>{
 tree=details=!e.matches
 for(let k of ['--left','--right','--sheet'])app.style.removeProperty(k)
 render()
})
document.addEventListener('pointerdown',e=>{if(e.target.dataset.resize==='sheet')$('.worksheet').style.height=''})
fitDockRows()
