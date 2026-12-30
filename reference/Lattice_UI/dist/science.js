// Shared workbook, graph and report controls
let activeCol=1, activeRow=0, reportId=0, lo=0,hi=10, picked=[true,true,true],precision=2, reader=false, labelRows=true
const colLetter=i=>'ABCDEFG'[i],colRole=i=>i===0?'X':i%2?'Y':'yEr±',colTag=i=>colLetter(i)+'('+colRole(i)+')'
const sheetReports=['Statistics1','FitLinear1','Integrate1','Peaks1']
const reportNames=['Descriptive statistics','Linear fit','Integration','Peak stress']
const rIcons=['sigma','regression','integral','peak']
const bookData=i=>i===0?state.data[0].map((_,j)=>j*10):vals(true)[(i-1)>>1].map(n=>i%2?n:n*.045)
const initialNames=['Strain','Gel A','SD A','Gel B','SD B','Gel C','SD C']
const colName=i=>state.columnNames?.[i]||initialNames[i]
const commentAt=i=>state.columnComments?.[i]??['Tensile','15%','n = 3','10%','n = 3','5%','n = 3'][i]
const nLabel=i=>i&&i%2===0?'0.045 × '+colLetter(i-1):''
const colFormat=(i,n)=>state.colDigits?.[i]!==undefined?Number(n).toFixed(state.colDigits[i]):i&&i%2===0?(Math.round((Number(n)+1e-10)*100)/100).toFixed(2):String(n)
function initScience(){
 Object.assign(icons,{
  regression:'M3 4v17h18M6 17 21 5M7 13h.4M12 15h.4M14 8h.4M20 10h.4',
  integral:'M3 20V4M3 20h18M5 17C11 15 9 6 14 5s4 8 7 8M9 19v-4m4 4V9m4 10v-7',
  peak:'M2 19h4l6-15 5 15h5M5 5h3m8 0h3M12 12v2m0 3v2',
  lineplot:'M3 3v17h18M6 15l4-6 4 4 7-9',
  errplot:'M6 5h4M8 5v15M6 20h4M14 3h4M16 3v13M14 16h4M3 16l5-3 8-4 5-6',
  dataread:'M12 2v5m0 10v5M2 12h5m10 0h5M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0M12 12h.3',
  legendbox:'M3 4h18v16H3zM6 9h3m3 0h6M6 15h3m3 0h6',
  bookdata:'M3 4h18v16H3zM3 9h18M9 9v11m6-11v11M3 14h18',
  locked:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
  plotxy:'M3 3v17h18M6 14l5-6 4 4 5-7M8 14a2 2 0 1 1-4 0 2 2 0 0 1 4 0M17 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  exportdata:'M3 13v7h18v-7M12 3v13M7 11l5 5 5-5',
  column:'M3 4h18v16H3zM3 9h18M9 4v16m6-16v16M11 11v7m2-7v7',
  graphpage:'M3 4h18v16H3zM6 15l4-6 4 4 4-6',
  smooth:'M2 18C6 18 6 6 10 6s3 12 7 12 3-9 5-10',
  step:'M3 4v16h18M5 16h5v-5h5V6h6',
  annot:'M4 16V4h16v12H9l-5 4zM8 8h8m-8 4h5'
 })
 menu.Analysis=reportNames.map((name,i)=>[name,'lab:report:'+i,rIcons[i]])
 menu.Worksheet=[['Open Book1','page:0','table'],['Column properties','lab:columns','column'],['Linked worksheet','dockopen','stack'],['Export CSV','out:csv','dl']]
}
function projectPane(x){
 let book=branch('Book1','bookdata','b1',leaf('Sheet1 · Tensile test','table','page:0',1,page===0))
 let graphs=branch('Graphs','folder','graphs',state.figs.map((s,i)=>leaf('Graph'+(i+1)+' · '+(s===names[i]?['Stress–strain','Peak stress','Scatter'][i]:s),ficon(i),'fig:'+i,1,page===2&&fig===i)).join(''))
 let reports=branch('Analysis','folder','areps',sheetReports.map((s,i)=>leaf(s,rIcons[i],'lab:report:'+i,1,page===1&&reportId===i)).join(''))
 let docs=branch('Manuscript','folder','docs',leaf('main.tex','write','page:3',1)+leaf('References','lib','page:4',1))
 let items=''
 if(page===2){
  let layers=series.map((name,i)=>`<div class="row layer ${selected===i?'chosen':''}">${btn('series:'+i,'',name,'grow',sw(i)+'<span class="truncate">'+esc(name)+'</span>')}${btn('eye:'+i,v().hide.includes(i)?'blind':'eye','Toggle '+name)}</div>`).join('')
  items=branch('Layer 1','layer','layer',layers+leaf('Axes','axes','props:1',1)+leaf('Legend','legendbox','lab:legend',1))
 }else if(page===0){
  items=Array.from({length:7},(_,i)=>leaf(colTag(i)+'  ·  '+colName(i),'column','lab:col:'+i,0,i===activeCol)).join('')
 }else{
  items=sectionsFor().map((s,i)=>leaf(s,'next','lab:section:'+i,0)).join('')
 }
 return head('Project Explorer',btn('search','search','Find')+x)+`<div class="tree grow projectTree">${book+graphs+reports+docs}</div><section class="objects">${head(['Columns','Report Outline','Object Manager'][page],btn('fold:obj',folds.obj?'down':'collapse','Toggle object list'))}${folds.obj?'':'<div class="tree">'+items+'</div>'}</section>`
}
function plotGallery(){
 let names=['Line','Scatter','Line + symbol','Column','Step','Spline'],icons=['lineplot','scatter','plotxy','bars','step','smooth']
 return names.map((n,i)=>tool('lab:style:'+i,icons[i],(page===0?'Plot ':'')+n,page===2&&styleIndex()===i)).join('')
}
function styleIndex(){return v().plot==='Bar'?3:v().plot==='Scatter'?1:v().connect==='Step'?4:v().connect==='Spline'?5:v().points?2:0}
function reportTabs(){
 return `<div class="reportTabs">${['Sheet1',...sheetReports].map((n,i)=>btn(i?'lab:report:'+(i-1):'page:0',i?'locked':'table',n,'sheetTab '+(i===(page===0?0:reportId+1)?'sheetNow':''),n)).join('')}</div>`
}
function worksheet(full=false){
 let data=vals(true),cols=initialNames.map((_,i)=>i),cur=full?activeCol:selected*2+1,j0=full?activeRow:Number(focus?.split('-')[1]??10)
 let labels=(name,cells,cls)=>`<tr class="${cls}"><th>${name}</th>${cols.map(i=>`<th data-act="lab:col:${i}" title="${esc(cells(i))}">${esc(cells(i))}</th>`).join('')}</tr>`
 let titles=`<tr><th>${ic('table',14)}</th>${cols.map(i=>`<th data-act="lab:col:${i}" class="${i===cur?'colsel':''}" style="border-top:2px solid ${i?v().palette[(i-1)>>1]:'#8492a7'}">${colTag(i)}</th>`).join('')}</tr>`
 let labelsHeader=labels('Long Name',colName,'longNames')+labels('Units',i=>i?'kPa':'%','urow')+(full&&labelRows?labels('Comments',commentAt,'comments')+labels('F(x)=',nLabel,'formulaRow'):'')
 let body=data[0].map((_,j)=>`<tr><th class="${j===j0?'rActive':''}">${j+1}</th>${cols.map(i=>{
  let s=(i-1)>>1,n=i?data[s][j]*(i%2?1:.045):10*j
  let cl=(i===cur&&j===j0?' current':'')+(i&&data[s][j]!==state.data[s][j]?' changed':'')+(i===cur?' colHint':'')
  return i%2?`<td class="cell${cl}"><input type="number" step="any" value="${colFormat(i,n)}" aria-label="${colLetter(i)}${j+1} stress" data-cell="${s}-${j}" min="0" max="10000"></td>`:`<td class="roCell${cl}" data-act="lab:ro:${i}-${j}">${colFormat(i,n)}</td>`
 }).join('')}</tr>`).join('')
 let staged=state.draft?btn('review','','Review staged edit','pending','1 pending edit'):''
 let bar=full?`<div class="labBar"><strong>${glyph('bookdata',17)}Book1</strong>${split}${tool('lab:labels','rowList','Column label rows',labelRows)}${tool('lab:columns','column','Column properties')}${split}${plotGallery()}${split}${tool('lab:report:0','sigma','Descriptive statistics')}${tool('lab:report:1','regression','Linear fit')}<span class="grow"></span>${tool('out:csv','exportdata','Export worksheet CSV')}</div>
 <div class="formulaBar"><b id="address">${colLetter(cur)}${j0+1}</b><i>ƒx</i><input id="formulaValue" aria-label="Selected cell value" value="${esc(nLabel(cur)||bookData(cur)[j0])}" ${cur%2?'':'readonly'}>${staged}</div>`:head(glyph('table',16)+'[Book1]Sheet1',btn('page:1','sigma','Statistics')+btn('out:csv','dl','Export worksheet')+btn('page:0','expand','Maximize worksheet')+btn('dock','close','Hide worksheet'))
 return `<div class="worksheet ${full?'full':''}">${bar}<div class="cells"><table><thead>${titles}${labelsHeader}</thead><tbody>${body}</tbody></table></div>${full?reportTabs():`<div class="sheetfoot">${btn('page:0','','Open Sheet1','sheet','Sheet1')}<span class="grow"></span>${staged}11 rows × 7 columns</div>`}</div>`
}
function columnInfo(){
 let i=activeCol,nums=bookData(i),digits=state.colDigits?.[i]??(i&&i%2===0?2:'Auto')
 return head('Column Properties',btn('details','close','Hide inspector','hideSide'))+`<div class="columnPick">${glyph('column',17)}<select data-lab="col" aria-label="Column">${initialNames.map((n,j)=>`<option value="${j}" ${i===j?'selected':''}>${colTag(j)} · ${esc(colName(j))}</option>`).join('')}</select></div><div class="grow scrollY">`+
 group('Properties',row('Long Name',action('lab:long',colName(i),'','inputBtn'))+row('Units',i?'kPa':'%')+row('Comments',action('lab:comment',commentAt(i)||'Add…','','inputBtn'))+row('Plot as',i?i%2?'Y':'Y Error':'X')+row('Format','Numeric')+row('Decimals',`<select data-lab="dec" aria-label="Decimal places">${['Auto',0,1,2,3,4].map(n=>`<option ${digits===n?'selected':''}>${n}</option>`).join('')}</select>`)+(nLabel(i)?row('Formula',nLabel(i)):''))+
 group('Quick statistics',row('N',nums.length)+row('Mean',mean(nums).toFixed(2))+row('Std. dev.',sampleSD(nums).toFixed(2))+row('Minimum',Math.min(...nums).toFixed(2))+row('Maximum',Math.max(...nums).toFixed(2)))+
 group('Source',row('File','tensile_test.csv')+row('Range','[Book1]Sheet1!'+colLetter(i)))+'</div><div class="inspectFoot">'+action('dockopen','Show linked graph','chart','wide')+'</div>'
}
function chooseCell(c,j){
 let cell=$('.cells')
 if(!cell)return
 let col=c%2?c:Math.max(1,c-1)
 selected=(col-1)/2;focus=selected+'-'+j
 activeCol=c;activeRow=j
 if(page!==0)c=col
 cell.querySelector('.current')?.classList.remove('current')
 cell.querySelector('.rActive')?.classList.remove('rActive')
 cell.querySelector('.colsel')?.classList.remove('colsel')
 cell.querySelectorAll('.colHint').forEach(t=>t.classList.remove('colHint'))
 let row=cell.querySelectorAll('tbody tr')[j]
 row.children[0].classList.add('rActive')
 row.children[c+1].classList.add('current')
 cell.querySelector('thead tr').children[c+1].classList.add('colsel')
 cell.querySelectorAll('tbody tr').forEach(r=>r.children[c+1].classList.add('colHint'))
 if(page===0){
  $('#address').textContent=colLetter(c)+(j+1)
  $('#formulaValue').value=nLabel(c)||bookData(c)[j]
  $('#formulaValue').readOnly=!(c%2)
  $('aside').innerHTML=columnInfo()
  $('nav').innerHTML=projectPane(btn('tree','close','Hide left pane','hideSide'))
 }else{
  $('aside').innerHTML=inspector()
  $('.canvas .paper').innerHTML=chart();refreshLab()
  $('nav').innerHTML=projectPane(btn('tree','close','Hide left pane','hideSide'))
 }
}

