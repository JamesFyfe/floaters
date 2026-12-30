export type SpeciesId = 'floater' | 'giant' | 'drifter' | 'tender' | 'skimmer' | 'mote' | 'hunter' | 'lamp' | 'below' | 'veil' | 'weaver' | 'spot'
export type Entry = { id: string; title: string; hint: string; text: string }
export type Species = { id: SpeciesId; name: string; size: string; entries: Entry[] }

/** The field guide. Hints say how to fill a blank; text is what you learn. */
export const guide: Species[] = [
  {
    id: 'floater', name: 'Floater', size: '800 m to 1.5 km',
    entries: [
      { id: 'floater.portrait', title: 'Portrait', hint: 'Photograph one so it fills a good part of the picture.', text: 'A ribbed bag of warm hydrogen with the roots of a forest under it. It stays up by pumping out everything heavier.' },
      { id: 'floater.bounce', title: 'Taut', hint: 'Come down on top of one, softly.', text: 'The skin gave, then threw the aircraft back up. She didn’t seem to notice.' },
      { id: 'floater.reach', title: 'Curious fingers', hint: 'Fly slowly among the tentacles.', text: 'The nearest ones bent toward the aircraft, and then the ones beside them. They only wanted to know what it was.' },
      { id: 'floater.drop', title: 'Letting go', hint: 'Be there when something frightens one.', text: 'She dropped a third of her tentacles and went up like a cork. They will grow back.' },
      { id: 'floater.birth', title: 'Sunrise', hint: 'Be near one at dawn.', text: 'She opened along her ribs, and small lights came out one at a time. They are Drifters.' },
    ],
  },
  {
    id: 'giant', name: 'Giant', size: '1.4 to 4 km',
    entries: [
      { id: 'giant.portrait', title: 'Portrait', hint: 'Photograph one so it fills a good part of the picture.', text: 'A living balloon the size of a town. Hydrogen inside, colder and heavier air outside, and nothing under it at all.' },
      { id: 'giant.song', title: 'Song', hint: 'Call to one from close by and wait for the answer.', text: 'Three slow notes, felt before they are heard. The rest of the herd answers in order of size.' },
      { id: 'giant.eye', title: 'The eye', hint: 'Fly past the front of the head, near the eye.', text: 'It follows you. The pupil narrows as you turn into the sun, so it can see something as small as you.' },
      { id: 'giant.ride', title: 'Warm back', hint: 'Fly low along a calm Giant’s back for a while.', text: 'Air rises off the warm skin. Whole gardens of smaller life live in it, and so can a small aircraft.' },
      { id: 'giant.land', title: 'Landing', hint: 'Land on the ring of lights on a calm Giant’s back.', text: 'The ring brightened before you touched down. It is hard not to call that an invitation.' },
      { id: 'giant.trust', title: 'Known to them', hint: 'Spend a long, gentle time with one Giant.', text: 'She slowed down when she saw who it was. She has a name now, and she seems to have one for you.' },
      { id: 'giant.ring', title: 'Closing ranks', hint: 'Watch what a herd does when Hunters come.', text: 'They turned nose to tail around the small ones, and nothing that size should turn so fast.' },
      { id: 'giant.scratch', title: 'An itch', hint: 'Watch a calm herd by day.', text: 'She rolled right over, slowly, and a kilometre of old skin came away in sparks.' },
      { id: 'giant.fall', title: 'The long fall', hint: 'Rare. One of them is very old.', text: 'She stopped singing and began to sink. The others came from every side and went down with her as far as they could.' },
      { id: 'giant.mourn', title: 'Keeping her company', hint: 'Stay with the herd as the old one sinks.', text: 'They circle her in turns, so that she is never alone.' },
      { id: 'giant.motes', title: 'What is left', hint: 'Follow her all the way down.', text: 'Far below, she came apart into light, and the light began to rise.' },
    ],
  },
  {
    id: 'drifter', name: 'Drifter', size: '20 to 75 m',
    entries: [
      { id: 'drifter.portrait', title: 'Portrait', hint: 'Photograph one up close.', text: 'A bell of thin skin, pulsing about once every four seconds. They have no eyes that we can find.' },
      { id: 'drifter.song', title: 'Song', hint: 'Call near a group.', text: 'High, quick and out of time with each other, like children told to sing quietly.' },
      { id: 'drifter.formation', title: 'Company', hint: 'Fly gently beside a group until they fly with you.', text: 'They copied every turn. Nothing about that helps them feed. It looks like play.' },
      { id: 'drifter.trick', title: 'Copycats', hint: 'Do a barrel roll or a loop near a group.', text: 'One after another, they turned over too. Then they waited, as if it was your go again.' },
      { id: 'drifter.game', title: 'Your turn', hint: 'When one darts ahead and waits, catch it.', text: 'It let you win. It does that so you will play again.' },
      { id: 'drifter.teach', title: 'Passed on', hint: 'Show some of them a trick, then watch from a distance.', text: 'One showed another, who had never seen you do it.' },
      { id: 'drifter.home', title: 'The way home', hint: 'Find one that is lost and lead it back to its Giant.', text: 'It called the whole way. The Giant answered long before you could see her.' },
      { id: 'drifter.steal', title: 'Thieves', hint: 'Watch the edges of a Floater’s tentacles.', text: 'They dart in, take a mouthful of Motes, and are gone before the tentacle turns.' },
      { id: 'drifter.sleep', title: 'In a heap', hint: 'Look under a Giant’s fins at night.', text: 'All of them in one pile, glowing together, slowly on and slowly off.' },
    ],
  },
  {
    id: 'mote', name: 'Mote', size: 'Specks',
    entries: [
      { id: 'mote.sample', title: 'Sample', hint: 'Fly through a rising column of them.', text: 'Each one is a sealed bubble with something green inside. It grows as it sinks, and has to find rising air before it gets too hot.' },
      { id: 'mote.ride', title: 'The lift', hint: 'Climb a kilometre in one column without boosting.', text: 'They gather where the air rises. Follow them and you barely need an engine.' },
    ],
  },
  {
    id: 'hunter', name: 'Hunter', size: 'About 120 m',
    entries: [
      { id: 'hunter.portrait', title: 'Portrait', hint: 'Photograph one in the brown canyons.', text: 'Folded skin stretched over a hollow frame, open at the front. It breathes itself forward.' },
      { id: 'hunter.outrun', title: 'Outrun', hint: 'Get away from a pack that is chasing you.', text: 'They break off all at once, as if they had agreed to.' },
      { id: 'hunter.wake', title: 'In the wake', hint: 'Follow close behind one when the pack takes the lead.', text: 'The air behind a Hunter pulls you along. They could have hit much harder. This one kept looking back.' },
      { id: 'hunter.face', title: 'Eye to eye', hint: 'When a pack chases you, turn and hold their gaze.', text: 'They slowed, spread out, and fell in beside you. It was a question, and that was the answer.' },
      { id: 'hunter.failed', title: 'Going hungry', hint: 'Watch a hunt from start to finish.', text: 'Most of the time they lose. They flew home without a sound.' },
      { id: 'hunter.spoil', title: 'In the way', hint: 'Break up a hunt by flying through it.', text: 'They scattered. Every Drifter in the herd saw who did it.' },
      { id: 'hunter.kill', title: 'What they carry', hint: 'See a hunt succeed.', text: 'The Drifter went dim and sank. The pack left with something bright held between them, and none of them ate it.' },
      { id: 'hunter.den', title: 'The one who stays', hint: 'Follow the light the pack carries home.', text: 'A Hunter lies very still here. Under the folded wings you can see the beginnings of a Giant’s back.' },
      { id: 'hunter.gift', title: 'A place in the pack', hint: 'Bring light to the one who is changing.', text: 'They made room for you. One by one they brought their light to the same place.' },
      { id: 'hunter.help', title: 'The last one', hint: 'Follow a pack as it goes home.', text: 'One was tired, and another flew behind it and pushed.' },
    ],
  },
  {
    id: 'lamp', name: 'Lamp', size: '300 to 500 m',
    entries: [
      { id: 'lamp.portrait', title: 'Portrait', hint: 'Photograph one in the storm layer.', text: 'Dark skin, rows of blue lights and a mouth that never closes. It lives on whatever falls.' },
      { id: 'lamp.follow', title: 'Lights below', hint: 'Stay beside one for a while.', text: 'The lights run from head to tail and back. The pattern changed when your landing light came near.' },
      { id: 'lamp.talk', title: 'Conversation', hint: 'In the storm layer, flash your light with {call}, a few times, near a Lamp.', text: 'They sent the same rhythm back, and added one.' },
      { id: 'lamp.dark', title: 'Lights out', hint: 'Notice when they all go dark.', text: 'Every light went out at once, and they climbed. Something was underneath.' },
      { id: 'lamp.feast', title: 'The feast', hint: 'Follow a fallen Giant into the storm.', text: 'They came from every side and lit her like a city.' },
      { id: 'lamp.city', title: 'All at once', hint: 'Spend time in the storm layer.', text: 'For a few seconds every Lamp for miles was lit, and you could see how big the storm really is.' },
    ],
  },
  {
    id: 'below', name: 'The one below', size: 'About 18 km, or more',
    entries: [
      { id: 'below.seen', title: 'A shape', hint: 'Something is down there, where the lightning is.', text: 'One flash. It went on past both edges of what the light could reach.' },
      { id: 'below.answer', title: 'An answer', hint: 'Stay with the Giants while they sing at night.', text: 'After the last voice stopped there was one more note, from below, too low to hear. The wings shook with it.' },
      { id: 'below.dome', title: 'A hill of cloud', hint: 'Rare. Watch the cloud tops.', text: 'The clouds rose into a dome as wide as a city, held, and sank again.' },
    ],
  },
  {
    id: 'tender', name: 'Tender', size: '30 to 60 m',
    entries: [
      { id: 'tender.portrait', title: 'Portrait', hint: 'Photograph one of the small dragons round a Floater.', text: 'Leather wings and a leaf-shaped tail. Each keeps to one Floater all its life.' },
      { id: 'tender.escort', title: 'Escort', hint: 'Fly slowly near a Floater.', text: 'They came up on both sides and matched speed, like pilots bringing a stranger in.' },
      { id: 'tender.warn', title: 'Too fast', hint: 'Fly fast past a Floater.', text: 'They swooped across the nose, close enough to count the bones in the wings. Slow down.' },
      { id: 'tender.mob', title: 'Standing guard', hint: 'Watch when Hunters come near a Floater.', text: 'A dozen of them went for something three times their size, and it left.' },
      { id: 'tender.dance', title: 'Falling together', hint: 'Stay near a Floater by day.', text: 'Two of them locked claws and fell, spinning, and let go at the last moment.' },
    ],
  },
  {
    id: 'skimmer', name: 'Skimmer', size: '14 to 30 m',
    entries: [
      { id: 'skimmer.portrait', title: 'Portrait', hint: 'Photograph a flock near a Giant.', text: 'They nest in the gardens on her back and never leave her.' },
      { id: 'skimmer.flock', title: 'One of them', hint: 'Fly slowly close beside a Giant.', text: 'The flock opened, let the aircraft in, and closed again.' },
      { id: 'skimmer.alarm', title: 'The alarm', hint: 'Watch the flocks at dusk.', text: 'All of them went up at once. A moment later the Giant turned. Then the Hunters came.' },
      { id: 'skimmer.gather', title: 'Shapes at sunset', hint: 'Be with the herd as the sun goes down.', text: 'Every flock joined into one, and it folded and poured like smoke.' },
    ],
  },
  {
    id: 'veil', name: 'Veil', size: '1 to 2 km',
    entries: [
      { id: 'veil.portrait', title: 'Portrait', hint: 'Photograph one in the high haze.', text: 'A curtain of living skin, thin enough to see the sun through. It may be the largest thing here, and it weighs almost nothing.' },
      { id: 'veil.ripple', title: 'Ripple', hint: 'Fly close along one.', text: 'Colour ran from where the wingtip passed to the far end, and came back.' },
      { id: 'veil.furl', title: 'Rolled up', hint: 'Find one at night.', text: 'Rolled tight as a scroll, waiting for the sun.' },
      { id: 'veil.hide', title: 'Hiding place', hint: 'After a fright, look for Drifters up high.', text: 'Nothing hunts a Veil, and the Drifters have worked that out.' },
      { id: 'veil.corridor', title: 'The corridor', hint: 'Rare. Stay in the high haze by day.', text: 'They lined up edge to edge on both sides, and the light between them had no colour you could name.' },
    ],
  },
  {
    id: 'weaver', name: 'Weaver', size: '5 to 10 m, nets up to 800 m',
    entries: [
      { id: 'weaver.portrait', title: 'Portrait', hint: 'Photograph a net in the brown canyons.', text: 'Hundreds of climbers, one net. It catches Motes, and anything else that isn’t looking.' },
      { id: 'weaver.gap', title: 'Threading it', hint: 'The strands are brightest where they are strongest. Fly through a dark gap.', text: 'They leave the gaps on purpose, so the wind goes through and not the net.' },
      { id: 'weaver.tear', title: 'Sorry', hint: 'Fly through the strands.', text: 'It stretched, then gave. They were mending it before the pieces had finished falling.' },
      { id: 'weaver.free', title: 'Cut loose', hint: 'Find a Drifter caught in a net and pass close to it.', text: 'It shot off, turned over twice, and came straight back. By evening the whole herd knew.' },
      { id: 'weaver.furl', title: 'Shutting up shop', hint: 'Be in the canyons before a storm.', text: 'They drew the whole net in, hand over hand, a minute before the first lightning.' },
      { id: 'weaver.copy', title: 'Your signature', hint: 'Thread the same net twice, and stay to watch.', text: 'It took a while to see it. The new strands were the path you had flown.' },
    ],
  },
  {
    id: 'spot', name: 'The gathering', size: 'Every Giant there is',
    entries: [
      { id: 'spot.eye', title: 'The eye of the storm', hint: 'Get inside the great red storm.', text: 'Past the wall the wind just stops. They were already here, circling, as if they had been expecting someone.' },
      { id: 'spot.chorus', title: 'One song', hint: 'Call out to the Giants gathered in the red storm.', text: 'Slow it down and the Drifters’ quick song is the same three notes. So is the Hunters’ cry. They aren’t different animals. They are ages of the same one.' },
    ],
  },
]
export const allEntries = guide.flatMap((s) => s.entries)
export const entryById = (id: string) => allEntries.find((e) => e.id === id)

export type Goal = { id: string; text: string }
/** The first flight, one step at a time: a few words each, as they sit on the screen. Buttons in braces are swapped for the device in use. */
export const goals: Goal[] = [
  { id: 'dive', text: 'Hold {fold} and dive to 300 m/s' },
  { id: 'soar', text: 'Let go of {fold} and pull up' },
  { id: 'column', text: 'Circle in the rising lights' },
  { id: 'find', text: 'Fly to the pale cloud' },
  { id: 'photo', text: 'Take her picture with {photo}' },
  { id: 'call', text: 'Fly beside her and press {call}' },
  { id: 'land', text: 'Land on the ring of lights with {land}' },
  { id: 'gather', text: 'She is growing dim. Dive to the storm for light' },
  { id: 'bring', text: 'Gather more, or carry it home to Oona' },
  { id: 'journey', text: '' },
  { id: 'spot', text: 'Cross the wall of the red storm' },
  { id: 'chorus', text: 'Fly in among them and press {call}' },
  { id: 'free', text: 'The sky is yours' },
]
