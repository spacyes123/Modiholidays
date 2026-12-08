'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

const desktopSource=fs.readFileSync(path.join(__dirname,'../assets/bespoke/prototype.js'),'utf8');
const discoverySource=fs.readFileSync(path.join(__dirname,'../assets/bespoke/holiday-discovery.js'),'utf8');
const rows=JSON.parse(fs.readFileSync(path.join(__dirname,'../assets/packages.json'),'utf8')).filter(p=>p.published!==false);
const photos=JSON.parse(fs.readFileSync(path.join(__dirname,'../assets/image-manifest.json'),'utf8'));

class Node {
  constructor(id=''){
    this.id=id;this.value='';this.textContent='';this.hidden=false;this.children=[];this.listeners={};this.innerHTML='';this.src='';this.alt='';this.width=0;this.height=0;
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
  add(child){this.children.push(child);}
  insertBefore(child,before){const index=this.children.indexOf(before);this.children.splice(index<0?this.children.length:index,0,child);}
}

function setupDesktop({valid=true,catalogue=rows}={}){
  const ids=['year','enquiry','tripform','customer-name','travellers','email','mobile','departure-city','budget','consent','kind','where','when','details','holiday-month','send-enquiry','message-copy','copy-enquiry','status','catalogue-search','holiday-destination','holiday-category','holiday-duration','catalogue-reset','search-results','search-status','search-whatsapp-help','catalogue-data'];
  const els=Object.fromEntries(ids.map(id=>[id,new Node(id)]));
  els['catalogue-data'].textContent=JSON.stringify(catalogue.map(p=>({ ...p,
    image:'/'+photos[p.id].small.replace(/^\//,''),imageAlt:photos[p.id].alt,imageSource:photos[p.id].source,
    imageAuthor:photos[p.id].author,license:photos[p.id].license,licenseUrl:photos[p.id].licenseUrl,
  })));
  els.tripform.reportValidity=()=>valid&&Boolean(els['customer-name'].value)&&Boolean(els.where.value)&&Boolean(els.consent.checked)&&Boolean(els.email.value.trim()||els.mobile.value.trim());
  els['catalogue-search'].reportValidity=()=>valid;
  els['catalogue-search'].reset=()=>{els['holiday-destination'].value='';els['holiday-category'].value='';els['holiday-duration'].value='';};
  els['customer-name'].value='QA traveller';els.travellers.value='3';els.email.value='qa@example.test';els.mobile.value='9000000000';
  els['departure-city'].value='Mumbai';els.budget.value='₹30,000–₹60,000';els.where.value='Kashmir';els.kind.value='Family escape';
  els.details.value='Anniversary & accessibility needs';els.consent.checked=true;els['holiday-month'].value='November';els.when.value='10–18 November';
  els['holiday-destination'].value='Andaman';els['holiday-category'].value='Domestic';els['holiday-duration'].value='5';
  const document={activeElement:new Node('active'),readyState:'complete',body:{style:{}},getElementById:id=>els[id],addEventListener(){},createElement:tag=>new Node(tag),createTextNode:text=>{const node=new Node('#text');node.textContent=text;return node;},querySelectorAll:()=>[],querySelector(){return null;}};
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
  assert.equal(first.children[1].children[0].textContent,expected[0].name);
  assert.equal(first.children[1].children.at(-1).href,`/tours/${expected[0].slug}`);
  assert.equal(first.children[0].children[0].src,'/'+photos[expected[0].id].small);
  assert.equal(first.children[0].children[0].alt,photos[expected[0].id].alt);
  assert.match(app.els['search-status'].textContent,/matching holidays/);
});

test('General search retains real 4-, 5-, 7-, 10-day and 12+-day catalogue matches',()=>{
  for(const requested of ['4','5','7','10','12+']){
    const app=setupDesktop();app.els['holiday-category'].value='';app.els['holiday-destination'].value='';app.els['holiday-duration'].value=requested;submitSearch(app);
    const shown=app.els['search-results'].children.filter(node=>node.className==='search-result');
    const actual=rows.filter(p=>requested==='12+'?parseInt(p.duration,10)>=12:parseInt(p.duration,10)===Number(requested));
    assert.ok(actual.length>0,`catalogue should contain a ${requested}-day match`);
    assert.equal(shown.length,actual.length,`${requested}-day filter result count`);
    assert.deepEqual(shown.map(card=>card.dataset.packageId),actual.map(p=>p.id));
    for(const card of shown){
      const days=parseInt(card.children[1].children[1].textContent.match(/(\d+) Days?/)[1],10);
      assert.ok(requested==='12+'?days>=12:days===Number(requested),`${card.dataset.packageId} actual duration should match ${requested}`);
    }
  }
});

test('Delhi & Agra / Domestic / 7 days shows ranked catalogue alternatives and a contextual custom-trip handoff',()=>{
  const app=setupDesktop();app.els['holiday-destination'].value='Delhi & Agra';app.els['holiday-category'].value='Domestic';app.els['holiday-duration'].value='7';submitSearch(app);
  const box=app.els['search-results'];
  assert.equal(box.children[0].textContent,'Other holidays you may like');
  assert.match(box.children[1].textContent,/do not meet all of your selected filters/);
  const cards=box.children.filter(node=>node.className==='search-result');
  assert.equal(cards.length,3);
  assert.equal(cards[0].dataset.packageId,'MH-077');
  assert.equal(cards[0].children[0].children[0].src,'/'+photos['MH-077'].small);
  assert.equal(cards[0].children[0].children[0].width,1280);assert.equal(cards[0].children[0].children[0].height,720);
  assert.equal(cards[0].children[1].children[0].textContent,'Closest match');
  assert.equal(cards[0].children[1].children[1].textContent,'Delhi Agra Heritage');
  assert.equal(cards[0].children[1].children[2].textContent,'Delhi & Agra · 5 Days / 4 Nights');
  assert.equal(cards[0].children[1].children.at(-1).href,'/tours/delhi-agra-heritage-mh-077');
  assert.match(cards[0].children[1].children[3].textContent,/Same destination;.*different duration/i);
  for(const card of cards.slice(1)){
    assert.equal(card.children[1].children[0].textContent,'Same duration, different destination');
    assert.match(card.children[1].children[3].textContent,/Same holiday type and selected duration/i);
    assert.notEqual(card.children[1].children[2].textContent,'Delhi & Agra · 7 Days / 6 Nights');
    assert.ok(rows.some(p=>p.id===card.dataset.packageId&&p.slug===card.children[1].children.at(-1).href.split('/').at(-1)));
  }
  const action=box.children.at(-1);assert.equal(action.className,'btn btn-dark search-custom-cta');
  assert.equal(action.dataset.analyticsEvent,'custom_itinerary_click');
  assert.match(action.innerHTML,/Request a Custom Itinerary/);assert.match(action.innerHTML,/<svg/);
  const url=new URL(action.href);assert.equal(url.hostname,'wa.me');assert.equal(url.pathname,'/917666018401');
  const message=url.searchParams.get('text');
  for(const part of ['Domestic','7 days','Delhi & Agra','customised holiday itinerary'])assert.ok(message.includes(part),`missing ${part}`);
  assert.doesNotMatch(action.innerHTML,/76660|917666/);
});

test('Zero-match search without suitable catalogue alternatives retains the custom WhatsApp action',()=>{
  const app=setupDesktop({catalogue:[]});app.els['holiday-destination'].value='Delhi & Agra';app.els['holiday-category'].value='Domestic';app.els['holiday-duration'].value='7';submitSearch(app);
  const box=app.els['search-results'];
  assert.equal(box.querySelectorAll('.search-result').length,0);
  assert.equal(box.children[0].textContent,'Let us plan a custom holiday for you.');
  assert.match(box.children.at(-1).innerHTML,/Request a Custom Itinerary/);
  assert.equal(box.querySelectorAll('h3').length,0);
});

test('Search reset clears filter values and results and returns focus to destination',()=>{
  const app=setupDesktop();submitSearch(app);assert.ok(app.els['search-results'].children.length);
  app.els['catalogue-reset'].listeners.click();
  assert.equal(app.els['holiday-destination'].value,'');assert.equal(app.els['holiday-category'].value,'');assert.equal(app.els['holiday-duration'].value,'');
  assert.equal(app.els['search-results'].children.length,0);assert.equal(app.els['search-status'].textContent,'');assert.equal(app.els['holiday-destination'].focused,true);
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

test('Holiday-window WhatsApp enquiry keeps Flexible valid and includes a chosen destination and matching trip duration',()=>{
  const radio=new Node('duration-5');radio.value='5';radio.checked=true;radio.attributes['aria-controls']='duration-panel';radio.nextElementSibling={textContent:'5 Days'};
  const panel=new Node('duration-panel');panel.querySelectorAll=()=>[];
  const status=new Node('duration-status'),allTours=new Node('view-all-tours');
  const choice=new Node('discovery-choice'),dates=new Node('discovery-dates'),travellers=new Node('discovery-travellers');
  const choiceLabel=new Node('choice-label'),datesLabel=new Node('dates-label'),travellerLabel=new Node('traveller-label');travellerLabel.querySelector=()=>new Node('traveller-optional');
  choice.closest=()=>choiceLabel;dates.closest=()=>datesLabel;travellers.closest=()=>travellerLabel;
  const close=new Node('discovery-close'),dialog=new Node('discovery-enquiry');dialog.querySelector=()=>close;dialog.showModal=()=>{dialog.open=true;};dialog.close=()=>{dialog.open=false;};
  const form=new Node('discovery-enquiry-form');form.reset=()=>{choice.value='';choice.selectedIndex=0;dates.value='';travellers.value='';};
  const link=new Node('holiday-window');link.textContent='Republic Day';link.dataset={kind:'window',window:'23–27 Jan 2027',enquiry:'Republic Day holiday window for 23–27 Jan 2027.',destinations:'Goa|Rajasthan|Thailand',durations:'5 Days / 4 Nights|5 Days / 4 Nights|5 Days / 4 Nights'};
  const ids={'duration-status':status,'view-all-tours':allTours,'discovery-enquiry':dialog,'discovery-enquiry-form':form,'discovery-enquiry-title':new Node(),'discovery-enquiry-context':new Node(),'discovery-choice':choice,'discovery-dates':dates,'discovery-travellers':travellers,'duration-panel':panel};
  const document={querySelectorAll(selector){if(selector==='[name="holiday-length"]')return[radio];if(selector==='[data-enquiry]')return[link];return[];},getElementById:id=>ids[id]||new Node(id)};
  const assigned=[];
  vm.runInNewContext(discoverySource,{document,window:{MODI_HOLIDAYS_CONFIG:{whatsappNumber:'917666018401'}},location:{assign:url=>assigned.push(url)},Option:function(label,value){this.label=label;this.value=value;}});
  link.listeners.click({preventDefault(){},ctrlKey:false,metaKey:false,shiftKey:false,altKey:false});
  assert.equal(dialog.open,true);assert.equal(choice.children[0].label,'Flexible');assert.equal(choice.disabled,false);
  form.listeners.submit({preventDefault(){}});
  let message=new URL(assigned.at(-1)).searchParams.get('text');assert.match(message,/Preferred destination: Flexible/);assert.match(message,/Trip duration: Flexible/);assert.match(message,/23–27 Jan 2027/);
  link.listeners.click({preventDefault(){},ctrlKey:false,metaKey:false,shiftKey:false,altKey:false});choice.value='Rajasthan';choice.selectedIndex=2;
  form.listeners.submit({preventDefault(){}});
  message=new URL(assigned.at(-1)).searchParams.get('text');assert.match(message,/Preferred destination: Rajasthan/);assert.match(message,/Trip duration: 5 Days \/ 4 Nights/);
  assert.equal(assigned.length,2);
});
