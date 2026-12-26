(() => {
  const $ = s => document.querySelector(s);
  const phone = !!$('#app');
  const trigger = document.createElement('button');
  trigger.id = 'guideButton';
  trigger.textContent = '? Help';
  trigger.setAttribute('aria-haspopup','dialog');
  $(phone ? '#app' : '#open').before(trigger);
  const dialog = document.createElement('dialog');
  dialog.id = 'guide';
  dialog.setAttribute('aria-label','Practice show controls');
  dialog.innerHTML = `<button class="spot" aria-label="Practice highlighted control"></button>
    <section class="coach">
      <div class="tourHead"><select aria-label="Choose a walkthrough"></select><button class="exit">Exit</button></div>
      <div aria-live="polite"><small></small><p></p></div>
      <div class="tourFoot"><button class="back">Back</button><button class="forward">Next tip</button></div>
    </section>`;
  document.body.append(dialog);
  const spot = $('#guide .spot'), card = $('#guide .coach'), menu = $('#guide select');
  let groups, steps, index, saved, frame, demo, details, wasOpen;
  const cue = sn => () => [...document.querySelectorAll('.cue')].find(b => b.querySelector('.n')?.textContent === sn);
  function tours() {
    if (phone) return {
      'Connect': [['#pw','Enter the photo control password from the booth operator.'],['#nm','Enter your name so the booth can identify you.'],['#gate button','Tap Continue. Open Help again after connecting.'],['.top .pill','Check that the booth laptop is connected before taking control.']],
      'Run the show': [['[data-do="next"]','Tap Next on the host’s signal to advance one slide.'],['[data-do="prev"]','Tap Back to return one step.'],['[data-do="black"]','Tap Black screen to hide the wall. Audio continues. Tap again to restore.'],['[data-do="mono"]','Show the initials while waiting. Tap again to return.'],['[data-do="show"][data-arg="wall"]','Put the live photo wall over any slide. Tap again to return.'],['[data-do="show"][data-arg="lanterns"]','Put the leaderboard over any slide. Tap again to return.'],['[data-arg="list"]','Open the cue list, pick a title and confirm with Go.']],
      'Jump to a cue': [['.cue.on,.cue','Pick a title. It stays off the wall until you tap Go.'],['[data-do="jump"]','Tap Go to display the selected cue immediately.'],['[data-do="unpick"]','Tap Cancel to clear the selection.'],['[data-arg="main"]','Return to the controls.']],
      'Video': [['[data-do="video"]','Tap to play or pause. Tap or drag the video bar to jump to a different time.'],['[data-arg="restart"]','Restart the video from the beginning.'],['[data-arg="back"]','Go back ten seconds.'],['[data-arg="fwd"]','Skip ahead ten seconds.']],
      'Music': [['.beds','Tap a Soaring cue to replace the current music on the booth laptop.'],['[data-do="music"]','Play or pause the booth music. Tap or drag the music bar to seek.'],['[data-do="music"][data-arg="next"]','Skip to the next song.'],['[data-arg="fade"]','Fade music three seconds before a speech.']]
    };
    return {
      'Set up the wall': [['#open','Click Open screen window. Drag the new window to the LED wall.'],['#conn','Click inside the wall window once for sound and full screen. Check the connection here.'],['#now','Check the current cue here before the host says GO.'],['#next','Press Next on GO. Each press advances one slide.']],
      'Play music': [[() => $('#unlock:not([hidden])'),'If it asks, type the photo control password once. The songs then load by themselves.'],['#msongs','Every song is here on every slide. This slide\'s own songs come first. Scroll for the rest and tap one to play it.'],[cue('S29'),'For dinner, select S29 after the piano. This changes the wall.'],['#mplay','Press Play to start the playlist. Press again to pause.'],['#mnext','Skip to the next song. Dinner tracks also advance automatically.'],['#mvol','Set music level here. Video has its own volume.'],['#mfade','Fade out three seconds before a speech. Changing slides keeps music playing, but a video pauses it. Press Play to go on with the song.']],
      'EL YOU lyrics': [[cue('S23'),'Select S23, the EL YOU lyrics slide. This changes the wall.'],['#msongs','Choose vocals or minus one. The 6:50 cuts end with all outro lines lit. The lyrics move by themselves and the line being sung lights up.'],['#next','Next and Back still work. The song takes over again at its next line.'],[() => $('#lyrc:not([hidden]) .follow'),'Untick this to move the lyrics by hand.']],
      'Soaring with TJ': [['#beds','Quick cues are available on every slide without a password. Tap one to replace the current music.'],['#beds button','Start the repeating acoustic loop. It replaces current music immediately.'],['#beds button:nth-child(2)','Play the 30-second transition.'],['#beds button:nth-child(3)','Use this for a one-minute transition.'],['#beds button:nth-child(4)','Start the celebration cue.'],['#beds button:nth-child(5)','Play the acoustic closing.'],['#mfade','Fade out and pause the music.']],
      'Play a video': [[cue('S13'),'During setup, select the video cue. S13 is TJ Love Story. Selecting a cue puts it live.'],['#vload','For a missing video, choose its MP4 from the laptop.'],['#vplay','Play or pause the video with this button or V.'],['#vrestart','Restart from the beginning.'],['#vback','Go back ten seconds.'],['#vfwd','Skip ahead ten seconds.'],['#vvol','Adjust video volume here.']],
      'Run the show': [['#next','Advance one slide with Next or the right arrow.'],['#prev','Go back one slide with Back or the left arrow.'],['.cue.live','Click any cue to send it straight to the wall.'],['#black','Press B to hide the wall. Audio continues. Press again to restore.'],['#mono','Press M to show the initials. Press again to return.'],['#jwall','Put the live photo wall over any slide. Press again to return.'],['#jboard','Put the Light the Lanterns leaderboard over any slide. Press again to return.'],['#rconn','Enable the phone remote here using the photo control password.'],['#moveButton','Rearrange this page: press Move panels, drag a panel, then press Done.']]
    };
  }
  const find = s => typeof s === 'function' ? s() : $(s);
  const current = () => demo ? demo.querySelector('#demo-'+steps[index][0].slice(1)) : find(steps[index][0]);
  function position() {
    if (!dialog.open) return;
    const target = current();
    if (!target?.getClientRects().length) { dialog.close(); return; }
    const r = target.getBoundingClientRect(), pad = 5;
    const w = card.offsetWidth, h = card.offsetHeight;
    const clamp = (v,max) => Math.max(8,Math.min(v,max-8));
    const left = r.left > w+32, right = innerWidth-r.right > w+32;
    const x = left ? r.left-w-20 : right ? r.right+20 : r.left+(r.width-w)/2;
    const y = left || right ? r.top+(r.height-h)/2 : innerHeight-r.bottom >= h+22 ? r.bottom+18 : r.top-h-18;
    Object.assign(card.style,{left:clamp(x,innerWidth-w)+'px',top:clamp(y,innerHeight-h)+'px'});
    Object.assign(spot.style,{left:Math.max(1,r.left-pad)+'px',top:r.top-pad+'px',width:Math.min(innerWidth-1,r.right+pad)-Math.max(1,r.left-pad)+'px',height:r.height+pad*2+'px'});
  }
  function show(i) {
    steps = groups[menu.value]; index = i;
    if (demo) { demo.remove(); demo = null; }
    if (details) details.open = wasOpen || String(steps[i][0]).startsWith('#beds');
    if (!phone && /^#v/.test(steps[i][0]) && $('#vid').hidden) {
      demo = $('#vid').cloneNode(true);
      demo.hidden = false; demo.id = 'practiceVideo';
      demo.querySelectorAll('[id]').forEach(el => el.id = 'demo-'+el.id);
      $('#vid').before(demo);
    }
    const el = current();
    if (!el) return dialog.close();
    el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    $('#guide small').textContent = 'Practice only · '+(i+1)+' / '+steps.length;
    $('#guide p').textContent = steps[i][1];
    $('#guide .back').disabled = !i;
    $('#guide .forward').textContent = i===steps.length-1 ? 'Finish' : 'Next tip →';
    spot.setAttribute('aria-label','Practice '+(el.textContent.trim() || el.id));
    card.scrollTop = 0;
    position();
  }
  trigger.onclick = () => {
    if (dialog.open) return;
    groups = {};
    for (const [title,items] of Object.entries(tours())) {
      const available = items.filter(([s]) => find(s));
      if (available.length) groups[title] = available;
    }
    if (!Object.keys(groups).length) return;
    saved = [document.scrollingElement,...document.querySelectorAll('main,.col,.list,.songs')].map(el=>[el,el.scrollTop]);
    details = $('#mus details'); wasOpen = details?.open;
    menu.replaceChildren(...Object.keys(groups).map(t=>new Option(t,t)));
    dialog.showModal(); show(0);
  };
  menu.onchange = () => show(0);
  $('#guide .exit').onclick = () => dialog.close();
  $('#guide .back').onclick = () => show(index-1);
  spot.onclick = $('#guide .forward').onclick = () => index+1===steps.length ? dialog.close() : show(index+1);
  dialog.onclose = () => {
    demo?.remove(); demo = null;
    if (details) details.open = wasOpen;
    saved.forEach(([el,y])=>el.scrollTop=y);
  };
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  document.addEventListener('keydown',e=>{
    if (e.key==='?' && !e.repeat && e.target.tagName!=='INPUT') trigger.click();
  });
  function update(){if(dialog.open){cancelAnimationFrame(frame);frame=requestAnimationFrame(position);}}
  addEventListener('resize',update);
  addEventListener('scroll',update,true);
  if(phone) new MutationObserver(update).observe($('#app'),{childList:true});
})();
