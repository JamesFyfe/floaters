export type SpeciesId = 'floater' | 'giant' | 'drifter' | 'mote' | 'hunter' | 'lamp' | 'below' | 'spot'
export type Entry = { id: string; title: string; hint: string; text: string; insight: number }
export type Species = { id: SpeciesId; name: string; size: string; entries: Entry[] }

/** The field guide. Hints say how to fill a blank; text is what you learn. */
export const guide: Species[] = [
  {
    id: 'floater', name: 'Floater', size: '800 m to 1.5 km',
    entries: [
      { id: 'floater.portrait', title: 'Portrait', hint: 'Photograph one so it fills a good part of the picture.', text: 'A ribbed bag of warm hydrogen with the roots of a forest under it. It stays up by pumping out everything heavier.', insight: 20 },
      { id: 'floater.bounce', title: 'Taut', hint: 'Come down on top of one, softly.', text: 'The skin gave, then threw the aircraft back up. She didn’t seem to notice.', insight: 15 },
    ],
  },
  {
    id: 'giant', name: 'Giant', size: '2 to 4 km',
    entries: [
      { id: 'giant.portrait', title: 'Portrait', hint: 'Photograph one so it fills a good part of the picture.', text: 'A living balloon the size of a town. Hydrogen inside, colder and heavier air outside, and nothing under it at all.', insight: 20 },
      { id: 'giant.song', title: 'Song', hint: 'Call to one from close by and wait for the answer.', text: 'Three slow notes, felt before they are heard. The rest of the herd answers in order of size.', insight: 15 },
      { id: 'giant.eye', title: 'The eye', hint: 'Fly past the front of the head, near the eye.', text: 'It follows you. The pupil narrows as you turn into the sun, so it can see something as small as you.', insight: 20 },
      { id: 'giant.ride', title: 'Warm back', hint: 'Fly low along a calm Giant’s back for a while.', text: 'Air rises off the warm skin. Whole gardens of smaller life live in it, and so can a small aircraft.', insight: 20 },
      { id: 'giant.land', title: 'Landing', hint: 'Land on the ring of lights on a calm Giant’s back.', text: 'The ring brightened before you touched down. It is hard not to call that an invitation.', insight: 40 },
    ],
  },
  {
    id: 'drifter', name: 'Drifter', size: '20 to 90 m',
    entries: [
      { id: 'drifter.portrait', title: 'Portrait', hint: 'Photograph one up close.', text: 'A bell of thin skin, pulsing about once every four seconds. They have no eyes that we can find.', insight: 15 },
      { id: 'drifter.song', title: 'Song', hint: 'Call near a group.', text: 'High, quick and out of time with each other, like children told to sing quietly.', insight: 10 },
      { id: 'drifter.formation', title: 'Company', hint: 'Fly gently beside a group until they fly with you.', text: 'They copied every turn. Nothing about that helps them feed. It looks like play.', insight: 25 },
      { id: 'drifter.trick', title: 'Copycats', hint: 'Do a barrel roll or a loop near a group.', text: 'One after another, they turned over too. Then they waited, as if it was your go again.', insight: 25 },
    ],
  },
  {
    id: 'mote', name: 'Mote', size: 'Specks',
    entries: [
      { id: 'mote.sample', title: 'Sample', hint: 'Fly through a rising column of them.', text: 'Each one is a sealed bubble with something green inside. It grows as it sinks, and has to find rising air before it gets too hot.', insight: 15 },
      { id: 'mote.ride', title: 'The lift', hint: 'Climb a kilometre in one column without boosting.', text: 'They gather where the air rises. Follow them and you barely need an engine.', insight: 20 },
    ],
  },
  {
    id: 'hunter', name: 'Hunter', size: '40 to 70 m',
    entries: [
      { id: 'hunter.portrait', title: 'Portrait', hint: 'Photograph one in the brown canyons.', text: 'Folded skin stretched over a hollow frame, open at the front. It breathes itself forward.', insight: 20 },
      { id: 'hunter.outrun', title: 'Outrun', hint: 'Get away from a pack that is chasing you.', text: 'They break off all at once, as if they had agreed to.', insight: 20 },
      { id: 'hunter.wake', title: 'In the wake', hint: 'Follow close behind one when the pack takes the lead.', text: 'The air behind a Hunter pulls you along. They could have hit much harder. This one kept looking back.', insight: 30 },
    ],
  },
  {
    id: 'lamp', name: 'Lamp', size: 'About 400 m',
    entries: [
      { id: 'lamp.portrait', title: 'Portrait', hint: 'Photograph one in the storm layer.', text: 'Dark skin, rows of blue lights and a mouth that never closes. It lives on whatever falls.', insight: 25 },
      { id: 'lamp.follow', title: 'Lights below', hint: 'Stay beside one for a while.', text: 'The lights run from head to tail and back. The pattern changed when your landing light came near.', insight: 30 },
    ],
  },
  {
    id: 'below', name: 'The one below', size: 'Unknown',
    entries: [
      { id: 'below.seen', title: 'A shape', hint: 'Something is down there, where the lightning is.', text: 'One flash. It went on past both edges of what the light could reach.', insight: 60 },
    ],
  },
  {
    id: 'spot', name: 'The gathering', size: 'Every Giant there is',
    entries: [
      { id: 'spot.eye', title: 'The eye of the storm', hint: 'Get inside the great red storm.', text: 'Past the wall the wind just stops. They were already here, circling, as if they had been expecting someone.', insight: 50 },
      { id: 'spot.chorus', title: 'One song', hint: 'Call out to the Giants gathered in the red storm.', text: 'Slow it down and the Drifters’ quick song is the same three notes. So is the Hunters’ cry. They aren’t different animals. They are ages of the same one.', insight: 80 },
    ],
  },
]
export const allEntries = guide.flatMap((s) => s.entries)
export const entryById = (id: string) => allEntries.find((e) => e.id === id)

export type Goal = { id: string; title: string; text: string }
/** The first flight, one step at a time. Buttons in braces are swapped for the device in use. */
export const goals: Goal[] = [
  { id: 'dive', title: 'Fold and dive', text: 'Point the nose down and hold {fold}. Reach 300 m/s.' },
  { id: 'soar', title: 'Spread and soar', text: 'Let go of {fold} and pull up. Turn that speed back into height.' },
  { id: 'column', title: 'Find rising air', text: 'Glowing Motes stream up where the air rises. Circle inside a column.' },
  { id: 'find', title: 'The pale cloud', text: 'One long cloud ahead isn’t moving with the rest. Take a closer look.' },
  { id: 'photo', title: 'Take a picture', text: 'Nobody will believe this. Get her in frame and press {photo}.' },
  { id: 'call', title: 'Say hello', text: 'Fly gently beside her and press {call}.' },
  { id: 'land', title: 'An invitation', text: 'There is a ring of lights on her back. Come in low and press {land}.' },
  { id: 'spot', title: 'Where they are going', text: 'The whole herd is headed for the red storm. Climb over its wall, or dive straight through.' },
  { id: 'chorus', title: 'The gathering', text: 'It is calm in here. Fly in among them and press {call}.' },
  { id: 'free', title: 'The sky is yours', text: 'Fill in the field guide. The life changes the deeper you go.' },
]
