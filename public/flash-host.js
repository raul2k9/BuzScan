window.StrikeFlashHost = function(socket) {
  const $ = id => document.getElementById(id);
  $('flashPanel').innerHTML = `
    <div class="flash-console">
      <div class="flash-hero"><span class="show-eyebrow">STRIKEONE / AUDIENCE LIGHT ORCHESTRA</span><h2>Make the crowd<br>part of the show.</h2><p>One QR. A sky of screens and flashlights. Cue a pulse, paint the room, or count down to a new beginning. Tap tempo follows your taps, not DJ audio automatically.</p><div class="flash-metrics"><span><strong id="flashConnected">0</strong> connected</span><span><strong id="flashReady">0</strong> opted in</span><span><strong id="flashTorches">0</strong> torches ready</span></div></div>
      <div class="flash-layout">
        <aside>
          <div class="flash-box"><h3>Scan to join the light show</h3><img id="flashQR" class="flash-qr" alt="Audience light show QR code"><a id="flashJoinURL" class="flash-url" target="_blank" rel="noopener"></a><div class="flash-actions"><button id="flashCopy" type="button">Copy join link</button></div><p>This QR opens the light show, not the buzzer. Audience phones must join and opt in. Compatible hardware needs camera permission; no recording is made.</p></div>
          <div class="flash-box"><h3>Live safety desk</h3><div class="flash-actions"><button id="flashBlackout" class="flash-danger" type="button">BLACKOUT / ALL OFF</button></div><p>Stops this light show only, including any countdown/fireworks. Does not change the buzzer. Phones also have Leave and Reduce motion controls. Keep a non-flashing area for light-sensitive guests.</p><p>1,000 ms cue lead; best-effort browser sync, not professional lighting timecode. Effects pause when a phone disconnects or hides the page. Hardware support and timing vary.</p><p>Flashing is capped at 2 pulses/sec. Double-heartbeat tempo is limited internally to 60 beats/min. Torch level is ON/OFF; brightness controls screen color intensity only.</p></div>
        </aside>
        <div>
          <div class="flash-box"><h3>Live crowd preview</h3><p id="flashMode">Waiting for controller state</p><div class="phone-preview" id="flashPreview"></div><p id="flashPreviewText"></p></div>
          <div class="flash-box"><h3>Instant pattern cues</h3><div class="flash-presets" id="flashPresets"></div><div class="flash-actions"><button id="flashPlay" class="flash-primary" type="button">PLAY / RESYNC BEAT</button><button id="flashApply" type="button">Apply settings</button><button id="flashShuffle" type="button">Shuffle audience colors</button></div><div id="flashHostStatus" role="status" aria-live="polite"></div></div>
          <div class="flash-box"><h3>Rhythm & color studio</h3><div class="flash-fields">
            <div><label for="flashPattern">Light pattern</label><select id="flashPattern"></select></div>
            <div><label for="flashBPM">Tempo: 30–120 BPM</label><input id="flashBPM" type="number" min="30" max="120" value="60"><div class="flash-actions"><button id="flashTap" type="button">TAP TEMPO</button></div></div>
            <div><label for="flashDistribution">Audience color assignment</label><select id="flashDistribution"><option value="groups">Color sections / groups</option><option value="random">Random color per phone</option><option value="together">Everyone changes together</option></select></div>
            <div><label for="flashGroups">Number of groups: 2–8</label><input id="flashGroups" type="number" min="2" max="8" value="4"></div>
            <div><label for="flashBrightness">Screen color intensity</label><input id="flashBrightness" type="range" min="10" max="100" value="70"></div>
            <div><label for="flashPalette">Palette: 1–8 hex colors, comma separated</label><input id="flashPalette" type="text" maxlength="80" value="#ff2851, #722eff, #10d8e8, #ffcf33"></div>
          </div><label><input id="flashScreen" type="checkbox" checked> Screen colors ON</label><label><input id="flashTorch" type="checkbox"> Hardware flashlight patterns ON (opted-in phones only)</label><p>Wave and color sections are assigned automatically, not based on a phone's physical position. Use Resync Beat on a musical downbeat; cues take effect about one second after sending.</p></div>
          <div class="flash-box"><h3>Messages across the crowd</h3><label for="flashMessage">Main screen message</label><textarea id="flashMessage" maxlength="240" rows="2"></textarea><label for="flashSubtitle">Subtitle</label><input id="flashSubtitle" maxlength="240"><label for="flashCountdownLabel">Countdown heading</label><input id="flashCountdownLabel" maxlength="240"><label for="flashCelebrationMessage">Midnight / fireworks message</label><textarea id="flashCelebrationMessage" maxlength="240" rows="2"></textarea></div>
          <div class="flash-box"><h3>The midnight moment</h3><label for="flashTarget">Countdown target — host computer's local time</label><input id="flashTarget" type="datetime-local" step="1"><p id="flashTimezone"></p><div class="flash-fields"><div><label for="flashDuration">Celebration duration: 5–90 seconds</label><input id="flashDuration" type="number" min="5" max="90" value="30"></div><div><label><input id="flashAutoFireworks" type="checkbox" checked> Automatic fireworks at zero</label></div></div><div class="flash-actions"><button id="flashCountdown" class="flash-primary" type="button">ARM NEW YEAR COUNTDOWN</button><button id="flashTen" type="button">10-second countdown</button><button id="flashFireworks" type="button">FIREWORKS NOW</button></div><p>Countdown and fireworks run locally from a shared server timestamp; late joiners catch up. Fireworks are animated particles, not real pyrotechnics. Reduced-motion guests see a static celebration. Settings reset if the server restarts.</p></div>
        </div>
      </div>
    </div>`;
  const tabs = [$('buzzerTab'), $('flashTab')];
  function selectTab(index) { tabs.forEach((tab,i) => { tab.setAttribute('aria-selected', String(i === index)); tab.tabIndex = i === index ? 0 : -1; }); $('buzzerPanel').hidden = index !== 0; $('flashPanel').hidden = index !== 1; }
  tabs.forEach((tab,i) => { tab.onclick = () => selectTab(i); tab.onkeydown = event => { if (['ArrowLeft','ArrowRight'].includes(event.key)) { event.preventDefault(); const next = 1-i; selectTab(next); tabs[next].focus(); } }; });
  let state = null, dirty = false, taps = [], offset = 0;
  const message = text => { $('flashHostStatus').textContent = text; };
  const fields = ['flashPattern','flashBPM','flashDistribution','flashGroups','flashBrightness','flashPalette','flashScreen','flashTorch','flashMessage','flashSubtitle','flashCountdownLabel','flashCelebrationMessage','flashDuration','flashAutoFireworks','flashTarget'];
  fields.forEach(id => $(id).oninput = () => { dirty = true; message('Unsent settings. Use Apply, Play, or a countdown cue to send.'); });
  for (const [value,label] of Object.entries(StrikeFlash.patterns)) {
    const option = document.createElement('option'); option.value = value; option.textContent = label; $('flashPattern').appendChild(option);
    const button = document.createElement('button'); button.type = 'button'; button.textContent = label; button.onclick = () => { $('flashPattern').value = value; send('play'); }; $('flashPresets').appendChild(button);
  }
  for (let i = 0; i < 12; i++) $('flashPreview').appendChild(document.createElement('div'));
  const localDate = value => { const date = new Date(value); return new Date(date.getTime() - date.getTimezoneOffset()*60000).toISOString().slice(0,19); };
  $('flashTarget').value = localDate(new Date(new Date().getFullYear()+1,0,1).getTime());
  $('flashTimezone').textContent = 'Time zone: ' + Intl.DateTimeFormat().resolvedOptions().timeZone + '. Verify this before arming midnight.';
  function fill(next) {
    const values = { flashPattern:next.pattern,flashBPM:next.bpm,flashDistribution:next.distribution,flashGroups:next.groups,flashBrightness:Math.round(next.brightness*100),flashPalette:next.palette.join(', '),flashMessage:next.message,flashSubtitle:next.subtitle,flashCountdownLabel:next.countdownLabel,flashCelebrationMessage:next.celebrationMessage,flashDuration:next.celebrationSeconds };
    for (const [id,value] of Object.entries(values)) $(id).value = value;
    $('flashScreen').checked = next.screen; $('flashTorch').checked = next.torch; $('flashAutoFireworks').checked = next.autoFireworks;
    if (next.countdownAt) $('flashTarget').value = localDate(next.countdownAt);
  }
  function config() {
    return { pattern:$('flashPattern').value,bpm:Number($('flashBPM').value),distribution:$('flashDistribution').value,groups:Number($('flashGroups').value),brightness:Number($('flashBrightness').value)/100,palette:$('flashPalette').value.split(',').map(s=>s.trim()),screen:$('flashScreen').checked,torch:$('flashTorch').checked,message:$('flashMessage').value,subtitle:$('flashSubtitle').value,countdownLabel:$('flashCountdownLabel').value,celebrationMessage:$('flashCelebrationMessage').value,celebrationSeconds:Number($('flashDuration').value),autoFireworks:$('flashAutoFireworks').checked };
  }
  function send(action, extra = {}) {
    const changes = action === 'blackout' ? {} : { ...config(), ...extra };
    message(action === 'blackout' ? 'Sending BLACKOUT…' : 'Sending synchronized cue…');
    socket.timeout(10000).emit('admin:flash', { action,config:changes }, (error,result) => {
      if (error || result?.error) return message(result?.error || 'Cue failed. Check your connection and host login.');
      state = result.state;
      if (action !== 'blackout') { dirty = false; fill(state); }
      message(action === 'blackout' ? 'BLACKOUT sent. Audience effects are off.' : 'Cue sent to connected phones. Late joiners receive the current show.');
    });
  }
  $('flashPlay').onclick = () => send('play'); $('flashApply').onclick = () => send('apply'); $('flashShuffle').onclick = () => send('shuffle'); $('flashBlackout').onclick = () => send('blackout');
  $('flashCountdown').onclick = () => { const target = new Date($('flashTarget').value).getTime(); if (!Number.isFinite(target)) return message('Choose a valid countdown date and time.'); send('countdown',{ countdownAt:target }); };
  $('flashTen').onclick = () => send('countdown',{ countdownAt:Date.now()+offset+11000 }); $('flashFireworks').onclick = () => send('fireworks');
  $('flashTap').onclick = () => { const time = performance.now(); if (taps.length && time-taps.at(-1)>2500) taps=[]; taps.push(time); taps=taps.slice(-6); if (taps.length>1) { const bpm = Math.max(30,Math.min(120,Math.round(60000/((taps.at(-1)-taps[0])/(taps.length-1))))); $('flashBPM').value=bpm; dirty=true; message('Tempo: '+bpm+' BPM. Click Play / Resync Beat to cue.'); } };
  function stats(data) { $('flashConnected').textContent=data.connected; $('flashReady').textContent=data.ready; $('flashTorches').textContent=data.torches; }
  socket.on('flash:stats', stats);
  socket.on('flash:state', next => { state=next; if (!dirty) fill(next); });
  socket.on('admin:authed', () => {
    socket.timeout(5000).emit('admin:flashGet',(error,result)=>{ if(error||!result?.state)return message('Could not load light show state.'); state=result.state; offset=state.serverTime-Date.now(); if(!dirty)fill(state);stats(result.stats); });
    const url = location.origin+'/flash'; $('flashJoinURL').href=url; $('flashJoinURL').textContent=url; $('flashCopy').onclick=()=>navigator.clipboard?.writeText(url);
    fetch('/api/qr?url='+encodeURIComponent(url)).then(r=>r.json()).then(data=>{ $('flashQR').src=data.dataUrl; }).catch(()=>message('QR loading failed. Copy the join link instead.'));
    const start=Date.now(); socket.timeout(3000).emit('flash:clock',(error,result)=>{if(!error)offset=result.serverTime-(start+Date.now())/2;});
  });
  let lastPreview = 0;
  function preview(time) {
    requestAnimationFrame(preview); if (!state || $('flashPanel').hidden || time-lastPreview<100) return; lastPreview=time;
    const current = Date.now()+offset;
    [...$('flashPreview').children].forEach((phone,i)=>{ const result=StrikeFlash.sample(state,i*251,current); phone.style.backgroundColor=result.color;phone.style.opacity=result.active?0.25+result.level*0.75:0.25;phone.textContent=result.countdown>0&&state.mode==='countdown'?result.countdown:result.celebrating?'NY':String(result.group); });
    const result=StrikeFlash.sample(state,0,current); $('flashMode').textContent=result.ended?'CELEBRATION COMPLETE':state.mode.toUpperCase()+' / '+StrikeFlash.patterns[state.pattern]+' / '+state.bpm+' BPM'; $('flashPreviewText').textContent=result.message;
  }
  requestAnimationFrame(preview);
};
