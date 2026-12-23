(() => {
  const phone = !!document.getElementById('app');
  const help = document.createElement('dialog');
  help.id = 'guide';
  help.setAttribute('aria-labelledby','guideTitle');
  const topics = [
    ['Getting started', phone ? [
      ['Connect', 'Ask the booth operator to enable Phone remote. Enter your name and the control password, then tap Continue.'],
      ['Before tapping', 'Check the connection and the current cue. Agree who is driving. The latest command from any device wins.'],
      ['Change', 'Use your name at the top to change your login.']
    ] : [
      ['Open screen window', 'Open one controller on the booth laptop. Move the new screen window to the LED display and click it once for sound and full screen.'],
      ['On screen', 'The preview is muted. Check the wall and sound system before guests arrive. Use F on the wall window to toggle full screen.'],
      ['Phone remote', 'Click the badge and enter the photo control password. Have the operator open tomyjeyan.com/show-r8m3/remote.html on their phone. Agree who is driving.']
    ]],
    ['Cues & LED wall', [
      ['Next / Back', 'Move one step. A cue with several slides steps through them before changing cues.'],
      phone ? ['Jump to a cue', 'Pick a cue, then tap Go to put it on the wall. Cancel clears the choice. Back to the remote leaves the list.'] :
        ['Cue list / Lyrics slides', 'Clicking a cue or lyric slide puts it on the wall immediately. The preview follows the live display.'],
      ['Black', 'Cover the wall in black. Press again to reveal it. Audio can still be heard.'],
      ['Monogram', 'Switch to the couple’s initials. Press again to return to the cue. A video may restart.']
    ]],
    ['Video playback', [
      ['Play / Pause', 'Start or pause the current video. Video controls appear on video cues.'],
      ['Restart', 'Play the video from the beginning.'],
      ['−10s / +10s', 'Skip backward or forward ten seconds.'],
      ['Volume', 'Adjust video sound separately from music.'],
      phone ? ['Missing video', 'Ask the booth operator to load the file on the laptop.'] :
        ['Load file', 'Choose the video for the current cue on this laptop. Rehearse before going live. Reloading the controller clears manual selections.']
    ]],
    ['Music & fades', [
      ['Before the show', 'Click Unlock site music on the laptop and choose TJ Music Key.txt. Wait for 32 of 32. After refreshing, unlock again. For backup use Load local music folder with show-r8m3/media/music from the extracted ZIP.'],
      ['Play / Pause', 'Start or pause the song. Music continues across cue changes. Fade it before a speech or video.'],
      ['Next song', 'Skip to the next track in the active playlist. Playlists advance automatically except for the manual contest sounds.'],
      ['Fade out', 'Lower music over three seconds, then pause it. Play resumes at the usual level.'],
      ['Volume', 'Adjust only the music.'],
      ['Soaring with TJ', 'On the laptop, expand Quick cues. Each button replaces the current music immediately. The acoustic loop repeats until paused or faded. Use the song title on the current cue to return to its playlist.'],
      phone ? ['File missing', 'Ask the booth operator to load the song on the laptop.'] :
        ['Song list / Load song file', 'Clicking a title starts it immediately if available. If missing, click the title, choose Load song file, then click the title again.']
    ]],
    ...phone ? [] : [['Keyboard shortcuts', [
      ['Next', 'Space, Enter, → or Page Down'],
      ['Back', '← or Page Up'],
      ['Wall', 'B or period toggles black. M toggles the monogram.'],
      ['Video', 'V plays or pauses video.'],
      ['Help', '? opens this guide. Esc closes it.']
    ]]]
  ];
  help.innerHTML = '<div class="guideTop"><h2 id="guideTitle">Operator guide</h2><button autofocus>Close</button></div><div class="guideBody"><p>Playback continues while you read. Guests won’t see this guide.</p>' +
    topics.map(([title,rows],i) => '<details '+(i ? '' : 'open')+'><summary>'+title+'</summary><dl>'+
      rows.map(([label,info])=>'<dt>'+label+'</dt><dd>'+info+'</dd>').join('')+'</dl></details>').join('')+'</div>';
  document.body.append(help);
  const trigger = document.createElement('button');
  trigger.id = 'guideButton';
  trigger.textContent = '?  Help';
  trigger.setAttribute('aria-haspopup','dialog');
  if (phone) document.getElementById('app').before(trigger);
  else document.getElementById('open').before(trigger);
  trigger.onclick = () => help.showModal();
  help.querySelector('button').onclick = () => help.close();
  help.addEventListener('keydown', e => e.stopPropagation());
  if (!phone) document.addEventListener('keydown', e => {
    if (e.key === '?' && !e.repeat && e.target.tagName !== 'INPUT') trigger.click();
  });
})();
