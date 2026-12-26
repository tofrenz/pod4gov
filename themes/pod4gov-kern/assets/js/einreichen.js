/* pod4gov: Formular „Podcast einreichen“ – EUPL-1.2 */
(function(){
  var dlg=document.getElementById('podcast-einreichen');
  if(!dlg||!dlg.showModal||!window.fetch)return;
  document.documentElement.classList.add('js-einreichen');
  var form=dlg.querySelector('form'),felder=dlg.querySelector('[data-felder]'),meldung=dlg.querySelector('[data-meldung]');
  var senden=form.querySelector('[type=submit]'),zu=form.querySelector('.kern-dialog__footer [data-einreichen-zu]'),laeuft=false;
  var ZIEL=form.getAttribute('action'),MAIL='pod4gov@focn.de';
  var T={
    webseite:'Bitte eine vollständige Webadresse angeben, zum Beispiel https://beispiel.de/podcast.',
    feed:'Bitte eine vollständige Feed-Adresse angeben, zum Beispiel https://beispiel.de/feed.xml.',
    email:'Bitte eine gültige E-Mail-Adresse angeben, zum Beispiel name@beispiel.de.'
  };
  form.noValidate=true;

  function melden(art,text){
    meldung.innerHTML='';
    if(!text)return;
    var a=document.createElement('div'),k=document.createElement('div'),i=document.createElement('span'),t=document.createElement('span');
    a.className='kern-alert kern-alert--'+art;k.className='kern-alert__header';
    i.className='kern-icon kern-icon--'+art;i.setAttribute('aria-hidden','true');
    t.className='kern-title';t.textContent=text;
    k.appendChild(i);k.appendChild(t);a.appendChild(k);meldung.appendChild(a);
  }
  function fehler(name,text){
    var e=form.elements[name],box=e.closest('.kern-form-input'),id=e.id+'-fehler',p=document.getElementById(id);
    if(p)p.remove();
    box.classList.toggle('kern-form-input--error',!!text);
    e.classList.toggle('kern-form-input__input--error',!!text);
    e.setAttribute('aria-describedby',e.id+'-hinweis'+(text?' '+id:''));
    if(!text){e.removeAttribute('aria-invalid');return}
    e.setAttribute('aria-invalid','true');
    p=document.createElement('p');p.className='kern-error';p.id=id;
    var i=document.createElement('span'),t=document.createElement('span');
    i.className='kern-icon kern-icon--danger';i.setAttribute('aria-hidden','true');
    t.className='kern-body';t.textContent=text;
    p.appendChild(i);p.appendChild(t);box.appendChild(p);
  }
  // Fehlendes https:// ergänzen
  function ergaenzen(e){
    e.value=e.value.trim();
    if(e.type==='url'&&e.value&&!/^[a-z][a-z0-9+.-]*:/i.test(e.value)&&e.value.indexOf('.')>0)e.value='https://'+e.value;
  }
  function adresse(v){
    try{
      var u=new URL(v);
      if(!/^https?:$/.test(u.protocol)||u.username||u.password||/\s/.test(v))return null;
      return /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+([a-z]{2,}|xn--[a-z0-9-]+)$/.test(u.hostname)?u:null;
    }catch(x){return null}
  }
  function gleich(u){return (u.hostname.replace(/^www\./,'')+u.pathname+u.search).replace(/\/$/,'')}
  function pruefe(name){
    var v=form.elements[name].value,u;
    if(name==='email')return form.elements.email.validity.valid&&/^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(v)?'':T.email;
    u=adresse(v);
    if(!u)return T[name];
    if(name==='feed'){
      if(/(^|\.)(open\.spotify\.com|podcasts\.apple\.com|itunes\.apple\.com|youtube\.com|youtu\.be|deezer\.com)$/.test(u.hostname)&&u.pathname.indexOf('/feeds/')!==0)
        return 'Das ist die Seite einer Podcast-Plattform. Bitte die Adresse des RSS-Feeds angeben.';
      var w=adresse(form.elements.webseite.value);
      if(w&&gleich(w)===gleich(u))return 'Webseite und RSS-Feed haben dieselbe Adresse. Bitte die Adresse des RSS-Feeds angeben.';
    }
    return '';
  }
  var NAMEN=['webseite','feed','email'];
  function zeigen(liste){
    var erstes=null;
    NAMEN.forEach(function(n){fehler(n,liste[n]||'');if(liste[n]&&!erstes)erstes=form.elements[n]});
    if(erstes)erstes.focus();
    return !!erstes;
  }
  NAMEN.forEach(function(n){
    var e=form.elements[n];
    e.addEventListener('change',function(){ergaenzen(e);if(e.value)fehler(n,pruefe(n))});
    e.addEventListener('input',function(){if(e.getAttribute('aria-invalid'))fehler(n,'')});
  });
  function warten(an){
    laeuft=an;senden.setAttribute('aria-disabled',an?'true':'false');
    senden.firstElementChild.textContent=an?'Angaben werden geprüft …':'Podcast einreichen';
  }
  function fertig(an){
    felder.hidden=an;senden.hidden=an;
    zu.firstElementChild.textContent=an?'Schließen':'Abbrechen';
  }
  form.addEventListener('submit',function(ev){
    ev.preventDefault();
    if(laeuft)return;
    melden();
    var liste={};
    NAMEN.forEach(function(n){ergaenzen(form.elements[n]);var t=pruefe(n);if(t)liste[n]=t});
    if(zeigen(liste))return;
    warten(true);
    var ziel=ZIEL;
    try{ziel=new URL(ZIEL,location.href);if(ziel.host.replace(/^www\./,'')===location.host.replace(/^www\./,''))ziel=location.origin+ziel.pathname}catch(x){}
    fetch(ziel,{method:'POST',body:new URLSearchParams(new FormData(form)),headers:{Accept:'application/json'},credentials:'omit'})
      .then(function(r){return r.json()})
      .then(function(d){
        warten(false);
        if(d.ok){form.reset();fertig(true);melden('success',d.meldung);meldung.focus();return}
        melden('danger',d.meldung);
        if(!zeigen(d.fehler||{}))meldung.focus();
      })
      .catch(function(){
        warten(false);
        melden('danger','Der Vorschlag konnte nicht verschickt werden. Bitte später noch einmal versuchen oder per E-Mail an '+MAIL+' schicken.');
        meldung.focus();
      });
  });
  function auf(){
    if(dlg.open)return;
    if(felder.hidden)melden(); // alte Erfolgsmeldung entfernen
    fertig(false);
    dlg.showModal();
    form.elements.webseite.focus();
  }
  document.addEventListener('click',function(ev){
    var a=ev.target.closest('a[href$="#podcast-einreichen"]');
    if(a){ev.preventDefault();auf();return}
    if(ev.target.closest('[data-einreichen-zu]'))dlg.close();
  });
  if(location.hash==='#podcast-einreichen')auf();
  window.addEventListener('hashchange',function(){if(location.hash==='#podcast-einreichen')auf()});
  dlg.addEventListener('close',function(){if(location.hash==='#podcast-einreichen')history.replaceState(null,'',location.pathname+location.search)});
})();