function newdraw(){
 let picks=state.figs.map((s,i)=>btn('fig:'+i,'',s,'graphdoc '+(i===fig?'activeGraph':''),glyph(ficon(i),16)+'Graph'+(i+1))).join('')
 let bar=`<div class="graphDocs"><div class="docScroller">${picks}${btn('create','plus','New graph')}</div><span class="grow"></span>${tool('rename','pen','Rename figure')+tool('caption','write','Figure caption')+tool('dock','stack','Toggle linked worksheet',dock)+tool('solo','expand',previousDock?'Restore graph panes':'Maximize graph',!!previousDock)}</div>`
 let side=`<div class="drawTools">${tool('lab:cursor','cursor','Pointer',!reader&&mode==='cursor')+tool('move','move','Pan',mode==='move')+tool('lab:reader','dataread','Data reader',reader)+split+tool('plus','zoom','Zoom in')+tool('minus','zoomout','Zoom out')+tool('fit','fit','Fit page')+split+tool('note','text','Add text')+tool('toggle:grid','grid','Major grid',v().grid)+tool('toggle:legend','legendbox','Show legend',v().legend)+tool('props:1','axes','Axis settings')+tool('props:2','errplot','Error bars')}</div>`
 let pageWidth=parseInt(dimensions()),width=zoom+'%'
 return `<div class="graphArea">${bar}<div class="artBoard">${side}<div class="stage"><div class="rulerCorner">mm</div><div class="rulerH"></div><div class="rulerV"></div><div class="canvas ${mode} ${reader?'reading':''}"><div class="paper" style="width:${width};height:${width}">${chart()}</div></div>${btn('fold:layer','','Layer 1','layerChip','1')}</div></div><div class="labBar plotBar">${plotGallery()}${split}${tool('lab:report:1','regression','Linear fit')+tool('lab:report:2','integral','Integrate')+tool('lab:report:3','peak','Find maximum')}<span class="grow"></span>${btn('rename','','Graph name','graphName','<span class="truncate">'+esc(state.figs[fig])+'</span>')}</div></div>${dock?'<div class="splitter" data-resize="sheet"></div>'+worksheet():''}`
}
function drawRulers(){
 let paper=$('.paper .chart'),stage=$('.stage')
 if(!paper||!stage)return
 let b=paper.getBoundingClientRect(),a=stage.getBoundingClientRect(),w=parseInt(dimensions())
 let visibleWidth=Math.min(b.width,b.height*708/473),visibleHeight=visibleWidth*473/708
 let scale=visibleWidth/w,step=scale>6?10:scale>1.7?20:40
 function ticks(len,offset,vertical){
  let t=''
  for(let mm=0;mm<=len;mm+=step/10){
   let n=mm/(step/10),big=n%10===0
   t+=`<i class="${big?'major':n%5===0?'mid':''}" style="${vertical?'top':'left'}:${Math.round(offset+scale*mm-18)}px">${big?'<span>'+mm+'</span>':''}</i>`
  }
  return t
 }
 $('.rulerH').innerHTML=ticks(w,b.left-a.left+(b.width-visibleWidth)/2,false)
 $('.rulerV').innerHTML=ticks(Math.round(w*473/708),b.top-a.top+(b.height-visibleHeight)/2,true)
}
let artWatch=new ResizeObserver(drawRulers)
function refreshLab(){
 artWatch.disconnect()
 if(page===2&&$('.paper .chart')){
  artWatch.observe($('.paper .chart'));artWatch.observe($('.stage'));$('.canvas').onscroll=drawRulers
  $('.activeGraph')?.scrollIntoView({inline:'nearest',block:'nearest'})
 }
 if(page<2)$('.sheetNow')?.scrollIntoView({inline:'nearest',block:'nearest'})
}
function connected(p,c,a,i,dash){
 let d='M'+p[0].join(' ')
 for(let j=1;j<p.length;j++){
  let [x,y]=p[j],[x0,y0]=p[j-1],dx=(x-x0)/3
  let slope=k=>{
   let before=p[Math.max(k-1,0)],after=p[Math.min(k+1,p.length-1)]
   return (after[1]-before[1])/(after[0]-before[0])
  }
  d+=a.connect==='Step'?' H'+x+' V'+y:a.connect==='Spline'?` C${x0+dx} ${y0+dx*slope(j-1)} ${x-dx} ${y-dx*slope(j)} ${x} ${y}`:' L'+x+' '+y
 }
 return `<path d="${d}" fill="none" stroke="${c}" stroke-linejoin="round" stroke-width="${parseFloat(a.width[i])*1.4}" stroke-dasharray="${dash}"/>`
}
function readData(i,j){
 selected=i;focus=i+'-'+j
 if(dock){render()}
 let n=state.data[i][j]
 $('.pointBox')?.remove()
 $('.stage').insertAdjacentHTML('beforeend',`<div class="pointBox"><div class="row"><strong>Data Reader</strong><span class="grow"></span>${btn('lab:clear','close','Close reader')}</div>${row('Plot',series[i])}${row('Index',j+1)}${row('X',j*10+'%')}${row('Y',n+' kPa')}${action('point:'+i+':'+j,'Go to worksheet','table','btn wide')}</div>`)
 $('.canvas .paper').innerHTML=chart();refreshLab()
 $('aside').innerHTML=inspector()
 $('nav').innerHTML=projectPane(btn('tree','close','Hide left pane','hideSide'))
}
const sampleSD=y=>{let m=mean(y);return Math.sqrt(y.reduce((s,n)=>s+(n-m)**2,0)/(y.length-1))}
function calculateBook(i){
 let y=state.data[i].slice(lo,hi+1),x=y.map((v,j)=>(lo+j)*10),mx=mean(x),my=mean(y),n=x.length
 let xx=x.reduce((s,v)=>s+(v-mx)**2,0),yy=y.reduce((s,v)=>s+(v-my)**2,0)
 let b=x.reduce((s,v,j)=>s+(v-mx)*(y[j]-my),0)/xx,a=my-b*mx
 let fit=x.map(v=>a+b*v),res=y.map((v,j)=>v-fit[j]),rss=res.reduce((s,v)=>s+v*v,0)
 let se=Math.sqrt(rss/(n-2)),area=[0]
 for(let j=1;j<n;j++)area.push(area[j-1]+(y[j]+y[j-1])/20)
 let max=Math.max(...y),peak=y.indexOf(max),sorted=[...y].sort((a,b)=>a-b)
 let quant=p=>{let u=(n-1)*p,k=Math.floor(u);return sorted[k]+(sorted[Math.min(n-1,k+1)]-sorted[k])*(u-k)}
 return {x,y,n,i,a,b,se,res,fit,area,peak,mean:my,sd:sampleSD(y),max,min:sorted[0],med:quant(.5),q1:quant(.25),q3:quant(.75),r2:yy?1-rss/yy:null,sa:se*Math.sqrt(1/n+mx*mx/xx),sb:se/Math.sqrt(xx)}
}
const sectionsFor=()=>[['Descriptive Statistics','Quantiles','Box Charts'],['Parameters','Fit Statistics','Fitted Curves','Residuals'],['Integration Results','Cumulative Area','Area by Interval'],['Peak Properties','Peak Comparison','Source Points']][reportId]
const fmt=v=>v===null?'—':v.toFixed(precision)
const included=()=>[0,1,2].filter(i=>picked[i]).map(calculateBook)
function resultsTables(records){
 const d=records
 let out=[]
 if(reportId===0){
  out.push([['Dataset','N','Mean','SD','SE Mean','Min','Max'],d.map(r=>[r.i,r.n,fmt(r.mean),fmt(r.sd),fmt(r.sd/Math.sqrt(r.n)),fmt(r.min),fmt(r.max)])])
  out.push([['Dataset','Minimum','Q1','Median','Q3','Maximum'],d.map(r=>[r.i,fmt(r.min),fmt(r.q1),fmt(r.med),fmt(r.q3),fmt(r.max)])])
 }else if(reportId===1){
  out.push([['Dataset','Intercept','Std. Error','Slope','Std. Error'],d.map(r=>[r.i,fmt(r.a),fmt(r.sa),fmt(r.b),fmt(r.sb)])])
  out.push([['Dataset','N','Residual SD','R²','Adjusted R²'],d.map(r=>[r.i,r.n,fmt(r.se),r.r2===null?'—':r.r2.toFixed(5),r.r2===null?'—':(1-(1-r.r2)*(r.n-1)/(r.n-2)).toFixed(5)])])
 }else if(reportId===2){
  out.push([['Dataset','Points','X start (%)','X end (%)','Area (kJ/m³)'],d.map(r=>[r.i,r.n,r.x[0],r.x.at(-1),fmt(r.area.at(-1))])])
  out.push(null,[['Strain (%)',...d.map(r=>series[r.i])],d[0].x.slice(1).map((x,j)=>[(x-10)+'–'+x,...d.map(r=>fmt(r.area[j+1]-r.area[j]))])])
 }else{
  out.push([['Dataset','Row','Strain (%)','Stress (kPa)','SD (kPa)'],d.map(r=>[r.i,r.peak+lo+1,r.x[r.peak],fmt(r.max),fmt(.045*r.max)])])
  out.push(null,[['Dataset','Source','Previous','Peak','Next'],d.map(r=>[r.i,keys[r.i]+(r.peak+lo+1),r.peak?fmt(r.y[r.peak-1]):'—',fmt(r.max),r.peak<r.n-1?fmt(r.y[r.peak+1]):'—'])])
 }
 return out
}
function miniPlot(d,section){
 let residual=reportId===1&&section===3,box=reportId===0,bars=reportId===3
 let YY=d.flatMap(r=>residual?r.res:reportId===2?r.area:reportId===1?[...r.y,...r.fit]:r.y)
 let max=Math.max(1,...YY),min=Math.min(0,...YY),step=Math.pow(10,Math.floor(Math.log10((max-min)/4)))
 step=[1,2,2.5,5,10].map(k=>k*step).find(n=>n>=(max-min)/5)
 let top=Math.ceil(max/step)*step,bottom=Math.floor(min/step)*step
 let x=n=>69+480*n/(hi-lo),y=n=>208-178*(n-bottom)/(top-bottom),tick=(u,v,t,anchor='middle')=>`<text x="${u}" y="${v}" text-anchor="${anchor}">${t}</text>`
 let plot=`<svg class="miniPlot" viewBox="0 0 577 263" role="img" aria-label="${sectionsFor()[section]}" font-size="13" fill="#263345"><rect x="69" y="30" width="480" height="178" stroke="#415065" fill="#fff"/>`
 for(let n=bottom;n<=top+1e-6;n+=step)plot+=pathIcon('M69 '+y(n)+'H549',residual&&Math.abs(n)<1e-8?'#687888':'#e2e7eb',1)+tick(61,y(n)+4,+n.toFixed(4),'end')
 if(!bars&&!box)for(let j=lo;j<=hi;j++)plot+=tick(x(j-lo),226,10*j)
 d.forEach((r,k)=>{
  let i=r.i,c=state.viz[0].palette[i],mid=69+(k+.5)*480/d.length
  let pt=(j,n)=>markSymbol(i,x(j),y(n),c,3.6,state.viz[0])
  plot+=`<g data-act="lab:result:${i}">`
  if(box||bars){
   plot+=tick(mid,228,series[i])
   if(bars)plot+=`<rect x="${mid-36}" width="72" y="${y(r.max)}" height="${208-y(r.max)}" fill="${c}" opacity=".85"/>`
   else plot+=pathIcon(`M${mid} ${y(r.min)}V${y(r.max)}M${mid-13} ${y(r.min)}h26M${mid-13} ${y(r.max)}h26`,c)+`<rect x="${mid-36}" width="72" y="${y(r.q3)}" height="${y(r.q1)-y(r.q3)}" fill="white"/><rect x="${mid-36}" width="72" y="${y(r.q3)}" height="${y(r.q1)-y(r.q3)}" stroke="${c}" stroke-width="2" fill="${c}" fill-opacity=".19"/>`+pathIcon(`M${mid-36} ${y(r.med)}h72`,c,2.6)
  }else{
   let values=reportId===2?r.area:residual?r.res:r.y
   plot+=pathIcon(`M${95+k*156} 13h25`,c,2)+tick(126+k*156,17,series[i],'start')
   if(!residual)plot+=`<polyline fill="none" stroke="${c}" stroke-width="2" points="${(reportId===2?r.area:r.fit).map((v,j)=>x(j)+','+y(v)).join(' ')}"/>`
   plot+=values.map((v,j)=>pt(j,v)).join('')
  }
  plot+='</g>'
 })
 return plot+`<text transform="translate(16 120) rotate(-90)" text-anchor="middle">${residual?'Residual (kPa)':reportId===2?'Area (kJ/m³)':'Stress (kPa)'}</text>${bars||box?'':tick(312,250,'Strain (%)')}</svg>`
}

