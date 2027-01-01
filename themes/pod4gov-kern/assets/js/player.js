/* pod4gov – Player für Podcastsammlung und Podcastkuration auf der Startseite. Ohne Bibliotheken.
   Die Folgen liefert podcast-player.php. Erst beim Abspielen wird etwas von fremden Servern geladen. Lizenz: EUPL-1.2 */
(function(){
  var vorlage=document.getElementById('player-vorlage'),bereiche=document.querySelectorAll('[data-player]');
  if(!vorlage||!bereiche.length)return;
  var SPEICHER='pod4gov-player',SICHTBAR=5,alle=[];
  var PFADE={start:'M8 5v14l11-7z',pause:'M6 5h4v14H6zM14 5h4v14h-4z',ton:'M3 9v6h4l5 5V4L7 9zM16 7.5v9a5 5 0 0 0 0-9z',stumm:'M3 9v6h4l5 5V4L7 9zM15 9.4 16.4 8 19 10.6 21.6 8 23 9.4 20.4 12 23 14.6 21.6 16 19 13.4 16.4 16 15 14.6 17.6 12z'};

  function symbol(name){
    var ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
    s.setAttribute('viewBox','0 0 24 24');s.setAttribute('class','player__symbol');s.setAttribute('aria-hidden','true');p.setAttribute('d',PFADE[name]);s.append(p);return s;
  }
  function el(art,klasse,text){var e=document.createElement(art);if(klasse)e.className=klasse;if(text!=null)e.textContent=text;return e}
  function zwei(n){return String(n).padStart(2,'0')}
  function uhr(s){s=Math.max(0,Math.floor(s||0));var h=Math.floor(s/3600);return (h?h+':'+zwei(Math.floor(s/60)%60):Math.floor(s/60))+':'+zwei(s%60)}
  function worte(s){s=Math.floor(s||0);var h=Math.floor(s/3600),m=Math.floor(s/60)%60;return [h&&h+(h>1?' Stunden':' Stunde'),m&&m+(m>1?' Minuten':' Minute'),(s%60)+' Sekunden'].filter(Boolean).join(' ')}
  function letzter(liste,zeit){var n=-1;liste.forEach(function(x,i){if(x.start<=zeit)n=i});return n}

  /* Hörpositionen: je Feed und Folge ein Eintrag, die neuesten 200. Vor jedem Schreiben neu lesen,
     damit sich zwei Player oder zwei offene Tabs nichts überschreiben. */
  function lesen(){try{return JSON.parse(localStorage.getItem(SPEICHER))||{}}catch(e){return {}}}
  function merken(schluessel,zeit){
    var m=lesen();delete m[schluessel];if(zeit)m[schluessel]=zeit;
    var k=Object.keys(m);k.slice(0,Math.max(0,k.length-200)).forEach(function(x){delete m[x]});
    try{localStorage.setItem(SPEICHER,JSON.stringify(m))}catch(e){}
  }
  /* Link zu einer Stelle: #sammlung-<Kennung>-<Sekunden> oder #kuration-… */
  function linkziel(name){var m=location.hash.match(/^#(sammlung|kuration)-([0-9a-f]{12})-(\d{1,6})$/);return m&&m[1]===name?{id:m[2],zeit:+m[3]}:null}

  function player(bereich){
    var name=bereich.dataset.player,quelle=bereich.dataset.quelle,status=bereich.querySelector('[data-status]');
    var folgen=[],nr=-1,geladen=false,anfang=0,zieht=false,absaetze=[],gemerkt=0,T={},a;

    function folge(){return folgen[nr]}
    function schluessel(){return name+'/'+folge().id}
    function dauer(){return geladen&&isFinite(a.duration)&&a.duration?a.duration:folge().dauer}
    function stelle(){return geladen?a.currentTime||anfang:anfang}
    function laeuft(){return geladen&&!a.paused}

    function zeilen(liste,eintraege,inhalt,klick){
      liste.replaceChildren.apply(liste,eintraege.map(function(x,i){
        var li=el('li'),b=el('button');b.type='button';b.append.apply(b,inhalt(x));b.addEventListener('click',function(){klick(i)});li.append(b);return li;
      }));
    }
    function waehlen(i,zeit){
      a.pause();a.removeAttribute('src');geladen=false;nr=i;gemerkt=0;
      var f=folge();
      anfang=zeit!=null?zeit:lesen()[schluessel()]||0;
      if(f.dauer&&anfang>f.dauer-5)anfang=0;
      T.podcast.textContent=f.podcast;T.titel.textContent=f.titel;
      T.meta.textContent=[new Date(f.zeit*1000).toLocaleDateString('de-DE',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Berlin'}),f.dauer?Math.max(1,Math.round(f.dauer/60))+' Min.':'',anfang?'weiter bei '+uhr(anfang):''].filter(Boolean).join(' · ');
      T.cover.replaceChildren((f.podcast||f.titel||'?').charAt(0).toUpperCase());
      T.fehler.hidden=true;T.kopiert.textContent='';T.anbieter.textContent=new URL(f.audio).host;
      T.text.textContent=f.text||'Zu dieser Folge gibt es keine Beschreibung.';
      T.datei.href=f.audio;T.seite.hidden=!f.link;if(f.link)T.seite.href=f.link;
      T.kapitelbereich.hidden=T.kapitelknoepfe.hidden=!f.kapitel.length;T.kapiteltitel.textContent='Kapitel ('+f.kapitel.length+')';
      zeilen(T.kapitel,f.kapitel,function(k){return [el('span','player__zeit',uhr(k.start)),el('span','',k.titel)]},function(n){springen(f.kapitel[n].start);abspielen()});
      absaetze=[];T.transkriptbereich.hidden=!f.transkript;T.transkriptbereich.open=false;T.transkript.hidden=true;T.transkript.replaceChildren();T.transkriptstatus.textContent='';T.suche.value='';
      Array.from(T.folgen.children).forEach(function(li,n){li.firstChild.setAttribute('aria-current',n===i);if(n===i)li.hidden=false});
      anzeigen();knoepfe();
    }
    function laden(){
      var f=folge();geladen=true;a.src=f.audio;if(anfang)a.currentTime=anfang;
      if(f.cover){var bild=new Image();bild.alt='';bild.referrerPolicy='no-referrer';bild.onload=function(){if(folge()===f)T.cover.replaceChildren(bild)};bild.src=f.cover}
    }
    function abspielen(){
      T.fehler.hidden=true;
      alle.forEach(function(p){if(p!==ich)p.anhalten()}); // immer nur einer spielt
      if(!geladen)laden();
      a.playbackRate=+T.tempo.value;
      medientasten();
      a.play().catch(function(e){if(e.name!=='AbortError')gestoert()});
    }
    function gestoert(){if(!geladen)return;anfang=stelle();a.pause();geladen=false;T.fehler.hidden=false;knoepfe()}
    function springen(zeit){
      var d=dauer();zeit=Math.max(0,d?Math.min(zeit,d-1):zeit);
      if(geladen)a.currentTime=zeit;else anfang=zeit;
      anzeigen(zeit);
    }
    function kapitelsprung(richtung){
      var k=folge().kapitel,n=letzter(k,stelle()+.3),ziel=richtung<0&&n>=0&&stelle()-k[n].start>4?n:n+richtung;
      if(k[ziel])springen(k[ziel].start);else if(richtung<0)springen(0);
    }
    function medientasten(){
      if(!('mediaSession' in navigator))return;
      var f=folge(),m=navigator.mediaSession;
      m.metadata=new MediaMetadata({title:f.titel,artist:f.podcast,album:'pod4gov',artwork:f.cover?[{src:f.cover}]:[]});
      [['play',abspielen],['pause',function(){a.pause()}],['seekbackward',function(){springen(stelle()-15)}],['seekforward',function(){springen(stelle()+30)}]].forEach(function(x){try{m.setActionHandler(x[0],x[1])}catch(e){}});
    }
    function anzeigen(zeit){
      var s=typeof zeit==='number'?zeit:stelle(),d=dauer(),k=folge().kapitel,n=letzter(k,s+.3);
      if(!zieht){T.position.max=Math.floor(d);T.position.value=Math.floor(s)}
      T.position.disabled=!d;
      T.position.setAttribute('aria-valuetext',worte(s)+(d?' von '+worte(d):''));
      T.jetzt.textContent=uhr(s);T.rest.textContent=d?'−'+uhr(d-s):'';
      T.aktuell.hidden=n<0;if(n>=0)T.aktuell.textContent='Kapitel: '+k[n].titel;
      Array.from(T.kapitel.children).forEach(function(li,i){li.firstChild.setAttribute('aria-current',i===n)});
      if(absaetze.length){
        var alt=T.transkript.querySelector('[aria-current=true]'),li=T.transkript.children[letzter(absaetze,s)],neu=li&&li.firstChild;
        if(alt!==neu){if(alt)alt.removeAttribute('aria-current');if(neu){neu.setAttribute('aria-current','true');if(laeuft()&&!T.suche.value&&!T.transkript.contains(document.activeElement))mitlesen()}}
      }
    }
    function mitlesen(){var b=T.transkript.querySelector('[aria-current=true]');T.transkript.scrollTop=b&&!T.suche.value?b.offsetTop-T.transkript.offsetTop-80:0}
    function knoepfe(){
      var an=laeuft();
      T.start.replaceChildren(symbol(an?'pause':'start'),el('span','',an?'Pause':'Abspielen'));
      Array.from(T.folgen.children).forEach(function(li,n){li.firstChild.firstChild.replaceWith(symbol(an&&n===nr?'pause':'start'))});
    }
    function lautstaerke(){var aus=a.muted||!a.volume;T.stumm.replaceChildren(symbol(aus?'stumm':'ton'));T.stumm.setAttribute('aria-label',aus?'Ton einschalten':'Ton ausschalten')}
    function sichern(){if(geladen&&a.currentTime>0&&!a.ended)merken(schluessel(),Math.floor(a.currentTime))}
    function umschalten(){if(laeuft())a.pause();else abspielen()}

    function transkriptLaden(){
      var f=folge();if(!T.transkriptbereich.open||absaetze.length)return;
      T.transkriptstatus.textContent='Transkript wird geladen …';
      fetch(quelle+'?feed='+name+'&transkript='+f.id).then(function(r){if(!r.ok)throw 0;return r.text()}).then(function(t){
        if(folge()!==f)return;
        var liste=[];
        t.replace(/\r\n?/g,'\n').split(/\n{2,}/).forEach(function(block){
          var z=block.split('\n'),n=z.findIndex(function(x){return x.indexOf('-->')>0});if(n<0)return;
          var start=z[n].split('-->')[0].trim().split(':').reduce(function(s,x){return s*60+parseFloat(x.replace(',','.'))},0);
          var text=z.slice(n+1).join(' ').replace(/<v\s+([^>]+)>/g,'$1: ').replace(/<[^>]+>/g,'').trim(),vor=liste[liste.length-1];
          if(!text)return;
          if(vor&&start-vor.start<15&&vor.text.length<220&&!/[.?!]$/.test(vor.text))vor.text+=' '+text;else liste.push({start:start,text:text});
        });
        if(!liste.length)throw 0;
        absaetze=liste;
        zeilen(T.transkript,liste,function(x){return [el('span','player__zeit',uhr(x.start)),el('span','',x.text)]},function(n){springen(liste[n].start);abspielen()});
        T.transkript.hidden=false;suchen();anzeigen();mitlesen();
      }).catch(function(){if(folge()===f)T.transkriptstatus.textContent='Das Transkript ist gerade nicht erreichbar.'});
    }
    function suchen(){
      var q=T.suche.value.trim().toLowerCase(),n=0;if(!absaetze.length)return;
      Array.from(T.transkript.children).forEach(function(li,i){var ok=!q||absaetze[i].text.toLowerCase().indexOf(q)>=0;li.hidden=!ok;if(ok)n++});
      T.transkriptstatus.textContent=n+(q?' Treffer':' Abschnitte');mitlesen();
    }
    function kopieren(){
      var link=location.origin+location.pathname+'#'+name+'-'+folge().id+'-'+Math.floor(stelle()),zeit=uhr(stelle());
      function vonHand(){T.kopiert.textContent='Bitte von Hand kopieren: '+link}
      if(!navigator.clipboard)return vonHand();
      navigator.clipboard.writeText(link).then(function(){T.kopiert.textContent='Link ab '+zeit+' kopiert.'},vonHand);
    }

    function aufbauen(daten,ziel){
      var teil=vorlage.content.cloneNode(true);
      teil.querySelectorAll('[data-t]').forEach(function(e){T[e.dataset.t]=e});
      a=T.audio;folgen=daten;
      zeilen(T.folgen,folgen,function(f){var t=el('span');t.append(el('span','player__podcast',f.podcast),el('span','player__folge',f.titel));return [symbol('start'),t,el('span','player__zeit',f.dauer?uhr(f.dauer):'')]},function(i){if(i===nr)umschalten();else{waehlen(i);abspielen()}});
      Array.from(T.folgen.children).forEach(function(li,i){li.hidden=i>=SICHTBAR});
      T.alle.hidden=folgen.length<=SICHTBAR;
      T.alle.addEventListener('click',function(){var erste=T.folgen.querySelector('li[hidden]');Array.from(T.folgen.children).forEach(function(li){li.hidden=false});T.alle.hidden=true;if(erste)erste.firstChild.focus()});
      T.start.addEventListener('click',umschalten);
      T.zurueck.addEventListener('click',function(){springen(stelle()-15)});
      T.vor.addEventListener('click',function(){springen(stelle()+30)});
      T.kapitelzurueck.addEventListener('click',function(){kapitelsprung(-1)});
      T.kapitelvor.addEventListener('click',function(){kapitelsprung(1)});
      T.position.addEventListener('input',function(){zieht=true;anzeigen(+T.position.value)});
      T.position.addEventListener('change',function(){zieht=false;springen(+T.position.value)});
      T.tempo.addEventListener('change',function(){a.playbackRate=+T.tempo.value});
      T.stumm.addEventListener('click',function(){a.muted=!a.muted;if(!a.muted&&!a.volume)a.volume=T.laut.value=1});
      T.laut.addEventListener('input',function(){a.muted=false;a.volume=+T.laut.value});
      T.transkriptbereich.addEventListener('toggle',transkriptLaden);
      T.suche.addEventListener('input',suchen);
      T.kopieren.addEventListener('click',kopieren);
      a.addEventListener('volumechange',lautstaerke);
      ['play','pause','loadedmetadata'].forEach(function(x){a.addEventListener(x,function(){knoepfe();anzeigen()})});
      a.addEventListener('timeupdate',function(){if(!geladen)return;anzeigen();if(Math.abs(a.currentTime-gemerkt)>5){gemerkt=a.currentTime;sichern()}});
      a.addEventListener('pause',sichern);
      a.addEventListener('error',function(){if(a.getAttribute('src'))gestoert()});
      a.addEventListener('ended',function(){merken(schluessel(),0);if(nr<folgen.length-1){waehlen(nr+1);abspielen()}});
      bereich.append(teil);status.textContent='';status.hidden=true;lautstaerke();oeffnen(ziel);
    }
    function oeffnen(ziel){
      var i=ziel?folgen.findIndex(function(f){return f.id===ziel.id}):-1;
      waehlen(Math.max(0,i),i>=0?ziel.zeit:null);
      if(!ziel)return;
      if(i<0){status.hidden=false;status.textContent='Die verlinkte Folge ist nicht mehr im Feed. Hier sind die neuesten.'}
      bereich.scrollIntoView();
    }
    function holen(ziel){
      status.hidden=false;status.textContent='Folgen werden geladen …';
      return fetch(quelle+'?feed='+name+(ziel?'&folge='+ziel.id:'')).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(d){if(!d.folgen||!d.folgen.length)throw 0;return d.folgen});
    }
    var ich={anhalten:function(){if(a&&!a.paused)a.pause()}};
    var start=linkziel(name);
    holen(start).then(function(d){aufbauen(d,start)}).catch(function(){status.hidden=false;status.textContent='Die Folgen lassen sich gerade nicht laden. Der Feed oben funktioniert trotzdem.'});
    window.addEventListener('hashchange',function(){
      var z=linkziel(name);if(!z||!a)return;
      if(folgen.some(function(f){return f.id===z.id})){status.hidden=true;oeffnen(z)}
      else location.reload(); // ältere Folge: mit ihr neu laden
    });
    return ich;
  }
  bereiche.forEach(function(b){alle.push(player(b))});
})();
