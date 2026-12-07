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
const searchForm=document.getElementById('catalogue-search');
const resultsBox=document.getElementById('search-results');
const searchStatus=document.getElementById('search-status');
const searchHelp=document.getElementById('search-whatsapp-help');
const durationOf=p=>Number(p.durationDays)||parseInt(p.duration,10)||0;
const matchesCategory=(p,category)=>!category||p.category===category||(category==='Domestic'&&p.category==='Pilgrimage');
const matchesDuration=(p,selection)=>!selection||(selection==='12+'?durationOf(p)>=12:durationOf(p)===Number(selection));
const compareNearDuration=(a,b,target)=>Math.abs(durationOf(a)-target)-Math.abs(durationOf(b)-target)||a.id.localeCompare(b.id);
function createSearchCard(p,badge='',reason=''){
  const card=document.createElement('article');card.className='search-result';card.dataset.packageId=p.id;
  const figure=document.createElement('figure');figure.className='search-result-photo';
  const image=document.createElement('img');image.src=p.image;image.alt=p.imageAlt||`${p.destination} — ${p.name}`;image.loading='lazy';image.decoding='async';image.width=1280;image.height=720;figure.append(image);
  if(p.imageSource&&p.licenseUrl){const credit=document.createElement('figcaption');const source=document.createElement('a');source.href=p.imageSource;source.textContent=p.imageAuthor||'Photograph source';source.target='_blank';source.rel='noopener noreferrer';const licence=document.createElement('a');licence.href=p.licenseUrl;licence.textContent=p.license||'Image licence';credit.append(source,document.createTextNode(' · '),licence,document.createTextNode(' · Resized / cropped'));figure.append(credit);}
  const body=document.createElement('div');body.className='search-result-body';
  if(badge){const match=document.createElement('span');match.className='search-result-badge';match.textContent=badge;body.append(match);}
  const heading=document.createElement('h3');heading.textContent=p.name;
  const meta=document.createElement('p');meta.className='search-result-meta';meta.textContent=`${p.destination} · ${p.duration}`;
  const itinerary=document.createElement('a');itinerary.href=`/tours/${p.slug}`;itinerary.textContent='View Itinerary ↗';itinerary.className='search-result-link';
  body.append(heading,meta);if(reason){const difference=document.createElement('p');difference.className='search-result-difference';difference.textContent=reason;body.append(difference);}body.append(itinerary);card.append(figure,body);return card;
}
function customMessage(destination,category,days){return [
  'Hello Modi Holidays, I would like help with a customised holiday itinerary.',
  `Holiday type: ${category||'Flexible'}`,
  `Requested duration: ${days?(days==='12+'?'12+ days':`${days} days`):'Flexible'}`,
  `Requested destination: ${destination||'Flexible'}`,
  'Please suggest an itinerary based on these preferences.'
].join('\n');}
function addWhatsAppAction(box,message){
  const action=document.createElement('a');action.className='btn btn-dark search-custom-cta';action.href=whatsAppUrl(message);action.dataset.message=message;action.setAttribute('aria-label','Ask Modi Holidays to customise this trip on WhatsApp');
  action.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20.52 3.48A11.8 11.8 0 0 0 12.12 0C5.58 0 .25 5.32.25 11.87c0 2.09.55 4.13 1.59 5.92L.15 24l6.36-1.67a11.9 11.9 0 0 0 5.6 1.42h.01c6.55 0 11.88-5.33 11.88-11.88 0-3.17-1.23-6.15-3.48-8.39ZM12.12 21.7a9.8 9.8 0 0 1-4.99-1.37l-.36-.21-3.77.99 1.01-3.67-.24-.38a9.8 9.8 0 1 1 8.35 4.64Zm5.38-7.34c-.29-.15-1.72-.85-1.99-.95-.27-.1-.46-.15-.65.15-.2.29-.75.95-.92 1.14-.2.29-.22.31-.51.16-.29-.15-1.23-.45-2.34-1.44-.86-.77-1.44-1.72-1.61-2.01-.17-.29-.02-.45.13-.6.13-.13.29-.34.44-.51.15-.17.2-.29.29-.49.1-.2.05-.37-.02-.51-.07-.15-.65-1.57-.9-2.15-.24-.57-.48-.49-.65-.5h-.56c-.2 0-.51.07-.78.37-.27.29-1.02 1-1.02 2.43s1.05 2.82 1.2 3.01c.2.2 2.06 3.15 4.99 4.42.7.3 1.25.48 1.68.61.71.23 1.36.2 1.87.12.57-.08 1.72-.7 1.97-1.38.24-.68.17-1.26.1-1.38-.07-.12-.27-.2-.56-.34Z"/></svg><span>Request a Custom Itinerary</span>';
  box.append(action);
}
function alternativesFor(destination,category,days){
  const picked=[];const used=new Set();
  const add=(p,label,reason)=>{if(picked.length<3&&!used.has(p.id)){used.add(p.id);picked.push({package:p,label:picked.length?label:'Closest match',reason});}};
  const candidates=catalogue.filter(p=>matchesCategory(p,category));
  if(destination){
    candidates.filter(p=>p.destination===destination&&!matchesDuration(p,days))
      .sort((a,b)=>compareNearDuration(a,b,days==='12+'?12:Number(days)||durationOf(a)))
      .forEach(p=>add(p,'Same destination, different duration',`Same destination; this itinerary has a different duration (${p.duration}).`));
  }
  if(category&&days){
    candidates.filter(p=>p.destination!==destination&&matchesDuration(p,days))
      .sort((a,b)=>a.id.localeCompare(b.id))
      .forEach(p=>add(p,'Same duration, different destination',`Same holiday type and selected duration; this itinerary is in ${p.destination}.`));
  }
  if(category&&days){
    const target=days==='12+'?12:Number(days);
    candidates.filter(p=>p.destination!==destination&&!matchesDuration(p,days)&&Math.abs(durationOf(p)-target)<=2)
      .sort((a,b)=>compareNearDuration(a,b,target))
      .forEach(p=>add(p,'Alternative holiday option',`Same holiday type; different destination and duration (${p.duration}).`));
  }
  return picked;
}
searchForm.addEventListener('submit',e=>{
  e.preventDefault();const destination=document.getElementById('holiday-destination').value;const category=document.getElementById('holiday-category').value;const days=document.getElementById('holiday-duration').value;
  const exact=catalogue.filter(p=>(!destination||p.destination===destination)&&matchesCategory(p,category)&&matchesDuration(p,days));
  resultsBox.replaceChildren();resultsBox.classList.remove('has-alternatives','has-search-results');
  if(exact.length){if(searchHelp)searchHelp.hidden=false;searchStatus.textContent=`${exact.length} matching holidays. Select a journey to view its full itinerary.`;exact.forEach(p=>resultsBox.append(createSearchCard(p)));return;}
  searchStatus.textContent='No exact match. Review catalogue alternatives or ask us to plan a custom holiday.';
  const alternatives=alternativesFor(destination,category,days);
  resultsBox.classList.add('has-search-results');
  if(alternatives.length){
    const heading=document.createElement('h3');heading.className='search-results-heading';heading.textContent='Other holidays you may like';
    const note=document.createElement('p');note.className='search-alternatives-note';note.textContent='These catalogue itineraries do not meet all of your selected filters. Travel dates and arrangements are confirmed only in a personalised quotation.';
    resultsBox.classList.add('has-alternatives');resultsBox.append(heading,note);
    alternatives.forEach(item=>resultsBox.append(createSearchCard(item.package,item.label,item.reason)));
  }else{
    const empty=document.createElement('p');empty.className='search-no-alternatives';empty.textContent='Let us plan a custom holiday for you.';resultsBox.append(empty);
  }
  if(searchHelp)searchHelp.hidden=true;
  addWhatsAppAction(resultsBox,customMessage(destination,category,days));
});
const destinationField=document.getElementById('holiday-destination');
const categoryField=document.getElementById('holiday-category');
const durationField=document.getElementById('holiday-duration');
function updateSearchHelp(){if(searchHelp){searchHelp.href=whatsAppUrl(customMessage(destinationField.value,categoryField.value,durationField.value));searchHelp.hidden=false;}}
[destinationField,categoryField,durationField].forEach(field=>field.addEventListener('change',()=>{updateSearchHelp();resultsBox.replaceChildren();resultsBox.classList.remove('has-alternatives','has-search-results');searchStatus.textContent='';}));
updateSearchHelp();
document.getElementById('catalogue-reset')?.addEventListener('click',()=>{searchForm.reset();resultsBox.replaceChildren();resultsBox.classList.remove('has-alternatives','has-search-results');searchStatus.textContent='';searchHelp.hidden=false;updateSearchHelp();destinationField.focus();});
for(const action of document.querySelectorAll('[data-home-whatsapp]')){const message=action.dataset.message||'Hello Modi Holidays, please help me plan a holiday.';action.href=whatsAppUrl(message);}
const homeFloat=document.querySelector('.home-whatsapp-float');
const searchPanel=document.getElementById('holiday-search');
if(homeFloat&&searchPanel&&'IntersectionObserver' in window){new IntersectionObserver(([entry])=>homeFloat.classList.toggle('is-obscured',entry.isIntersecting),{threshold:0.01}).observe(searchPanel);}

// The full enquiry form collects contact details and verifies CAPTCHA before CRM intake.
const crmLink=document.getElementById('crm-enquiry-link');
if(crmLink && window.MODI_HOLIDAYS_CONFIG?.publicEnquiryEndpoint==='/api/public/enquiries' && window.MODI_HOLIDAYS_CONFIG?.turnstileSiteKey){crmLink.hidden=false;crmLink.addEventListener('click',()=>{const destination=document.getElementById('where').value.trim();crmLink.href='plan-my-holiday.html'+(destination?'?destination='+encodeURIComponent(destination):'');});}
