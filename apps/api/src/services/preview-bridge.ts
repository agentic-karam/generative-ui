/**
 * Runs inside the preview iframe. It is the only code that can touch the
 * owner's page, and it talks to the editor over postMessage alone: the iframe
 * is sandboxed without `allow-same-origin`, so the editor cannot reach in.
 * Kept dependency-free and ES2017 so it runs whatever the app itself ships.
 */
export const PREVIEW_BRIDGE = `(function(){
var cfg=window.__ZUESLY__,mode='off',selected=null;
function send(m){parent.postMessage(Object.assign({source:'zuesly-preview'},m),cfg.parent)}
function pathOf(el){var p=[];while(el&&el!==document.body){var par=el.parentElement;if(!par)return null;p.unshift(Array.prototype.indexOf.call(par.children,el));el=par}return el?p:null}
function nodeAt(p){var el=document.body;for(var i=0;i<p.length&&el;i++)el=el.children[p[i]];return el||null}
var box=document.createElement('div');
box.style.cssText='position:fixed;pointer-events:none;z-index:2147483647;border:2px solid #4f46e5;border-radius:3px;display:none;box-sizing:border-box';
var tag=document.createElement('span');
tag.style.cssText='position:absolute;top:-20px;left:-2px;background:#4f46e5;color:#fff;font:600 11px system-ui;padding:2px 6px;border-radius:3px;white-space:nowrap';
box.appendChild(tag);document.documentElement.appendChild(box);
function frame(el){if(!el){box.style.display='none';return}var r=el.getBoundingClientRect();box.style.display='block';box.style.left=r.left+'px';box.style.top=r.top+'px';box.style.width=r.width+'px';box.style.height=r.height+'px';tag.textContent=el.tagName.toLowerCase()}
function describe(el){var cs=getComputedStyle(el),only=el.children.length===0;
return{nodePath:pathOf(el),tag:el.tagName.toLowerCase(),text:only?el.textContent:null,
styles:{color:cs.color,'background-color':cs.backgroundColor,'font-size':cs.fontSize,'font-weight':cs.fontWeight,'text-align':cs.textAlign,
'margin-top':cs.marginTop,'margin-right':cs.marginRight,'margin-bottom':cs.marginBottom,'margin-left':cs.marginLeft,
'padding-top':cs.paddingTop,'padding-right':cs.paddingRight,'padding-bottom':cs.paddingBottom,'padding-left':cs.paddingLeft,'border-radius':cs.borderTopLeftRadius}}}
document.addEventListener('mousemove',function(e){if(mode==='select'&&!selected)frame(e.target)},true);
document.addEventListener('click',function(e){if(mode!=='select')return;e.preventDefault();e.stopPropagation();
if(e.target===document.body||e.target===document.documentElement)return;selected=e.target;frame(selected);send(Object.assign({type:'select',file:cfg.file},describe(selected)))},true);
window.addEventListener('scroll',function(){if(selected)frame(selected)},true);
window.addEventListener('resize',function(){if(selected)frame(selected)});
window.addEventListener('message',function(e){if(e.origin!==cfg.parent)return;var m=e.data||{};
if(m.type==='ping')send({type:'ready',file:cfg.file,title:document.title});
if(m.type==='mode'){mode=m.mode;selected=null;frame(null);document.documentElement.style.cursor=mode==='select'?'crosshair':''}
if(m.type==='deselect'){selected=null;frame(null)}
if(m.type==='apply'){var el=nodeAt(m.nodePath);if(!el)return;for(var k in m.styles)el.style.setProperty(k,m.styles[k]);if(typeof m.text==='string'&&el.children.length===0)el.textContent=m.text;if(el===selected)frame(el)}});
['log','info','warn','error'].forEach(function(level){var orig=console[level];console[level]=function(){orig.apply(console,arguments);
try{send({type:'console',level:level,text:Array.prototype.map.call(arguments,function(a){return typeof a==='string'?a:JSON.stringify(a)}).join(' ')})}catch(_){}}});
window.addEventListener('error',function(e){send({type:'console',level:'error',text:e.message+' ('+(e.filename||'').split('/').pop()+':'+e.lineno+')'})});
send({type:'ready',file:cfg.file,title:document.title});
})();`;
