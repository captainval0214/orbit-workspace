const shapes = {
  orbit:'<ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-35 12 12)"/><circle cx="12" cy="12" r="7"/>',
  overview:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  board:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16m6-16v16"/>',
  chart:'<path d="M3 19h18M5 15l5-6 4 3 7-9"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
  check:'<path d="m5 12 5 5L20 7"/>',
  flag:'<path d="M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  edit:'<path d="m4 16 12-12 4 4L8 20H4v-4Zm9-9 4 4"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  reset:'<path d="M3 12a9 9 0 1 0 3-7M3 4v5h5"/>',
  chevron:'<path d="m9 6 6 6-6 6"/>',
  grid:'<path d="M4 7h16M4 12h16M4 17h16"/>'
};
const icon = name => '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(shapes[name]||'')+'</svg>';
const escapeHTML = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const statuses = ['To do','In progress','Done'];
const statusColors = ['#687987','#9b87ff','#00d9c4'];
let tasks = [], priorityFilter = 'All', timelineFilter = 'All';
const workspaceId = (()=>{
  let id;
  try { id=localStorage.getItem('orbit-workspace-id')||sessionStorage.getItem('orbit-workspace-id'); } catch {}
  if(!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)){
    id=crypto.randomUUID();
  }
  try { localStorage.setItem('orbit-workspace-id',id); } catch {}
  return id;
})();
const initials = name => String(name).split(' ').filter(Boolean).slice(0,2).map(s=>s[0]).join('').toUpperCase();
const dateLabel = date => date ? new Date(date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'}) : 'No date';
function avatar(name){
  const palette = ['#a591ff','#62ddbd','#f4ad6d','#79b6ff'];
  const i = [...String(name)].reduce((a,c)=>a+c.charCodeAt(0),0)%palette.length;
  return '<span class="avatar" style="--avatar:'+palette[i]+'">'+escapeHTML(initials(name))+'</span>';
}
async function api(path,options={}){
  const r=await fetch(path,{...options,headers:{'Content-Type':'application/json','X-Demo-Workspace':workspaceId,...options.headers}});
  const data=await r.json(); if(!r.ok)throw Error(data.error||(typeof data.detail==='string'?data.detail:'Check the task fields and try again.')); return data;
}
let toastTimer;
function toast(message){
  const el=document.querySelector('#toast');el.textContent=message;el.classList.add('visible');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('visible'),2800);
}
function miniBars(items){
  const counts=Array.from({length:8},(_,i)=>items.filter(t=>{
    const dates=tasks.map(x=>x.due).filter(Boolean).sort();
    if(!t.due||!dates.length)return false;
    const start=Date.parse(dates[0]), end=Date.parse(dates.at(-1));
    return Math.min(7,Math.floor((Date.parse(t.due)-start)/Math.max(86400000,end-start)*8))===i;
  }).length);
  const max=Math.max(...counts,1);
  return '<span class="mini-bars" aria-hidden="true">'+counts.map((n,i)=>'<i style="height:'+Math.max(15,n/max*100)+'%;--i:'+i+'"></i>').join('')+'</span>';
}
function metric(label,value,note,symbol,tone,items){
  return '<article class="metric '+tone+'"><div class="metric-top"><span>'+label+'</span><span class="metric-icon">'+icon(symbol)+'</span></div>'+
    '<div class="metric-body"><div><div class="metric-value">'+value+'</div><div class="metric-note">'+note+'</div></div>'+miniBars(items)+'</div></article>';
}
function smooth(points){
  if(!points.length)return '';
  let d='M'+points[0][0]+' '+points[0][1];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],mid=(a[0]+b[0])/2;
    d+=' C'+mid+' '+a[1]+' '+mid+' '+b[1]+' '+b[0]+' '+b[1];
  }
  return d;
}
function timelineChart(){
  const selected=tasks.filter(t=>t.due&&(timelineFilter==='All'||t.status!=='Done'));
  if(!selected.length)return '<div class="chart-empty">No dated tasks to display.</div>';
  const days=[...new Set(selected.map(t=>t.due))].sort();
  const W=720,H=198,L=36,R=15,T=16,B=30, bottom=H-B;
  const max=Math.max(4,Math.ceil(selected.length/4)*4);
  const coords=(predicate)=>days.map((day,i)=>[
    L+(W-L-R)*(Date.parse(day)-Date.parse(days[0]))/Math.max(Date.parse(days.at(-1))-Date.parse(days[0]),86400000),
    bottom-(bottom-T)*selected.filter(t=>t.due<=day&&predicate(t)).length/max
  ]);
  const all=coords(()=>true), done=coords(t=>t.status==='Done'), line=smooth(all), doneLine=smooth(done);
  const area=line+' L'+all.at(-1)[0]+' '+bottom+' L'+L+' '+bottom+' Z';
  let grid='';
  for(let i=0;i<=4;i++){
    const y=bottom-(bottom-T)*i/4;
    grid+='<line x1="'+L+'" y1="'+y+'" x2="'+(W-R)+'" y2="'+y+'" class="grid-line"/><text x="'+(L-9)+'" y="'+(y+4)+'" text-anchor="end">'+(max*i/4)+'</text>';
  }
  const labelIndexes=[...new Set(Array.from({length:Math.min(5,days.length)},(_,i)=>Math.round(i*(days.length-1)/Math.max(Math.min(5,days.length)-1,1))))];
  const labels=labelIndexes.map(i=>'<text x="'+all[i][0]+'" y="'+(H-8)+'" text-anchor="'+(i===0?'start':i===days.length-1?'end':'middle')+'">'+dateLabel(days[i])+'</text>').join('');
  const dots=all.map(([x,y],i)=>{
    const count=selected.filter(t=>t.due<=days[i]).length, complete=selected.filter(t=>t.due<=days[i]&&t.status==='Done').length;
    const label=dateLabel(days[i])+': '+count+' scheduled, '+complete+' completed';
    return '<circle cx="'+x+'" cy="'+y+'" r="4" class="chart-dot" tabindex="0" role="button" aria-label="'+label+'" data-x="'+x+'" data-date="'+dateLabel(days[i])+'" data-count="'+count+'" data-done="'+complete+'"/>';
  }).join('');
  const bars=all.map(([x],i)=>{
    const count=selected.filter(t=>t.due===days[i]).length, height=(bottom-T)*count/max;
    return '<rect x="'+(x-5)+'" y="'+(bottom-height)+'" width="10" height="'+height+'" rx="3" class="due-bar"><title>'+dateLabel(days[i])+': '+count+' due</title></rect>';
  }).join('');
  return '<div class="chart-wrap"><svg class="timeline-chart" viewBox="0 0 '+W+' '+H+'" role="group" aria-label="Cumulative scheduled tasks by due date">'+
    '<defs><linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#00d9c4" stop-opacity=".24"/><stop offset="1" stop-color="#00d9c4" stop-opacity=".01"/></linearGradient>'+
    '<filter id="glow"><feGaussianBlur stdDeviation="3"/></filter></defs>'+grid+
    '<path d="'+area+'" fill="url(#chartFill)"/>'+bars+'<path d="'+line+'" class="chart-glow" filter="url(#glow)"/>'+
    '<path d="'+line+'" pathLength="1" class="chart-line"/>'+(timelineFilter==='All'?'<path d="'+doneLine+'" class="done-line"/>':'')+
    '<line class="chart-guide" y1="'+T+'" y2="'+bottom+'"/>'+dots+labels+'</svg><div class="chart-tooltip" aria-hidden="true"></div></div>';
}
function bindChart(){
  const wrap=document.querySelector('.chart-wrap');
  if(!wrap)return;
  const svg=wrap.querySelector('svg'), dots=[...wrap.querySelectorAll('.chart-dot')];
  const guide=wrap.querySelector('.chart-guide'), tip=wrap.querySelector('.chart-tooltip');
  if(!dots.length)return;
  function show(dot){
    const x=Number(dot.dataset.x);
    guide.setAttribute('x1',x);guide.setAttribute('x2',x);guide.classList.add('shown');
    dots.forEach(d=>d.classList.toggle('selected',d===dot));
    tip.innerHTML='<strong>'+dot.dataset.date+'</strong><span><i></i>'+dot.dataset.count+' scheduled · '+dot.dataset.done+' completed</span>';
    tip.style.left=Math.min(82,Math.max(18,x/720*100))+'%';tip.classList.add('shown');
  }
  function hide(){guide.classList.remove('shown');tip.classList.remove('shown');dots.forEach(d=>d.classList.remove('selected'))}
  svg.addEventListener('pointermove',e=>{
    const rect=svg.getBoundingClientRect(), x=(e.clientX-rect.left)/rect.width*720;
    show(dots.reduce((a,b)=>Math.abs(Number(a.dataset.x)-x)<Math.abs(Number(b.dataset.x)-x)?a:b));
  });
  svg.addEventListener('pointerleave',hide);
  dots.forEach(d=>{
    d.addEventListener('focus',()=>show(d));d.addEventListener('blur',hide);d.addEventListener('click',()=>show(d));
    d.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();show(d)}else if(e.key==='Escape')hide()});
  });
}
function bindGlassSurfaces(){
  if(typeof matchMedia!=='function'||matchMedia('(prefers-reduced-motion: reduce)').matches||matchMedia('(pointer: coarse)').matches)return;
  document.querySelectorAll('.metric,.panel').forEach(surface=>{
    let frame=0,point;
    surface.addEventListener('pointermove',e=>{
      point=[e.clientX,e.clientY];
      if(frame)return;
      frame=requestAnimationFrame(()=>{
        const r=surface.getBoundingClientRect();
        surface.style.setProperty('--mx',(point[0]-r.left)/r.width*100+'%');
        surface.style.setProperty('--my',(point[1]-r.top)/r.height*100+'%');
        frame=0;
      });
    });
  });
}
function distribution(){
  const total=tasks.length, counts=statuses.map(s=>tasks.filter(t=>t.status===s).length);
  let offset=0;
  const segments=counts.map((n,i)=>{
    const start=offset; offset+=total?n/total*100:0;
    return statusColors[i]+' '+start+'% '+offset+'%';
  });
  const gradient=total?'conic-gradient('+segments.join(',')+')':'#303a4b';
  const percent=total?Math.round(counts[2]/total*100):0;
  return '<div class="status-body"><div class="donut-wrap"><div class="donut" style="background:'+gradient+'"><div class="donut-center"><strong>'+percent+'%</strong><span>Complete</span></div></div></div>'+
    '<div class="distribution-list">'+statuses.map((s,i)=>'<div><div class="status-row"><span class="legend-name"><i style="background:'+statusColors[i]+'"></i>'+s+'</span><b>'+counts[i]+'</b></div><div class="status-track"><i style="width:'+(total?counts[i]/total*100:0)+'%;background:'+statusColors[i]+'"></i></div></div>').join('')+'</div></div>';
}
function taskCard(t){
  return '<article class="task" draggable="true" data-id="'+t.id+'"><div class="task-top"><span class="pill '+t.priority.toLowerCase()+'">'+escapeHTML(t.priority)+'</span>'+
    '<button class="icon-btn" data-edit="'+t.id+'" aria-label="Edit '+escapeHTML(t.title)+'">'+icon('edit')+'</button></div>'+
    '<h3>'+escapeHTML(t.title)+'</h3><p>'+escapeHTML(t.description)+'</p><div class="task-foot">'+
    '<span class="person">'+avatar(t.owner)+'<span>'+escapeHTML(t.owner)+'</span></span><span class="due">'+icon('calendar')+dateLabel(t.due)+'</span></div>'+
    '<select class="form-select quick-move" data-move="'+t.id+'" aria-label="Move '+escapeHTML(t.title)+'">'+statuses.map(s=>'<option '+(s===t.status?'selected':'')+'>'+s+'</option>').join('')+'</select></article>';
}
shapes.team='<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1"/>';
shapes.search='<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>';
shapes.activity='<path d="M2 12h5l3-8 4 16 3-8h5"/>';
shapes.insights='<path d="M4 19h16M6 15l4-5 4 3 5-8"/><circle cx="19" cy="5" r="1.5"/>';
shapes.tour='<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z"/>';
const pages = {
  '/':{name:'Overview',icon:'overview'},
  '/board':{name:'Task board',icon:'board'},
  '/calendar':{name:'Calendar',icon:'calendar'},
  '/timeline':{name:'Delivery timeline',icon:'chart'},
  '/team':{name:'Team',icon:'team'},
  '/insights':{name:'Delivery insights',icon:'insights'},
  '/activity':{name:'Activity',icon:'activity'}
};
const route=Object.hasOwn(pages,location.pathname)?location.pathname:'/';
const page=pages[route];
let ownerFilter=new URLSearchParams(location.search).get('owner')||'All', searchTerm='';
const shortDate=()=>new Date().toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
function shell(){
  document.title=page.name+' · Orbit Workspace';
  const nav=Object.entries(pages).map(([path,p])=>'<a class="navlink '+(path===route?'active':'')+'" href="'+path+'" '+(path===route?'aria-current="page"':'')+'>'+icon(p.icon)+'<span>'+p.name+'</span></a>').join('');
  document.querySelector('#app').innerHTML=
    '<div class="studio-shell"><aside class="studio-sidebar"><a class="studio-brand" href="/"><span class="brandmark">'+icon('orbit')+'</span><span><strong>Orbit</strong><small>Workspace OS</small></span></a>'+
    '<div class="workspace-tag"><span class="workspace-dot"></span> Product workspace</div><div class="nav-label">Workspace</div><nav aria-label="Workspace navigation">'+nav+'</nav>'+
    '<div class="sidebar-bottom" id="workspace-progress"></div><div class="sidebar-profile">'+avatar('Orbit Admin')+'<span><b>Demo admin</b><small>Demo workspace</small></span></div></aside>'+
    '<main class="studio-main"><header class="studio-topbar"><div class="crumb"><a class="mobile-brand" href="/" aria-label="Orbit overview">'+icon('orbit')+'</a><span>Workspace</span>'+icon('chevron')+'<b>'+page.name+'</b></div>'+
    '<div class="top-meta"><button class="command-trigger" id="global-search" aria-label="Search workspace">'+icon('search')+'<span>Search</span><kbd>Ctrl K</kbd></button><button class="command-trigger" id="global-tour" aria-label="Start guided tour" title="Guided tour">'+icon('tour')+'<span>Tour</span></button><button class="command-trigger" id="global-reset" aria-label="Reset demo" title="Reset demo">'+icon('reset')+'</button><span class="top-divider"></span><button class="btn primary" id="global-new">'+icon('plus')+' New task</button></div></header>'+
    '<nav class="mobile-nav" aria-label="Mobile navigation">'+nav+'</nav><div class="content" id="content"><div class="loading">Loading workspace…</div></div></main></div>';
  document.querySelector('#global-new').onclick=()=>openTask();
  document.querySelector('#global-search').onclick=()=>openCommand();
  document.querySelector('#global-tour').onclick=()=>location.href='/?tour=0';
  document.querySelector('#global-reset').onclick=async()=>{
    if(!confirm('Reset this demo workspace to its sample tasks?'))return;
    try{await api('/api/demo/reset',{method:'POST'});await refreshTasks();toast('Demo workspace reset')}
    catch(e){toast(e.message)}
  };
}
function pageHeading(kicker,title,description,extra=''){
  return '<div class="page-heading"><div><p class="eyebrow"><i></i> '+kicker+'</p><h1>'+title+'</h1><p class="sub">'+description+'</p></div>'+extra+'</div>';
}
function statusPanel(){
  return '<section class="panel distribution"><div class="panel-head"><div><p class="eyebrow">Breakdown</p><h2>Task status</h2></div><span class="panel-icon">'+icon('overview')+'</span></div>'+distribution()+'</section>';
}
function timelinePanel(){
  return '<section class="panel timeline-panel"><div class="panel-head"><div><p class="eyebrow">Schedule</p><h2>Delivery timeline</h2><p class="sub">Cumulative tasks by due date</p></div>'+
    '<div class="segments" aria-label="Timeline filter">'+['All','Open'].map(x=>'<button data-timeline="'+x+'" class="'+(x===timelineFilter?'selected':'')+'" aria-pressed="'+(x===timelineFilter)+'">'+x+'</button>').join('')+'</div></div>'+
    '<div class="chart-legend"><span><i class="mint-dot"></i> '+(timelineFilter==='All'?'Scheduled':'Open')+'</span>'+(timelineFilter==='All'?'<span><i class="violet-dot"></i> Completed</span>':'')+
    '<span><i class="bar-dot"></i> Due that day</span></div>'+timelineChart()+'</section>';
}
function tableRows(list){
  if(!list.length)return '<div class="empty-state">No tasks to display.</div>';
  return '<div class="table-wrap"><table class="studio-table"><thead><tr><th>Task</th><th>Assignee</th><th>Status</th><th>Priority</th><th>Due</th><th></th></tr></thead><tbody>'+
    list.map(t=>'<tr><td class="table-title">'+escapeHTML(t.title)+'</td><td><span class="person">'+avatar(t.owner)+'<span>'+escapeHTML(t.owner)+'</span></span></td>'+
      '<td><span class="status-badge"><i style="background:'+statusColors[statuses.indexOf(t.status)]+'"></i>'+escapeHTML(t.status)+'</span></td>'+
      '<td><span class="pill '+t.priority.toLowerCase()+'">'+escapeHTML(t.priority)+'</span></td><td class="table-date">'+dateLabel(t.due)+'</td>'+
      '<td><button class="icon-btn" data-edit="'+t.id+'" aria-label="Edit '+escapeHTML(t.title)+'">'+icon('edit')+'</button></td></tr>').join('')+'</tbody></table></div>';
}
function overviewPage(){
  const done=tasks.filter(t=>t.status==='Done'), active=tasks.filter(t=>t.status==='In progress');
  const high=tasks.filter(t=>t.priority==='High'&&t.status!=='Done');
  return pageHeading('Workspace','Workspace overview','A live view of delivery, priorities and team progress.')+
    '<div class="metrics">'+metric('Total tasks',tasks.length,'Across workspace','layers','mint',tasks)+
    metric('In progress',active.length,'Currently active','clock','violet',active)+
    metric('Completed',done.length,'Delivered tasks','check','blue',done)+
    metric('High priority',high.length,'Open priorities','flag','amber',high)+'</div>'+
    '<div class="insight-grid">'+timelinePanel()+statusPanel()+'</div>'+
    '<section class="panel table-panel"><div class="panel-head"><div><p class="eyebrow">Workspace activity</p><h2>Recent tasks</h2></div><a class="text-link" href="/board">View board '+icon('chevron')+'</a></div>'+
    tableRows([...tasks].sort((a,b)=>b.id-a.id).slice(0,5))+'</section>'+
    '<section class="panel activity-preview"><div class="panel-head"><div><p class="eyebrow">Workspace history</p><h2>Recent activity</h2></div><a class="text-link" href="/activity">View activity '+icon('chevron')+'</a></div>'+activityList(activities.slice(0,3))+'</section>';
}
function boardPage(){
  const owners=[...new Set(tasks.map(t=>t.owner))].sort();
  return pageHeading('Workflow','Task board','Organize work across your delivery pipeline.')+
    '<section class="board-section"><div class="board-toolbar"><label class="search-field">'+icon('search')+'<input id="task-search" placeholder="Search tasks" value="'+escapeHTML(searchTerm)+'" aria-label="Search tasks"></label>'+
    '<div class="toolbar-filters"><select class="form-select" id="owner-filter" aria-label="Filter by assignee"><option value="All">All assignees</option>'+
    owners.map(o=>'<option value="'+escapeHTML(o)+'" '+(o===ownerFilter?'selected':'')+'>'+escapeHTML(o)+'</option>').join('')+'</select>'+
    '<select class="form-select" id="priority-filter" aria-label="Filter by priority">'+['All','High','Medium','Low'].map(p=>'<option value="'+p+'" '+(p===priorityFilter?'selected':'')+'>'+(p==='All'?'All priorities':p+' priority')+'</option>').join('')+'</select>'+
    '<select class="form-select" id="board-sort" aria-label="Sort tasks">'+[['Default','Default order'],['Due','Due date'],['Priority','Priority']].map(([v,l])=>'<option value="'+v+'" '+(v===boardSort?'selected':'')+'>'+l+'</option>').join('')+'</select></div></div><div id="board-lanes"></div></section>';
}
function renderLanes(){
  const visible=tasks.filter(t=>(ownerFilter==='All'||t.owner===ownerFilter)&&(priorityFilter==='All'||t.priority===priorityFilter)&&
    (t.title+' '+t.description+' '+t.owner).toLowerCase().includes(searchTerm.toLowerCase()));
  if(boardSort==='Due')visible.sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'));
  if(boardSort==='Priority'){const rank={High:0,Medium:1,Low:2};visible.sort((a,b)=>rank[a.priority]-rank[b.priority])}
  document.querySelector('#board-lanes').innerHTML='<div class="board">'+statuses.map((s,i)=>{
    const items=visible.filter(t=>t.status===s);
    return '<section class="lane" data-status="'+s+'"><div class="lane-head"><i style="background:'+statusColors[i]+'"></i><h3>'+s+'</h3><span class="lane-count">'+items.length+'</span></div>'+
      items.map(taskCard).join('')+'<button class="lane-add" data-add="'+s+'">'+icon('plus')+' Add task</button></section>';
  }).join('')+'</div>';
  bindTaskActions();
  document.querySelectorAll('[data-move]').forEach(select=>select.onchange=async()=>{
    const task=tasks.find(t=>t.id===Number(select.dataset.move));
    if(task&&task.status!==select.value)await saveTask({...task,status:select.value},task.id);
  });
  document.querySelectorAll('.task').forEach(c=>c.ondragstart=e=>{e.dataTransfer.setData('text/plain',c.dataset.id);e.dataTransfer.effectAllowed='move'});
  document.querySelectorAll('.lane').forEach(l=>{
    l.ondragover=e=>{e.preventDefault();l.classList.add('drag-over')};
    l.ondragleave=e=>{if(!l.contains(e.relatedTarget))l.classList.remove('drag-over')};
    l.ondrop=async e=>{e.preventDefault();l.classList.remove('drag-over');const t=tasks.find(x=>x.id===Number(e.dataTransfer.getData('text/plain')));if(t&&t.status!==l.dataset.status)await saveTask({...t,status:l.dataset.status},t.id)};
  });
}
function timelinePage(){
  const list=tasks.filter(t=>t.due&&(timelineFilter==='All'||t.status!=='Done')).sort((a,b)=>a.due.localeCompare(b.due));
  return pageHeading('Planning','Delivery timeline','Review scheduled work and upcoming delivery dates.')+
    '<div class="timeline-page">'+timelinePanel()+'</div><section class="panel table-panel"><div class="panel-head"><div><p class="eyebrow">Schedule detail</p><h2>Scheduled tasks</h2></div><span class="count-tag">'+list.length+' tasks</span></div>'+tableRows(list)+'</section>';
}
function teamPage(){
  const owners=[...new Set(tasks.map(t=>t.owner))].sort();
  const cards=owners.map(owner=>{
    const assigned=tasks.filter(t=>t.owner===owner), done=assigned.filter(t=>t.status==='Done').length;
    const active=assigned.filter(t=>t.status==='In progress').length, percent=Math.round(done/assigned.length*100);
    const segments=statuses.map((s,i)=>'<i style="width:'+assigned.filter(t=>t.status===s).length/assigned.length*100+'%;background:'+statusColors[i]+'"></i>').join('');
    return '<article class="panel member-card"><div class="member-head">'+avatar(owner)+'<div><h2>'+escapeHTML(owner)+'</h2><p class="sub">'+assigned.length+' assigned tasks</p></div></div>'+
      '<div class="member-stats"><span><b>'+active+'</b> In progress</span><span><b>'+done+'</b> Done</span></div>'+
      '<div class="member-track">'+segments+'</div><div class="member-foot"><span>'+percent+'% complete</span><a class="text-link" href="/board?'+new URLSearchParams({owner})+'">View tasks '+icon('chevron')+'</a></div></article>';
  }).join('');
  return pageHeading('People','Team workspace','Explore assignments and delivery progress by team member.')+
    (cards?'<div class="team-grid">'+cards+'</div>':'<div class="panel empty-state">Assign a task to create a team entry.</div>');
}
function bindTaskActions(){
  document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openTask(tasks.find(t=>t.id===Number(b.dataset.edit))));
  document.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>openTask(null,b.dataset.add));
}
function renderPage(){
  const done=tasks.filter(t=>t.status==='Done').length, percent=tasks.length?Math.round(done/tasks.length*100):0;
  document.querySelector('#workspace-progress').innerHTML='<div class="progress-label"><span>Delivery progress</span><b>'+percent+'%</b></div><div class="progress-track"><i style="width:'+percent+'%"></i></div><div class="progress-caption">'+done+' of '+tasks.length+' tasks complete</div>';
  const view=route==='/board'?boardPage():route==='/timeline'?timelinePage():route==='/team'?teamPage():route==='/calendar'?calendarPage():route==='/activity'?activityPage():route==='/insights'?insightsPage():overviewPage();
  document.querySelector('#content').innerHTML=view;
  if(route==='/board'){
    document.querySelector('#task-search').oninput=e=>{searchTerm=e.target.value;renderLanes()};
    document.querySelector('#owner-filter').onchange=e=>{ownerFilter=e.target.value;renderLanes()};
    document.querySelector('#priority-filter').onchange=e=>{priorityFilter=e.target.value;renderLanes()};
    document.querySelector('#board-sort').onchange=e=>{boardSort=e.target.value;renderLanes()};
    renderLanes();
  }else bindTaskActions();
  if(route==='/calendar')bindCalendar();
  if(route==='/activity')bindActivity();
  if(route==='/insights')bindInsights();
  document.querySelectorAll('[data-timeline]').forEach(b=>b.onclick=()=>{timelineFilter=b.dataset.timeline;renderPage()});
  bindChart();bindGlassSurfaces();
}
async function refreshTasks(){[tasks,activities]=await Promise.all([api('/api/tasks'),api('/api/activity')]);if(route==='/insights')await loadInsights(false);renderPage()}

