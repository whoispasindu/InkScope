import {EditorView, basicSetup} from "codemirror"
import {EditorState} from "@codemirror/state"
import {StreamLanguage,HighlightStyle,syntaxHighlighting} from "@codemirror/language"
import {stex} from "@codemirror/legacy-modes/mode/stex"
import {tags} from "@lezer/highlight"
import {openSearchPanel} from "@codemirror/search"

const scheme=HighlightStyle.define([
 {tag:[tags.keyword,tags.tagName,tags.name,tags.atom,tags.function(tags.variableName)],color:"#225dd3"},
 {tag:tags.comment,color:"#518254",fontStyle:"italic"},
 {tag:[tags.brace,tags.squareBracket,tags.bracket],color:"#8c4dc3"},
 {tag:[tags.string,tags.number],color:"#ac4238"},
 {tag:tags.strong,fontWeight:"600"}
])
window.mountLatex=(parent,doc,onEdit,onCursor)=>{
 const view=new EditorView({parent,state:EditorState.create({doc,extensions:[
  basicSetup,StreamLanguage.define(stex),syntaxHighlighting(scheme),EditorView.lineWrapping,
  EditorView.contentAttributes.of({"aria-label":"LaTeX source",autocapitalize:"off",spellcheck:"false"}),
  EditorView.updateListener.of(u=>{
   if(u.docChanged) onEdit(u.state.doc.toString())
   if(u.selectionSet||u.docChanged)onCursor(u.state.doc.lineAt(u.state.selection.main.head).number)
  })
 ]})})
 return {view,search:()=>openSearchPanel(view),
 jump:n=>{
  let line=view.state.doc.line(Math.max(1,Math.min(view.state.doc.lines,n)))
  view.dispatch({selection:{anchor:line.from},effects:EditorView.scrollIntoView(line.from,{y:"center"})})
  view.focus()
 },
 wrap:(before,after,sample)=>{
  const {from,to}=view.state.selection.main,mid=view.state.sliceDoc(from,to)||sample
  view.dispatch({changes:{from,to,insert:before+mid+after},selection:{anchor:from+before.length,head:from+before.length+mid.length},scrollIntoView:true})
  view.focus()
 }}
}

