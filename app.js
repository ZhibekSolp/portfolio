(() => {
  const root = document.documentElement;
  const switcher = document.querySelector('.lang-switch');
  const video = document.getElementById('landscape');
  const motion = document.getElementById('motion-control');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const small = matchMedia('(max-width: 700px)');
  const header = document.querySelector('.header');
  const originals = new WeakMap();
  let language = 'ru', wantsVideo = true;
  try { language = localStorage.getItem('nectar-preview-language') === 'en' ? 'en' : 'ru'; } catch {}

  function translate(scope = document) {
    for (const el of scope.querySelectorAll('[data-en]')) {
      if (!originals.has(el)) originals.set(el, el.textContent);
      el.textContent = language === 'en' ? el.dataset.en : originals.get(el);
    }
    for (const el of scope.querySelectorAll('[data-en-label]')) {
      if (!originals.has(el)) originals.set(el, el.getAttribute('aria-label'));
      el.setAttribute('aria-label', language === 'en' ? el.dataset.enLabel : originals.get(el));
    }
    for (const el of scope.querySelectorAll('[data-en-alt]')) {
      if (!originals.has(el)) originals.set(el, el.alt);
      el.alt = language === 'en' ? el.dataset.enAlt : originals.get(el);
    }
    if (language === 'en') {
      for (const el of scope.querySelectorAll('[aria-roledescription="карусель"]')) el.setAttribute('aria-roledescription','carousel');
      for (const el of scope.querySelectorAll('[aria-roledescription="слайд"]')) el.setAttribute('aria-roledescription','slide');
    } else {
      for (const el of scope.querySelectorAll('[aria-roledescription="carousel"]')) el.setAttribute('aria-roledescription','карусель');
      for (const el of scope.querySelectorAll('[aria-roledescription="slide"]')) el.setAttribute('aria-roledescription','слайд');
    }
  }
  function setLanguage() {
    root.lang = language;
    document.title = language === 'en' ? 'Zhibek Solpieva · GIS and AI' : 'Жибек Солпиева · ГИС и AI';
    translate();
    switcher.textContent = language === 'en' ? 'RU' : 'EN';
    switcher.setAttribute('aria-label', language === 'en' ? 'Переключить на русский' : 'Switch to English');
    for (const link of document.querySelectorAll('a[href^="resume/"]')) link.href = 'resume/' + language + '/index.html';
    const pdf = document.querySelector('[data-pdf]');
    if (pdf) pdf.href = 'resume/' + language + '/Zhibek-Solpieva-' + language.toUpperCase() + '-CV.pdf';
    updateMotionButton();
  }
  switcher.addEventListener('click', () => {
    language = language === 'ru' ? 'en' : 'ru';
    try { localStorage.setItem('nectar-preview-language', language); } catch {}
    setLanguage();
  });
  const menu = document.querySelector('.mobile-nav');
  menu.addEventListener('click', e => { if (e.target.closest('a')) menu.open = false; });
  document.addEventListener('click', e => { if (!menu.contains(e.target)) menu.open = false; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') menu.open = false; });

  const carousel = document.querySelector('.carousel');
  const stage = document.getElementById('project-stage');
  const cards = [...stage.querySelectorAll('.project-card')];
  const count = carousel.querySelector('.slide-count');
  let selected = 0, down = null, suppressClick = false;
  function select(index) {
    selected = (index + cards.length) % cards.length;
    for (let i=0;i<cards.length;i++) {
      const card=cards[i], delta=(i-selected+cards.length)%cards.length;
      const position=delta===0?0:delta===1?1:delta===cards.length-1?-1:2;
      if (Math.abs(Number(card.dataset.position)-position)===2) {
        card.classList.add('no-travel');
        requestAnimationFrame(() => requestAnimationFrame(() => card.classList.remove('no-travel')));
      }
      card.dataset.position=String(position);
      card.setAttribute('aria-hidden',String(position!==0));
      card.querySelector('button').tabIndex=position===0?0:-1;
    }
    syncProjectButtons();
    count.textContent=String(selected+1).padStart(2,'0')+' / '+String(cards.length).padStart(2,'0');
  }
  const projectButtons = [...carousel.querySelectorAll('[data-project-index]')];
  function syncProjectButtons() {
    projectButtons.forEach((button, index) => {
      button.setAttribute('aria-pressed', String(index === selected));
    });
  }
  projectButtons.forEach((button, index) => button.addEventListener('click', () => select(index)));
  select(0);
  carousel.querySelectorAll('[data-direction]').forEach(button => {
    button.addEventListener('click', () => select(selected+Number(button.dataset.direction)));
  });
  carousel.addEventListener('keydown', e => {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
    e.preventDefault();
    const next=e.key==='Home'?0:e.key==='End'?cards.length-1:selected+(e.key==='ArrowRight'?1:-1);
    const focusCase=e.target.matches('.case-open');
    select(next);
    if (focusCase) cards[selected].querySelector('button').focus();
  });
  stage.addEventListener('pointerdown', e => { down={x:e.clientX,y:e.clientY,id:e.pointerId}; suppressClick=false; });
  stage.addEventListener('pointermove', e => {
    if (down && down.id===e.pointerId && Math.abs(e.clientX-down.x)>18 && !stage.hasPointerCapture(e.pointerId)) {
      stage.setPointerCapture(e.pointerId);
    }
  });
  stage.addEventListener('pointerup', e => {
    if (!down || down.id!==e.pointerId) return;
    const dx=e.clientX-down.x, dy=e.clientY-down.y;
    if (Math.abs(dx)>45 && Math.abs(dx)>Math.abs(dy)) {
      suppressClick=true; select(selected+(dx<0?1:-1));
    }
    down=null;
  });
  stage.addEventListener('pointercancel', () => { down=null; });
  stage.addEventListener('click', e => {
    if (suppressClick) { suppressClick=false; e.preventDefault(); e.stopPropagation(); return; }
    const card=e.target.closest('.project-card');
    if (!card) return;
    if (card.dataset.position!=='0') { select(cards.indexOf(card)); return; }
    const button=e.target.closest('[data-case]');
    if (button) openCase(button.dataset.case);
  });

  let cases;
  function loadCases() {
    if (!cases) cases=fetch('cases.html').then(r => {
      if (!r.ok) throw Error('Case study unavailable');
      return r.text();
    }).then(html => {
      const doc=new DOMParser().parseFromString(html,'text/html');
      for (const dialog of doc.querySelectorAll('dialog')) {
        const copy=document.importNode(dialog,true);
        copy.addEventListener('close', () => copy.querySelectorAll('video').forEach(v => v.pause()));
        copy.addEventListener('click', e => { if (e.target===copy) copy.close(); });
        copy.querySelectorAll('[data-case-section]').forEach(link => {
          link.addEventListener('click', () => copy.close());
        });
        document.getElementById('dialog-host').append(copy);
        translate(copy);
      }
    }).catch(e => { cases=undefined; throw e; });
    return cases;
  }
  async function openCase(id) {
    try {
      await loadCases();
      const dialog=document.getElementById(id);
      dialog.showModal();
      if (id==='snow') dialog.querySelector('video').play().catch(() => {});
    } catch {
      location.href=({terskey:'https://zhibeksolp.github.io/wild-terskey/',forests:'https://zhibeksolp.github.io/forests-kg/',snow:'https://drive.google.com/file/d/1gZYa2ciWwXWr0UTno4ryKnEPtemMwcyf/view',portfolio:'#home'})[id];
    }
  }

  function updateMotionButton() {
    const playing=wantsVideo;
    motion.textContent=playing?'Ⅱ':'▶';
    motion.setAttribute('aria-label',language==='en'?(playing?'Pause animation':'Play animation'):(playing?'Остановить анимацию':'Включить анимацию'));
  }
  function syncVideo() {
    const staticScene=reduced.matches || small.matches;
    motion.hidden=reduced.matches;
    if (staticScene || !wantsVideo || scrollY>innerHeight*1.1 || document.hidden) {video.pause(); updateMotionButton(); return;}
    if (!video.hasAttribute('src')) {video.muted=true; video.src=video.dataset.src; video.load();}
    video.play().catch(updateMotionButton);
  }
  motion.addEventListener('click', () => {
    wantsVideo=!wantsVideo;
    root.classList.toggle('motion-paused', !wantsVideo);
    syncVideo();
  });
  video.addEventListener('play',updateMotionButton); video.addEventListener('pause',updateMotionButton);
  video.addEventListener('error',updateMotionButton);
  reduced.addEventListener('change',syncVideo); small.addEventListener('change',syncVideo);
  document.addEventListener('visibilitychange',syncVideo);
  const end=document.getElementById('contact');
  const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/Math.max(1,b-a))); return t*t*(3-2*t);};
  let queued=false, lastVisible=true;
  function updateScene() {
    queued=false;
    const y=scrollY,h=innerHeight,endTop=end.getBoundingClientRect().top+y;
    const toForest=smooth(.15*h,1.05*h,y), toNight=smooth(endTop-1.1*h,endTop-.1*h,y);
    root.style.setProperty('--day',String(1-toForest));
    root.style.setProperty('--forest',String(toForest*(1-toNight)));
    root.style.setProperty('--night',String(toNight));
    header.classList.toggle('scrolled',y>h*.5);
    const visible=y<h*1.1;
    if (visible!==lastVisible) {lastVisible=visible; syncVideo();}
  }
  function schedule() {if (!queued) {queued=true; requestAnimationFrame(updateScene);}}
  addEventListener('scroll',schedule,{passive:true}); addEventListener('resize',schedule,{passive:true});
  root.classList.add('js');
  if ('IntersectionObserver' in window && !reduced.matches) {
    const observer=new IntersectionObserver(entries=>{
      for (const entry of entries) if (entry.isIntersecting) {entry.target.classList.add('in'); observer.unobserve(entry.target);}
    },{threshold:.1});
    document.querySelectorAll('.reveal').forEach(el=>observer.observe(el));
  } else document.querySelectorAll('.reveal').forEach(el=>el.classList.add('in'));
  setLanguage(); updateScene(); syncVideo();
})();