async function saveTask(data,id){
  try{await api('/api/tasks'+(id?'/'+id:''),{method:id?'PUT':'POST',body:JSON.stringify(data)});closeTask();await refreshTasks();toast(id?'Task updated':'Task created')}
  catch(e){const err=document.querySelector('.dialog-error');if(err)err.textContent=e.message;else toast(e.message)}
}
function closeTask(){document.querySelector('#modal-root').innerHTML=''}
function openTask(task=null,status='To do',due=''){
  const t=task||{title:'',description:'',status,priority:'Medium',owner:'',due};
  const root=document.querySelector('#modal-root');
  root.innerHTML='<div class="overlay"><div class="dialog" role="dialog" aria-modal="true" aria-label="Task editor"><div class="dialog-head"><h2>'+(task?'Edit task':'New task')+'</h2><button class="icon-btn" id="close-modal" aria-label="Close">'+icon('close')+'</button></div><form id="task-form"><label>Task title<input class="form-control" name="title" required maxlength="120" value="'+escapeHTML(t.title)+'"></label><label>Description<textarea class="form-control" name="description" rows="3" maxlength="400">'+escapeHTML(t.description)+'</textarea></label><div class="form-row"><label>Status<select class="form-select" name="status">'+statuses.map(s=>'<option '+(s===t.status?'selected':'')+'>'+s+'</option>').join('')+'</select></label><label>Priority<select class="form-select" name="priority">'+['High','Medium','Low'].map(s=>'<option '+(s===t.priority?'selected':'')+'>'+s+'</option>').join('')+'</select></label></div><div class="form-row"><label>Assignee<input class="form-control" name="owner" maxlength="60" value="'+escapeHTML(t.owner)+'" placeholder="Name"></label><label>Due date<input class="form-control" name="due" type="date" value="'+escapeHTML(t.due)+'"></label></div><div class="dialog-error" role="alert"></div><div class="dialog-actions">'+(task?'<button type="button" class="btn secondary danger" id="delete-task">Delete</button>':'')+'<button type="button" class="btn secondary" id="cancel-task">Cancel</button><button class="btn primary" type="submit">Save task</button></div></form></div></div>';
  root.querySelector('#close-modal').onclick=closeTask;root.querySelector('#cancel-task').onclick=closeTask;
  root.querySelector('.overlay').onclick=e=>{if(e.target===e.currentTarget)closeTask()};
  root.querySelector('form').onsubmit=e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.target));data.owner=data.owner.trim()||'Unassigned';saveTask(data,task?.id)};
  if(task)root.querySelector('#delete-task').onclick=async()=>{if(!confirm('Delete this task?'))return;try{await api('/api/tasks/'+task.id,{method:'DELETE'});closeTask();await refreshTasks();toast('Task deleted')}catch(e){root.querySelector('.dialog-error').textContent=e.message}};
  root.querySelector('input').focus();
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(document.querySelector('.tour-dialog'))closeTour();else closeTask()}});



