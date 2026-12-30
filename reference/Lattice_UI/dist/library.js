const extended=[["Hydrogel: Preparation, characterization, and applications: A review","Ahmed","J. Advanced Research",2015],["Hydrogels in biology and medicine: From molecular principles to bionanotechnology","Peppas et al.","Advanced Materials",2006],["Hydrogels in drug delivery: Progress and challenges","Hoare & Kohane","Polymer",2008],["Designing hydrogels for controlled drug delivery","Li & Mooney","Nature Reviews Materials",2016],["Hydrogels for biomedical applications","Hoffman","Adv. Drug Delivery Reviews",2002],["A practical guide to hydrogels for cell culture","Caliari & Burdick","Nature Methods",2016],["Hydrogels as extracellular matrix mimics for 3D cell culture","Tibbitt & Anseth","Biotechnology and Bioengineering",2009],["Multi-scale multi-mechanism design of tough hydrogels: building dissipation into stretchy networks","Zhao","Soft Matter",2014],["Ionic skin","Sun et al.","Advanced Materials",2014],["Stretchable, transparent, ionic conductors","Keplinger et al.","Science",2013],["Hydrogel ionotronics","Yang & Suo","Nature Reviews Materials",2018],["Anti-fatigue-fracture hydrogels","Lin et al.","Science Advances",2019]],idList=["10.1038/nature11409","10.1002/adma.200304907","10.1016/s0142-9612(03)00340-5","10.1038/nmat4463","10.1002/adma.200800534","10.1073/pnas.1903019116","10.1002/adma.201504152","10.1039/c8cs00595h","10.1038/ncomms12028","10.1126/science.aah6362","10.1016/j.jare.2013.07.006","10.1002/adma.200501612","10.1016/j.polymer.2008.01.027","10.1038/natrevmats.2016.71","10.1016/s0169-409x(01)00239-3","10.1038/nmeth.3839","10.1002/bit.22361","10.1039/c3sm52272e","10.1002/adma.201403441","10.1126/science.1240228","10.1038/s41578-018-0018-7","10.1126/sciadv.aau8528"],authorList=["Jeong-Yun Sun; Xuanhe Zhao; Widusha R K Illeperuma; Ovijit Chaudhuri; Kyu Hwan Oh; David J Mooney; Joost J Vlassak; Zhigang Suo","Jian Ping Gong; Yoshinori Katsuyama; Takayuki Kurokawa; Yoshihito Osada","Jeanie L Drury; David J Mooney","Hyunwoo Yuk; Teng Zhang; Shaoting Lin; German Alberto Parada; Xuanhe Zhao","Paul Calvert","Shaoting Lin; Ji Liu; Xinyue Liu; Xuanhe Zhao","Shaoting Lin; Hyunwoo Yuk; Teng Zhang; German Alberto Parada; Hyunwoo Koo; Cunjiang Yu; Xuanhe Zhao","Hyunwoo Yuk; Baoyang Lu; Xuanhe Zhao","Hyunwoo Yuk; Teng Zhang; German Alberto Parada; Xinyue Liu; Xuanhe Zhao","J Li; A D Celiz; J Yang; Q Yang; I Wamala; W Whyte; B R Seo; N V Vasilyev; J J Vlassak; Z Suo; D J Mooney","Enas M Ahmed","Nicholas A. Peppas; J. Zach Hilt; Ali Khademhosseini; Robert Langer","Todd R. Hoare; Daniel S. Kohane","Jianyu Li; David J Mooney","Allan S Hoffman","Steven R Caliari; Jason A Burdick","Mark W Tibbitt; Kristi S Anseth","Xuanhe Zhao","Jeong-Yun Sun; Christoph Keplinger; George M Whitesides; Zhigang Suo","Christoph Keplinger; Jeong-Yun Sun; Choon Chiang Foo; Philipp Rothemund; George M Whitesides; Zhigang Suo","Canhui Yang; Zhigang Suo","Shaoting Lin; Xinyue Liu; Ji Liu; Hyunwoo Yuk; Hyun-Chae Loh; German A Parada; Charles Settens; Jake Song; Admir Masic; Gareth H McKinley; Xuanhe Zhao"]

