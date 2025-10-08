
// pose.js - tries MoveNet; falls back to lightweight brightness-head-detection
(async function(){
  const video = document.getElementById('webcam');
  const canvas = document.getElementById('overlay');
  const ctx = canvas.getContext('2d');
  const toggleBtn = document.getElementById('toggleCamBtn');
  let detector = null, stream = null, running=false;

  // fallback params
  let fallbackMode = false;
  let baselineY = null;
  let fallbackCount = 0;

  // attempt to create MoveNet detector with timeout
  async function tryCreateDetector(timeoutMs=12000){
    if(!window.poseDetection) return null;
    try {
      const cfg = {modelType: poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING};
      const det = await poseDetection.createDetector(poseDetection.SupportedModels.MoveNet, cfg);
      return det;
    } catch(e){
      console.log('detector create failed', e);
      return null;
    }
  }

  async function startCamera(){
    if(running) return;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio:false });
      video.srcObject = stream;
      await video.play();
      canvas.width = video.videoWidth || video.clientWidth || 320;
      canvas.height = video.videoHeight || video.clientHeight || 240;
      canvas.style.display = 'block';
      video.style.display = 'block';
      running = true;
      // try to init detector but with timeout
      let detPromise = tryCreateDetector();
      let timer = new Promise((res) => setTimeout(()=>res(null), 9000));
      detector = await Promise.race([detPromise, timer]);
      if(detector){
        console.log('MoveNet detector ready');
        fallbackMode = false;
        detectWithModel();
      } else {
        console.log('MoveNet not ready — switching to fallback mode');
        fallbackMode = true;
        detectWithFallback();
      }
      toggleBtn.innerText = 'Disable Camera';
    } catch(e){
      console.log('camera start error', e);
      alert('Camera permission denied or unavailable.');
    }
  }

  function stopCamera(){
    if(stream){
      stream.getTracks().forEach(t => t.stop());
      stream = null;
    }
    running = false;
    video.pause();
    video.srcObject = null;
    canvas.style.display = 'none';
    video.style.display = 'none';
    ctx.clearRect(0,0,canvas.width,canvas.height);
    toggleBtn.innerText = 'Enable Camera';
    // reset UI indicator
    canvas.classList.remove('good','bad');
    const videoWrap = video.parentElement;
    if(videoWrap) { videoWrap.classList.remove('video-indicator','good','bad'); }
  }

  // model-based detection loop
  async function detectWithModel(){
    if(!running || !detector) return;
    try {
      const poses = await detector.estimatePoses(video, { maxPoses: 1, flipHorizontal: false });
      if(poses && poses.length>0){
        const pose = poses[0];
        let kps = pose.keypoints;
        const sample = kps[0];
        if(sample && typeof sample.x === 'number' && sample.x > 1){
          kps = kps.map(k => ({ x: k.x / video.videoWidth, y: k.y / video.videoHeight, score: k.score, name: k.name || k.part }));
        } else {
          kps = kps.map(k => ({ x: k.x, y: k.y, score: k.score, name: k.name || k.part }));
        }
        const leftShoulder = kps.find(k => (k.name||'').includes('left_shoulder') || (k.name||'').includes('leftShoulder'));
        const rightShoulder = kps.find(k => (k.name||'').includes('right_shoulder') || (k.name||'').includes('rightShoulder'));
        const leftHip = kps.find(k => (k.name||'').includes('left_hip') || (k.name||'').includes('leftHip'));
        const rightHip = kps.find(k => (k.name||'').includes('right_hip') || (k.name||'').includes('rightHip'));

        if(leftShoulder && rightShoulder && leftHip && rightHip
           && leftShoulder.score > 0.25 && rightShoulder.score > 0.25 && leftHip.score > 0.25 && rightHip.score > 0.25){
          const ms = { x: (leftShoulder.x+rightShoulder.x)/2, y: (leftShoulder.y+rightShoulder.y)/2 };
          const mh = { x: (leftHip.x+rightHip.x)/2, y: (leftHip.y+rightHip.y)/2 };
          const vx = ms.x - mh.x;
          const vy = ms.y - mh.y;
          const angle = Math.abs(Math.atan2(vx, vy)) * (180/Math.PI);
          ctx.clearRect(0,0,canvas.width, canvas.height);
          ctx.fillStyle = 'rgba(0,229,255,0.9)';
          ctx.font = '14px Arial';
          ctx.fillText('Angle: ' + angle.toFixed(1) + '°', 8, 16);
          if(angle > 15){
            canvas.classList.remove('good'); canvas.classList.add('bad');
            video.parentElement.classList.add('video-indicator','bad');
            window.triggerReminder && window.triggerReminder();
          } else {
            canvas.classList.remove('bad'); canvas.classList.add('good');
            video.parentElement.classList.add('video-indicator','good');
          }
        } else {
          ctx.clearRect(0,0,canvas.width, canvas.height);
        }
      }
    } catch(e){
      console.log('model detect error', e);
      fallbackMode = true;
      detectWithFallback();
      return;
    }
    requestAnimationFrame(detectWithModel);
  }

  // fallback: simple brightness-head heuristic
  function detectWithFallback(){
    if(!running) return;
    try {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const w = canvas.width, h = canvas.height;
      let sumY = 0, count = 0;
      const maxY = Math.floor(h * 0.45);
      for(let y=0;y<maxY;y+=4){
        for(let x=0;x<w;x+=4){
          const i = (y*w + x)*4;
          const r = img.data[i], g = img.data[i+1], b = img.data[i+2];
          const lum = 0.2126*r + 0.7152*g + 0.0722*b;
          if(lum > 95){ sumY += y; count++; }
        }
      }
      if(count>10){
        const avgY = sumY / count;
        if(baselineY === null) baselineY = avgY;
        if(avgY - baselineY > Math.max(8, h*0.02)){
          fallbackCount++;
        } else {
          fallbackCount = Math.max(0, fallbackCount-1);
        }
        if(fallbackCount >= 6){
          window.triggerReminder && window.triggerReminder();
          fallbackCount = 0;
        }
        if(avgY - baselineY > Math.max(8, h*0.02)){
          canvas.classList.remove('good'); canvas.classList.add('bad');
          video.parentElement.classList.add('video-indicator','bad');
        } else {
          canvas.classList.remove('bad'); canvas.classList.add('good');
          video.parentElement.classList.add('video-indicator','good');
        }
      } else {
        canvas.classList.remove('good','bad');
        video.parentElement.classList.remove('video-indicator','good','bad');
      }
    } catch(e){
      console.log('fallback error', e);
    }
    setTimeout(()=>{ if(running) detectWithFallback(); }, 200);
  }

  toggleBtn.addEventListener('click', async ()=>{
    if(!running){
      await startCamera();
    } else {
      stopCamera();
    }
  });

  window.postureDetector = { start: async ()=>{ if(!running) await startCamera(); }, stop: ()=>{ stopCamera(); }, isRunning: ()=>running };
})();
