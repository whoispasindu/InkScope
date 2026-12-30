let latexEditor=null, visual=false, paperZoom=100, splitAt=49, autoBuild=true, buildTimer, sourcePos=1, sourceTop=0, previewTop=0, buildMessage=''
const texSafe=t=>String(t).replace(/[&%$#_{}]/g,'\\$&')
function linkedParts(){
 const data=state.data.map((a,i)=>texSafe(series[i])+' & '+Math.max(...a)+' kPa \\\\').join('\n')
 const figs=state.figs.map((_,i)=>['\\begin{figure}[ht]','  \\centering','  \\includegraphics[width=\\linewidth]{fig'+(i+1)+'.png}','  \\caption{'+texSafe(caption(i).split('</b>')[1].trim().replaceAll('&amp;','&').replaceAll('&lt;','<').replaceAll('&gt;','>'))+'}','  \\label{fig:gel'+(i+1)+'}','\\end{figure}'].join('\n'))
 const bibliography=state.cites.length?['\\begin{thebibliography}{9}',...state.cites.map(i=>'\\bibitem{'+refs[i][2]+'} '+texSafe(refs[i][0]+'. '+refs[i][1])),'\\end{thebibliography}'].join('\n'):''
 return {data,figs,bibliography,values:prose(),citations:state.cites.map(i=>'\\cite{'+refs[i][2]+'}').join(' ')}
}
function starter(p){
 return ['\\documentclass[11pt]{article}','\\usepackage{graphicx}','\\usepackage{amsmath}','','\\title{Tensile response of polymer hydrogels}','\\author{Materials Research Group}','\\date{}','','\\begin{document}','\\maketitle','','\\begin{abstract}','We compare the tensile response of three hydrogels prepared at different polymer concentrations. Peak stress increased with polymer content.','\\end{abstract}','','\\section{Results}',p.values,texSafe(state.note),p.citations,...p.figs,'','\\begin{table}[ht]','  \\centering','  \\caption{Peak stress by formulation.}','  \\begin{tabular}{lr}',p.data,'  \\end{tabular}','\\end{table}',p.bibliography,'','\\end{document}'].filter((x,i)=>x||![17,18].includes(i)).join('\n').replace('\\begin{figure}', '\n\\begin{figure}')
}
function tex(){
 let p=linkedParts()
 if(!state.paper)return starter(p)
 let {source,parts:prev}=state.paper
 if(JSON.stringify(prev)===JSON.stringify(p))return source
 function swap(a,b,mark){
  if(a===b)return
  if(a&&source.includes(a))source=source.replace(a,()=>b)
  else if(!a&&b&&source.includes(mark))source=source.replace(mark,()=>b+'\n'+mark)
 }
 for(let key of ['values','data','bibliography','citations'])swap(prev[key],p[key],key==='citations'?'\\begin{figure}':'\\end{document}')
 p.figs.forEach((f,i)=>swap(prev.figs[i]?.split('\n')[3],prev.figs[i]?f.split('\n')[3]:f,'\\begin{table}'))
 return source
}
function outlineRows(src){
 let list=[]
 src.split('\n').forEach((s,i)=>{
  let sec=s.match(/\\(subsection|section)\*?\{(.+)\}/)
  if(sec)list.push([i+1,sec[2],sec[1]==='section'?'down':'next',sec[1]==='section'?0:1])
  if(s.includes('\\begin{abstract}'))list.push([i+1,'Abstract','next',0])
  if(s.includes('\\begin{thebibliography}'))list.push([i+1,'References','lib',0])
  let f=s.match(/\\includegraphics.*\{fig(\d+)\.png\}/)
  if(f)list.push([i+1,'Figure '+f[1],'fig',1])
  if(s.includes('\\begin{table}'))list.push([i+1,'Table 1','table',1])
 })
 return list.map(([n,title,k,d])=>leaf(title,k,'ms:line:'+n,d)).join('')
}
function manuscriptTree(x){
 return head('File tree',btn('out:tex','dl','Download main.tex')+x)+`<div class="tree files">${leaf('main.tex','write','ms:line:1',0,true)}${branch('Figures','folder','generated',state.figs.map((n,i)=>leaf('fig'+(i+1)+'.png',ficon(i),'fig:'+i,1)).join(''))}${leaf('References','lib','page:4',0)}</div>`+head('File outline',btn('fold:sections',folds.sections?'down':'collapse','Toggle file outline'))+`<div class="tree outlines ${folds.sections?'folded':''}">${outlineRows(tex())}</div>`
}
function writer(){
 let source=viewMode!=='Preview',pdf=viewMode!=='Source'
 let key=(k,icon,label,words='',cls='')=>btn('ms:'+k,icon,label,cls,words)
 return `<div class="paperSpace" style="--cut:${splitAt}%;--scale:${paperZoom/100}">
 ${source?`<section class="editorSide">
 <div class="msRow tabsEdit"><div class="toggleEd">${key('code','','Code Editor','Code Editor',visual?'':'selectedEd')}${key('visual','','Visual Editor','Visual Editor',visual?'selectedEd':'')}</div><div class="grow"></div>${key('find','search','Find in source')}${key(pdf?'source':'split',pdf?'expand':'split',pdf?'Editor only':'Split view')}</div>
 <div class="msRow styleEd">${key('bold','','Bold','<b>B</b>')}${key('italic','','Italic','<i>I</i>')}<span></span>${key('heading','text','Insert section')}${key('equation','sigma','Insert equation')}${key('image','fig','Insert figure')}${key('citation','lib','Cite a reference','Cite')}<div class="grow"></div>${key('format','pen','Editing mode',visual?'Visual':'Editing','editState')}</div>
 ${visual?'<div class="visualPage"></div>':'<div id="latex"></div>'}
 </section>`:''}
 ${source&&pdf?`<div class="cross" title="Drag to resize"><div>${key('toSource','next','Go to source')}${key('toPdf','next','Go to preview')}</div></div>`:''}
 ${pdf?`<section class="pdfSide">
 <div class="msRow pdfHead"><div class="compilePair">${key('compile','','Recompile','Recompile')}${key('options','down','Recompile options')}</div>${key('logs','write','Compilation log','','logBtn')}${key('print','dl','Print or save as PDF')}<div class="grow"></div>${key(source?'pdf':'split',source?'expand':'split',source?'Preview only':'Split view')}</div>
 <div class="msRow pdfNav">${key('prev','collapse','Previous page')}${key('next','down','Next page')}<label><input id="currentSheet" aria-label="Page number" value="1"> / <span id="sheetCount"></span></label><div class="grow"></div>${key('smaller','minus','Zoom out')}${key('zoom','','Reset zoom',paperZoom+'%','zPercent')}${key('bigger','plus','Zoom in')}<span></span>${key('zoom','fit','Fit width')}</div>
 <div class="paperScroll"></div></section>`:''}</div>`
}
function inlineTex(s){
 return esc(s).replace(/\\([&%$#_{}])/g,'$1')
 .replace(/\\textbf\{([^{}]*)\}/g,'<b>$1</b>').replace(/\\(?:emph|textit)\{([^{}]*)\}/g,'<i>$1</i>')
 .replace(/\\cite\{([^{}]+)\}/g,(_,key)=>'['+(state.cites.findIndex(i=>refs[i][2]===key)+1||'?')+']')
 .replace(/\$([^$]+)\$/g,(_,s)=>'<i>'+s.replace(/\\sigma/g,'σ').replace(/\\epsilon/g,'ε').replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g,'$1/$2').replace(/\^(\w)/g,'<sup>$1</sup>')+'</i>')
}
function typeset(src,editable=false){
 let lines=src.split('\n'),pages=[''],headings=0,nfig=0,table=false,abstract=false,inside=false,number=0
 const block=(tag,n,html,css='')=>`<${tag} data-ln="${n}" class="${css}">${html}</${tag}>`
 const write=s=>pages[pages.length-1]+=s
 function field(raw,n){
  if(editable)return `<span contenteditable="plaintext-only" data-field="${n}" role="textbox" aria-label="Edit line ${n}">${esc(raw)}</span>`
  if(raw===prose())return 'Peak stresses for gels A, B and C were '+state.data.map((d,i)=>(i===2?'and ':'')+`<span class="refVal" title="View measurement" data-act="point:${i}:${d.indexOf(Math.max(...d))}">${Math.max(...d)}</span>`).join(', ')+' kPa, respectively.'
  return inlineTex(raw)
 }
 let title=[],seen=false
 for(let [j,s] of lines.entries()){
  let n=j+1,t=s.trim(),m=t.match(/^\\(title|author|date|subsection|section|caption)\*?\{(.*)\}$/)
  if(!t||t.startsWith('%'))continue
  if(m&&['title','author','date'].includes(m[1])){if(m[2])title.push(block(m[1]==='title'?'h1':'div',n,field(m[2],n),'byline'));continue}
  if(t==='\\begin{document}'){inside=true;continue}
  if(t==='\\end{document}')break
  if(!inside&&src.includes('\\begin{document}'))continue
  if(t==='\\maketitle'){write(title.join(''));continue}
  if(t==='\\begin{abstract}'){abstract=true;write(block('h4',n,'Abstract'));continue}
  if(t==='\\end{abstract}'){abstract=false;continue}
  if(m&&m[1]==='section'){write(block('h2',n,++headings+' &ensp;'+field(m[2],n)));continue}
  if(m&&m[1]==='subsection'){write(block('h3',n,field(m[2],n)));continue}
  if(t.startsWith('\\begin{table}')){table=true;continue}
  if(t.startsWith('\\end{table}')){table=false;continue}
  if(t.startsWith('\\newpage')||t.startsWith('\\clearpage')){pages.push('');seen=false;continue}
  let graph=t.match(/\\includegraphics.*\{fig(\d+)\.png\}/)
  if(graph){
   if(seen)pages.push('')
   nfig++;seen=true
   let idx=Number(graph[1])-1
   write(block('div',n,state.figs[idx]?`<div data-act="fig:${idx}" title="Edit graph">${chart(idx,false)}</div>`:'Figure unavailable','printFig'))
   continue
  }
  if(m&&m[1]==='caption'){write(block('p',n,'<b>'+(table?'Table 1':'Figure '+nfig)+'.</b> '+field(m[2],n),'cap'));continue}
  if(t.startsWith('\\begin{thebibliography}')){write(block('h2',n,'References'));continue}
  if(t.startsWith('\\bibitem')){write(block('p',n,'['+(++number)+'] '+inlineTex(t.replace(/^\\bibitem\{[^}]+\}\s*/,'')),'bibText'));continue}
  if(table&&t.includes('&')){write(block('div',n,t.replace(/\\\\$/,'').split('&').map(v=>'<span>'+inlineTex(v)+'</span>').join(''),'tabPair'));continue}
  if(/^\\(begin|end|usepackage|documentclass|label|centering|bibliography|noindent|vspace)/.test(t))continue
  write(block('p',n,field(s,n),abstract?'abstract':''))
 }
 return pages.map((body,i)=>`<article class="sheetText">${body}<div class="pageno">${i+1}</div></article>`).join('')
}

function rememberSource(source){
 if(!buildTimer){hist.push(structuredClone(state));if(hist.length>100)hist.shift()}
 future=[]
 state.paper={source,parts:linkedParts()}
 try{localStorage.setItem('latticeV3',JSON.stringify(state))}catch{toast('Changes are available for this session.')}
 if($('.undoPair button'))$('.undoPair button').disabled=false
 if($('.outlines'))$('.outlines').innerHTML=outlineRows(source)
 clearTimeout(buildTimer)
 buildTimer=setTimeout(()=>{buildTimer=null;if(autoBuild&&page===3)compilePaper()},360)
 if(!autoBuild)$('.compilePair')?.classList.add('pending')
}
function compilePaper(explicit=false){
 let area=$('.paperScroll')
 if(!area)return
 const src=tex()
 let stack=[],braces=0
 buildMessage=''
 src.split('\n').forEach((s,i)=>{
  let text=s.replace(/(?<!\\)%.*/,'')
  for(let token of text.matchAll(/\\(begin|end)\{([\w*]+)\}/g)){
   if(token[1]==='begin')stack.push(token[2])
   else if(stack.pop()!==token[2])buildMessage='Unexpected '+token[0]+' on line '+(i+1)
  }
  braces+=(text.match(/(?<!\\)\{/g)||[]).length-(text.match(/(?<!\\)\}/g)||[]).length
 })
 if(!buildMessage&&stack.length)buildMessage='Missing \\end{'+stack.pop()+'}'
 if(!buildMessage&&braces)buildMessage='Unbalanced braces in main.tex'
 let top=area.scrollTop
 if(!buildMessage||!area.childNodes.length)area.innerHTML=typeset(src)
 area.scrollTop=top
 $('.logBtn').classList.toggle('bad',!!buildMessage)
 $('.compilePair').classList.remove('pending')
 $('#sheetCount').textContent=area.childElementCount
 sheetScroll()
 if(explicit)toast(buildMessage||'Preview updated')
}
function sheetScroll(){
 let area=$('.paperScroll')
 if(!area)return
 previewTop=area.scrollTop
 let pages=[...area.children],index=pages.findLastIndex(p=>p.offsetTop<=area.scrollTop+area.clientHeight*.35)
 if(document.activeElement!==$('#currentSheet'))$('#currentSheet').value=Math.max(1,index+1)
}
function pageTo(n){
 let area=$('.paperScroll'),i=Math.max(1,Math.min(area.childElementCount,Math.round(Number(n))||1))
 $('#currentSheet').value=i
 area.scrollTop=area.children[i-1].offsetTop-12
}
function startPaper(){
 if($('#latex')){
  latexEditor=mountLatex($('#latex'),tex(),rememberSource,n=>sourcePos=n)
  let ed=latexEditor.view
  let line=ed.state.doc.line(Math.min(ed.state.doc.lines,sourcePos))
  ed.dispatch({selection:{anchor:line.from}})
  if(sourceTop)requestAnimationFrame(()=>ed.scrollDOM.scrollTop=sourceTop)
 }
 if($('.visualPage')){
  let p=$('.visualPage')
  p.innerHTML=typeset(tex(),true)
  p.oninput=e=>{
   let target=e.target.closest('[data-field]')
   if(!target)return
   let n=Number(target.dataset.field)-1,lines=tex().split('\n'),val=target.textContent.replace(/\n/g,' ')
   lines[n]=/^\\(?:title|author|date|section|subsection|caption)\*?\{/.test(lines[n].trim())?lines[n].replace(/\{.*\}/,()=>'{'+val+'}'):val
   rememberSource(lines.join('\n'))
  }
  p.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()}
  p.onfocusin=e=>{if(e.target.dataset.field)sourcePos=Number(e.target.dataset.field)}
 }
 if($('.paperScroll')){
  compilePaper()
  $('.paperScroll').scrollTop=previewTop
  $('.paperScroll').onscroll=sheetScroll
  $('#currentSheet').onchange=e=>pageTo(e.target.value)
  $('#currentSheet').onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
  $('.paperScroll').ondblclick=e=>{let n=e.target.closest('[data-ln]')?.dataset.ln;if(n)gotoLine(+n)}
 }
}
function gotoLine(n){
 if(innerWidth<940&&tree){tree=false;render()}
 if(viewMode==='Preview'){viewMode='Split';render()}
 sourcePos=n
 if(visual){
  let el=$('.visualPage [data-ln="'+n+'"]')
  if(el){el.scrollIntoView({block:'center'});el.querySelector('[data-field]')?.focus()}else $('.visualPage').scrollTop=0
 }else latexEditor.jump(n)
}
function manuscriptAction(k,i){
 if(k==='line'){gotoLine(i);return}
 if(['source','pdf','split'].includes(k)){viewMode={source:'Source',pdf:'Preview',split:'Split'}[k];return render()}
 if(['code','visual','format'].includes(k)){visual=k==='format'?!visual:k==='visual';return render()}
 if(k==='toPdf'){
  let items=[...document.querySelectorAll('.paperScroll [data-ln]')].sort((a,b)=>Math.abs(+a.dataset.ln-sourcePos)-Math.abs(+b.dataset.ln-sourcePos))
  items[0]?.scrollIntoView({block:'center'})
  items[0]?.animate([{background:'#ffe89c'}, {background:'transparent'}],{duration:1200})
  return
 }
 if(k==='toSource'){
  let box=$('.paperScroll').getBoundingClientRect(),items=[...document.querySelectorAll('.paperScroll [data-ln]')]
  let match=items.find(el=>el.getBoundingClientRect().bottom>box.top+15)
  return gotoLine(Number(match?.dataset.ln||1))
 }
 if(k==='compile')return compilePaper(true)
 if(k==='options')return pop('Recompile options','<p>Refresh the preview as you edit main.tex, or recompile manually with ⌘ Enter / Ctrl Enter.</p>'+jump('ms:auto',autoBuild?'check':'time','Auto compile',autoBuild?'On · Click to switch off':'Off · Click to switch on'))
 if(k==='auto'){autoBuild=!autoBuild;modal.close();if(autoBuild)compilePaper();return toast('Auto compile '+(autoBuild?'on':'off'))}
 if(k==='logs')return pop('Compilation log','<p>'+esc(buildMessage||'No unmatched environments or braces detected.')+'</p><small>This local preview supports the sample article, basic formatting and linked figures. Export main.tex to compile with a full LaTeX engine.</small>',action('out:tex','Download main.tex','dl'))
 if(k==='print'){compilePaper();if(buildMessage)return toast(buildMessage);return window.print()}
 if(k==='prev'||k==='next')return pageTo(+$('#currentSheet').value+(k==='next'?1:-1))
 if(['smaller','bigger','zoom'].includes(k)){
  paperZoom=k==='zoom'?100:Math.min(200,Math.max(60,paperZoom+(k==='bigger'?10:-10)))
  $('.paperSpace').style.setProperty('--scale',paperZoom/100)
  $('.zPercent').textContent=paperZoom+'%'
  return
 }
 if(k==='citation')return pop('Cite a reference',refs.map(([title,by,key],i)=>libList[i].trash?'':jump('cite:'+i,state.cites.includes(i)?'check':'plus',title,(state.cites.includes(i)?'Remove':'Add')+' · '+key)).join(''),action('page:4','Open library','lib'))
 if(k==='image')return pop('Insert figure',state.figs.map((s,i)=>jump('ms:insert:'+i,'fig',esc(s),'fig'+(i+1)+'.png')).join(''))
 if(k==='insert')modal.close()
 if(visual){visual=false;render();gotoLine(sourcePos)}
 if(k==='find')return latexEditor.search()
 let formats={bold:['\\textbf{','}','bold text'],italic:['\\textit{','}','italic text'],heading:['\n\\section{','}\n','Section title'],equation:['$','$','\\sigma = \\frac{F}{A}'],insert:['\n'+(linkedParts().figs[i]||'')+'\n','','']}
 if(formats[k])latexEditor.wrap(...formats[k])
}
document.addEventListener('keydown',e=>{
 if(page!==3||modal.open||!(e.metaKey||e.ctrlKey))return
 let k=e.key.toLowerCase()
 if(k==='enter'){e.preventDefault();if(viewMode==='Source'){viewMode='Split';render()}compilePaper(true)}
 if((k==='b'||k==='i')&&latexEditor){e.preventDefault();manuscriptAction(k==='b'?'bold':'italic')}
},true)
document.addEventListener('pointerdown',e=>{
 let el=e.target
 if(!el.matches('.cross'))return
 e.preventDefault()
 el.setPointerCapture(e.pointerId)
 el.onpointermove=ev=>{
  if(!el.hasPointerCapture(ev.pointerId))return
  let box=$('.paperSpace').getBoundingClientRect()
  let min=Math.min(48,30000/box.width)
  splitAt=Math.max(min,Math.min(100-min,100*(ev.clientX-box.left)/box.width))
  $('.paperSpace').style.setProperty('--cut',splitAt+'%')
 }
})