let baseBooks=[],libList=[],libIds=[],libFilter='all',tagQuery='',tagChoice='',orderBy='',orderDir=1,detailPage='Info',expanded=new Set(),openAuthors=false
const defaultCollections=['Hydrogel mechanics','Tissue engineering','Soft electronics','Drug delivery','Reviews']
const tagPalette={'Hydrogels':'#0a86f6','Mechanics':'#9261de','Tissue engineering':'#19ab79','Electronics':'#ed9135','Adhesion':'#ee596c','Drug delivery':'#2faebe','Review':'#6c76cc','Fatigue':'#d2519b'}
const libFolders=()=>[...defaultCollections,...(state.libFolders||[])]
const citationKey=(by,year,i)=>((by.match(/[a-z]+/i)||['Ref'])[0]+year).replace(/[^\w]/g,'')+(i===21?'b':'')
function initLibrary(){
 Object.assign(icons,{
  clip:'M20 11 11 20a5.5 5.5 0 0 1-8-8l9-9a4 4 0 0 1 6 6L9.4 17a2 2 0 0 1-3-3l8-8',
  article:'M4 4h16v16H4zM7 8h10M7 11h4v5H7zM14 11h3M14 14h3M14 17h3',
  newfolder:'M3 18V6q0-2 2-2h5l2 3h7q2 0 2 2v4M3 18q0 2 2 2h8M2 10h19M18 15v7M14.5 18.5h7',
  noteLib:'M3 5q0-2 2-2h14q2 0 2 2v10l-6 6H5q-2 0-2-2zM15 21v-6h6M7 8h10M7 12h5',
  archive:'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7',
  points:'M5 12h.5m6.5 0h.5m6.5 0h.5M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  external:'M14 3h7v7M21 3 10 14M10 5H4v15h15v-6',quote:'M4 6h6v7q0 3-5 5l-1-2q3-1 3-4H4zM14 6h6v7q0 3-5 5l-1-2q3-1 3-4h-3z',
  abstracts:'M4 5h16M4 10h16M4 15h16M4 20h9',filter:'M3 5h18M6 12h12M9 19h6',
  rowList:'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11'
 })
 refs[2][0]='Hydrogels for tissue engineering: scaffold design variables and applications'
 let nums=['489|7414|133–136','15|14|1155–1158','24|24|4337–4351','15|2|190–196','21|7|743–756','116|21|10244–10249','28|22|4497–4505','48|6|1642–1667','7||12028','357|6349|378–381','6|2|105–121','18|11|1345–1360','49|8|1993–2007','1|12|16071','54|1|3–12','13|5|405–414','103|4|655–663','10|5|672–687','26|45|7608–7614','341|6149|984–987','3||125–142','5|1|eaau8528']
 let seed=[...refs.map(([t,a,key])=>[t,...a.split(' · '),key]),...extended]
 baseBooks=seed.map(([title,by,pub,year,key],i)=>{
  let group=[0,0,1,0,4,0,2,2,0,1,4,4,3,3,1,1,1,0,2,2,2,0][i]
  let collections=[group]
  if([7,12,13,14,17,20].includes(i))collections.push(4)
  if(i===8)collections.push(2)
  let tags=['Hydrogels',...collections.map(j=>['Mechanics','Tissue engineering','Electronics','Drug delivery','Review'][j])]
  if([3,8,9].includes(i))tags.push('Adhesion')
  if([5,21].includes(i))tags.push('Fatigue')
  let [volume,issue,pages]=nums[i].split('|')
  return {title,by,pub,year:String(year),key:key||citationKey(by,year,i),doi:idList[i],authors:authorList[i],volume,issue,pages,collections,tags,type:'Journal Article',summary:i===0?'A hydrogel made from alginate and polyacrylamide combines two polymer networks. Reversible bonds dissipate energy while the second network keeps a crack from opening further.':'',note:({0:'Compare the reported stretch at rupture with the strain range in Figure 1.',3:'Check the substrate preparation before comparing adhesion data.',5:'Separate cyclic loading results from single-pull measurements.',9:'Review the wet adhesion test setup.',15:'Compare the stiffness ranges used for cell culture.'})[i]||''}
 })
}
function syncLibrary(){
 libList=state.books||baseBooks
 refs.splice(0,refs.length,...libList.map(r=>[r.title,[r.by,r.pub,r.year].join(' · '),r.key]))
 if(libFilter.startsWith('c')&&/^c\d+$/.test(libFilter)&&!libFolders()[+libFilter.slice(1)])libFilter='all'
 libIds=filteredBooks()
 if(!libIds.includes(bib))bib=libIds[0]??-1
}
function bookEdit(f){mutate(()=>{state.books??=structuredClone(baseBooks);f(state.books)})}
const libNote=i=>state.bibnotes?.[i]??libList[i]?.note??''
function within(i,f){
 let r=libList[i]
 if(f==='trash')return !!r.trash
 if(r.trash)return false
 if(f==='all')return true
 if(f==='cited')return state.cites.includes(i)
 if(f==='uncited')return !state.cites.includes(i)
 if(f==='unfiled')return !r.collections.length
 return r.collections.includes(+f.slice(1))
}
function filteredBooks(){
 let q=libraryTerm.trim().toLowerCase()
 let ids=libList.map((r,i)=>i).filter(i=>{
  let r=libList[i]
  return within(i,libFilter)&&(!tagChoice||r.tags.includes(tagChoice))&&(!q||[r.title,r.by,r.authors,r.pub,r.year,r.key,r.doi,libNote(i),...r.tags].join(' ').toLowerCase().includes(q))
 })
 if(orderBy)ids.sort((a,b)=>libList[a][orderBy].localeCompare(libList[b][orderBy],undefined,{numeric:true})*orderDir)
 return ids
}
function bookTags(){return [...new Set(libList.filter(r=>!r.trash).flatMap(r=>r.tags))].sort((a,b)=>a.localeCompare(b))}
const tagDot=t=>`<i class="tagDot" style="background:${Object.hasOwn(tagPalette,t)?tagPalette[t]:'#8492a5'}"></i>`
function libTagRows(){
 return bookTags().map((t,i)=>t.toLowerCase().includes(tagQuery.toLowerCase())?btn('lb:tag:'+i,'',t,tagChoice===t?'tagOn':'',tagDot(t)+'<span class="truncate">'+esc(t)+'</span>'):'').join('')||'<small>No tags found</small>'
}
function libraryTree(x){
 let entry=(f,k,name,cls='')=>{
  let count=libList.reduce((sum,r,i)=>sum+Number(within(i,f)),0)
  return btn('lb:view:'+f,'',name,cls+(libFilter===f?' libPicked':''),glyph(k,17)+`<span class="truncate">${esc(name)}</span><small>${count||''}</small>`)
 }
 return head('Collections',btn('lb:folder','newfolder','New collection')+x)+`<div class="libNav grow">
 <div class="rootLib">${btn('fold:libroot',folds.libroot?'next':'down','Toggle collections')}${entry('all','lib','My Library','rootLink')}</div>
 ${folds.libroot?'':libFolders().map((name,i)=>entry('c'+i,'folder',name,'childLib')).join('')}
 <div class="dividerLib"></div>
 ${entry('cited','quote','Cited in paper')}${entry('uncited','write','Uncited')}${entry('unfiled','archive','Unfiled Items')}${entry('trash','trash','Trash')}</div>
 <div class="libTags">${head('Tags',(tagChoice?action('lb:cleartag','Clear'):'')+btn('fold:libtags',folds.libtags?'down':'collapse','Toggle tag selector'))}
 ${folds.libtags?'':`<div id="tagSelector">${libTagRows()}</div><label class="libSearch">${ic('search',15)}<input type="search" aria-label="Filter tags" id="tagFilter" placeholder="Filter tags" value="${esc(tagQuery)}"></label>`}</div>`
}
const libColumns={title:'Title',by:'Creator',year:'Year',pub:'Publication',key:'Citation Key'}
let activeCols=new Set(['title','by','year','pub'])
function bibRows(){
 if(!libIds.length)return `<div class="noBooks">${ic('book',35)}<b>${libraryTerm||tagChoice?'No matching items':'No items here'}</b>${libraryTerm||tagChoice?action('lb:clear','Clear filters'):libFilter==='trash'?'':action('lb:new','New item','plus')}</div>`
 return libIds.map(i=>{
  let r=libList[i],note=libNote(i),inside=!!(note||r.pdf),opened=expanded.has(i)
  return `<div role="row" tabindex="${i===bib?0:-1}" aria-selected="${i===bib}" class="refRow ${bib===i?'activeRef':''}" data-act="lb:item:${i}" data-book="${i}">
  <div role="cell" class="r-title" title="${esc(r.title)}">${inside?btn('lb:more:'+i,opened?'down':'next','Show notes and attachments for '+r.key):'<i></i>'}${glyph(r.type==='Book'?'book':'article',16)}<span class="truncate">${esc(r.title)}</span></div>
  ${Object.keys(libColumns).filter(k=>k!=='title'&&activeCols.has(k)).map(k=>`<div role="cell" title="${esc(r[k])}" class="r-${k} truncate">${esc(r[k])}</div>`).join('')}
  <div role="cell" class="r-extra">${r.pdf?ic('clip',14):state.cites.includes(i)?ic('quote',14):note?ic('noteLib',14):''}</div></div>${opened?(note?btn('lb:note:'+i,'noteLib','Open note','libChild','<span class="truncate">'+esc(note)+'</span>'):'')+(r.pdf?btn('lb:read:'+i,'clip','Download PDF','libChild','<span class="truncate">'+esc(r.pdf.name)+'</span>'):''):''}`
 }).join('')
}
function countBooks(){return libIds.length+(libIds.length===1?' item':' items')+(tagChoice?'  ·  '+tagChoice:'')}
function bibPane(){
 let cols=Object.keys(libColumns).filter(k=>activeCols.has(k))
 return `<div class="libBar">${btn('lb:new','plus','New item','libNew','New Item')}<span class="sep"></span>${btn('lb:note','noteLib','Add or edit note')+btn('lb:attach','clip','Attach PDF')+btn('lb:copy','quote','Copy citation')}<div class="grow"></div><label class="libSearch">${ic('search',16)}<input id="filter" type="search" placeholder="Search library" aria-label="Search library" value="${esc(libraryTerm)}"></label>${btn('lb:columns','settings','Choose columns')}</div>
 <div class="libraryGrid" role="table" aria-label="References" style="--refcols:minmax(0,1fr) ${cols.slice(1).map(k=>'var(--'+k+')').join(' ')} 30px">
 <div class="refHeader" role="row">${cols.map(k=>btn('lb:sort:'+k,'','Sort by '+libColumns[k],'r-'+k,libColumns[k]+(orderBy===k?ic(orderDir===1?'collapse':'down',13):''))).join('')}<div class="r-extra">${ic('clip',14)}</div></div>
 <div class="refBody" id="records" role="rowgroup">${bibRows()}</div></div>
 <div class="libCount"><span id="refCount">${esc(countBooks())}</span><div class="grow"></div>${btn('lb:view:cited','quote','Show cited items','',state.cites.length+' cited')}</div>`
}