let activities=[], boardSort='Default', activityKind='All', activitySearch='';
const localDate=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today=localDate(new Date());
let calendarMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1);
let calendarSelected=today;
const eventInfo={
  created:['Created','plus'],moved:['Moved','board'],completed:['Completed','check'],
  updated:['Updated','edit'],deleted:['Deleted','close']
};
function activityList(list,grouped=false){
  if(!list.length)return '<div class="activity-empty"><span class="empty-icon">'+icon('activity')+'</span><div><strong>No activity to show</strong><p>Task changes will appear here as your workspace evolves.</p></div></div>';
  let lastDay='';
  return '<div class="activity-stream">'+list.map(a=>{
    const info=eventInfo[a.kind]||['Updated','edit'], stamp=new Date(a.created_at);
    const day=stamp.toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',year:'numeric'});
    const group=grouped&&day!==lastDay?'<div class="activity-day">'+day+'</div>':'';
    lastDay=day;
    const current=tasks.find(t=>t.id===a.task_id&&t.title===a.title);
    return group+'<div class="activity-item"><span class="event-icon event-'+a.kind+'">'+icon(info[1])+'</span>'+
      '<div class="event-copy"><div><b>'+escapeHTML(a.title)+'</b><span class="event-kind event-'+a.kind+'">'+info[0]+'</span></div>'+
      '<p>'+escapeHTML(a.detail)+'</p></div><div class="event-meta"><time datetime="'+escapeHTML(a.created_at)+'">'+stamp.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})+'</time>'+
      (current&&a.kind!=='deleted'?'<button class="icon-btn" data-edit="'+current.id+'" aria-label="Open '+escapeHTML(current.title)+'">'+icon('chevron')+'</button>':'')+'</div></div>';
  }).join('')+'</div>';
}
function activityPage(){
  return pageHeading('Workspace history','Activity feed','A chronological record of changes across your workspace.')+
    '<section class="panel feed-panel"><div class="panel-head"><div><p class="eyebrow">History</p><h2>Workspace events</h2></div><span class="count-tag">'+activities.length+' recent events</span></div>'+
    '<div class="feed-toolbar"><label class="search-field">'+icon('search')+'<input id="activity-search" aria-label="Search activity" placeholder="Search activity" value="'+escapeHTML(activitySearch)+'"></label>'+
    '<select class="form-select" id="activity-kind" aria-label="Filter activity">'+['All',...Object.keys(eventInfo)].map(k=>'<option value="'+k+'" '+(k===activityKind?'selected':'')+'>'+(k==='All'?'All events':eventInfo[k][0])+'</option>').join('')+'</select></div>'+
    '<div id="activity-list">'+filteredActivity()+'</div></section>';
}
function filteredActivity(){
  const query=activitySearch.toLowerCase().trim();
  return activityList(activities.filter(a=>(activityKind==='All'||a.kind===activityKind)&&
    (a.title+' '+a.detail).toLowerCase().includes(query)),true);
}
function bindActivity(){
  const update=()=>{document.querySelector('#activity-list').innerHTML=filteredActivity();bindTaskActions()};
  document.querySelector('#activity-search').oninput=e=>{activitySearch=e.target.value;update()};
  document.querySelector('#activity-kind').onchange=e=>{activityKind=e.target.value;update()};
}
function calendarPage(){
  const year=calendarMonth.getFullYear(), month=calendarMonth.getMonth();
  const first=new Date(year,month,1), offset=(first.getDay()+6)%7;
  const daysInMonth=new Date(year,month+1,0).getDate(), cells=Math.ceil((offset+daysInMonth)/7)*7;
  const monthName=first.toLocaleDateString('en-US',{month:'long',year:'numeric'});
  const days=Array.from({length:cells},(_,i)=>{
    const d=new Date(year,month,i-offset+1), key=localDate(d), items=tasks.filter(t=>t.due===key);
    return '<div class="calendar-cell '+(d.getMonth()!==month?'outside ':'')+(key===calendarSelected?'chosen':'')+'">'+
      '<button class="day-number '+(key===today?'today':'')+'" data-day="'+key+'" aria-label="'+d.toLocaleDateString('en-US',{dateStyle:'full'})+'" aria-pressed="'+(key===calendarSelected)+'">'+d.getDate()+'</button>'+
      '<div class="calendar-events">'+items.slice(0,2).map(t=>'<button class="calendar-event" data-edit="'+t.id+'" title="'+escapeHTML(t.title)+'"><i style="background:'+statusColors[statuses.indexOf(t.status)]+'"></i>'+escapeHTML(t.title)+'</button>').join('')+
      (items.length>2?'<button class="more-events" data-day="'+key+'">+'+(items.length-2)+' more</button>':'')+'</div></div>';
  }).join('');
  const agenda=tasks.filter(t=>t.due===calendarSelected);
  const selectedLabel=new Date(calendarSelected+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
  return pageHeading('Planning','Workspace calendar','Explore deadlines and select a day to see its agenda.')+
    '<section class="panel calendar-panel"><div class="panel-head"><div><p class="eyebrow">Monthly schedule</p><h2>'+monthName+'</h2></div>'+
    '<div class="calendar-controls"><button class="subtle-btn" data-month="-1" aria-label="Previous month">'+icon('chevron')+'</button>'+
    '<button class="subtle-btn" id="calendar-today">Today</button><button class="subtle-btn" data-month="1" aria-label="Next month">'+icon('chevron')+'</button></div></div>'+
    '<div class="calendar-scroll"><div class="calendar-grid"><div class="calendar-week">'+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>'<span>'+d+'</span>').join('')+'</div>'+
    '<div class="calendar-days">'+days+'</div></div></div></section>'+
    '<section class="panel agenda-panel"><div class="panel-head"><div><p class="eyebrow">Day agenda</p><h2>'+selectedLabel+'</h2></div>'+
    '<button class="subtle-btn" id="agenda-new">'+icon('plus')+' Add task</button></div>'+tableRows(agenda)+'</section>';
}
function bindCalendar(){
  document.querySelectorAll('[data-month]').forEach(b=>b.onclick=()=>{
    calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+Number(b.dataset.month),1);
    calendarSelected=localDate(calendarMonth);renderPage();
  });
  document.querySelector('#calendar-today').onclick=()=>{const d=new Date();calendarMonth=new Date(d.getFullYear(),d.getMonth(),1);calendarSelected=localDate(d);renderPage()};
  document.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{
    calendarSelected=b.dataset.day;const d=new Date(calendarSelected+'T12:00:00');
    calendarMonth=new Date(d.getFullYear(),d.getMonth(),1);renderPage();
  });
  document.querySelector('#agenda-new').onclick=()=>openTask(null,'To do',calendarSelected);
}
function openCommand(){
  if(document.querySelector('#command-root')||document.querySelector('.dialog'))return;
  const previous=document.activeElement, root=document.createElement('div');root.id='command-root';
  root.innerHTML='<div class="command-overlay"><section class="command-dialog" role="dialog" aria-modal="true" aria-label="Search workspace">'+
    '<div class="command-input">'+icon('search')+'<input id="command-query" placeholder="Search pages or tasks…" autocomplete="off" role="combobox" aria-expanded="true" aria-controls="command-results"><button class="command-esc" aria-label="Close search">Esc</button></div>'+
    '<div id="command-results" role="listbox"></div><div class="command-hint"><span>↑ ↓ Navigate</span><span>↵ Open</span><span>Esc Close</span></div></section></div>';
  document.body.appendChild(root);
  const input=root.querySelector('input'), results=root.querySelector('#command-results');
  let items=[], selected=0;
  function close(){root.remove();if(previous?.isConnected)previous.focus()}
  function render(){
    const q=input.value.toLowerCase().trim();
    const nav=Object.entries(pages).filter(([,p])=>p.name.toLowerCase().includes(q)).map(([path,p])=>({type:'Page',label:p.name,icon:p.icon,path}));
    const matches=tasks.filter(t=>(t.title+' '+t.owner+' '+t.status).toLowerCase().includes(q)).slice(0,q?8:3)
      .map(t=>({type:'Task',label:t.title,icon:'board',task:t}));
    items=[...nav,...matches].slice(0,12);selected=0;paint();
  }
  function paint(){
    results.innerHTML=items.length?items.map((item,i)=>'<button id="command-option-'+i+'" role="option" aria-selected="'+(i===selected)+'" class="command-item '+(i===selected?'selected':'')+'" data-index="'+i+'">'+
      '<span class="command-item-icon">'+icon(item.icon)+'</span><span>'+escapeHTML(item.label)+'</span><small>'+item.type+'</small></button>').join(''):'<div class="command-empty">No matching pages or tasks.</div>';
    if(items.length)input.setAttribute('aria-activedescendant','command-option-'+selected);else input.removeAttribute('aria-activedescendant');
    results.querySelector('.selected')?.scrollIntoView({block:'nearest'});
  }
  function choose(i){const item=items[i];if(!item)return;close();if(item.path)location.href=item.path;else openTask(item.task)}
  input.oninput=render;
  root.querySelector('.command-esc').onclick=close;
  root.querySelector('.command-overlay').onclick=e=>{if(e.target===e.currentTarget)close()};
  results.onclick=e=>{const button=e.target.closest('[data-index]');if(button)choose(Number(button.dataset.index))};
  root.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();close()}
    else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(items.length){selected=(selected+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;paint()}}
    else if(e.key==='Enter'&&e.target===input){e.preventDefault();choose(selected)}
    else if(e.key==='Tab'){e.preventDefault();input.focus()}
  });
  render();input.focus();
}
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
    if(document.querySelector('.dialog'))return;
    e.preventDefault();openCommand();
  }
});

