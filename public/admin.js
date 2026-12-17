const $=id=>document.getElementById(id);
const e=(tag,props={},...kids)=>{const n=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(k==='class')n.className=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else if(k==='text')n.textContent=v;else if(k==='checked')n.checked=v;else n.setAttribute(k,v)}for(const child of kids.flat())if(child!=null)n.append(child);return n};
let data,defs,revision,csrf,dirty=false,tab='Início',query='';
const tabs=['Início','Produtos','Categorias','Galeria','Textos','Imagens','Links','Área legal'];
const notice=(msg='')=>{$('notice').hidden=!msg;$('notice').textContent=msg};
function changed(){dirty=true;$('state').textContent='Alterações não publicadas'}
let publishedProducts;
function clear(){publishedProducts=new Map(data.products.map(p=>[p.id,p.name]));dirty=false;$('state').textContent='Publicado · v'+revision}
async function api(url,method='GET',body){const r=await fetch(url,{method,headers:{'Content-Type':'application/json','X-CSRF-Token':csrf||'',...(method==='DELETE'?{'X-Content-Revision':String(revision)}:{})},body:body===undefined?undefined:JSON.stringify(body)});const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Erro de conexão');return j}
async function init(){const session=await api('/api/session');csrf=session.csrf;const d=await api('/api/content');data=d.data;defs=d.fields;for(const f of defs)if(f.key.startsWith('legal')&&data.fields[f.key]==null)data.fields[f.key]=f.defaultValue??'';revision=d.revision;clear();$('login').hidden=true;$('app').hidden=false;render()}
$('loginForm').onsubmit=async ev=>{ev.preventDefault();$('loginError').textContent='';try{await api('/api/login','POST',{password:$('password').value});$('password').value='';await init()}catch(err){$('loginError').textContent=err.message}};
$('logout').onclick=async()=>{if(dirty&&!confirm('Descartar as alterações não publicadas?'))return;try{await api('/api/logout','POST');location.reload()}catch(err){notice(err.message)}};
$('save').onclick=async()=>{if(!dirty){notice('Não há alterações pendentes.');return}const invalidProduct=data.products.find(p=>typeof p.price!=='number'||!Number.isFinite(p.price)||p.price<0||p.price>1000000||Math.abs(p.price*100-Math.round(p.price*100))>=0.00001);if(invalidProduct){go('Produtos');notice('Preço inválido no produto "'+invalidProduct.name+'". Informe um valor de 0 a 1.000.000 com até duas casas decimais.');return}const invalid=$('screen').querySelector('input:invalid,textarea:invalid,select:invalid');if(invalid){notice((invalid.closest('label')?.textContent||'Campo inválido')+': '+invalid.validationMessage);invalid.reportValidity();return}$('save').disabled=true;try{const d=await api('/api/content','PUT',{data,revision});data=d.data;revision=d.revision;clear();notice();render()}catch(err){notice(err.message)}finally{$('save').disabled=false}};
window.addEventListener('beforeunload',ev=>{if(dirty){ev.preventDefault();ev.returnValue=''}});
function go(name){tab=name;query='';notice();render()}
function input(label,value,set,{type='text',wide=false,options=null}={}){let inp;if(options){inp=e('select',{},options.map(o=>e('option',{value:o.id,text:o.name})));inp.value=value;inp.onchange=()=>{set(inp.value);changed()}}else{inp=e(type==='textarea'?'textarea':'input',type==='textarea'?{}:{type,...(type==='number'?{min:0,step:'0.01'}:{})});inp.value=value??'';if(type==='number'){inp.type='text';inp.inputMode='decimal';inp.oninput=()=>{const raw=inp.value.trim().replace(',','.');set(/^\d+(?:\.\d{0,2})?$/.test(raw)?Number(raw):NaN);changed()}}else inp.oninput=()=>{set(inp.value);changed()}}return e('label',{class:wide?'wide':''},label,inp)}
function picture(value,set){const img=e('img',{src:value,alt:'Prévia'});const url=e('input',{type:'text',placeholder:'URL HTTPS ou imagem enviada'});url.value=value;url.onchange=()=>{set(url.value);img.src=url.value;changed()};const file=e('input',{type:'file',accept:'image/jpeg,image/png,image/webp,image/gif'});file.onchange=()=>{const f=file.files[0];if(!f)return;if(f.size>3000000){notice('A imagem deve ter menos de 3 MB.');return}if(!['image/jpeg','image/png','image/webp','image/gif'].includes(f.type)){notice('Formato de imagem não permitido.');return}const r=new FileReader();r.onload=()=>{set(r.result);url.value=r.result;img.src=r.result;changed()};r.readAsDataURL(f)};return e('div',{class:'image-edit wide'},img,e('div',{},e('label',{},'Imagem / URL',url),e('label',{},'Enviar arquivo',file)))}
const btn=(text,fn,cls='')=>e('button',{type:'button',class:cls,onclick:fn,text});
const uid=()=>crypto.randomUUID().replace(/-/g,'');
function move(arr,i,d){const j=i+d;if(j<0||j>=arr.length)return;[arr[i],arr[j]]=[arr[j],arr[i]];changed();render()}
async function deleteProduct(product){
 if($('save').disabled)return;
 if(!publishedProducts.has(product.id)){
   if(confirm('Descartar o novo produto “'+product.name+'”?')){
     data.products=data.products.filter(p=>p!==product);
     notice('Rascunho descartado.');
     render();
   }
   return;
 }
 const name=publishedProducts.get(product.id);
 if(!confirm('Excluir “'+name+'” da loja agora? Esta ação não pode ser desfeita.'))return;
 $('save').disabled=true;
 $('app').inert=true;
 $('state').textContent='Excluindo produto…';
 try{
   const result=await api('/api/products/'+encodeURIComponent(product.id),'DELETE');
   if(result.revision!==revision+1)throw Error('Resposta inválida do servidor.');
   revision=result.revision;
   data.products=data.products.filter(p=>p.id!==product.id);
   publishedProducts.delete(product.id);
   render();
   notice('Produto “'+name+'” excluído da loja.');
   try{
     const channel=new BroadcastChannel('sheik-products');
     channel.postMessage({deleted:product.id});
     channel.close();
   }catch{notice('Produto excluído. Atualize as abas abertas da loja.')}
 }catch(err){
   notice('Não foi possível confirmar a exclusão. '+err.message);
 }finally{
   $('app').inert=false;
   $('save').disabled=false;
   $('state').textContent=dirty?'Alterações não publicadas':'Publicado · v'+revision;
   $('notice').scrollIntoView({block:'center'});
 }
}
function remove(arr,i){if(arr===data.categories&&data.products.some(p=>p.cat===arr[i].id)){notice('Mova ou exclua primeiro os produtos desta categoria.');return}if(confirm('Excluir este item?')){arr.splice(i,1);changed();render()}}
function add(){let img=data.categories[0]?.img||data.fields[defs.find(d=>d.type==='image').key];if(tab==='Produtos'){if(!data.categories.length){notice('Crie uma categoria primeiro.');return}data.products.unshift({id:uid(),name:'Novo produto',desc:'',cat:data.categories[0].id,price:10,img,active:true})}else if(tab==='Categorias')data.categories.unshift({id:uid(),name:'Nova categoria',label:'Nova categoria',subtitle:'',alt:'',img});else data.gallery.unshift({id:uid(),label:'Nova publicação',alt:'',img,url:'https://www.instagram.com/'});changed();query='';render()}
function records(){const isP=tab==='Produtos',isC=tab==='Categorias';const arr=isP?data.products:isC?data.categories:data.gallery;const target=e('div',{class:'entries'});function show(){target.replaceChildren();arr.forEach((v,i)=>{if(query&&!(v.name||v.label).toLowerCase().includes(query.toLowerCase()))return;const set=k=>x=>v[k]=x;const title=e('h3',{text:v.name||v.label});const controls=e('div',{class:'controls'},Object.assign(btn('↑',()=>move(arr,i,-1)),{title:'Mover para cima'}),Object.assign(btn('↓',()=>move(arr,i,1)),{title:'Mover para baixo'}),btn('Excluir',()=>isP?deleteProduct(v):remove(arr,i),'danger'));const fs=[];if(isP){fs.push(input('Nome',v.name,set('name')),input('Preço (R$)',v.price,set('price'),{type:'number'}),input('Categoria',v.cat,set('cat'),{options:data.categories}),e('label',{class:'check'},e('input',{type:'checkbox',checked:v.active,onchange:ev=>{v.active=ev.target.checked;changed()}}),'Visível na loja'),input('Descrição',v.desc,set('desc'),{type:'textarea',wide:true}))}else if(isC){fs.push(input('Nome',v.name,set('name')),input('Rótulo do filtro',v.label,set('label')),input('Subtítulo',v.subtitle,set('subtitle'),{wide:true}),input('Texto alternativo',v.alt,set('alt'),{wide:true}))}else{fs.push(input('Título',v.label,set('label')),input('Link da publicação',v.url,set('url')),input('Texto alternativo',v.alt,set('alt'),{wide:true}))}fs.push(picture(v.img,set('img')));target.append(e('article',{class:'item'},e('img',{class:'thumb',src:v.img,alt:''}),e('div',{class:'item-details'},e('div',{class:'item-head'},title,controls),e('div',{class:'fields'},fs))))});if(!target.children.length)target.append(e('p',{class:'empty',text:'Não há itens para exibir.'}))}
 const search=e('input',{placeholder:'Buscar…',value:query,oninput:ev=>{query=ev.target.value;show()}});show();return e('div',{},e('div',{class:'toolbar'},search,btn('＋ '+(isP?'Novo produto':isC?'Nova categoria':'Nova publicação'),add,'primary')),target)
}
function editor(type){const groups=new Map();for(const f of defs.filter(f=>type==='legal'?f.group==='Área legal':f.type===type&&f.group!=='Área legal')){if(!groups.has(f.group))groups.set(f.group,[]);groups.get(f.group).push(f)}return e('div',{},...Array.from(groups,([group,items])=>e('section',{class:'panel'},e('h2',{text:group}),e('div',{class:'section-fields'},items.map(f=>type==='image'?e('div',{},e('p',{class:'muted',text:f.label}),picture(data.fields[f.key],v=>data.fields[f.key]=v)):input(type==='link'?f.label:f.label==='Texto'?'Texto da seção':f.label,data.fields[f.key],v=>data.fields[f.key]=v,{type:type==='text'||type==='legal'?'textarea':'text',wide:true}))))))}
function dashboard(){return e('div',{},e('div',{class:'stats'},...[[data.products.length,'Produtos'],[data.categories.length,'Categorias'],[data.gallery.length,'Publicações']].map(([n,label])=>e('div',{class:'stat'},e('strong',{text:n}),label))),e('section',{class:'panel',style:'margin-top:22px'},e('h2',{text:'Sua loja, em um só lugar'}),e('p',{class:'muted',text:'Edite o catálogo, as imagens, os links e os textos. As alterações são aplicadas à loja pública ao clicar em Publicar alterações.'}),e('div',{class:'dashboard-actions'},btn('Gerenciar produtos',()=>go('Produtos'),'primary'),btn('Editar conteúdo',()=>go('Textos')),btn('Editar links',()=>go('Links')))),e('section',{class:'panel'},e('h2',{text:'Status do catálogo'}),e('p',{text:data.products.filter(p=>p.active).length+' produtos visíveis · '+data.products.filter(p=>!p.active).length+' ocultos'}),e('p',{class:'hint',text:'Os produtos importados mantêm os preços de referência do HTML original.'})))}
function render(){$('heading').textContent=tab;$('nav').replaceChildren(...tabs.map(t=>btn(t,()=>go(t),t===tab?'active':'')));$('screen').replaceChildren(tab==='Início'?dashboard():['Produtos','Categorias','Galeria'].includes(tab)?records():editor({Textos:'text',Imagens:'image',Links:'link','Área legal':'legal'}[tab]))}
init().catch(()=>{});