let inspectorParts={Info:'info',Abstract:'abstracts',Attachments:'clip',Notes:'noteLib',Tags:'tag',Collections:'folder',Related:'link'}
function bibInfo(){
 let r=libList[bib]
 if(!r)return head('Item details',btn('details','close','Hide inspector'))+'<div class="noBooks">'+ic('lib',26)+'Select an item</div>'
 function section(n,contents,actionBtn=''){
  return `<section class="libSection" id="panel${n}"><div>${btn('lb:fold:'+n,folds['lib'+n]?'next':'down',n,'secLib',n)}${actionBtn}</div>${folds['lib'+n]?'':'<div class="libDetails">'+contents+'</div>'}</section>`
 }
 const add=(key,n)=>btn('lb:'+key,'plus',n)
 const fact=(k,v)=>v?`<dt>${k}</dt><dd>${v}</dd>`:''
 let authors=r.authors.split(';').map(v=>v.trim()).filter(Boolean)
 let metadata=fact('Item Type',esc(r.type))+authors.slice(0,openAuthors?undefined:2).map(s=>fact('Author',esc(s))).join('')+(authors.length>2?fact('',action('lb:authors',openAuthors?'Show fewer':'+ '+(authors.length-2)+' more','', 'moreAuthors')):'')+fact('Publication','<em>'+esc(r.pub)+'</em>')+fact('Volume',esc(r.volume))+fact('Issue',esc(r.issue))+fact('Pages',esc(r.pages))+fact('Date',esc(r.year))+fact('DOI',r.doi?`<a rel="noopener noreferrer" target="_blank" href="https://doi.org/${esc(r.doi)}">${esc(r.doi)}${ic('external',12)}</a>`:'')+fact('Citation Key',esc(r.key))
 let related=libList.map((a,i)=>i).filter(i=>i!==bib&&!libList[i].trash&&libList[i].collections.some(c=>r.collections.includes(c))).slice(0,4)
 return `<div class="refInspector"><div class="itemScroll">
 <div class="refTitle"><div>${glyph('article',16)}<span>${esc(r.type)}</span><div class="grow"></div>${btn('lb:edit','pen','Edit item')+btn('lb:options','points','Item actions')+btn('details','close','Close item pane','closeItem')}</div><h3>${esc(r.title)}</h3></div>
 ${section('Info','<dl>'+metadata+'</dl>')}
 ${section('Abstract',r.summary?'<p>'+esc(r.summary)+'</p>':action('lb:summary','Add abstract','','moreAuthors'),btn('lb:summary','pen','Edit abstract'))}
 ${section('Attachments',r.pdf?btn('lb:read:'+bib,'clip','Download attached PDF','pdfOpen','<span class="truncate">'+esc(r.pdf.name)+'</span>'):action('lb:attach','Attach PDF','','moreAuthors'),add('attach','Add PDF'))}
 ${section('Notes',`<textarea id="bibnote" rows="4" aria-label="Item note" placeholder="Add a note…">${esc(libNote(bib))}</textarea>`)}
 ${section('Tags',r.tags.map((t,i)=>`<div class="oneTag">${tagDot(t)}<span>${esc(t)}</span>${btn('lb:untag:'+i,'minus','Remove '+t)}</div>`).join('')||'No tags',add('addtag','Add tag'))}
 ${section('Collections',r.collections.map(j=>action('lb:view:c'+j,libFolders()[j],'folder','relatedBook')).join('')||'Unfiled',btn('lb:file','pen','Manage collections'))}
 ${section('Related',related.map(i=>action('lb:locate:'+i,libList[i].title,'article','relatedBook')).join('')||'No related items')}
 </div><div class="libRail">${Object.entries(inspectorParts).map(([name,k])=>btn('lb:jump:'+name,k,'Go to '+name,detailPage===name?'railOn':'')).join('')}</div></div>
 <div class="inspectFoot">${r.trash?action('lb:restore','Restore item','undo','primary wide'):action('cite:'+bib,state.cites.includes(bib)?'Remove citation':'Cite in main.tex','book','primary wide')}</div>`
}
function jumpPart(name){
 if(!name)return
 detailPage=name
 folds['lib'+name]=false
 if(!details){details=true;if(innerWidth<940)tree=false;render()}
 $('aside').innerHTML=bibInfo()
 let body=$('.itemScroll'),panel=$('#panel'+name)
 if(!panel)return
 body.scrollTop=name==='Info'?0:panel.offsetTop
 if(name==='Notes')$('#bibnote')?.focus({preventScroll:true})
}
function updateSelection(i,keyboard=false){
 let old=$('#records').scrollTop
 bib=i;openAuthors=false;detailPage='Info'
 if(innerWidth<940&&!keyboard){details=true;tree=false}
 app.classList.toggle('propsOn',details);app.classList.toggle('treeOn',tree)
 $('#records').innerHTML=bibRows()
 $('#records').scrollTop=old
 $('aside').innerHTML=bibInfo()
 let current=$('.activeRef')
 if(keyboard&&current){current.focus({preventScroll:true});current.scrollIntoView({block:'nearest'})}
}
function libEditor(existing){
 let r=existing?libList[bib]:{type:'Journal Article',title:'',year:'',pub:'',authors:'',doi:'',key:'',volume:'',issue:'',pages:'',tags:tagChoice?[tagChoice]:[],collections:/^c\d+$/.test(libFilter)?[+libFilter.slice(1)]:[]}
 let field=(k,label,wide='')=>`<label class="${wide}">${label}<input id="lf-${k}" value="${esc(r[k])}" autocomplete="off"></label>`
 pop(existing?'Edit item':'New item',`<div class="libFields"><label>Item type<select id="lf-type">${['Journal Article','Book','Conference Paper','Thesis','Report','Preprint'].map(v=>'<option '+(r.type===v?'selected':'')+'>'+v+'</option>').join('')}</select></label>${field('year','Year')+field('title','Title','double')+field('authors','Authors (separate with semicolons)','double')+field('pub','Publication','double')+field('volume','Volume')+field('issue','Issue')+field('pages','Pages')+field('key','Citation key')+field('doi','DOI','double')}<small id="libError" class="double"></small></div>`,action('close','Cancel')+confirmBtn('lb:commit',existing?'Save changes':'Add item'))
 $('#lf-title').focus()
 $('[data-act="lb:commit"]').onclick=e=>{
  e.stopPropagation()
  let data={...r}
  for(let k of ['type','year','title','authors','pub','volume','issue','pages','doi','key'])data[k]=$('#lf-'+k).value.trim().replaceAll(' · ',' — ')
  let names=data.authors.split(';').map(t=>t.trim()).filter(Boolean).map(t=>t.includes(',')?t.split(',')[0]:t.split(/\s+/).pop())
  data.by=existing&&data.authors===r.authors?r.by:names.length>2?names[0]+' et al.':names.join(' & ')||'Anonymous'
  data.doi=data.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//,'')
  data.key=data.key||citationKey(data.by,data.year)
  let err=$('#libError')
  if(!data.title)return err.textContent='Enter a title.'
  if(!/^[a-z0-9.:_-]+$/i.test(data.key))return err.textContent='Use letters, numbers, dots, colons, dashes or underscores in the citation key.'
  if(libList.some((entry,i)=>entry.key===data.key&&(!existing||i!==bib)))return err.textContent='Choose a unique citation key.'
  modal.close()
  if(!existing){bib=libList.length;libraryTerm='';if(!/^c\d+$/.test(libFilter))libFilter='all'}
  bookEdit(list=>list[bib]=data)
  $('.activeRef')?.scrollIntoView({block:'nearest'})
 }
}
function libFiles(){
 return new Promise((resolve,reject)=>{
  let db=indexedDB.open('latticeLibrary',1)
  db.onupgradeneeded=()=>db.result.createObjectStore('pdfs')
  db.onsuccess=()=>resolve(db.result)
  db.onerror=()=>reject(db.error)
 })
}
async function pdfAction(i,attach){
 try{
  if(attach){
   let input=document.createElement('input');input.type='file';input.accept='application/pdf'
   input.onchange=async()=>{
    let file=input.files[0];if(!file)return
    try{
     if(file.type!=='application/pdf')return toast('Choose a PDF file')
     let db=await libFiles(),key=crypto.randomUUID(),tx=db.transaction('pdfs','readwrite')
     tx.objectStore('pdfs').put(file,key)
     tx.oncomplete=()=>{expanded.add(i);bookEdit(list=>list[i].pdf={name:file.name,key});toast('PDF attached on this device');db.close()}
     tx.onabort=()=>toast('File could not be saved')
    }catch{toast('PDF storage unavailable')}
   }
   input.click()
  }else{
   let db=await libFiles(),req=db.transaction('pdfs').objectStore('pdfs').get(libList[i].pdf.key)
   req.onsuccess=()=>{if(req.result)download(libList[i].pdf.name,req.result);else toast('File unavailable on this device');db.close()}
  }
 }catch{toast('PDF storage unavailable')}
}
function libAction(k,p){
 let i=p===undefined?bib:Number(p),r=libList[k==='untag'?bib:i]
 if(k==='new')return libEditor(false)
 if(k==='folder')return edit('New collection','',name=>{state.libFolders??=[];state.libFolders.push(name);libFilter='c'+(libFolders().length-1);libraryTerm=tagChoice=''})
 if(k==='columns'){
  pop('Columns',Object.entries(libColumns).map(([col,l])=>`<label class="libCheck"><input type="checkbox" value="${col}" ${activeCols.has(col)?'checked':''} ${col==='title'?'disabled':''}>${l}</label>`).join(''),confirmBtn('lb:colsave','Done'))
  return
 }
 if(k==='colsave'){activeCols=new Set([...modal.querySelectorAll('input:checked')].map(el=>el.value));modal.close();return render()}
 if(k==='sort'){orderDir=orderBy===p?-orderDir:1;orderBy=p;render();return}
 if(k==='view'||k==='locate'){
  modal.close()
  libFilter=k==='locate'?'all':p;libraryTerm=tagChoice='';detailPage='Info';openAuthors=false
  if(k==='locate'){bib=i;page=4;details=true}
  if(innerWidth<940){tree=false;details=k==='locate'}
  render()
  if(k==='locate')$('.activeRef')?.scrollIntoView({block:'nearest'})
  return
 }
 if(['tag','cleartag','clear'].includes(k)){let tag=bookTags()[i];tagChoice=k==='tag'&&tagChoice!==tag?tag:'';if(k==='clear')libraryTerm='';if(innerWidth<940)tree=false;return render()}
 if(k==='jump')return jumpPart(p)
 if(k==='fold'){let y=$('.itemScroll').scrollTop;folds['lib'+p]=!folds['lib'+p];$('aside').innerHTML=bibInfo();$('.itemScroll').scrollTop=y;return}
 if(k==='more'){expanded.has(i)?expanded.delete(i):expanded.add(i);let old=$('#records').scrollTop;$('#records').innerHTML=bibRows();$('#records').scrollTop=old;return}
 if(!r)return toast('Select a reference first')
 if(k==='item'){updateSelection(i);$('.activeRef')?.focus({preventScroll:true});return}
 if(k==='authors'){openAuthors=!openAuthors;return jumpPart('Info')}
 if(k==='note'){if(i!==bib)updateSelection(i);return jumpPart('Notes')}
 if(k==='attach'||k==='read')return pdfAction(i,k==='attach')
 if(k==='options')return pop('Item actions',jump('lb:edit','pen','Edit item',r.key)+jump('lb:file','folder','Manage collections','Choose where this item appears')+jump('lb:copy','quote','Copy citation','Formatted reference')+jump(r.trash?'lb:restore':'lb:trash',r.trash?'undo':'trash',r.trash?'Restore item':'Move to Trash',r.trash?'Return to My Library':'You can restore it later'))
 if(k==='edit')return libEditor(true)
 if(k==='trash'||k==='restore'){
  if(k==='trash'&&state.cites.includes(bib)){modal.close();return toast('Remove the manuscript citation first')}
  modal.close();return bookEdit(list=>list[bib].trash=k==='trash')
 }
 if(k==='copy'){
  modal.close()
  let t=r.by+' ('+(r.year||'n.d.')+'). '+r.title+'. '+r.pub+(r.doi?'. https://doi.org/'+r.doi:'')
  Promise.resolve().then(()=>navigator.clipboard.writeText(t)).then(()=>toast('Citation copied')).catch(()=>pop('Copy citation','<textarea rows="4" readonly>'+esc(t)+'</textarea>'))
  return
 }
 if(k==='summary'||k==='addtag')return edit(k==='summary'?'Edit abstract':'Add tag',k==='summary'?r.summary||'':'',value=>{state.books??=structuredClone(baseBooks);let item=state.books[bib];if(k==='summary')item.summary=value;else if(!item.tags.includes(value))item.tags.push(value)},k==='summary')
 if(k==='untag'){if(tagChoice===libList[bib].tags[i])tagChoice='';return bookEdit(list=>list[bib].tags.splice(i,1))}
 if(k==='file')return pop('Collections',libFolders().map((f,i)=>`<label class="libCheck"><input type="checkbox" value="${i}" ${r.collections.includes(i)?'checked':''}>${esc(f)}</label>`).join(''),confirmBtn('lb:filedone','Save'))
 if(k==='filedone'){let ids=[...modal.querySelectorAll('input:checked')].map(el=>+el.value);modal.close();return bookEdit(list=>list[bib].collections=ids)}
}
document.addEventListener('input',e=>{
 if(e.target.id==='bibnote'){
  queueMicrotask(()=>{let el=$('#records');if(el){let pos=el.scrollTop;el.innerHTML=bibRows();el.scrollTop=pos}})
 }
 if(e.target.id==='tagFilter'){tagQuery=e.target.value;$('#tagSelector').innerHTML=libTagRows()}
 if(e.target.id==='filter'){libraryTerm=e.target.value;syncLibrary();updateSelection(bib,false);if(innerWidth<940){details=false;app.classList.remove('propsOn')}$('#refCount').textContent=countBooks();$('#records').scrollTop=0}
})
document.addEventListener('keydown',e=>{
 if(page!==4||modal.open)return
 if((e.ctrlKey||e.metaKey)&&e.key==='f'){e.preventDefault();$('#filter')?.select();return}
 if(e.target.dataset.book===undefined)return
 let index=libIds.indexOf(bib)
 if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();updateSelection(libIds[Math.max(0,Math.min(libIds.length-1,index+(e.key==='ArrowUp'?-1:1)))],true)}
 if(e.key==='Enter')libAction('edit')
})

let librarySize=new ResizeObserver(entries=>{
 for(let {target} of entries){
  if(target.isConnected)target.previousElementSibling.style.paddingRight=(target.offsetWidth-target.clientWidth)+'px'
 }
})
function onLibraryRender(){
 librarySize.disconnect()
 if(page===4&&$('#records'))librarySize.observe($('#records'))
}
