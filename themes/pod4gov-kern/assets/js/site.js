/* pod4gov KERN – EUPL-1.2 */
(function(){
  // Hell/Dunkel-Umschalter
  var root=document.documentElement,tb=document.querySelector('[data-theme-toggle]');
  function applyTheme(t,save){
    root.setAttribute('data-kern-theme',t);
    document.body.classList.toggle('kern-dark',t==='dark');
    document.body.classList.toggle('kern-light',t!=='dark');
    if(tb){tb.textContent=t==='dark'?'Hell':'Dunkel';tb.setAttribute('aria-pressed',t==='dark'?'true':'false');tb.setAttribute('aria-label',t==='dark'?'Zum hellen Modus wechseln':'Zum dunklen Modus wechseln')}
    if(save){try{localStorage.setItem('pod4gov-theme',t)}catch(e){}}
  }
  applyTheme(root.getAttribute('data-kern-theme')==='dark'?'dark':'light',false);
  if(tb)tb.addEventListener('click',function(){applyTheme(root.getAttribute('data-kern-theme')==='dark'?'light':'dark',true)});
  // Cover, die nicht laden, durch Platzhalter ersetzen
  document.addEventListener('error',function(ev){
    var i=ev.target;
    if(!i||i.tagName!=='IMG'||!i.classList.contains('card__img'))return;
    var d=document.createElement('div');
    d.className='card__img card__img--empty';d.setAttribute('aria-hidden','true');
    var t=i.closest('.card').querySelector('.card__title');
    d.textContent=((t&&t.textContent.replace(/[^0-9A-Za-zÄÖÜäöü]/g,'')[0])||'#').toUpperCase();
    i.replaceWith(d);
  },true);
  document.querySelectorAll('[data-copy]').forEach(function(b){
    b.addEventListener('click',function(){
      var t=b.getAttribute('data-copy'),old=b.textContent;
      (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){b.textContent='Kopiert';setTimeout(function(){b.textContent=old},1800)}).catch(function(){window.prompt('URL kopieren:',t)});
    });
  });
  var chips=document.querySelectorAll('.chip[data-cat]');
  if(!chips.length)return;
  var view='table',cat='alle';
  var items=document.querySelectorAll('[data-cats]');
  function sel(v){return v==='cards'?'.view-cards':'.view-table'}
  function refresh(){
    items.forEach(function(r){
      var ok=cat==='alle'||(' '+r.getAttribute('data-cats')+' ').indexOf(' '+cat+' ')>-1;
      r.classList.toggle('hidden',!ok);
    });
    // Buchstaben-Trenner ausblenden, wenn kein sichtbarer Eintrag folgt
    document.querySelectorAll('tr.letter, li.card-letter').forEach(function(l){
      var n=l.nextElementSibling,any=false;
      while(n&&!n.classList.contains('letter')&&!n.classList.contains('card-letter')){if(!n.classList.contains('hidden'))any=true;n=n.nextElementSibling}
      l.classList.toggle('hidden',!any);
    });
    // Register: Ziel je nach Ansicht, Buchstaben ohne Treffer ausblenden
    document.querySelectorAll('.az a').forEach(function(a){
      var l=a.getAttribute('href').replace(/^#(buchstabe|karten)-/,'');
      var id=(view==='cards'?'karten-':'buchstabe-')+l;
      a.setAttribute('href','#'+id);
      var t=document.getElementById(id);
      var h=t&&(t.classList.contains('hidden')||(t.parentNode&&t.parentNode.classList.contains('hidden')));
      a.classList.toggle('hidden',!!h);
    });
  }
  chips.forEach(function(c){c.addEventListener('click',function(){
    cat=c.getAttribute('data-cat');
    chips.forEach(function(x){x.setAttribute('aria-pressed',x===c?'true':'false')});
    refresh();
  })});
  var btns=document.querySelectorAll('.view-toggle button');
  function setView(v){
    view=v;
    btns.forEach(function(b){b.setAttribute('aria-pressed',b.getAttribute('data-view')===v?'true':'false')});
    document.querySelector('.view-table').classList.toggle('hidden',v!=='table');
    document.querySelector('.view-cards').classList.toggle('hidden',v!=='cards');
    refresh();
  }
  btns.forEach(function(b){b.addEventListener('click',function(){setView(b.getAttribute('data-view'))})});
  refresh();
})();
