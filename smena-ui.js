/* Presentation only. The existing shift engine owns schedule data, totals, sharing and exports. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const all=s=>Array.from(document.querySelectorAll(s));
const themeKeys=['dark','light','lavender'];
const paneNames=['calculator','income','cycle','settings','info'];
const infoKeys=['app','story','guides','faq'];
const dayFmt=new Intl.DateTimeFormat('ru-RU',{weekday:'short',day:'numeric',month:'short'});
const DAYS_SHORT=['Вс','Пн','Вт','Ср','Чт','Пт','Сб'];
const isoDate=d=>toISO(d.getFullYear(),d.getMonth(),d.getDate());
const localDate=iso=>new Date(...iso.split('-').map((n,i)=>+n-(i===1?1:0)));
const monday=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate()-(d.getDay()+6)%7);
let weekMode=false, weekAnchor=monday(now),pickerYear=viewYear;
function setTheme(theme,remember){
 if(!themeKeys.includes(theme))theme='dark';
 document.documentElement.dataset.theme=theme;
 if(remember){try{localStorage.setItem('smena_web_theme',theme)}catch{}}
 all('[data-set-theme]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.setTheme===theme)));
 document.querySelector('meta[name=theme-color]').content={dark:'#111b27',light:'#e8edf5',lavender:'#ebecf6'}[theme];
}
all('[data-set-theme]').forEach(b=>b.onclick=()=>setTheme(b.dataset.setTheme,true));setTheme(document.documentElement.dataset.theme,false);
const accentKeys=['default','quartz','silk','mint','lav'];
function setColor(k,save=false){
 if(!accentKeys.includes(k))k='default';document.documentElement.dataset.accent=k;
 all('[data-color]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.color===k)));
 if(save)try{localStorage.setItem('smena_web_accent',k)}catch{}
}
try{setColor(localStorage.getItem('smena_web_accent'))}catch{setColor('default')}
all('[data-color]').forEach(b=>b.onclick=()=>setColor(b.dataset.color,true));
function showPane(focus=false){
 const key=location.hash.slice(1);const v=paneNames.includes(key)?key:infoKeys.includes(key)?'info':'calculator';
 all('.pane[data-pane]').forEach(p=>p.hidden=p.dataset.pane!==v);
 const dockV=['cycle','info'].includes(v)?'settings':v;
 all('[data-nav]').forEach(a=>{if(a.dataset.nav===dockV)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 document.body.dataset.pane=v;document.body.classList.add('app-ready');
 if(infoKeys.includes(key))requestAnimationFrame(()=>$(key)?.scrollIntoView({block:'start'}));else if(focus){window.scrollTo(0,0)}
 if(focus&&!infoKeys.includes(key)) {const main=$('content');main.tabIndex=-1;main.focus({preventScroll:true})}
}
window.addEventListener('hashchange',()=>showPane(true));showPane();
function switchView(week,rerender=true){weekMode=week;document.body.dataset.view=week?'week':'month';all('[data-view]').forEach(b=>{if(b.tagName==='BUTTON')b.setAttribute('aria-pressed',String((b.dataset.view==='week')===week))});if(rerender)render()}
window.shiftFullMonth=()=>switchView(false,false);
function setDate(y,m,anchor=1){viewYear=y;viewMonth=m;weekAnchor=monday(new Date(y,m,anchor));render()}
all('button[data-view]').forEach(b=>b.onclick=()=>{if(b.dataset.view==='week'&&!weekMode)weekAnchor=monday(new Date(viewYear,viewMonth,viewYear===now.getFullYear()&&viewMonth===now.getMonth()?now.getDate():1));switchView(b.dataset.view==='week')});
function stepMonth(n){const dt=new Date(viewYear,viewMonth+n,1);setDate(dt.getFullYear(),dt.getMonth(),1)}
window.shiftWeek=n=>{const d=new Date(weekAnchor.getFullYear(),weekAnchor.getMonth(),weekAnchor.getDate()+n*7);weekAnchor=d;viewYear=d.getFullYear();viewMonth=d.getMonth();render()};
$('prevMonth').onclick=()=>weekMode?window.shiftWeek(-1):stepMonth(-1);
$('nextMonth').onclick=()=>weekMode?window.shiftWeek(1):stepMonth(1);
$('todayBtn').onclick=()=>setDate(now.getFullYear(),now.getMonth(),now.getDate());
$('netShortcut').onclick=()=>{const t=$('netToggle');t.checked=!t.checked;t.dispatchEvent(new Event('input',{bubbles:true}))};
const dialog=$('monthDialog');
function pickPaint(){ $('yearLabel').textContent=pickerYear;const box=$('monthChoices');box.replaceChildren();MONTHS.forEach((v,m)=>{const b=document.createElement('button');b.type='button';b.textContent=v;b.dataset.m=String(m);b.setAttribute('aria-pressed',String(m===viewMonth&&pickerYear===viewYear));b.onclick=()=>{setDate(pickerYear,m,pickerYear===now.getFullYear()&&m===now.getMonth()?now.getDate():1);dialog.close()};box.append(b)})}
$('monthOpen').onclick=()=>{pickerYear=viewYear;pickPaint();dialog.showModal();(dialog.querySelector('[aria-pressed=true]')||$('monthClose')).focus()};
$('monthClose').onclick=()=>dialog.close();dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}};
$('yearPrev').onclick=()=>{pickerYear--;pickPaint()};$('yearNext').onclick=()=>{pickerYear++;pickPaint()};$('dialogToday').onclick=()=>{setDate(now.getFullYear(),now.getMonth(),now.getDate());dialog.close()};
document.addEventListener('click',e=>{const c=e.target.closest('.brush-chip');if(c)all('.brush-chip').forEach(x=>x.setAttribute('aria-pressed',String(x===c)))});
all('.brush-chip').forEach(x=>x.setAttribute('aria-pressed',String(x.classList.contains('active'))));
window.refreshShiftUI=function(r,opts,stats){
 $('forecastMonth').textContent='Прогноз · '+MONTHS[viewMonth];$('incomeTotal').textContent=fmtMoney(stats.netRounded);
 $('netModeLabel').textContent=opts.isNet?'На руки (−13%)':'До налога';
 $('netShortcut').setAttribute('aria-pressed',String(opts.isNet));
 const prevDate=new Date(viewYear,viewMonth-1,1);const prev=computeMonthStats(prevDate.getFullYear(),prevDate.getMonth(),r,opts);const difference=stats.netRounded-prev.netRounded;
 $('deltaPay').textContent=difference?(difference>0?'+':'−')+fmtMoney(Math.abs(difference))+' к прошлому месяцу':'Столько же, сколько в прошлом месяце';
 const hours=n=>Number(n).toLocaleString('ru-RU',{maximumFractionDigits:2});const over=stats.totalHours-stats.monthNorm;
 $('normLabel').textContent=hours(stats.totalHours)+' из '+hours(stats.monthNorm)+' ч';
 $('overtimeLabel').textContent=over>0?'+'+hours(over)+' ч':over<0?'Ещё '+hours(-over)+' ч':'Норма выполнена';$('progressFill').parentElement.classList.toggle('over',over>0);
 const pat=$('pattern');$('cycleNow').textContent=pat.selectedOptions[0]?.textContent||'Настроить график';
 const tomorrow=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);const shift=r.getShift(tomorrow.getFullYear(),tomorrow.getMonth(),tomorrow.getDate());
 const short={day:'День',day8:'День',night:'Ночь',full:'Сутки',off:'Выходной'};$('weekLead').textContent='Завтра · '+(short[shift.type]||shift.name)+(shift.work?' · '+hours(shift.hours)+' ч':'');
 const wk=$('weekDetails');wk.replaceChildren();
 for(let n=0;n<7;n++){const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()+n);const sh=r.getShift(d.getFullYear(),d.getMonth(),d.getDate());const el=document.createElement('div');el.className='mini-day'+(sh.work?' work':'');el.title=dayFmt.format(d)+': '+sh.name;el.innerHTML='<span>'+DAYS_SHORT[d.getDay()]+'</span><strong>'+d.getDate()+'</strong><small>'+(sh.work?hours(sh.hours)+' ч':'Вых')+'</small>';wk.append(el)}
 const wkEnd=new Date(weekAnchor.getFullYear(),weekAnchor.getMonth(),weekAnchor.getDate()+6);const startISO=isoDate(weekAnchor),endISO=isoDate(wkEnd);
 let wkShifts=0;all('#daysGrid .day-cell').forEach(c=>{c.hidden=weekMode&&(c.dataset.iso<startISO||c.dataset.iso>endISO);if(!c.hidden&&c.querySelector('.day-meta'))wkShifts++});
 $('calendarSub').textContent=(weekMode?'Смен за неделю · '+wkShifts:'Смен за месяц · '+stats.workDaysTotal);
 $('todayBtn').textContent=weekMode?weekAnchor.getDate()+' '+MONTHS_GEN[weekAnchor.getMonth()]+' – '+wkEnd.getDate()+' '+MONTHS_GEN[wkEnd.getMonth()]:MONTHS[viewMonth]+' '+viewYear;
 for(const [id,direction] of [['prevMonth','Предыдущ'],['nextMonth','Следующ']]) $(id).setAttribute('aria-label',direction+(weekMode?'ая неделя':'ий месяц'));
 const shleg=$('sharedLegendItem');shleg.hidden=!$('partnerToggle').checked;
};
switchView(false,false);render();
})();
