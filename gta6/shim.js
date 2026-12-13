const gtaTrackerApp=true;
// The functions the shared checklist code expects from Checkpoint, reduced to one game: GTA VI.
const trackerKey='gta-vi-tracker-v1';
const app=document.querySelector('#app');
const dialog=document.querySelector('#modal'),form=document.querySelector('#form'),fields=document.querySelector('#fields');
let games=[];
try{const saved=JSON.parse(localStorage.getItem(trackerKey)||'null');if(Array.isArray(saved?.games))games=saved.games}catch{games=[]}
let preferences={};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const t=label=>label;
const appLocale=()=>'pl-PL';
function web(s){try{const u=new URL(s);return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}}
const btn=(label,act,cls='')=>'<button type="button" class="'+cls+'" data-act="'+act+'">'+label+'</button>';
const bar=p=>'<div class="bar"><i style="width:'+Number(p)+'%"></i></div>';
const pageHeading=()=>'';
const active=()=>null;
const featuredGame=()=>null;
function savePreferences(){}
function persist(){localStorage.setItem(trackerKey,JSON.stringify({format:'gta-vi-tracker',version:1,games}))}
function game(title,system){return {id:crypto.randomUUID(),addedAt:Date.now(),title,system,cover:'',catalog:'Moje gry',status:'Gram',
  runs:{[system]:{progress:0,goal:'',sessions:[]}},scores:[],maps:[],tasks:[]}}
let saveAction;
function openForm(title,body,action){
  fields.innerHTML='<h2>'+title+'</h2>'+body;saveAction=action;dialog.showModal();
}
form.onsubmit=event=>{
  event.preventDefault();
  try{saveAction(new FormData(form));persist();dialog.close();render()}catch(error){alert(error.message)}
};
document.querySelector('#close').onclick=()=>dialog.close();
