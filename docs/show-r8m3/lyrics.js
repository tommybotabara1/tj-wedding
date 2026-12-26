/* Lyrics shown on the LED wall, one slide per stanza. Only EL YOU (Tommy & Jeyan's
 * original song) has lyrics on the wall; the cover songs show no lyrics.
 *
 * Leave ONE BLANK LINE between slides. Two to five lines per slide reads best
 * from across the ballroom. Lines in [square brackets] are placeholders and
 * show as a "lyrics to follow" slide until you replace them.
 */
window.TJ_LYRICS = {
  // Original song by Tommy & Jeyan, from their colour-coded lyrics doc.
  // J: = Jeyan, T: = Tommy, B: = both (from their colour-coded doc). The tags and the
  // # labels show on the control page only; the wall shows plain lyrics.
  'el-you': { title: 'EL YOU: Soaring with TJ', by: 'Tommy & Jeyan',
    // follows: the songs that move these lyrics by themselves (same timing in both).
    // times: one row per slide, in seconds: when the slide comes up, then when each line starts.
    // If a slide or line is added or removed below, change its row too.
    follows: ['media/soaring/el-you-final.mp3', 'media/soaring/el-you-minus-one.mp3', 'media/soaring/el-you-final-650.mp3', 'media/soaring/el-you-minus-one-650.mp3'],
    times: [
      [8.6, 10.4, 19.4, 28.7, 37.1],
      [44.6, 46.5, 50.9, 55.3],
      [65.5, 67.4, 78.4, 81.6],
      [85.2, 85.4, 91.3, 98.0],
      [105.6, 105.8, 113.8, 117.8, 120.9],
      [123.4, 123.7, 131.4, 136.2, 141.2, 145.0],
      [150.0, 151.4, 158.2, 169.4],
      [173.1, 173.3, 178.6, 181.8],
      [185.7, 186.0, 196.3],
      [203.8, 204.0, 208.6, 213.9],
      [222.4, 223.0, 228.9, 233.0, 234.8],
      [239.9, 241.4, 245.6, 250.4, 252.8],
      [258.7, 260.4, 265.0, 269.8],
      [278.3, 280.2, 286.9, 291.1, 294.7],
      [296.8, 297.0, 305.3, 309.9, 314.4, 319.0],
      [322.5, 322.8, 328.5, 332.4, 336.8],
      [341.4, 341.6, 346.9, 350.4, 355.2],
      [361.0, 362.6, 369.7, 374.4],
      [378.5, 378.8, 388.3, 393.9],
      [397.2, 397.4, 401.5],
      [409.4, 411.2, 416.9, 422.0, 427.8],
    ], text: `
# Verse 1
J: You are the waves that calm me down
J: You are the love that fades away my frown
J: Mesmerized by our Elyu fever
J: Reminding me we are meant for each other

# Verse 2
J: You’re the light that fills the room
J: Just one smile and everything blooms
J: You don’t even know, but everywhere you carry something beautiful

# Verse 2 (2)
J: And every time with you, the calm I never knew
J: You lift me up when I’m feeling low
J: You make me more than who I was

# Pre-chorus 1
B: Before I was fine where I stood,
B: But you showed me there was something more
B: A better version I was meant for

# Chorus
B: You changed my life
B: Turned my comfort to flames I can fight
B: Chasing dreams I ignored
B: But with you, I’m meant for more

# Chorus (2)
B: You make everything so special
B: Every moment, every little thing
B: If this is what it means to love
B: You’re my end goal, my everything
B: My end goal, my everything

# Verse 3
T: First time, I saw you by the shore
T: Thought I’d never seen someone like you before
T: You were laughter, energy

# Verse 3 (2)
T: Thought you were out of my league
T: You still felt close to me
T: Meeting you changed everything

# Verse 4
T: Then it was just us, no one else around,
T: One month in but felt like we’d been found.

# Verse 4 (2)
T: That trip’s a disguise,
T: If we could last, if we survive.
T: It still brings smiles and tears to my eyes.

# Verse 5
B: We had our days, we had our fights,
B: Moments, we don’t get it right.
T: You were still learning,
J: And I was too, just a different way of loving.

# Verse 5 (2)
B: Don’t always know what to do,
B: But I stayed, and I chose you.
B: It wasn’t easy
B: But walking away was never meant for me.

# Pre-chorus 2
T: Then one night in mirror’s view,
T: Time stood still while I looked at you.
B: I saw my future and I was sure.

# Chorus
B: You changed my life
B: Turned my comfort to flames I can fight
B: Chasing dreams I ignored
B: But with you, I’m meant for more

# Chorus (2)
B: You make everything so special
B: Every moment, every little thing
B: If this is what it means to love
B: You’re my end goal, my everything
B: My end goal, my everything

# Bridge
T: I love the way you laugh out loud,
T: Then try to stop, but it’s too much now.
T: You pray before every meal we share,
T: And you fix your makeup without a care.

# Bridge (2)
J: You remind me like I’m your kid,
J: “Don’t forget”, “don’t forget”
B: And I don’t mind, not one bit,
B: I love every part of it.

# Last chorus
J: With you I feel I can fly
J: There’s no limit to how high
J: You’re the reason I want to try

# Last chorus (2)
T: To be someone you’ll be proud of in time
T: The one who stands by you
T: Through dreams we’re chasing, everything

# Last chorus (3)
B: Your end goal, your partner
B: You’re my end goal, you’re my partner

# Outro
B: The journey has begun,
B: Soaring—hearts as one.
B: From once upon a time we knew,
B: To every dream I’ll chase with you.
` },
};