let insightsDays=30, insightsData=null, selectedBucket=0;
async function loadInsights(repaint=true){
  const days=insightsDays;
  const data=await api('/api/insights?days='+days);
  if(days!==insightsDays)return;
  insightsData=data;selectedBucket=data.buckets.length-1;
  if(repaint)renderPage();
}
function insightStat(label,value,note,symbol,tone){
  return '<article class="panel insight-stat '+tone+'"><span class="insight-stat-icon">'+icon(symbol)+'</span><div><span>'+label+'</span><strong>'+value+'</strong><small>'+note+'</small></div></article>';
}
function bucketLabel(b){
  return dateLabel(b.start)+(b.start===b.end?'':' – '+dateLabel(b.end));
}
function insightsPage(){
  const heading=pageHeading('Delivery intelligence','Delivery insights','Explore throughput, capacity and deadlines across your workspace.');
  if(!insightsData)return heading+'<div class="panel empty-state">Loading insights…</div>';
  const d=insightsData, max=Math.max(1,...d.buckets.map(b=>b.completed));
  const maxLoad=Math.max(1,...d.workload.map(w=>w.open+w.done));
  const percent=d.total?Math.round(d.completed/d.total*100):0;
  const bucket=d.buckets[selectedBucket];
  return heading+
    '<div class="insights-stats">'+
      insightStat('Completion',percent+'%',d.completed+' of '+d.total+' tasks','check','mint')+
      insightStat('Completed in period',d.completions_in_period,'Recorded completions','chart','violet')+
      insightStat('Due in 7 days',d.due_soon,'Open tasks','calendar','blue')+
      insightStat('Overdue',d.overdue,'Open tasks past due','flag','amber')+'</div>'+
    '<div class="insights-grid"><section class="panel throughput-panel"><div class="panel-head"><div><p class="eyebrow">Activity</p><h2>Completion trend</h2><p class="sub">Completed task events by period</p></div>'+
    '<div class="segments" aria-label="Trend range">'+[7,30,90].map(n=>'<button data-insight-days="'+n+'" class="'+(n===insightsDays?'selected':'')+'" aria-pressed="'+(n===insightsDays)+'">'+n+'D</button>').join('')+'</div></div>'+
    '<div class="insight-chart" aria-label="Completion trend chart">'+d.buckets.map((b,i)=>
      '<button class="insight-column '+(i===selectedBucket?'selected':'')+'" data-bucket="'+i+'" aria-label="'+escapeHTML(bucketLabel(b))+' , '+b.completed+' completions"><span class="column-track"><i style="height:'+Math.max(3,b.completed/max*100)+'%"></i></span><small>'+dateLabel(b.start)+'</small></button>'
    ).join('')+'</div><div class="chart-readout" id="bucket-detail">'+escapeHTML(bucketLabel(bucket))+' · '+bucket.completed+' completed</div></section>'+
    '<section class="panel workload-panel"><div class="panel-head"><div><p class="eyebrow">Capacity</p><h2>Team workload</h2><p class="sub">Open and completed assignments</p></div></div>'+
    '<div class="workload-legend"><span><i></i> Open</span><span><i></i> Done</span></div>'+
    (d.workload.length?d.workload.map(w=>'<div class="workload-row"><a href="/board?'+new URLSearchParams({owner:w.owner})+'">'+avatar(w.owner)+
      '<span>'+escapeHTML(w.owner)+'</span></a><b>'+w.open+' / '+(w.open+w.done)+'</b><div class="workload-track"><i style="width:'+w.open/maxLoad*100+'%"></i><i style="width:'+w.done/maxLoad*100+'%"></i></div></div>').join(''):'<p class="sub">No assignments yet.</p>')+
    '</section></div><section class="panel table-panel risk-panel"><div class="panel-head"><div><p class="eyebrow">Attention</p><h2>Upcoming and overdue</h2><p class="sub">Open tasks due within seven days or already overdue</p></div><span class="count-tag">'+(d.overdue+d.due_soon)+' tasks</span></div>'+
    tableRows(d.at_risk)+'</section>';
}
function bindInsights(){
  document.querySelectorAll('[data-insight-days]').forEach(b=>b.onclick=async()=>{
    insightsDays=Number(b.dataset.insightDays);
    try{await loadInsights()}catch(e){toast(e.message)}
  });
  document.querySelectorAll('[data-bucket]').forEach(b=>{
    const select=()=>{
      selectedBucket=Number(b.dataset.bucket);
      document.querySelectorAll('[data-bucket]').forEach(x=>x.classList.toggle('selected',x===b));
      const item=insightsData.buckets[selectedBucket];
      document.querySelector('#bucket-detail').textContent=bucketLabel(item)+' · '+item.completed+' completed';
    };
    b.onclick=select;b.onfocus=select;
  });
}

