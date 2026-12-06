'use strict';
document.getElementById('year').textContent=new Date().getFullYear();
let activeDialog=null, returnFocus=null;
function showDialog(id){returnFocus=document.activeElement;activeDialog=document.getElementById(id);activeDialog.classList.add('open');document.body.style.overflow='hidden';activeDialog.querySelector('button,input,a').focus();}
function hideDialog(){if(!activeDialog)return;activeDialog.classList.remove('open');activeDialog=null;document.body.style.overflow='';returnFocus?.focus();}
function toggleMenu(open){open?showDialog('menu'):hideDialog();}
function openEnquiry(){showDialog('enquiry');}
function closeEnquiry(){hideDialog();}
document.addEventListener('keydown',e=>{if(!activeDialog)return;if(e.key==='Escape')hideDialog();if(e.key==='Tab'){const items=[...activeDialog.querySelectorAll('button,a[href],input,select,textarea,summary')].filter(x=>x.getClientRects().length);const first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
document.getElementById('enquiry').addEventListener('click',e=>{if(e.target.id==='enquiry')hideDialog();});
const trip=document.getElementById('tripform');
function configuredWhatsAppNumber(){const configured=String(window.MODI_HOLIDAYS_CONFIG?.whatsappNumber||'');return /^[1-9]\d{9,14}$/.test(configured)?configured:'917666018401';}
function whatsAppUrl(message){return 'https://wa.me/'+configuredWhatsAppNumber()+'?text='+encodeURIComponent(message);}
function prepareMessage(){
  const value=id=>document.getElementById(id)?.value.trim()||'';
  const message=['Hello Modi Holidays, I would like to plan a journey.','Name: '+value('customer-name'),'Travellers: '+value('travellers'),'Email: '+(value('email')||'Not provided'),'Mobile: '+(value('mobile')||'Not provided'),'Travel style: '+value('kind'),'Destination / package: '+value('where'),'Departure city: '+(value('departure-city')||'Not specified'),'Preferred travel month: '+(value('holiday-month')||value('when')||'Flexible / not selected'),'Dates: '+(value('when')||'Not specified'),'Approximate budget per person: '+(value('budget')||'Not specified'),'Notes: '+(value('details')||'None')].join('\n');
  const url=whatsAppUrl(message);
  const link=document.getElementById('send-enquiry');link.href=url;link.hidden=false;
  const copy=document.getElementById('message-copy');copy.value=message;copy.hidden=false;
  document.getElementById('copy-enquiry').hidden=false;return url;
}
function validateEnquiry(){
  const email=document.getElementById('email'),mobile=document.getElementById('mobile');
  const message=!email.value.trim()&&!mobile.value.trim()?'Enter an email or mobile number so Modi Holidays can reply.':'';
  email.setCustomValidity(message);mobile.setCustomValidity(message);
  return trip.reportValidity();
}
trip.addEventListener('submit',e=>{e.preventDefault();if(!validateEnquiry())return;const url=prepareMessage();document.getElementById('status').textContent='Review your message in WhatsApp and press Send. If it did not open, use the link or copy the message below. Nothing has been saved on this website.';window.location.assign(url);});trip.addEventListener('input',()=>{if(!document.getElementById('message-copy').hidden)prepareMessage();});
document.getElementById('copy-enquiry').addEventListener('click',async()=>{if(!validateEnquiry())return;prepareMessage();try{await navigator.clipboard.writeText(document.getElementById('message-copy').value);document.getElementById('status').textContent='Message copied. Paste it into WhatsApp when ready.';}catch{document.getElementById('message-copy').focus();document.getElementById('message-copy').select();document.getElementById('status').textContent='Please copy the selected message manually.';}});
const catalogue=JSON.parse(document.getElementById('catalogue-data').textContent);
const search=document.getElementById('catalogue-search');
const searchForm=document.getElementById('catalogue-search');
const resultsBox=document.getElementById('search-results');
const searchStatus=document.getElementById('search-status');
const durationOf=p=>Number(p.durationDays)||parseInt(p.duration,10)||0;
const matchesCategory=(p,category)=>!category||p.category===category||(category==='Domestic'&&p.category==='Pilgrimage');
function createSearchCard(p,reason=''){
  const card=document.createElement('article');card.className='search-result';card.dataset.packageId=p.id;
  const figure=document.createElement('figure');figure.className='search-result-photo';
  const image=document.createElement('img');image.src=p.image;image.alt=p.imageAlt||`${p.destination} — ${p.name}`;image.loading='lazy';image.decoding='async';image.width=1280;image.height=850;figure.append(image);
  if(p.imageSource&&p.licenseUrl){const credit=document.createElement('figcaption');const source=document.createElement('a');source.href=p.imageSource;source.textContent=p.imageAuthor||'Photograph source';source.target='_blank';source.rel='noopener noreferrer';const licence=document.createElement('a');licence.href=p.licenseUrl;licence.textContent=p.license||'Image licence';credit.append(source,document.createTextNode(' · '),licence,document.createTextNode(' · Resized / cropped'));figure.append(credit);}
  const body=document.createElement('div');body.className='search-result-body';
  const meta=document.createElement('p');meta.className='search-result-meta';meta.textContent=`${p.destination} · ${p.duration}`;
  const heading=document.createElement('h3');heading.textContent=p.name;
  const itinerary=document.createElement('a');itinerary.href=`/tours/${p.slug}`;itinerary.textContent='View itinerary ↗';itinerary.className='search-result-link';
  body.append(meta,heading);if(reason){const difference=document.createElement('p');difference.className='search-result-difference';difference.textContent=reason;body.append(difference);}body.append(itinerary);card.append(figure,body);return card;
}
function customMessage(destination,category,days){return [
  'Hello Modi Holidays, I would like help with a customised holiday itinerary.',
  `Holiday type: ${category||'Flexible'}`,
  `Requested duration: ${days?`${days} days`:'Flexible'}`,
  `Requested destination: ${destination||'Flexible'}`,
  'Please suggest an itinerary based on these preferences.'
].join('\n');}
function addWhatsAppAction(box,message){
  const action=document.createElement('a');action.className='btn btn-dark search-custom-cta';action.href=whatsAppUrl(message);action.dataset.message=message;action.setAttribute('aria-label','Ask Modi Holidays to customise this trip on WhatsApp');
  action.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20.52 3.48A11.8 11.8 0 0 0 12.12 0C5.58 0 .25 5.32.25 11.87c0 2.09.55 4.13 1.59 5.92L.15 24l6.36-1.67a11.9 11.9 0 0 0 5.6 1.42h.01c6.55 0 11.88-5.33 11.88-11.88 0-3.17-1.23-6.15-3.48-8.39ZM12.12 21.7a9.8 9.8 0 0 1-4.99-1.37l-.36-.21-3.77.99 1.01-3.67-.24-.38a9.8 9.8 0 1 1 8.35 4.64Zm5.38-7.34c-.29-.15-1.72-.85-1.99-.95-.27-.1-.46-.15-.65.15-.2.29-.75.95-.92 1.14-.2.29-.22.31-.51.16-.29-.15-1.23-.45-2.34-1.44-.86-.77-1.44-1.72-1.61-2.01-.17-.29-.02-.45.13-.6.13-.13.29-.34.44-.51.15-.17.2-.29.29-.49.1-.2.05-.37-.02-.51-.07-.15-.65-1.57-.9-2.15-.24-.57-.48-.49-.65-.5h-.56c-.2 0-.51.07-.78.37-.27.29-1.02 1-1.02 2.43s1.05 2.82 1.2 3.01c.2.2 2.06 3.15 4.99 4.42.7.3 1.25.48 1.68.61.71.23 1.36.2 1.87.12.57-.08 1.72-.7 1.97-1.38.24-.68.17-1.26.1-1.38-.07-.12-.27-.2-.56-.34Z"/></svg><span>Customise My Trip on WhatsApp</span>';
  box.append(action);
}
function alternativesFor(destination,category,days){
  const picked=new Map();
  const add=(p,reason)=>{if(picked.size<3&&!picked.has(p.id))picked.set(p.id,{package:p,reason});};
  const candidates=catalogue.filter(p=>matchesCategory(p,category));
  if(destination){
    candidates.filter(p=>p.destination===destination&&(!days||durationOf(p)!==Number(days)))
      .sort((a,b)=>Math.abs(durationOf(a)-Number(days||durationOf(a)))-Math.abs(durationOf(b)-Number(days||durationOf(b)))||a.id.localeCompare(b.id))
      .forEach(p=>add(p,`Same destination · ${days?`different duration (${p.duration})`:'catalogue itinerary'}`));
  }
  if(category&&days){
    candidates.filter(p=>p.destination!==destination&&durationOf(p)===Number(days))
      .forEach(p=>add(p,`Same holiday type and ${days}-day duration · different destination`));
  }
  candidates.filter(p=>p.destination!==destination&&(!days||durationOf(p)!==Number(days)))
    .sort((a,b)=>Math.abs(durationOf(a)-Number(days||durationOf(a)))-Math.abs(durationOf(b)-Number(days||durationOf(b)))||a.id.localeCompare(b.id))
    .forEach(p=>add(p,category?`Same holiday type · different destination and ${days?`duration (${p.duration})`:'itinerary'}`:`Catalogue suggestion · differs from your selected filters`));
  return [...picked.values()];
}
searchForm.addEventListener('submit',e=>{
  e.preventDefault();const destination=document.getElementById('holiday-destination').value;const category=document.getElementById('holiday-category').value;const days=document.getElementById('holiday-duration').value;
  const exact=catalogue.filter(p=>(!destination||p.destination===destination)&&matchesCategory(p,category)&&(!days||durationOf(p)===Number(days)));
  resultsBox.replaceChildren();resultsBox.classList.remove('has-alternatives');
  if(exact.length){searchStatus.textContent=`${exact.length} matching holidays. Select a journey to view its full itinerary.`;exact.forEach(p=>resultsBox.append(createSearchCard(p)));return;}
  searchStatus.textContent='No exact match. Review catalogue alternatives or ask us to plan a custom holiday.';
  const heading=document.createElement('h3');heading.className='search-results-heading';heading.textContent='Other holidays you may like';
  const note=document.createElement('p');note.className='search-alternatives-note';note.textContent='These catalogue itineraries do not meet all of your selected filters. Travel dates and arrangements are confirmed only in a personalised quotation.';
  resultsBox.classList.add('has-alternatives');resultsBox.append(heading,note);
  const alternatives=alternativesFor(destination,category,days);
  alternatives.forEach(item=>resultsBox.append(createSearchCard(item.package,item.reason)));
  addWhatsAppAction(resultsBox,customMessage(destination,category,days));
  if(!alternatives.length){const empty=document.createElement('p');empty.className='search-no-alternatives';empty.textContent='Let us plan a custom holiday for you.';resultsBox.insertBefore(empty,resultsBox.children[2]||null);}
});
document.getElementById('catalogue-reset')?.addEventListener('click',()=>{searchForm.reset();resultsBox.replaceChildren();resultsBox.classList.remove('has-alternatives');searchStatus.textContent='';document.getElementById('holiday-destination').focus();});
for(const action of document.querySelectorAll('[data-home-whatsapp]')){const message=action.dataset.message||'Hello Modi Holidays, please help me plan a holiday.';action.href=whatsAppUrl(message);}
const homeFloat=document.querySelector('.home-whatsapp-float');
const searchPanel=document.getElementById('holiday-search');
if(homeFloat&&searchPanel&&'IntersectionObserver' in window){new IntersectionObserver(([entry])=>homeFloat.classList.toggle('is-obscured',entry.isIntersecting),{threshold:0.01}).observe(searchPanel);}

// The full enquiry form collects contact details and verifies CAPTCHA before CRM intake.
const crmLink=document.getElementById('crm-enquiry-link');
if(crmLink && window.MODI_HOLIDAYS_CONFIG?.publicEnquiryEndpoint==='/api/public/enquiries' && window.MODI_HOLIDAYS_CONFIG?.turnstileSiteKey){crmLink.hidden=false;crmLink.addEventListener('click',()=>{const destination=document.getElementById('where').value.trim();crmLink.href='plan-my-holiday.html'+(destination?'?destination='+encodeURIComponent(destination):'');});}
