
// app.js - Posture & Screen Break Reminder (local, PWA-ready)
(function(){
  // config
  const defaultIntervalMs = 15 * 60 * 1000; // 15 minutes default
  let timer = null;
  let reminderInterval = defaultIntervalMs;
  let deferredPrompt = null;

  // DOM helpers
  const intervalSelect = () => document.getElementById('interval');
  const customInput = () => document.getElementById('customMinutes');
  const spineEl = () => document.querySelector('.spine');
  const statusEl = () => document.getElementById('statusText');
  const tipsEl = () => document.getElementById('tipText');
  const pulse = () => document.querySelector('.pulse');

  const team = ['Afwan Saad Ahmed','Aryan jeswal','Aryan Singh','Chanchal Kumar Sharma'];
  // populate footer team
  const teamList = document.getElementById('teamList');
  team.forEach(n=>{ const li=document.createElement('li'); li.innerText = '👤 '+n; teamList.appendChild(li); });

  // sounds helper (Google Action sounds)
  function playGoogleSound(url, playMs = 8000) {
    try {
      const audio = new Audio(url);
      audio.volume = 1.0;
      audio.loop = true;
      audio.play().catch(err=> console.log('Audio blocked', err));
      setTimeout(()=>{ audio.loop=false; audio.pause(); audio.currentTime = 0; }, playMs);
      return audio;
    } catch(e){ console.log('play err', e); return null; }
  }

  function showNotification(text){
    if('Notification' in window && Notification.permission === 'granted'){
      new Notification('Posture Reminder', { body: text });
    } else {
      alert(text);
    }
  }

  // reminders/tips
  const tips = [
    'Sit up straight and relax your shoulders.',
    'Take a 30-second walk and stretch your legs.',
    'Look away from the screen for 20 seconds (20-20-20 rule).',
    'Roll your shoulders gently 10 times.',
    'Stand up and do a quick neck stretch.'
  ];

  function randomTip(){ return tips[Math.floor(Math.random()*tips.length)]; }

  function triggerReminder(){
    // play sound (spaceship alarm)
    playGoogleSound('https://actions.google.com/sounds/v1/alarms/spaceship_alarm.ogg', 9000);
    const tip = randomTip();
    tipsEl().innerHTML = '<p>🔔 '+tip+'</p>';
    showNotification(tip);
    // animate spine (simulate bad posture then back)
    spineEl().classList.add('bad');
    statusEl().innerText = 'Fix Posture';
    setTimeout(()=>{ spineEl().classList.remove('bad'); statusEl().innerText = 'Good Posture'; }, 2200);
  }

  function startReminder(){
    // determine interval
    let v = intervalSelect().value;
    if(v === 'custom'){
      const cv = parseInt(customInput().value||0,10);
      if(!cv || cv<=0){ alert('Enter a valid custom minute value'); return; }
      reminderInterval = cv * 60000;
    } else reminderInterval = parseInt(v,10);

    // ask for notification permission
    if('Notification' in window && Notification.permission !== 'granted' && Notification.permission !== 'denied'){
      Notification.requestPermission().then(p=>{ if(p==='granted') console.log('notif granted') });
    }

    if(timer) clearInterval(timer);
    // run one immediately for demo
    triggerReminder();
    timer = setInterval(triggerReminder, reminderInterval);
    document.getElementById('startBtn').disabled = true;
    document.getElementById('stopBtn').disabled = false;
    pulse().classList.add('active');
  }

  function stopReminder(){
    if(timer) clearInterval(timer);
    timer = null;
    document.getElementById('startBtn').disabled = false;
    document.getElementById('stopBtn').disabled = true;
    pulse().classList.remove('active');
  }

  // UI wiring
  document.addEventListener('DOMContentLoaded', function(){
    document.getElementById('startBtn').addEventListener('click', startReminder);
    document.getElementById('stopBtn').addEventListener('click', stopReminder);
    document.getElementById('testBtn').addEventListener('click', triggerReminder);
    document.getElementById('interval').addEventListener('change', ()=>{
      const v = intervalSelect().value;
      customInput().style.display = (v==='custom') ? 'inline-block' : 'none';
    });

    // PWA install prompt handling
    window.addEventListener('beforeinstallprompt', (e)=>{
      e.preventDefault();
      deferredPrompt = e;
      document.getElementById('installBtn').style.display = 'inline-block';
      document.getElementById('installBtn').addEventListener('click', async ()=>{
        if(!deferredPrompt) return;
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        console.log('install outcome', outcome);
        deferredPrompt = null;
        document.getElementById('installBtn').style.display = 'none';
      });
    });

    // init UI state
    document.getElementById('stopBtn').disabled = true;
    tipsEl().innerHTML = '<p>Welcome! Click Start to begin posture reminders.</p>';
    statusEl().innerText = 'Good Posture';

    // register service worker
    if('serviceWorker' in navigator){
      window.addEventListener('load', ()=>{ navigator.serviceWorker.register('sw.js').then(()=>console.log('sw ok')).catch(e=>console.log(e)); });
    }
  });

  // expose triggerReminder globally for pose.js
  window.triggerReminder = triggerReminder;

})();