const tourSteps=[
  {path:'/',title:'Workspace overview',description:'Start with delivery progress, priorities and recent activity.',icon:'overview'},
  {path:'/board',title:'Move work forward',description:'Drag tasks between lanes, change their status or open a card to edit it.',icon:'board'},
  {path:'/calendar',title:'Plan the schedule',description:'Select a day to see its agenda and add a task directly to that date.',icon:'calendar'},
  {path:'/insights',title:'Explore delivery insights',description:'Compare completion trends, team workload and upcoming deadlines.',icon:'insights'},
  {path:'/activity',title:'Review the activity feed',description:'See how task changes are recorded. You can reset the demo from the header at any time.',icon:'activity'}
];
function closeTour(){
  document.querySelector('#modal-root').innerHTML='';
  const url=new URL(location.href);url.searchParams.delete('tour');history.replaceState(null,'',url);
  document.querySelector('#global-tour')?.focus();
}
function openTour(){
  const value=new URLSearchParams(location.search).get('tour');
  if(value===null||!/^\d+$/.test(value))return;
  const index=Number(value), step=tourSteps[index];
  if(!step||step.path!==route)return;
  const root=document.querySelector('#modal-root');
  root.innerHTML='<div class="overlay tour-overlay"><section class="tour-dialog" role="dialog" aria-modal="true" aria-label="Guided tour">'+
    '<div class="tour-top"><span class="tour-symbol">'+icon(step.icon)+'</span><button class="icon-btn" id="tour-close" aria-label="Close tour">'+icon('close')+'</button></div>'+
    '<p class="eyebrow">Guided tour · '+(index+1)+' of '+tourSteps.length+'</p><h2>'+step.title+'</h2><p class="sub">'+step.description+'</p>'+
    '<div class="tour-progress" aria-hidden="true">'+tourSteps.map((_,i)=>'<i class="'+(i<=index?'filled':'')+'"></i>').join('')+'</div>'+
    '<div class="tour-actions">'+(index?'<button class="btn secondary" id="tour-back">Previous</button>':'<button class="btn secondary" id="tour-exit">Close</button>')+
    '<button class="btn primary" id="tour-next">'+(index===tourSteps.length-1?'Finish':'Next view')+' '+icon('chevron')+'</button></div></section></div>';
  root.querySelector('#tour-close').onclick=closeTour;
  if(index)root.querySelector('#tour-back').onclick=()=>location.href=tourSteps[index-1].path+'?tour='+(index-1);
  else root.querySelector('#tour-exit').onclick=closeTour;
  root.querySelector('#tour-next').onclick=()=>index===tourSteps.length-1?closeTour():location.href=tourSteps[index+1].path+'?tour='+(index+1);
  root.querySelector('.tour-overlay').onclick=e=>{if(e.target===e.currentTarget)closeTour()};
  root.querySelector('.tour-dialog').onkeydown=e=>{
    if(e.key!=='Tab')return;
    const buttons=[...root.querySelectorAll('.tour-dialog button')];
    const first=buttons[0], last=buttons.at(-1);
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  };
  root.querySelector('#tour-next').focus();
}

shell();
openTour();
refreshTasks().catch(e=>toast(e.message));
