(() => {
'use strict'
const loader = document.currentScript
const root = new URL('.',loader.src)
const token = location.hash.slice(1).split('~')[0]
const note = document.querySelector('#message')
const original = location.hash
const invalid = 'This letter opens with the complete link. Please use the original message, including everything after the # sign.'
const watch = () => {if (location.hash!==original) location.reload()}
if (!/^[a-f0-9]{64}$/.test(token)) {
 note.textContent=invalid
 addEventListener('hashchange',watch)
 return
}
if(!globalThis.crypto?.subtle){note.textContent='Open the original link in a current version of Safari, Chrome, Edge or Firefox.';return}
const route=()=>location.hash.slice(1).split('~')
const hash=()=>route()[1]?'#'+route()[1]:''
const search=()=>route()[2]?'?'+decodeURIComponent(route()[2]):''
const signed=(h,q)=>'#'+token+(h||q?'~'+h.replace(/^#/,''):'')+(q?'~'+encodeURIComponent(q.slice(1)):'')
const jump=(action,state,title,value)=>{
 if(value===undefined)return history[action](state,title)
 const url=new URL(value,location.href)
 if(url.pathname!==location.pathname||url.origin!==location.origin)throw Error('Route changed')
 history[action](state,title,signed(url.hash,search()))
}
let session,key
async function openFile(id){
 let response
 for(let j=0;j<3;j++){
  try{
   response=await fetch(new URL('data/'+id,root),{credentials:'omit',referrerPolicy:'no-referrer',cache:j?'reload':'default',redirect:'error'})
   if(!response.ok)throw Error('File unavailable')
   const data=new Uint8Array(await response.arrayBuffer())
   return await crypto.subtle.decrypt({name:'AES-GCM',iv:data.subarray(0,12),additionalData:new TextEncoder().encode(id)},key,data.subarray(12))
  }catch(e){
   if(e.name==='OperationError'||j===2)throw e
   await new Promise(resolve=>setTimeout(resolve,350*(j+1)))
  }
 }
}
const loaded=new Map(),running=new Map()
function get(path,update){
 if(loaded.has(path))return Promise.resolve(loaded.get(path))
 if(running.has(path))return running.get(path)
 const job=(async()=>{
  const [type,chunks]=session.map[path]
  let next=0,done=0
  const parts=[]
  async function take(){
   while(next<chunks.length){
    const i=next++
    const buf=await openFile(chunks[i])
    parts[i]=new Blob([buf])
    done++
    if(update)update(Math.round(done/chunks.length*100))
   }
  }
  await Promise.all(Array.from({length:Math.min(chunks.length,3)},take))
  const href=URL.createObjectURL(new Blob(parts,{type}))
  loaded.set(path,href)
  return href
 })()
 running.set(path,job)
 job.then(()=>running.delete(path),()=>running.delete(path))
 return job
}
function identify(value){
 if(!value)return null
 const u=new URL(value,location.href)
 if(u.origin!==root.origin||!u.pathname.startsWith(root.pathname))return null
 const path=decodeURIComponent(u.pathname.slice(root.pathname.length))
 return {u,path}
}
function bindImage(img){
 const q=img.dataset.media
 const id=identify(q)
 if(!id||!session.map[id.path])return
 const attr=img instanceof SVGImageElement?'href':'src'
 get(id.path).then(value=>{if(q===img.dataset.media&&img.getAttribute(attr)!==value)img.setAttribute(attr,value)})
 .catch(()=>{if(img.isConnected)img.alt='Picture unavailable. Please reload to try again.'})
}
const lazy='IntersectionObserver'in window?new IntersectionObserver(entries=>{
 for(const e of entries)if(e.isIntersecting){lazy.unobserve(e.target);bindImage(e.target)}
},{rootMargin:'380px'}):null
function routeAnchor(a){
 const href=a.getAttribute('href')
 if(!href||href.startsWith('blob:'))return
 const dest=identify(href)
 if(!dest)return
 const {path,u}=dest
 if(session.map[path]){
  if(a.dataset.open!==path)a.dataset.open=path
  if(a.getAttribute('href')!=='#')a.setAttribute('href','#')
  return
 }
 if(a.dataset.open&&href==='#')return
 if(!/(\.html|\/)$/.test(path)&&path!=='')return
 if(u.hash.slice(1).split('~')[0]===token)return
 const same=href.startsWith('#')
 if(same&&session.page.startsWith('military/'))a.dataset.route=href
 const v=u.origin+u.pathname+signed(u.hash,same?search():u.search)
 if(a.href!==v)a.href=v
}
function bind(el){
 if((el instanceof HTMLImageElement || el instanceof SVGImageElement) && el.dataset.media){
  if(lazy&&el.loading==='lazy'&&!el.getAttribute('src'))lazy.observe(el)
  else bindImage(el)
 }
 if(el instanceof HTMLAnchorElement)routeAnchor(el)
}
function connect(el){
 if(el.nodeType!==1)return
 bind(el)
 el.querySelectorAll('img[data-media],image[data-media],a[href]').forEach(bind)
}
const observer=new MutationObserver(recs=>{
 for(const r of recs){
  if(r.type==='attributes')bind(r.target)
  else for(const el of r.addedNodes)connect(el)
 }
})
function showPicture(url){
 const d=document.createElement('dialog')
 d.style.cssText='padding:0;border:0;width:100vw;height:100dvh;max-width:100vw;max-height:100dvh;background:#0a2627;margin:auto;overflow:auto;'
 const image=new Image();image.alt='Full scan';image.src=url
 image.style.cssText='display:block;margin:auto;max-width:100%;height:100%;object-fit:contain;cursor:zoom-in'
 image.onclick=()=>{let big=image.style.height==='100%';image.style.height=big?'auto':'100%';image.style.maxWidth=big?'none':'100%';image.style.cursor=big?'zoom-out':'zoom-in'}
 const close=document.createElement('button')
 close.textContent='Close  ×'
 close.style.cssText='position:fixed;z-index:3;top:16px;right:16px;padding:12px 18px;color:#103433;background:#fff4cd;border:0;font:18px system-ui;border-radius:4px;cursor:pointer'
 close.onclick=()=>d.close()
 d.append(close,image);document.body.append(d);d.onclose=()=>d.remove();d.showModal()
}
async function openMedia(a){
 if(a.dataset.waiting)return
 const path=a.dataset.open
 a.dataset.waiting='true'
 const label=a.querySelector('small'),previous=label?.textContent
 a.setAttribute('aria-busy','true')
 if(label)label.textContent='Preparing your copy…'
 try{
  const url=await get(path,p=>{if(label)label.textContent='Preparing your copy · '+p+'%'})
  if(a.hasAttribute('download')||['application/pdf','text/plain'].includes(session.map[path][0])){
   const save=document.createElement('a');save.href=url;save.download=a.download||path.split('/').pop()
   document.body.appendChild(save);save.click();save.remove()
   if(label)label.textContent=previous
  }else showPicture(url)
 }catch{if(label)label.textContent='Couldn’t download. Tap to retry.';else window.alert('This image could not load. Please try again.')}
 finally{a.removeAttribute('aria-busy');delete a.dataset.waiting}
}
function scroll(){
 if(!hash())return
 const el=document.getElementById(hash().slice(1))
 if(el&&/^(school|history|service|portrait|military\/putol)\//.test(session.page))el.scrollIntoView({block:'start'})
}
function addScript(source,module=false){
 const u=URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
 const t=document.createElement('script')
 if(module)t.type='module'
 return new Promise((ok,fail)=>{
  t.onload=()=>{URL.revokeObjectURL(u);ok()};t.onerror=fail;t.src=u;document.body.appendChild(t)
 })
}
async function load(){
 key=await crypto.subtle.importKey('raw',new Uint8Array(token.match(/../g).map(s=>parseInt(s,16))),{name:'AES-GCM'},false,['decrypt'])
 session=JSON.parse(new TextDecoder().decode(await openFile(loader.dataset.packet)))
 const page=decodeURIComponent(location.pathname.slice(root.pathname.length))
 if((page.endsWith('/')||!page?page+'index.html':page)!==session.page)throw Error('page')
 const media=Object.keys(session.map)
 const film=media.find(k=>session.map[k][0]==='video/mp4')
 const poster=media.find(k=>k.endsWith('/poster.jpg'))
 window.invite={
  get hash(){return hash()},set hash(value){location.hash=signed(value,search())},get search(){return search()},
  push:(...args)=>jump('pushState',...args),replace:(...args)=>jump('replaceState',...args),
  asset:path=>get(path),
  async module(path){
   if(session.map[path]?.[0]!=='text/javascript')throw Error('Module unavailable')
   return import(await get(path))
  },
  async photo(path){
   const match=identify(path)
   if(match&&session.map[match.path]?.[0].startsWith('image/'))showPicture(await get(match.path))
  },
  poster(el){get(poster).then(v=>el.poster=v).catch(()=>{})},
  setFilm(el,status,ready,fail){
   if(loaded.has(film)){el.src=loaded.get(film);return true}
   status.textContent='Opening the film…'
   get(film,p=>{status.textContent='Opening the film · '+p+'%'}).then(ready,fail)
   return false
  }
 }
 const css=document.createElement('style');css.textContent=session.style
 document.head.appendChild(css)
 document.title=session.title
 document.querySelector('#landingStyle').remove()
 document.body.innerHTML=session.body
 observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-media','href']})
 connect(document.body)
 document.addEventListener('click',e=>{
  const a=e.target.closest('a')
  if(!(a instanceof HTMLAnchorElement))return
  routeAnchor(a)
  if(session.page==='prints/index.html'&&a.matches('.print,.record')&&HTMLDialogElement.prototype.showModal&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey)return
  if(a.dataset.open){e.preventDefault();openMedia(a)}
  else if(a.href===location.href)scroll()
 },true)
 addEventListener('hashchange',()=>{
  if(route()[0]!==token){location.reload();return}
  scroll()
 })
 for(const js of session.scripts)await addScript(js)
 for(const js of session.modules||[])await addScript(js,true)
 if(session.page==='index.html'||session.page==='prints/index.html'){
  get('images/baycover.jpg').then(v=>document.documentElement.style.setProperty('--cover-bg','url('+v+')')).catch(()=>{})
 }
 await document.fonts.ready
 scroll()
}
load().catch(e=>{
 if(document.contains(note)){
  note.textContent=e.name==='OperationError'?invalid:'This page could not load. Check your connection and try again.'
  addEventListener('hashchange',watch)
  const reload=document.createElement('button');reload.textContent='Try again';reload.onclick=()=>location.reload();note.after(reload)
 }else location.replace(root.href)
})
})()
