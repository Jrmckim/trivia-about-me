// The questions every game is made from. Edit this file, push, and every new game changes.
//
// The person a game is about is "the star". `{name}` becomes their name. "prompt" is how everyone
// sees a question on the TV; "prepPrompt" is how it is worded to the star when they give the answer.
// The star can skip any question that needs an answer from them, and it is left out of their game.
// Question shapes are described at the top of js/questions.js.
// Changing a question's id means anyone who already answered it has to answer it again.

export const show = {
  title: '{name} Trivia',
  tagline: 'How well do you really know {name}?',
  closing: 'Thank you for playing.',
};

// The star ranks the people playing, live, on their phone. Meanwhile each player guesses their own
// spot in that order. Then the TV shows the order, with a sticker beside each spot for everyone who
// guessed it. `prompt` sets the scene for everyone; `prepPrompt` is how it is put to the star. The
// screens add the instructions for each person themselves, so keep both to the scene.
const whereAmI = (id, prompt, prepPrompt, top = 'First pick', bottom = 'Last pick') => ({ id, type: 'rank', items: 'players', prompt, prepPrompt, top, bottom });

const FAKES = 'Then add three fakes people might fall for.';
const photo = (name) => `content/photos/${name}.jpg`;

// For these three the star gives only the real answer, and the game draws three fakes from a list
// of answers a lot of people would give. Add to a list and every new game can draw from it.
const SEARCHES = [
  'weather tomorrow',
  'how many ounces in a cup',
  'restaurants near me',
  'how long to boil an egg',
  'why is my eye twitching',
  'can dogs eat grapes',
  'what time is it in london',
  'how to get red wine out of carpet',
  'cheap flights',
  'who won the game last night',
  'easy chicken dinner recipes',
  'how old is cher',
  'costco hours',
  'is it normal for my knee to click',
  'what does iykyk mean',
  'how to tie a tie',
  'best movies on netflix',
  'what year did titanic come out',
  'symptoms of a cold',
  'amazon',
];
const EMOJIS = ['😂', '❤️', '🤣', '👍', '😭', '🙏', '😘', '🥰', '😍', '😊', '🎉', '😁', '💕', '🥺', '😅', '🔥', '🤦', '🤷', '🙄', '😉'];
const KARAOKE = [
  "Don't Stop Believin'",
  'Bohemian Rhapsody',
  'Dancing Queen',
  'Sweet Caroline',
  'I Will Survive',
  "Livin' on a Prayer",
  'Mr. Brightside',
  'Total Eclipse of the Heart',
  'Wonderwall',
  'Shallow',
  'Respect',
  'Wannabe',
  'Before He Cheats',
  'Friends in Low Places',
  'Baby One More Time',
  'Love Shack',
  'Summer Nights',
  'Girls Just Want to Have Fun',
  'My Way',
  'Piano Man',
];

export const questions = [
  {
    id: 'movie',
    type: 'mc',
    prep: 'write',
    prompt: "What is {name}'s favourite movie of all time?",
    prepPrompt: "What's your favourite movie of all time?",
    prepHint: FAKES,
  },
  {
    id: 'old-photo',
    type: 'number',
    format: 'year',
    prep: 'photo',
    time: 30,
    prompt: 'What year was this photo of {name} taken?',
    prepPrompt: 'Upload a photo of yourself from long ago',
    prepHint: 'A childhood or school photo works well. Everyone guesses the year it was taken, and the closest guess wins.',
    answerLabel: 'The year it was taken',
  },
  {
    // The star picks one of four photos and everyone guesses which. `note` is shown under the question.
    id: 'adopt',
    type: 'mc',
    prep: 'pick',
    time: 30,
    prompt: 'Which one does {name} adopt?',
    prepPrompt: 'Which one do you adopt?',
    prepHint: 'You can only take one home.',
    note: 'These are all real photos from the SPCA.',
    // Ozzy, Fudge, Harper and Simon the cat. Shown in this order, so Simon is last.
    keepOrder: true,
    options: ['pet1', 'pet2', 'pet3', 'pet4'].map((name) => ({ image: photo(name) })),
  },
  whereAmI(
    'zombie',
    'The zombie apocalypse has started. {name} is picking a partner to survive it with.',
    'The zombie apocalypse has started. Who do you want by your side?'
  ),
  {
    // `{who}` becomes the name the star types in next to the photo.
    id: 'pet',
    type: 'short',
    prep: 'photo',
    named: true,
    prompt: 'What is {who} thinking in this picture?',
    prepPrompt: 'Upload a photo of your pet',
    prepHint: 'No pet? Use a photo of someone everyone in the game knows, who is not playing.',
    nameLabel: 'Their name',
  },
  {
    id: 'emoji',
    type: 'mc',
    prep: 'one',
    style: 'emoji',
    pool: EMOJIS,
    prompt: 'Which emoji does {name} use the most?',
    prepPrompt: 'Which emoji do you use the most?',
    prepHint: 'Open your emoji keyboard and look at the first one under “frequently used”.',
  },
  {
    id: 'unread',
    type: 'number',
    unit: 'messages',
    prompt: "How many unread messages are sitting on {name}'s phone right now?",
    prepPrompt: 'How many unread messages are on your phone right now?',
    prepHint: 'Go and check. Texts, WhatsApp, email, all of it.',
  },
  {
    id: 'fight',
    type: 'short',
    prompt: 'What is the biggest animal {name} could beat in a fight?',
  },
  {
    id: 'search',
    type: 'mc',
    prep: 'one',
    style: 'lower',
    pool: SEARCHES,
    prompt: 'What was the last thing {name} searched for on Google?',
    prepPrompt: 'What was the last thing you searched for on Google?',
    prepHint: 'Go and check, and type it exactly as you searched it.',
  },
  {
    // Everyone draws on their phone and the star picks a favourite, without knowing who drew what.
    id: 'draw',
    type: 'short',
    draw: true,
    time: 90,
    prompt: 'Draw your best {name}.',
  },
  {
    id: 'two-truths',
    type: 'mc',
    prep: 'lie',
    time: 30,
    prompt: "Two truths and a lie. Which one is {name}'s lie?",
    prepPrompt: 'What are two true things about you that people might not know, and one lie?',
    prepHint: 'Everyone has to spot the lie, so surprising truths and a believable lie work best.',
  },
  {
    id: 'caption',
    type: 'short',
    prep: 'photo',
    prompt: 'Caption this photo of {name}.',
    prepPrompt: 'Upload a funny photo of yourself',
    prepHint: 'The less flattering the better. Everyone writes a caption for it, and you pick your favourite.',
  },
  {
    id: 'arrested',
    type: 'short',
    prompt: 'Breaking news: {name} has been arrested. What for?',
  },
  {
    // The closer. Any questions the star writes are played just before it.
    // `after` goes up on the TV with the answer.
    id: 'karaoke',
    type: 'mc',
    prep: 'one',
    style: 'title',
    pool: KARAOKE,
    prompt: 'What song does {name} pick at karaoke?',
    prepPrompt: 'What song do you pick at karaoke?',
    prepHint: 'Just the name of the song.',
    after: "Let's hear it, {name}!",
  },
];
