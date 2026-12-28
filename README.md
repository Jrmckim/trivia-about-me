# Trivia About Me

A game show about one person, played by the people who know them. The person the game is about
("the star") answers a few questions in secret and uploads three photos. Then everyone joins on
their phones, the questions go up on a TV, and the star runs the game from their own phone.

It is a plain website: no build step, no server of its own. Games are stored in a Supabase database.

## Giving a game as a gift

On the front page, someone types the star's first name, adds a photo of them and, if they like,
their own name. They get a link to send. When the star opens it, the page is theirs: "Mom Trivia",
their photo and "A gift from Sam". From there it is the same game. (The form used to take a short
note too; gifts made then still show theirs.)

Once the gift is made, "Print a card" opens a one-page card to hand over or tuck into an envelope:
"You've been given a game show about YOU", who it is for, who it is from, the note, and the gift
link as a square to scan with the link typed out under it. It fits Letter and A4 and needs no
colour. The card is `js/card.js`; the same button sits beside each gift under "Gifts you made here".

## How a game goes

1. The star opens their gift link. Or they open the site, choose "A game about me" and type their first name.
2. They answer the questions on their phone. Any question can be skipped, and a skipped question
   is left out of their game. They can add up to five questions of their own.
3. Their phone then shows a code and a link for everyone to join, and a TV code.
4. On a laptop plugged into the TV, open the site, choose "Type the TV code" and type it in.
5. Everyone scans the code on the TV. The star starts the game from their phone.

When the game ends, each phone shows a picture of that player's result to post: their place, their
score and the game's title, such as "I came 2nd in Mom Trivia. Who knows YOUR mom best?", with the
site's address on it. The picture is drawn on the phone by `js/result.js` and holds no selfie, no
answers and no name but the one in the title. Where a phone can share pictures (iPhone, Android),
"Share my result" sends it through the share sheet; anywhere else the button shares the words and
the link, and the picture can be saved. The person the game is about gets a picture too, with no place on it.

## The links

| Link | Screen |
| --- | --- |
| `/` | The front page: give a game, make one about yourself, or put one on a TV |
| `/CODE` | A player's phone |
| `/CODE?host=KEY` | The TV |
| `/CODE?me=KEY` | The star's phone |

A game's code starts with the star's name, such as `jen-k7x2mq`, so the link reads as theirs. No
file has that name: the host serves `404.html`, which sends the visitor to `/?g=CODE` (that longer
form works too). A host that cannot serve `404.html` for a missing page needs `shortLinks: false`
in `js/config.js`.

Add `&backend=local` to any link for demo mode, where a game lives only in that browser. Open
several tabs to rehearse: add `&seat=2`, `&seat=3` to play as more than one player.

## The picture a posted link shows

A link to the site posted on Facebook, Pinterest or in a message shows `content/share.png` (1200 by
630). The tags that say so are at the top of `index.html` and `404.html`. A game's own link shows
the same picture, never a photo or a name from the game. To change the picture, edit
`content/share.html` and take the screenshot described at the top of that file.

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
The star can delete their game sooner, from their own phone. `supabase/remove.sql` takes everything
out again.

## How much it is used

The database keeps a daily count of what happens on the site: front page visits, gifts made, gifts
opened, answers finished, players joined, games started, games finished and taps on the share button at the end. They are plain totals,
with no names, codes or answers in them, and nothing a visitor's browser can read back. To see
them, run this in the Supabase SQL editor:

```sql
select * from mt_usage;
```

`mt_stats` holds the same numbers day by day.

## Running it on your own computer

```bash
python3 serve.py
```

Then open `http://localhost:4174/`.
