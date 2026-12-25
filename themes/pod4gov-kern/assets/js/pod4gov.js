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
    if(!i||i.tagName!=='IMG')return;
    i=i.closest('.card__img'); // Publii verpackt das Bild in <figure class="card__img">
    if(!i)return;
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
  // Datum der letzten Episode live aus dem Feed des Podcasts (nur wenn der Feed den Abruf aus dem Browser erlaubt)
  (function(){
    var times=document.querySelectorAll('time[data-feed]');
    if(!times.length||!window.fetch||!window.TextDecoder)return;
    var by={};
    times.forEach(function(t){var u=t.getAttribute('data-feed');(by[u]=by[u]||[]).push(t)});
    var urls=Object.keys(by),next=0;
    // Pausiert: letzte Episode älter als ein Jahr -> Eintrag markieren (Liste ausgegraut, Karte mit Banderole)
    // Beendet: letzte Episode älter als zwei Jahre -> Banderole zeigt "beendet" statt "pausiert"
    function mark(t){
      var d=t.getAttribute('datetime'),el=t.closest('tr,li.card');
      if(!el)return;
      var age=d?(Date.now()-new Date(d).getTime())/864e5:0,ended=age>730,ribbon=el.querySelector('.card__ribbon');
      el.classList.toggle('is-paused',age>365);
      el.classList.toggle('is-ended',ended);
      if(ribbon)ribbon.textContent=ended?'beendet':'pausiert';
    }
    times.forEach(mark);
    function parse(text){
      var f=text.search(/<(item|entry)[\s>]/);
      if(f<0)return null;
      var rest=text.slice(f),re=/<pubDate>([^<]+)<\/pubDate>|<(?:published|updated)>([^<]+)<\/(?:published|updated)>/g,m,n=0,best=null;
      while((m=re.exec(rest))&&n<3){var d=new Date((m[1]||m[2]).trim());if(!isNaN(d)){n++;if(!best||d>best)best=d}}
      return best;
    }
    function load(u){
      var ctl=new AbortController(),to=setTimeout(function(){ctl.abort()},10000);
      return fetch(u,{signal:ctl.signal,credentials:'omit',referrerPolicy:'no-referrer'}).then(function(r){
        if(!r.ok||!r.body)throw 0;
        var rd=r.body.getReader(),dec=new TextDecoder(),buf='';
        return (function pump(){
          return rd.read().then(function(x){
            if(x.value)buf+=dec.decode(x.value,{stream:true});
            var hits=(buf.slice(Math.max(0,buf.search(/<(item|entry)[\s>]/))).match(/<pubDate>|<published>|<updated>/g)||[]).length;
            if(x.done||hits>=3||buf.length>600000){try{ctl.abort()}catch(e){}return parse(buf)}
            return pump();
          });
        })();
      }).then(function(d){clearTimeout(to);return d},function(){clearTimeout(to);return null});
    }
    function show(u,d){
      by[u].forEach(function(t){
        t.setAttribute('datetime',d.toISOString().slice(0,10));
        t.textContent=d.toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'});
        mark(t);
      });
    }
    function worker(){
      var u=urls[next++];
      if(!u)return;
      load(u).then(function(d){if(d&&d.getFullYear()>2000&&d<=new Date(Date.now()+864e5*2))show(u,d)}).then(worker);
    }
    function start(){for(var i=0;i<6;i++)worker()}
    if(document.readyState==='complete')start();else window.addEventListener('load',start);
  })();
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