function tabulate(data){
 let [head,rows]=data
 return `<div class="resultsWrap"><table class="resultTable"><thead><tr>${head.map(n=>'<th>'+n+'</th>').join('')}</tr></thead><tbody>${rows.map(([i,...nums])=>`<tr ${typeof i==='number'?'data-act="lab:result:'+i+'" class="'+(selected===i?'resSelected':'')+'"':''}><td>${typeof i==='number'?'<i style="background:'+state.viz[0].palette[i]+'"></i>'+series[i]:i}</td>${nums.map(n=>'<td>'+n+'</td>').join('')}</tr>`).join('')}</tbody></table></div>`
}
function report(){
 let records=included(),tables=resultsTables(records)
 let top=`<div class="labBar reportBar">${glyph('analysis')}<select aria-label="Analysis method" data-lab="method">${reportNames.map((t,i)=>`<option value="${i}" ${reportId===i?'selected':''}>${t}</option>`).join('')}</select>${split}${tool('lab:params','settings','Change parameters')+tool('lab:recalc','refresh','Recalculate report')+tool('lab:collapse','collapse','Expand or collapse report')}<div class="grow"></div>${tool('page:0','table','Source worksheet')+tool('lab:csv','dl','Export results CSV')}</div>`
 let sections=sectionsFor().map((n,i)=>{
  let b='report'+reportId+i
  return `<section id="rs${i}" class="resultSection">${btn('fold:'+b,folds[b]?'next':'down',n,'resultTitle',n)}${folds[b]?'':tables[i]?tabulate(tables[i]):miniPlot(records,i)}</section>`
 }).join('')
 return top+`<div class="reportPage"><div class="reportInner"><div class="resultName">${btn('lab:params','locked','Automatic recalculation')}<strong>${reportNames[reportId]}</strong><span class="grow"></span><small>${sheetReports[reportId]}</small></div><div class="sourceRef">${btn('page:0','link','Source range','','[Book1]Sheet1!('+records.map(r=>keys[r.i]).join(', ')+')')}<span>Rows ${lo+1}–${hi+1}</span><div class="grow"></div><span>Approved data</span></div>${sections}<div class="reportFoot">${['Values in kPa. Boxes span Q1 to Q3 with a median line and whiskers at the minimum and maximum.','Least squares, y = a + bx. Stress in kPa and strain in percentage points.','Area under the stress–strain curve. Strain is converted from percent to a fraction.','Highest measured stress in the selected range. The first occurrence is shown for ties.'][reportId]}</div></div></div>`+reportTabs()
}
function analysisInfo(){
 let range=(key,v)=>`<select data-lab="${key}" aria-label="${key==='lo'?'First row':'Last row'}">${state.data[0].map((_,j)=>`<option value="${j}" ${v===j?'selected':''} ${(key==='lo'?j>hi-2:j<lo+2)?'disabled':''}>${j+1}</option>`).join('')}</select>`
 let input=row('Worksheet','[Book1]Sheet1')+row('X','A · Strain (%)')+series.map((name,i)=>`<label class="yRange"><input data-lab="pick" type="checkbox" value="${i}" ${picked[i]?'checked':''}>${sw(i)} ${keys[i]} · ${name}</label>`).join('')
 let desc=[['Statistics','Sample'],['Model','y = a + bx'],['Method','Trapezoidal'],['Method','Maximum']][reportId]
 return head('Analysis Settings',btn('details','close','Hide inspector','hideSide'))+`<div class="grow scrollY">${group('Input Data',input)+group('Row Range',row('From',range('lo',lo))+row('To',range('hi',hi))+row('Points',hi-lo+1)+action('lab:all','Reset range','','btn wide'))+group('Output',row(...desc)+row('Decimals',`<select data-lab="precision" aria-label="Result decimals">${[1,2,3,4,5].map(n=>`<option ${n===precision?'selected':''}>${n}</option>`).join('')}</select>`)+row('Recalculate','Automatic')+(state.draft?btn('review','review','Review pending edit','pending','1 pending edit'):''))}</div><div class="inspectFoot">${action('lab:csv','Export results','dl','wide')}</div>`
}
function labAction(k,val){
 let i=Number(val)
 if(k==='col'){if(page===2){if(i)go('series:'+((i-1)>>1));return}return chooseCell(i,activeRow)}
 if(k==='ro'){let [c,j]=val.split('-').map(Number);if(page===2){activeCol=c;activeRow=j;page=0;render()}return chooseCell(c,j)}
 if(k==='columns'){page=0;details=true;if(innerWidth<940)tree=false;render();$('.columnPick select')?.focus();return}
 if(k==='labels'){labelRows=!labelRows;return render()}
 if(k==='comment')return edit('Column comment',commentAt(activeCol),s=>{state.columnComments??={};state.columnComments[activeCol]=s})
 if(k==='long')return edit('Long Name',colName(activeCol),s=>{state.columnNames??={};state.columnNames[activeCol]=s})
 if(k==='legend'){if(!v().legend)return mutate(()=>v().legend=true);return go('props:1')}
 if(k==='cursor'||k==='reader'){reader=k==='reader';mode='cursor';return render()}
 if(k==='clear'){focus=null;return render()}
 if(k==='style'){
  if(page===0){
   let target=[0,2,0,1,0,0][i]
   if(state.viz[target]&&[2,1,3].includes(i)){
    let old=fig;fig=target
    if(styleIndex()===i)return go('fig:'+target)
    fig=old
   }
   let next=structuredClone(state.viz[0]);next.hide=[];next.caption='Tensile response of polymer hydrogels.'
   page=2;fig=state.figs.length;mode='cursor';tab=0;dock=false;zoom=100
   return mutate(()=>{state.figs.push(['Line','Scatter','Line + symbol','Peak stress','Step','Spline'][i]+' plot');state.viz.push(next);setStyle(i)})
  }
  return mutate(()=>setStyle(i))
 }
 if(k==='report'){reportId=i;page=1;if(innerWidth<940)tree=details=false;return render()}
 if(k==='all'){lo=0;hi=10;return render()}
 if(k==='params'){details=true;if(innerWidth<940)tree=false;folds['Input Data']=folds['Row Range']=false;render();$('select[data-lab="lo"]')?.focus();return}
 if(k==='recalc'){render();return toast('Recalculated from approved measurements')}
 if(k==='section'){folds['report'+reportId+i]=false;if(innerWidth<940)tree=false;render();return $('#rs'+i).scrollIntoView({block:'start'})}
 if(k==='collapse'){let ids=sectionsFor().map((s,n)=>'report'+reportId+n),collapse=ids.every(n=>!folds[n]);ids.forEach(n=>folds[n]=collapse);return render()}
 if(k==='result'){
  if(reportId===3)return go('point:'+i+':'+(lo+calculateBook(i).peak))
  selected=i;let y=$('.reportPage').scrollTop;render();$('.reportPage').scrollTop=y;return
 }
 if(k==='csv'){
  let rows=resultsTables(included()).flatMap((t,j)=>t?[[sectionsFor()[j]],t[0],...t[1].map(([i,...nums])=>[typeof i==='number'?series[i]:i,...nums]),[]]:[])
  return download(sheetReports[reportId]+'.csv',new Blob(['\ufeff'+rows.map(r=>r.join(',')).join('\r\n')],{type:'text/csv'}))
 }
}
function setStyle(i){
 v().plot=i===1?'Scatter':i===3?'Bar':'Line + point'
 v().connect=i===4?'Step':i===5?'Spline':'Straight'
 v().points=i===2||i===1
}
document.addEventListener('change',e=>{
 let el=e.target,id=el.dataset.lab,i=Number(el.value)
 if(id==='col')return chooseCell(i,activeRow)
 if(id==='method')return labAction('report',el.value)
 if(id==='dec')return mutate(()=>{state.colDigits??={};if(el.value==='Auto')delete state.colDigits[activeCol];else state.colDigits[activeCol]=i})
 if(id==='pick'){
  if(!el.checked&&picked.filter(Boolean).length===1){el.checked=true;return toast('Keep at least one input series')}
  picked[i]=el.checked
  if(!picked[selected])selected=picked.indexOf(true)
 }else if(id==='lo')lo=i
 else if(id==='hi')hi=i
 else if(id==='precision')precision=i
 else if(el.id==='formulaValue'&&activeCol%2){
  let cell=$('[data-cell="'+((activeCol-1)/2)+'-'+activeRow+'"]')
  cell.value=el.value;cell.dispatchEvent(new Event('change',{bubbles:true}));return
 }else return
 render()
})
document.addEventListener('focusin',e=>{
 if(!e.target.dataset.cell)return
 let [i,j]=e.target.dataset.cell.split('-').map(Number)
 chooseCell(i*2+1,j)
 if(e.target.value!==String(vals(true)[i][j]))e.target.value=vals(true)[i][j]
})
document.addEventListener('keydown',e=>{
 if(e.target.id==='formulaValue'&&e.key==='Enter')e.target.blur()
 if(!e.target.dataset.cell||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return
 e.preventDefault()
 let [i,j]=e.target.dataset.cell.split('-').map(Number)
 let key=e.key
 if(key==='ArrowUp')j--;if(key==='ArrowDown')j++;if(key==='ArrowLeft')i--;if(key==='ArrowRight')i++
 let el=$('[data-cell="'+i+'-'+j+'"]')
 if(el){el.focus();el.select()}
})

document.addEventListener('focusout',e=>{
 let t=e.target
 if(!t.dataset.cell||!t.isConnected||t.value==='')return
 let [i,j]=t.dataset.cell.split('-').map(Number)
 if(+t.value===vals(true)[i][j])t.value=colFormat(2*i+1,+t.value)
})
