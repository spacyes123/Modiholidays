'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

const desktopSource=fs.readFileSync(path.join(__dirname,'../assets/bespoke/prototype.js'),'utf8');
const discoverySource=fs.readFileSync(path.join(__dirname,'../assets/bespoke/holiday-discovery.js'),'utf8');
const rows=JSON.parse(fs.readFileSync(path.join(__dirname,'../assets/packages.json'),'utf8'));

class Node {
  constructor(id=''){
    this.id=id;this.value='';this.textContent='';this.hidden=false;this.children=[];this.listeners={};
    this.classList={add(){},remove(){}};this.href='';this.focused=false;this.checked=false;this.disabled=false;
    this.attributes={};this.dataset={};this.className='';this.required=false;this.selectedIndex=0;
  }
  addEventListener(name,fn){this.listeners[name]=fn;}
  querySelector(){return new Node('query-result');}
  querySelectorAll(){return[];}
  getClientRects(){return[1];}
  focus(){this.focused=true;}
  select(){this.selected=true;}
  getAttribute(name){return this.attributes[name]||null;}
  setAttribute(name,value){this.attributes[name]=value;}
  setCustomValidity(value){this.validityMessage=value;}
  replaceChildren(...children){this.children=[...children];}
  append(...children){this.children.push(...children);}
}

function setupDesktop({valid=true}={}){
  const ids=['year','enquiry','tripform','customer-name','travellers','email','mobile','departure-city','budget','consent','kind','where','when','details','holiday-month','send-enquiry','message-copy','copy-enquiry','status','catalogue-search','holiday-destination','holiday-category','holiday-duration','search-results','search-status','catalogue-data'];
  const els=Object.fromEntries(ids.map(id=>[id,new Node(id)]));
  els['catalogue-data'].textContent=JSON.stringify(rows);
  els.tripform.reportValidity=()=>valid&&Boolean(els['customer-name'].value)&&Boolean(els.where.value)&&Boolean(els.consent.checked)&&Boolean(els.email.value.trim()||els.mobile.value.trim());
  els['catalogue-search'].reportValidity=()=>valid;
  els['customer-name'].value='QA traveller';els.travellers.value='3';els.email.value='qa@example.test';els.mobile.value='9000000000';
  els['departure-city'].value='Mumbai';els.budget.value='₹30,000–₹60,000';els.where.value='Kashmir';els.kind.value='Family escape';
  els.details.value='Anniversary & accessibility needs';els.consent.checked=true;els['holiday-month'].value='November';els.when.value='10–18 November';
  els['holiday-destination'].value='Andaman';els['holiday-category'].value='Domestic';els['holiday-duration'].value='5';
  const document={activeElement:new Node('active'),readyState:'complete',body:{style:{}},getElementById:id=>els[id],addEventListener(){},createElement:tag=>new Node(tag),querySelector(){return null;}};
  const assigned=[];const window={MODI_HOLIDAYS_CONFIG:{},location:{assign:url=>assigned.push(url)}};
  vm.runInNewContext(desktopSource,{document,window,navigator:{clipboard:{writeText:async()=>{}}},encodeURIComponent,URL,Date});
  return{els,document,assigned};
}

function submitSearch(app){let prevented=false;app.els['catalogue-search'].listeners.submit({preventDefault(){prevented=true;}});assert.ok(prevented);}

test('Desktop search filters the real catalogue by destination, type and selected day count',()=>{
  const app=setupDesktop();submitSearch(app);
  const expected=rows.filter(p=>p.destination==='Andaman'&&p.category==='Domestic'&&parseInt(p.duration,10)===5);
  assert.equal(app.els['search-results'].children.length,expected.length);
  assert.ok(expected.length>0);
  const first=app.els['search-results'].children[0];
  assert.equal(first.className,'search-result');
  assert.equal(first.children[1].textContent,expected[0].name);
  assert.equal(first.children[2].href,`/tours/${expected[0].slug}`);
  assert.match(app.els['search-status'].textContent,/matching holidays/);
});

test('Desktop search provides a clear empty state without inventing availability',()=>{
  const app=setupDesktop();app.els['holiday-destination'].value='Andaman';app.els['holiday-category'].value='International';submitSearch(app);
  assert.equal(app.els['search-results'].children.length,0);
  assert.match(app.els['search-status'].textContent,/No holidays match these filters/);
  assert.doesNotMatch(app.els['search-status'].textContent,/departure|available|availability confirmed/i);
});

