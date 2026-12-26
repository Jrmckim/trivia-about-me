# Trivia About Me

A game show about one person, played by the people who know them. The person the game is about
("the star") answers a few questions in secret and uploads three photos. Then everyone joins on
their phones, the questions go up on a TV, and the star runs the game from their own phone.

It is a plain website: no build step, no server of its own. Games are stored in a Supabase database.

## How a game goes

1. The star opens the site, types their first name and makes a game.
2. They answer the questions on their phone. Any question can be skipped, and a skipped question
   is left out of their game. They can add up to five questions of their own.
3. Their phone then shows a code and a link for everyone to join, and a TV code.
4. On a laptop plugged into the TV, open the site, choose "Type the TV code" and type it in.
5. Everyone scans the code on the TV. The star starts the game from their phone.

## The links

| Link | Screen |
| --- | --- |
| `/` | The front page: make a game, or put one on a TV |
| `/?g=CODE` | A player's phone |
| `/?g=CODE&host=KEY` | The TV |
| `/?g=CODE&me=KEY` | The star's phone |

Add `&backend=local` to any link for demo mode, where a game lives only in that browser. Open
several tabs to rehearse: add `&seat=2`, `&seat=3` to play as more than one player.

## Changing the questions

Every game is made from `content/questions.js`. `{name}` in any wording becomes the star's name.
The shapes a question can take are described at the top of `js/questions.js`. Three questions
(the emoji, the Google search and the karaoke song) ask the star for only the real answer and draw
the three fakes from the lists at the top of `content/questions.js`; add to a list to vary them. A short question
with `secret: true` makes a surprise round: the TV shows a decoy, and the players are quietly asked
something else. The list does not use one at the moment.

## Setting up the database

1. Make a Supabase project and run `supabase/schema.sql` in its SQL editor.
2. Put the project's URL and publishable key in `js/config.js` and set `backend` to `'supabase'`.

Nothing in the database can be read directly. Every call goes through a function that needs the
game's code or one of its keys, so a game is visible only to someone who was given its link. A game
nobody has touched for 45 days is deleted, with its answers, selfies and photos.
`supabase/remove.sql` takes everything out again.

## Running it on your own computer

```bash
python3 -m http.server 4174
```

Then open `http://localhost:4174/`.
