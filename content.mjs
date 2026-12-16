import {readFileSync} from 'node:fs';
const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
export const seed=JSON.parse(read('./seed.json'));
export const fields=JSON.parse(read('./fields.json'));
const {checkoutKey}=JSON.parse(read('./config.json'));
const template=read('./storefront.html');
export const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const json=v=>JSON.stringify(v).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
const slug=/^[a-zA-Z0-9_-]{1,80}$/;
function check(ok,message){if(!ok)throw new Error(message)}
function str(v,len=3000){check(typeof v==='string'&&v.length<=len,'Texto inválido o demasiado largo');return v}
function link(v){str(v,2000);check(/^#[a-zA-Z0-9_-]+$/.test(v)||/^https?:\/\/[^\s<>"']+$/i.test(v),'URL inválida (usa http, https o #sección)');return v}
function image(v){str(v,4200000);check(/^\/media\/[a-f0-9]{18}\.(jpg|png|webp|gif)$/.test(v)||/^https:\/\/[^\s<>"']+$/i.test(v)||/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(v),'Imagen inválida: usa HTTPS o una imagen JPG/PNG/WEBP/GIF');return v}
function list(a,name,max=300){check(Array.isArray(a)&&a.length<=max,'Lista inválida: '+name);const seen=new Set();for(const x of a){check(x&&slug.test(x.id)&&!seen.has(x.id)&&x.id!=='todos','ID inválido o duplicado');seen.add(x.id)}return a}
export function validate(raw){
 check(raw&&raw.fields,'Contenido inválido');
 const f={};for(const def of fields)f[def.key]=def.type==='image'?image(raw.fields[def.key]):def.type==='link'?link(raw.fields[def.key]):str(raw.fields[def.key]);
 check(/^https?:\/\//i.test(f[checkoutKey]),'El enlace de pedidos debe ser HTTP/HTTPS');
 const categories=list(raw.categories,'categorías',100).map(c=>({id:c.id,name:str(c.name,100),label:str(c.label,100),subtitle:str(c.subtitle,200),img:image(c.img),alt:str(c.alt,200)}));
 const products=list(raw.products,'productos').map(p=>{check(categories.some(c=>c.id===p.cat),'Categoría inexistente');check(typeof p.price==='number'&&Number.isFinite(p.price)&&p.price>=0&&p.price<=1000000&&Math.abs(p.price*100-Math.round(p.price*100))<0.00001,'Precio inválido');check(typeof p.active==='boolean','Estado inválido');return {id:p.id,name:str(p.name,200),cat:p.cat,price:p.price,desc:str(p.desc,2000),img:image(p.img),active:p.active}});
 const gallery=list(raw.gallery,'galería').map(g=>({id:g.id,label:str(g.label,200),alt:str(g.alt,200),img:image(g.img),url:link(g.url)}));
 return {fields:f,categories,products,gallery}
}
export function renderSite(data){
 const f=data.fields;const cats=data.categories;const products=data.products.filter(p=>p.active).map(p=>({...p,catLabel:cats.find(c=>c.id===p.cat)?.label||''}));
 const parts={
 CATEGORIES:cats.map(c=>`<button class="cat-card" type="button" data-cat-link="${esc(c.id)}"><img src="${esc(c.img)}" alt="${esc(c.alt)}" loading="lazy"/><span class="cat-arrow" aria-hidden="true">↗</span><span class="cat-label">${esc(c.name)}<small>${esc(c.subtitle)}</small></span></button>`).join(''),
 FILTERS:'<button class="filter-btn" type="button" data-filter="todos" aria-pressed="true">Todos</button>'+cats.map(c=>`<button class="filter-btn" type="button" data-filter="${esc(c.id)}" aria-pressed="false">${esc(c.label)}</button>`).join(''),
 GALLERY:data.gallery.map(g=>`<a href="${esc(g.url)}" target="_blank" rel="noopener"><img src="${esc(g.img)}" alt="${esc(g.alt)}" loading="lazy"/><span class="g-label">${esc(g.label)}</span></a>`).join(''),
 DATA:'const SITE_PRODUCTS='+json(products)+';\nconst SITE_CHECKOUT='+json(f[checkoutKey])+';\nconst SITE_MESSAGES='+json(Object.fromEntries(Object.entries(f).filter(([k])=>k.startsWith('msg'))))+';'
 };
 return template.replace(/\{\{([a-zA-Z0-9]+)\}\}/g,(_,k)=>Object.hasOwn(parts,k)?parts[k]:esc(f[k]??''))
}