test('valid enquiry preserves entered values and prepares a correctly encoded same-tab WhatsApp handoff',()=>{
  const app=setupDesktop();let prevented=false;
  app.els.tripform.listeners.submit({preventDefault(){prevented=true;}});
  assert.ok(prevented);assert.equal(app.assigned.length,1);
  const url=new URL(app.assigned[0]);assert.equal(url.hostname,'wa.me');assert.equal(url.pathname,'/917666018401');
  const message=url.searchParams.get('text');
  for(const part of ['QA traveller','Travellers: 3','qa@example.test','9000000000','Kashmir','Mumbai','November','10–18 November','Anniversary & accessibility needs','₹30,000–₹60,000'])assert.ok(message.includes(part),`missing ${part}`);
  assert.equal(app.els['send-enquiry'].hidden,false);assert.equal(app.els['send-enquiry'].href,app.assigned[0]);
  assert.match(app.els.status.textContent,/press Send/);assert.match(app.els.status.textContent,/Nothing has been saved/);
  assert.equal(app.els.where.value,'Kashmir');assert.equal(app.els['customer-name'].value,'QA traveller');
});

test('missing reply channel blocks handoff and exposes a field validation message',()=>{
  const app=setupDesktop();app.els.email.value='';app.els.mobile.value='';app.els.tripform.listeners.submit({preventDefault(){}});
  assert.equal(app.assigned.length,0);assert.match(app.els.email.validityMessage,/Enter an email or mobile number/);
});

test('required consent and required enquiry fields block WhatsApp handoff',()=>{
  const app=setupDesktop();app.els.consent.checked=false;app.els.tripform.listeners.submit({preventDefault(){}});assert.equal(app.assigned.length,0);
  const missing=setupDesktop();missing.els.where.value='';missing.els.tripform.listeners.submit({preventDefault(){}});assert.equal(missing.assigned.length,0);
});

test('Cloud duration selector switches catalogue-backed 5, 7, 10 and 12+ day panels',()=>{
  const durations=[5,7,10,12].map(value=>{const item=new Node(`duration-${value}`);item.value=String(value);item.checked=value===5;item.attributes['aria-controls']=`discovery-${value}`;item.nextElementSibling={textContent:value===12?'12+ Days':`${value} Days`};return item;});
  const panels=Object.fromEntries(durations.map(item=>[item.attributes['aria-controls'],new Node(item.attributes['aria-controls'])]));
  for(const item of durations)panels[item.attributes['aria-controls']].querySelectorAll=()=>Array.from({length:item.value==='12'?6:Number(item.value)},()=>new Node('tour'));
  const status=new Node('duration-status'),allTours=new Node('view-all-tours'),close=new Node('discovery-close'),dialog=new Node('discovery-enquiry'),form=new Node('discovery-enquiry-form');
  dialog.querySelector=()=>close;dialog.showModal=()=>{};dialog.close=()=>{};form.reset=()=>{};
  const ids={'duration-status':status,'view-all-tours':allTours,'discovery-enquiry':dialog,'discovery-enquiry-form':form,'discovery-enquiry-title':new Node(),'discovery-enquiry-context':new Node(),'discovery-choice':new Node(),'discovery-dates':new Node(),'discovery-travellers':new Node()};
  const document={querySelectorAll(selector){return selector==='[name="holiday-length"]'?durations:[];},getElementById:id=>ids[id]||panels[id]||new Node(id)};
  vm.runInNewContext(discoverySource,{document,window:{MODI_HOLIDAYS_CONFIG:{}},location:{assign(){}},Option:function(label,value){this.label=label;this.value=value;}});
  assert.equal(panels['discovery-5'].hidden,false);assert.equal(panels['discovery-7'].hidden,true);
  assert.match(status.textContent,/5 catalogue tours match 5 Days/);assert.equal(allTours.href,'/packages?days=5');
  durations[3].listeners.change();
  assert.equal(panels['discovery-12'].hidden,false);assert.equal(panels['discovery-5'].hidden,true);
  assert.match(status.textContent,/6 catalogue tours match 12\+ Days/);assert.equal(allTours.href,'/packages?days=12%2B');
});
