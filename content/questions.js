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
// guessed it. "prepPrompt" and "prepHint" are how it is worded on the star's phone.
const whereAmI = (id, prompt, prepPrompt, prepHint, top = 'First pick', bottom = 'Last pick') => ({ id, type: 'rank', items: 'players', prompt, prepPrompt, prepHint, top, bottom });

const FAKES = 'Then add three fakes people might fall for.';

export const questions = [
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
    id: 'movie',
    type: 'mc',
    prep: 'write',
    prompt: "What is {name}'s favourite movie of all time?",
    prepPrompt: "What's your favourite movie of all time?",
    prepHint: FAKES,
  },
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
  whereAmI(
    'race',
    '{name} is going on The Amazing Race and needs a partner. Where are you on the list?',
    'You are going on The Amazing Race and you need a partner. Who do you pick?',
    'Rank everyone from your first pick to your last. They are each guessing where you will put them, so be ready to defend it.'
  ),
  {
    id: 'unread',
    type: 'number',
    unit: 'messages',
    prompt: "How many unread messages are sitting on {name}'s phone right now?",
    prepPrompt: 'How many unread messages are on your phone right now?',
    prepHint: 'Go and check. Texts, WhatsApp, email, all of it.',
  },
  {
    id: 'wordle',
    type: 'mc',
    prep: 'write',
    prompt: "Which is {name}'s starting word in Wordle?",
    prepPrompt: "What's your starting word in Wordle?",
    prepHint: FAKES,
  },
  {
    id: 'arrested',
    type: 'short',
    prompt: 'Breaking news: {name} has been arrested. What for?',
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
  whereAmI(
    'friend',
    '{name} is on a game show, answering a question for $1 million on an unknown subject, with one call to a friend. Where are you on the list?',
    'You are on a game show, answering a question for $1 million on an unknown subject. You can phone a friend. Who do you call?',
    'Rank everyone from the first person you would call to the last. They are each guessing where you will put them.',
    'First call',
    'Last call'
  ),
  {
    id: 'free-trip',
    type: 'mc',
    prep: 'write',
    prompt: '{name} wins a free trip and has to leave tomorrow. Where to?',
    prepPrompt: 'You win a free trip and have to leave tomorrow. Where do you go?',
    prepHint: FAKES,
  },
  {
    id: 'first-law',
    type: 'short',
    prompt: '{name} is put in charge of the country. What is the first law?',
  },
  // Any questions the star writes are played here, just before the last one.
  // The last round is a surprise for the star. The TV and the star's phone show `prompt`, an
  // ordinary-looking question. Everyone else's phone tells them it is fake and asks `secretPrompt`
  // instead. The reveal shows what they all wrote, with names, and nobody scores.
  {
    id: 'surprise',
    type: 'short',
    secret: true,
    time: 90,
    max: 140,
    prompt: '{name} gets a reality TV show. What is it called?',
    secretPrompt: 'Write down your favourite thing about {name}.',
  },
];
