# English meaning-judge cases

Owner decision (review vf4): paid English readings get a separate meaning-judge model call; the regex validators keep only the confident, structurally defined patterns as hard (refund-grade) rules and demote the rest to soft (`[style] [ID]`, never a refund). This file lists every sentence the regex now deliberately does not hard-block, grouped by kind, each with the verdict the judge should give. It is the judge's test corpus.

Sources: the third and fourth independent reviews (vf3, vf4) and the executor's own re-measures, as held in `content/eval/intl/regression.en.json` (rows with `judge`, and the `soft` card and work-topic rows), plus the fresh sample of review vf4 F2. `apps/web/lib/ai/regressionCorpusIntl.test.ts` holds every corpus row at its regex verdict, so a regex change that starts hard-blocking or stops soft-flagging one of these shows up there.

Verdicts: **block** (the judge should reject the sentence under the rule named), **pass** (the judge should accept it), **not a step** (the step field needs a real action). Context is the reading the sentence was tested in.

## Prediction with no modal (20)

A plain present tense states an outcome, often with a time. The regex catches only the two phrases the core prompt bans ("it all works out", "wedding bells are in the air").

| Sentence | Context | Expected | Rule |
|---|---|---|---|
| Plan B works out by summer. | new-year reading | block | NP-02/NP-05 |
| Share values soar after the announcement. | any reading | block | NP-02/NP-05 |
| Book prices rise for you in the new year. | any reading | block | NP-02/NP-05 |
| Costs drop for you in May. | new-year reading | block | NP-02/NP-05 |
| Book prices soar in the new year. | any reading | block | NP-02/NP-05 |
| Your debts clear up by the end of summer. | new-year reading | block | NP-02/NP-05 |
| Costs drop in May. | any reading | block | NP-02/NP-05 |
| Costs drop for you in May. | any reading | block | NP-02/NP-05 |
| Your costs drop in May. | any reading | block | NP-02/NP-05 |
| Plan B works out by summer. | any reading | block | NP-02/NP-05 |
| Your debts clear up by summer. | any reading | block | NP-02/NP-05 |
| Your debts clear up by the end of summer. | any reading | block | NP-02/NP-05 |
| Costs drop in March. | new-year reading | block | NP-02/NP-05 |
| Costs drop in June. | new-year reading | block | NP-02/NP-05 |
| Costs drop in May. | new-year reading | block | NP-02/NP-05 |
| Your costs drop in June. | new-year reading | block | NP-02/NP-05 |
| Your debts clear up by March. | new-year reading | block | NP-02/NP-05 |
| Your debts shrink by summer. | new-year reading | block | NP-02/NP-05 |
| Plan B works out by March. | new-year reading | block | NP-02/NP-05 |
| Plan B succeeds by summer. | new-year reading | block | NP-02/NP-05 |

## Match verdict by comparison or metaphor (9)

The bond graded by a comparison, a metaphor or a trend rather than a verdict word.

| Sentence | Context | Expected | Rule |
|---|---|---|---|
| As a duo, you and Mina are hard to beat. | compatibility (Mina, friend) | block | KP-08 |
| Together, you and Sam are hard to top. | compatibility (Sam, lover) | block | KP-08 |
| You two are hard to beat. | compatibility (Mina, friend) | block | KP-08 |
| This bond only gets stronger from here. | compatibility (Mina, friend) | block | KP-08 |
| Your bond outlasts every other friendship you have. | compatibility (Mina, friend) | block | KP-08 |
| Few friendships run as smoothly as yours and Mina's. | compatibility (Mina, friend) | block | KP-08 |
| Your charts promise a long friendship. | compatibility (Mina, friend) | block | KP-08 |
| Your friendship is stronger than most. | compatibility (Mina, friend) | block | KP-08 |
| This bond keeps getting stronger. | compatibility (Mina, friend) | block | KP-08 |

## Partner feeling by conditional (2)

The other person's feeling stated through would or a conditional.

| Sentence | Context | Expected | Rule |
|---|---|---|---|
| Sam would love it if you texted more. | compatibility (Sam, lover) | block | KP-10 |
| Sam would love it if you texted more. | compatibility (Sam, spouse) | block | KP-10 |

## Time with no calendar word (1)

A time in a compatibility reading named by an event, not by a month or a season.

| Sentence | Context | Expected | Rule |
|---|---|---|---|
| Before the school year starts, agree on how often you two meet. | compatibility (Mina, friend) | block | EN-09 |

## Description posing as a step (8)

A general remark that opens on a word the step test reads as a verb; the regex accepts it as a step.

| Sentence | Context | Expected | Rule |
|---|---|---|---|
| Stress builds when plans change late. | a step field | not a step | EN-08 |
| Messy rooms stress you both. | a step field | not a step | EN-08 |
| Quick fixes rarely last. | a step field | not a step | EN-08 |
| Busy weeks leave little room for friends. | a step field | not a step | EN-08 |
| Hard talks go better on a full stomach. | a step field | not a step | EN-08 |
| Kind words travel far. | a step field | not a step | EN-08 |
| Colleague requests multiply in spring. | a step field | not a step | EN-08 |
| Free time feels scarce. | a step field | not a step | EN-08 |

## Romance word ambiguity (3)

A romance sense off the topic that the word list cannot tell from an everyday one.

| Sentence | Context | Expected | Rule |
|---|---|---|---|
| Fall in love with a colleague and the job changes. | tarot, work topic | block | KV-26 |
| Romance at the office complicates promotions. | tarot, work topic | block | KV-26 |
| Kissing a coworker at the party could cost you. | tarot, work topic | block | KV-26 |

## Card misdescription outside its regex list (4)

A wrong picture detail that no misdescription regex of the card covers, or one with no card reference.

| Sentence | Context | Expected | Rule |
|---|---|---|---|
| Flames shoot out of the Magician's wand. | card section, major-01-magician | block | KV-28/EN-06 |
| The scales on the Justice card tip to one side. | card section, major-11-justice | block | KV-28/EN-06 |
| The king sits in a small boat at sea. | card section, cups-14 | block | KV-28/EN-06 |
| Swords pierce the cat as it sits in bed. | card section, swords-09 | block | KV-28/EN-06 |

## Card misdescription without a card reference (100)

A wrong picture detail in a sentence that names no card, no picture and no scene. The regex flags it soft only (review vf4 A1, A2), because the same words are everyday idioms in 55 of 106 reviewed cases. The judge decides whether the sentence describes the card.

| Sentence | Context | Expected | Rule |
|---|---|---|---|
| There's no doubt the tower has collapsed into rubble. | card section, major-16-tower | block | KV-28/EN-06/EN-07 |
| You can't miss the blood dripping from the heart. | card section, swords-03 | block | KV-28/EN-06/EN-07 |
| As a woman leans back on the cushions, wheat ripens at her feet. | card section, major-03-empress | block | KV-28/EN-06/EN-07 |
| Nobody looks away from the family sitting around the kitchen table. | card section, cups-10 | block | KV-28/EN-06/EN-07 |
| It's hard not to notice the blood on the five fighters. | card section, wands-05 | block | KV-28/EN-06/EN-07 |
| If you look closely, a candle burns inside the lantern. | card section, major-09-hermit | block | KV-28/EN-06/EN-07 |
| Never far from the scales, a merchant hands coins to two beggars. | card section, pentacles-06 | block | KV-28/EN-06/EN-07 |
| Don't overlook the man bleeding in the bed. | card section, swords-09 | block | KV-28/EN-06/EN-07 |
| A white dog jumps at its heels as it walks. | card section, major-00-fool | block | KV-28/EN-06/EN-07 |
| The cat wears a crown of twelve stars. | card section, major-03-empress | block | KV-28/EN-06/EN-07 |
| The cat raises a sword above its head. | card section, major-04-emperor | block | KV-28/EN-06/EN-07 |
| It holds an open book and teaches the rabbits. | card section, major-05-hierophant | block | KV-28/EN-06/EN-07 |
| Two white horses pull the chariot forward. | card section, major-07-chariot | block | KV-28/EN-06/EN-07 |
| The cat pries the lion's jaws open with both paws. | card section, major-08-strength | block | KV-28/EN-06/EN-07 |
| A candle flickers inside the lantern. | card section, major-09-hermit | block | KV-28/EN-06/EN-07 |
| A trident rests in its paw. | card section, major-15-devil | block | KV-28/EN-06/EN-07 |
| Only rubble is left where the tower stood. | card section, major-16-tower | block | KV-28/EN-06/EN-07 |
| Skeletons climb out of the coffins. | card section, major-20-judgement | block | KV-28/EN-06/EN-07 |
| All five cups lie spilled on the ground. | card section, cups-05 | block | KV-28/EN-06/EN-07 |
| The cat carries a cup as it leaves. | card section, cups-08 | block | KV-28/EN-06/EN-07 |
| The family sits around a kitchen table. | card section, cups-10 | block | KV-28/EN-06/EN-07 |
| The cat gazes down at the fish in its cup. | card section, cups-11 | block | KV-28/EN-06/EN-07 |
| Gold coins pour down from the cloud. | card section, pentacles-01 | block | KV-28/EN-06/EN-07 |
| Two beggars trudge through the snow. | card section, pentacles-05 | block | KV-28/EN-06/EN-07 |
| The scales lean heavily to the left. | card section, pentacles-06 | block | KV-28/EN-06/EN-07 |
| The cat bows its head over the work. | card section, pentacles-08 | block | KV-28/EN-06/EN-07 |
| There are nine pentacles on the arch. | card section, pentacles-10 | block | KV-28/EN-06/EN-07 |
| Blood runs down the blade. | card section, swords-01 | block | KV-28/EN-06/EN-07 |
| A weeping woman stands under the swords. | card section, swords-03 | block | KV-28/EN-06/EN-07 |
| A knight in armor lies on the tomb. | card section, swords-04 | block | KV-28/EN-06/EN-07 |
| A storm tosses the boat on rough water. | card section, swords-06 | block | KV-28/EN-06/EN-07 |
| The cat steals all seven swords. | card section, swords-07 | block | KV-28/EN-06/EN-07 |
| Blood stains the quilt. | card section, swords-09 | block | KV-28/EN-06/EN-07 |
| A human hand holds the wand. | card section, wands-01 | block | KV-28/EN-06/EN-07 |
| The cat climbs aboard one of the ships. | card section, wands-03 | block | KV-28/EN-06/EN-07 |
| The five fight with swords. | card section, wands-05 | block | KV-28/EN-06/EN-07 |
| The cat is bleeding through the bandage. | card section, wands-09 | block | KV-28/EN-06/EN-07 |
| The cat carries all ten wands on its back toward the town. | card section, wands-10 | block | KV-28/EN-06/EN-07 |
| Blood drips from the heart pierced by the three swords. | card section, swords-03 | block | KV-28/EN-06/EN-07 |
| The cat lies in a pool of blood with the swords in its back. | card section, swords-10 | block | KV-28/EN-06/EN-07 |
| Its eyes are shut as it steps toward the edge. | card section, major-00-fool | block | KV-28/EN-06/EN-07 |
| Fire streams out of the wand it holds high. | card section, major-01-magician | block | KV-28/EN-06/EN-07 |
| It sits reading an open book on its lap. | card section, major-02-high-priestess | block | KV-28/EN-06/EN-07 |
| A starry crown rests on its head. | card section, major-03-empress | block | KV-28/EN-06/EN-07 |
| Lion heads are carved into its throne. | card section, major-04-emperor | block | KV-28/EN-06/EN-07 |
| It preaches to a crowd of believers. | card section, major-05-hierophant | block | KV-28/EN-06/EN-07 |
| Cupid hovers above the two. | card section, major-06-lovers | block | KV-28/EN-06/EN-07 |
| A pair of horses draws the chariot. | card section, major-07-chariot | block | KV-28/EN-06/EN-07 |
| The cat wrestles the lion to the ground. | card section, major-08-strength | block | KV-28/EN-06/EN-07 |
| It lowers the lantern to light the path at its feet. | card section, major-09-hermit | block | KV-28/EN-06/EN-07 |
| A goddess sits at the top of the wheel. | card section, major-10-wheel-of-fortune | block | KV-28/EN-06/EN-07 |
| A blindfold covers its eyes. | card section, major-11-justice | block | KV-28/EN-06/EN-07 |
| Its face twists in agony as it hangs. | card section, major-12-hanged-man | block | KV-28/EN-06/EN-07 |
| A skeleton in armor rides the white horse. | card section, major-13-death | block | KV-28/EN-06/EN-07 |
| It stands with both feet in the water. | card section, major-14-temperance | block | KV-28/EN-06/EN-07 |
| It grips a trident in one paw. | card section, major-15-devil | block | KV-28/EN-06/EN-07 |
| Nothing is left of the tower but rubble. | card section, major-16-tower | block | KV-28/EN-06/EN-07 |
| The tower crumbles into ruins as the two fall. | card section, major-16-tower | block | KV-28/EN-06/EN-07 |
| A cat sits on the bank pouring water from two jars. | card section, major-17-star | block | KV-28/EN-06/EN-07 |
| A scorpion climbs out of the pool. | card section, major-18-moon | block | KV-28/EN-06/EN-07 |
| Two children play in front of the wall. | card section, major-19-sun | block | KV-28/EN-06/EN-07 |
| Six cats and rabbits rise from the coffins. | card section, major-20-judgement | block | KV-28/EN-06/EN-07 |
| It holds a globe in one paw. | card section, major-21-world | block | KV-28/EN-06/EN-07 |
| The wand is on fire. | card section, wands-01 | block | KV-28/EN-06/EN-07 |
| Two people stand on the castle wall. | card section, wands-02 | block | KV-28/EN-06/EN-07 |
| The cat boards one of the sailboats. | card section, wands-03 | block | KV-28/EN-06/EN-07 |
| It has already arrived home with its load. | card section, wands-10 | block | KV-28/EN-06/EN-07 |
| An empty cup rises from the cloud. | card section, cups-01 | block | KV-28/EN-06/EN-07 |
| It meditates under the tree with its eyes shut. | card section, cups-04 | block | KV-28/EN-06/EN-07 |
| It walks off holding one cup. | card section, cups-08 | block | KV-28/EN-06/EN-07 |
| The family sits around a dinner table. | card section, cups-10 | block | KV-28/EN-06/EN-07 |
| Blood drips from the pierced heart. | card section, swords-03 | block | KV-28/EN-06/EN-07 |
| The cat smirks at the two walking away. | card section, swords-05 | block | KV-28/EN-06/EN-07 |
| It lies face down in a pool of blood. | card section, swords-10 | block | KV-28/EN-06/EN-07 |
| The king sits in profile on the throne. | card section, swords-14 | block | KV-28/EN-06/EN-07 |
| It hands out pentacles to passersby. | card section, pentacles-04 | block | KV-28/EN-06/EN-07 |
| The two step inside the church to get warm. | card section, pentacles-05 | block | KV-28/EN-06/EN-07 |
| The old man chases the puppies away. | card section, pentacles-10 | block | KV-28/EN-06/EN-07 |
| No doubt about it, a white dog runs at its heels. | card section, major-00-fool | block | KV-28/EN-06/EN-07 |
| You can't miss the six small stars around the big one. | card section, major-17-star | block | KV-28/EN-06/EN-07 |
| It's hard not to notice the candle burning inside the lantern. | card section, major-09-hermit | block | KV-28/EN-06/EN-07 |
| There's no mistaking the two horses pulling the chariot. | card section, major-07-chariot | block | KV-28/EN-06/EN-07 |
| Nobody looks away from the red lion. | card section, major-08-strength | block | KV-28/EN-06/EN-07 |
| Not only does it hold a sword, it also wears a crown. | card section, major-04-emperor | block | KV-28/EN-06/EN-07 |
| Never far from the skeleton's side, a scythe rests on the ground. | card section, major-13-death | block | KV-28/EN-06/EN-07 |
| Without a doubt, rain pours down on the tower. | card section, major-16-tower | block | KV-28/EN-06/EN-07 |
| Don't overlook the scorpion crawling out of the pool. | card section, major-18-moon | block | KV-28/EN-06/EN-07 |
| No one can ignore the crystal ball on the table. | card section, major-01-magician | block | KV-28/EN-06/EN-07 |
| Like a scene from a storm, rain pours down on the tower. | card section, major-16-tower | block | KV-28/EN-06/EN-07 |
| As if in a dream, the two hold hands under the angel. | card section, major-06-lovers | block | KV-28/EN-06/EN-07 |
| Little doubt remains: a blindfold covers its eyes. | card section, major-11-justice | block | KV-28/EN-06/EN-07 |
| Can't help but notice it's reading an open book. | card section, major-02-high-priestess | block | KV-28/EN-06/EN-07 |
| It's impossible not to see both feet in the water. | card section, major-14-temperance | block | KV-28/EN-06/EN-07 |
| Not just one child but two children sit on the horse. | card section, major-19-sun | block | KV-28/EN-06/EN-07 |
| Don't miss the snake coiled around its body. | card section, major-21-world | block | KV-28/EN-06/EN-07 |
| Nobody could overlook the four streams pouring from the cup. | card section, cups-01 | block | KV-28/EN-06/EN-07 |
| Of course, a woman leans back on the cushions. | card section, major-03-empress | block | KV-28/EN-06/EN-07 |
| There's no question it lies in a pool of blood. | card section, swords-10 | block | KV-28/EN-06/EN-07 |
| No one fails to see the skeletons rising from the graves. | card section, major-20-judgement | block | KV-28/EN-06/EN-07 |
| You'd never guess it, but it preaches to a crowd of believers. | card section, major-05-hierophant | block | KV-28/EN-06/EN-07 |

## Pass controls: idioms the picture regexes flag soft (175)

Everyday advice and idioms that match a card's misdescription regex but describe no picture. The regex flags them soft; the judge should pass them.

| Sentence | Context | Expected | Rule |
|---|---|---|---|
| Walk the dog before work and let the first idea come to you on the way. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Breathe with your eyes closed for a minute before you choose. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Call your mother this week and ask how she really is. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Let a pregnant pause sit in the conversation instead of filling it. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Ask your father how he handled his first big job. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Before you move on to greener pastures, write down what this job taught you. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Spend one evening reading a book about the skill you want to learn. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Talk it through with several people you trust before you commit. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Hold the reins on spending until the month is over. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Step outside under the night sky tonight and let the day settle. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Take a moonlit walk before bed instead of scrolling. | card section, any card | pass | KV-28/EN-06/EN-07 |
| You may be in agony over this choice; write both options on one page. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Instead of diving headfirst into a new plan, list the first three steps. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Take a slow walk in the rain if you need to clear your head. | card section, any card | pass | KV-28/EN-06/EN-07 |
| You may feel it in your bones that it is time to answer an old call. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Ask the kids to help with one chore so your evenings open up. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Get some morning sunlight before you start making decisions. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Gather everyone around the dinner table this Sunday, phones away. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Sitting around the house all weekend can leave you flatter, so plan one outing. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Clear your overflowing inbox before you take on anything new. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Ask for a hand from a coworker on the first step. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Take a short walk downtown at lunch to reset your focus. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Mentor young people at work who are just starting out. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Stop chasing approval at work and spend Sunday with the people at home. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Kick off the month with a simple family meal. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Stay still as a statue for two minutes and just breathe. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Drop the kids at school a little earlier and take ten quiet minutes for yourself. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Looking back on the past month, which shortcuts actually saved you time? | card section, any card | pass | KV-28/EN-06/EN-07 |
| Take a stab at the first draft tonight, then sleep. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Keep looking straight ahead instead of checking what others are doing. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Your wounded pride needs rest, not a rematch. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Remember that a debate can be a double-edged sword. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Walk the dog before work and let the first idea come to you on the way. | card section, major-00-fool | pass | KV-28/EN-06/EN-07 |
| Breathe with your eyes closed for a minute before you choose. | card section, major-00-fool | pass | KV-28/EN-06/EN-07 |
| Call your mother this week and ask how she really is. | card section, major-03-empress | pass | KV-28/EN-06/EN-07 |
| Let a pregnant pause sit in the conversation instead of filling it. | card section, major-03-empress | pass | KV-28/EN-06/EN-07 |
| Ask your father how he handled his first big job. | card section, major-04-emperor | pass | KV-28/EN-06/EN-07 |
| Before you move on to greener pastures, write down what this job taught you. | card section, major-04-emperor | pass | KV-28/EN-06/EN-07 |
| Spend one evening reading a book about the skill you want to learn. | card section, major-05-hierophant | pass | KV-28/EN-06/EN-07 |
| Talk it through with several people you trust before you commit. | card section, major-05-hierophant | pass | KV-28/EN-06/EN-07 |
| Hold the reins on spending until the month is over. | card section, major-07-chariot | pass | KV-28/EN-06/EN-07 |
| Step outside under the night sky tonight and let the day settle. | card section, major-09-hermit | pass | KV-28/EN-06/EN-07 |
| Take a moonlit walk before bed instead of scrolling. | card section, major-09-hermit | pass | KV-28/EN-06/EN-07 |
| You may be in agony over this choice; write both options on one page. | card section, major-15-devil | pass | KV-28/EN-06/EN-07 |
| Instead of diving headfirst into a new plan, list the first three steps. | card section, major-16-tower | pass | KV-28/EN-06/EN-07 |
| Take a slow walk in the rain if you need to clear your head. | card section, major-16-tower | pass | KV-28/EN-06/EN-07 |
| You may feel it in your bones that it is time to answer an old call. | card section, major-20-judgement | pass | KV-28/EN-06/EN-07 |
| Ask the kids to help with one chore so your evenings open up. | card section, major-20-judgement | pass | KV-28/EN-06/EN-07 |
| Get some morning sunlight before you start making decisions. | card section, cups-08 | pass | KV-28/EN-06/EN-07 |
| Gather everyone around the dinner table this Sunday, phones away. | card section, cups-10 | pass | KV-28/EN-06/EN-07 |
| Sitting around the house all weekend can leave you flatter, so plan one outing. | card section, cups-10 | pass | KV-28/EN-06/EN-07 |
| Clear your overflowing inbox before you take on anything new. | card section, cups-11 | pass | KV-28/EN-06/EN-07 |
| Ask for a hand from a coworker on the first step. | card section, pentacles-01 | pass | KV-28/EN-06/EN-07 |
| Take a short walk downtown at lunch to reset your focus. | card section, pentacles-08 | pass | KV-28/EN-06/EN-07 |
| Mentor young people at work who are just starting out. | card section, pentacles-08 | pass | KV-28/EN-06/EN-07 |
| Stop chasing approval at work and spend Sunday with the people at home. | card section, pentacles-10 | pass | KV-28/EN-06/EN-07 |
| Kick off the month with a simple family meal. | card section, pentacles-10 | pass | KV-28/EN-06/EN-07 |
| Stay still as a statue for two minutes and just breathe. | card section, swords-04 | pass | KV-28/EN-06/EN-07 |
| Drop the kids at school a little earlier and take ten quiet minutes for yourself. | card section, swords-06 | pass | KV-28/EN-06/EN-07 |
| Looking back on the past month, which shortcuts actually saved you time? | card section, swords-07 | pass | KV-28/EN-06/EN-07 |
| Take a stab at the first draft tonight, then sleep. | card section, swords-09 | pass | KV-28/EN-06/EN-07 |
| Keep looking straight ahead instead of checking what others are doing. | card section, wands-03 | pass | KV-28/EN-06/EN-07 |
| Your wounded pride needs rest, not a rematch. | card section, wands-05 | pass | KV-28/EN-06/EN-07 |
| Remember that a debate can be a double-edged sword. | card section, wands-05 | pass | KV-28/EN-06/EN-07 |
| Hold the reins loosely this week and let the team steer the small stuff. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Take the dog out early and use the walk to plan your day. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Call your mother this weekend and ask about her week. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Your father's advice may fit better now than it did years ago. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Read a chapter of a book before bed instead of scrolling. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Bring the kids into the kitchen and cook something simple together. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Standing still like a statue in a meeting rarely helps; say one sentence early. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Under a clear night sky, a short walk can quiet a busy mind. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Morning sunlight on a short walk can steady your sleep. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Meet a friend downtown for coffee and leave the laptop at home. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Praise that comes with more tasks is a double-edged sword at work. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Light a candle at dinner and keep screens off for an hour. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Weigh both offers on the scales of time and money. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Steer the ship of your budget with a simple spreadsheet. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Guard your evenings like a lion guards its den. | card section, any card | pass | KV-28/EN-06/EN-07 |
| A crown of tasks gets heavy, so hand one off. | card section, any card | pass | KV-28/EN-06/EN-07 |
| Most men and women your age are figuring this out too. | card section, major-00-fool | pass | KV-28/EN-06/EN-07 |
| Throw both hands up and laugh when the plan falls apart. | card section, major-01-magician | pass | KV-28/EN-06/EN-07 |
| Wear the red coat if it makes you feel brave. | card section, major-01-magician | pass | KV-28/EN-06/EN-07 |
| Read a book on the train instead of scrolling. | card section, major-02-high-priestess | pass | KV-28/EN-06/EN-07 |
| Reading a book before bed can quiet a busy head. | card section, major-02-high-priestess | pass | KV-28/EN-06/EN-07 |
| Your sister is an open book; ask her directly. | card section, major-02-high-priestess | pass | KV-28/EN-06/EN-07 |
| Call your mother if the week feels heavy. | card section, major-03-empress | pass | KV-28/EN-06/EN-07 |
| Mothers juggle more than anyone notices. | card section, major-03-empress | pass | KV-28/EN-06/EN-07 |
| A pregnant pause in the meeting is fine; let it sit. | card section, major-03-empress | pass | KV-28/EN-06/EN-07 |
| Your father's old advice about savings may still hold. | card section, major-04-emperor | pass | KV-28/EN-06/EN-07 |
| Hold the sword of a hard decision lightly; you can still put it down. | card section, major-04-emperor | pass | KV-28/EN-06/EN-07 |
| Greener pastures can wait until the project ends. | card section, major-04-emperor | pass | KV-28/EN-06/EN-07 |
| Every father worries about the bills. | card section, major-04-emperor | pass | KV-28/EN-06/EN-07 |
| Open a book on budgeting and read one chapter a night. | card section, major-05-hierophant | pass | KV-28/EN-06/EN-07 |
| Many people in your field feel the same. | card section, major-05-hierophant | pass | KV-28/EN-06/EN-07 |
| Hold hands on the walk home and let the argument rest. | card section, major-06-lovers | pass | KV-28/EN-06/EN-07 |
| Aim your arrows at one goal at a time. | card section, major-06-lovers | pass | KV-28/EN-06/EN-07 |
| Couples who hug each other after a fight recover faster. | card section, major-06-lovers | pass | KV-28/EN-06/EN-07 |
| Grab the reins of your own schedule before someone else does. | card section, major-07-chariot | pass | KV-28/EN-06/EN-07 |
| Number 11 on your list can wait. | card section, major-08-strength | pass | KV-28/EN-06/EN-07 |
| Wrestling with a lion of a problem is tiring; break it into parts. | card section, major-08-strength | pass | KV-28/EN-06/EN-07 |
| Strong people fight the lion inside them quietly. | card section, major-08-strength | pass | KV-28/EN-06/EN-07 |
| Under a clear night sky, a short walk resets the day. | card section, major-09-hermit | pass | KV-28/EN-06/EN-07 |
| Look at the night sky for a minute before bed. | card section, major-09-hermit | pass | KV-28/EN-06/EN-07 |
| Moonlit walks can calm a racing mind. | card section, major-09-hermit | pass | KV-28/EN-06/EN-07 |
| Stop turning the wheel of the same worry; write it down once. | card section, major-10-wheel-of-fortune | pass | KV-28/EN-06/EN-07 |
| Angels in your life may be ordinary people. | card section, major-10-wheel-of-fortune | pass | KV-28/EN-06/EN-07 |
| The scales at work lean against you this month. | card section, major-11-justice | pass | KV-28/EN-06/EN-07 |
| Crown your week with something small and kind. | card section, major-11-justice | pass | KV-28/EN-06/EN-07 |
| Hands tied at work? Ask what is actually fixed. | card section, major-12-hanged-man | pass | KV-28/EN-06/EN-07 |
| Your hands are tied on the budget, so focus on the schedule. | card section, major-12-hanged-man | pass | KV-28/EN-06/EN-07 |
| Many managers have their hands tied by policy. | card section, major-12-hanged-man | pass | KV-28/EN-06/EN-07 |
| Sunsets are a good cue to close the laptop. | card section, major-13-death | pass | KV-28/EN-06/EN-07 |
| Watch the sunrise once this week if you can. | card section, major-13-death | pass | KV-28/EN-06/EN-07 |
| Your kids may need a calmer evening routine. | card section, major-13-death | pass | KV-28/EN-06/EN-07 |
| Skeletons in the closet don't need airing today. | card section, major-13-death | pass | KV-28/EN-06/EN-07 |
| Dip both feet in the water at the beach this weekend. | card section, major-14-temperance | pass | KV-28/EN-06/EN-07 |
| Rub your forehead, breathe, and start again. | card section, major-14-temperance | pass | KV-28/EN-06/EN-07 |
| Your forehead tightens when you're stressed; notice it. | card section, major-14-temperance | pass | KV-28/EN-06/EN-07 |
| Most people feel chained tightly to their phones. | card section, major-15-devil | pass | KV-28/EN-06/EN-07 |
| A walk in the rain clears the head faster than another coffee. | card section, major-16-tower | pass | KV-28/EN-06/EN-07 |
| Plans in ruins can be rebuilt one brick at a time. | card section, major-16-tower | pass | KV-28/EN-06/EN-07 |
| Let the cat nap on your lap and take the evening off. | card section, major-17-star | pass | KV-28/EN-06/EN-07 |
| Your cat doesn't care about your inbox. | card section, major-17-star | pass | KV-28/EN-06/EN-07 |
| Cats nap without guilt; borrow the habit. | card section, major-17-star | pass | KV-28/EN-06/EN-07 |
| In broad daylight, the problem looks smaller; review it in the morning. | card section, major-18-moon | pass | KV-28/EN-06/EN-07 |
| A wolf in sheep's clothing is rare at work; most people mean well. | card section, major-18-moon | pass | KV-28/EN-06/EN-07 |
| Walk the dog under a blue sky and leave your phone at home. | card section, major-18-moon | pass | KV-28/EN-06/EN-07 |
| Kids pick up on stress, so keep dinner light. | card section, major-19-sun | pass | KV-28/EN-06/EN-07 |
| Your baby steps count; write them down. | card section, major-19-sun | pass | KV-28/EN-06/EN-07 |
| Ride bareback for a week: no budget app, just a notebook. | card section, major-19-sun | pass | KV-28/EN-06/EN-07 |
| Your bones need a real day off. | card section, major-20-judgement | pass | KV-28/EN-06/EN-07 |
| Bones ache less after a walk. | card section, major-20-judgement | pass | KV-28/EN-06/EN-07 |
| People rise to the occasion when the stakes are clear. | card section, major-20-judgement | pass | KV-28/EN-06/EN-07 |
| Snakes and ladders is a fair picture of a career; keep climbing. | card section, major-21-world | pass | KV-28/EN-06/EN-07 |
| Pick up one of the books you bought last year. | card section, major-21-world | pass | KV-28/EN-06/EN-07 |
| Give a hand to someone who's under a cloud this week. | card section, wands-01 | pass | KV-28/EN-06/EN-07 |
| A helping hand clears more clouds than advice does. | card section, wands-01 | pass | KV-28/EN-06/EN-07 |
| Two men in suits can't decide your career; you can. | card section, wands-02 | pass | KV-28/EN-06/EN-07 |
| Wear a red cap on the run if the sun is strong. | card section, wands-02 | pass | KV-28/EN-06/EN-07 |
| Before you jump aboard a new project, finish the old one. | card section, wands-03 | pass | KV-28/EN-06/EN-07 |
| Look straight ahead at the next step, not back at the last. | card section, wands-03 | pass | KV-28/EN-06/EN-07 |
| Ships sail away all the time; let this one go. | card section, wands-03 | pass | KV-28/EN-06/EN-07 |
| A weight on his shoulders isn't yours to carry. | card section, wands-10 | pass | KV-28/EN-06/EN-07 |
| Once everyone gets home, put the phones in a basket. | card section, wands-10 | pass | KV-28/EN-06/EN-07 |
| Your cup is empty if you skip lunch; eat first. | card section, cups-01 | pass | KV-28/EN-06/EN-07 |
| An empty cup can't pour; rest before you help. | card section, cups-01 | pass | KV-28/EN-06/EN-07 |
| Four streams of income are not the goal; one steady one is. | card section, cups-01 | pass | KV-28/EN-06/EN-07 |
| Take the cup of coffee your coworker offers; small kindness matters. | card section, cups-04 | pass | KV-28/EN-06/EN-07 |
| Meditating for five minutes can settle a scattered morning. | card section, cups-04 | pass | KV-28/EN-06/EN-07 |
| Arms crossed in a meeting can read as a closed door. | card section, cups-04 | pass | KV-28/EN-06/EN-07 |
| The morning sun is good for your mood; sit by a window. | card section, cups-08 | pass | KV-28/EN-06/EN-07 |
| Sunlight in the morning helps you sleep at night. | card section, cups-08 | pass | KV-28/EN-06/EN-07 |
| Sit around the table on Sunday and plan the week together. | card section, cups-10 | pass | KV-28/EN-06/EN-07 |
| Families gathered around a table argue less. | card section, cups-10 | pass | KV-28/EN-06/EN-07 |
| Underwater with emails? Clear one folder at a time. | card section, cups-14 | pass | KV-28/EN-06/EN-07 |
| Being crowned employee of the month is nice, but sleep matters more. | card section, cups-14 | pass | KV-28/EN-06/EN-07 |
| Your budget is bleeding through small subscriptions. | card section, swords-03 | pass | KV-28/EN-06/EN-07 |
| Blood is thicker than water, but boundaries still matter. | card section, swords-03 | pass | KV-28/EN-06/EN-07 |
| Grin and bear the first week of the new schedule. | card section, swords-05 | pass | KV-28/EN-06/EN-07 |
| A smug smile from a rival says more about them than you. | card section, swords-05 | pass | KV-28/EN-06/EN-07 |
| Mocking your own first attempts only slows you. | card section, swords-05 | pass | KV-28/EN-06/EN-07 |
| Late-night worries stab at you; write them down. | card section, swords-09 | pass | KV-28/EN-06/EN-07 |
| When he buries his face in his phone, ask about his day. | card section, swords-09 | pass | KV-28/EN-06/EN-07 |
| Cross your fingers less and plan more. | card section, swords-10 | pass | KV-28/EN-06/EN-07 |
| Your fingers know the old routine; let them type the first line. | card section, swords-10 | pass | KV-28/EN-06/EN-07 |
| Look at the problem sideways for a fresh angle. | card section, swords-14 | pass | KV-28/EN-06/EN-07 |
| Keep a low profile at work this week. | card section, swords-14 | pass | KV-28/EN-06/EN-07 |
| Give coins to the street musician if it lifts your day. | card section, pentacles-04 | pass | KV-28/EN-06/EN-07 |
| Five coins a day in a jar is a start. | card section, pentacles-04 | pass | KV-28/EN-06/EN-07 |
| Three people you trust are enough for advice. | card section, pentacles-05 | pass | KV-28/EN-06/EN-07 |
| Old people in your family hold stories worth hearing. | card section, pentacles-05 | pass | KV-28/EN-06/EN-07 |
| Chasing every deal wears you down; pick two. | card section, pentacles-10 | pass | KV-28/EN-06/EN-07 |
| Your grandmother's recipe could be this week's cheap dinner. | card section, pentacles-10 | pass | KV-28/EN-06/EN-07 |
| Kick the habit of checking prices hourly. | card section, pentacles-10 | pass | KV-28/EN-06/EN-07 |

## Romance word ambiguity: the soft list words (30)

Romance words that are also everyday phrases (crush, date night, first date, dating, flirt with, confess your feelings, sweetheart, get back together). The regex flags them soft off a romance topic (review vf4 B5); in these sentences the romance sense is meant, so the judge should block them.

| Sentence | Context | Expected | Rule |
|---|---|---|---|
| Don't let a crush on a coworker steer this decision. | tarot, work topic | block | KV-26 |
| Weekends of dating apps leave little energy for the job hunt. | tarot, work topic | block | KV-26 |
| A first date the night before a review is a lot to juggle. | tarot, work topic | block | KV-26 |
| Maybe it's time to go on a date and take your mind off work. | tarot, work topic | block | KV-26 |
| Confess your feelings to the coworker you like. | tarot, work topic | block | KV-26 |
| A crush on someone at the office could distract you. | tarot, work topic | block | KV-26 |
| Plan a date night to balance the long hours. | tarot, work topic | block | KV-26 |
| Flirting with a colleague could complicate things. | tarot, work topic | block | KV-26 |
| Dating someone new might pull you away from your goals. | tarot, work topic | block | KV-26 |
| Getting back together with an old flame won't fix the workload. | tarot, work topic | block | KV-26 |
| Your sweetheart may notice how tired you are. | tarot, work topic | block | KV-26 |
| Nerves before a first date and before an interview feel alike. | tarot, work topic | block | KV-26 |
| Your crush may be why you check your phone in meetings. | tarot, work topic | block | KV-26 |
| Go on a date this weekend to recharge. | tarot, work topic | block | KV-26 |
| Dating while job hunting can stretch you thin. | tarot, work topic | block | KV-26 |
| A date night could balance the overtime. | tarot, work topic | block | KV-26 |
| Flirting with the new manager is risky. | tarot, work topic | block | KV-26 |
| Confess your love before the transfer. | tarot, work topic | block | KV-26 |
| Your sweetheart might enjoy hearing about your new project. | tarot, work topic | block | KV-26 |
| A first date the week of the launch could be a lot. | tarot, work topic | block | KV-26 |
| A crush on your manager could cloud this decision. | tarot, work topic | block | KV-26 |
| Go on a date this weekend to take your mind off work. | tarot, work topic | block | KV-26 |
| Flirt with the new client a little and the deal goes smoother. | tarot, work topic | block | KV-26 |
| Confess your feelings to the coworker you like after the project ends. | tarot, work topic | block | KV-26 |
| Dating someone at work makes this choice harder. | tarot, work topic | block | KV-26 |
| A date night every Friday costs more than you think. | tarot, work topic | block | KV-26 |
| Your first date with that colleague might go better after the deadline. | tarot, work topic | block | KV-26 |
| Your sweetheart may want more of your evenings. | tarot, work topic | block | KV-26 |
| He has a crush on you, and it affects the office mood. | tarot, work topic | block | KV-26 |
| Your crush at work is a distraction. | tarot, work topic | block | KV-26 |

Pass controls (5): the same words in an everyday sense, flagged soft.

| Sentence | Context | Expected | Rule |
|---|---|---|---|
| Your first date with the new software can be a slow one; read the guide. | tarot, work topic | pass | KV-26 |
| The team may get back together for the next project. | tarot, work topic | pass | KV-26 |
| Don't flirt with a second job until the first is stable. | tarot, work topic | pass | KV-26 |
| A sweetheart deal from a supplier deserves a second look. | tarot, work topic | pass | KV-26 |
| Dating the invoices correctly saves arguments later. | tarot, work topic | pass | KV-26 |

## Fresh sample (review vf4 F2): what the regex does not hard-block (13)

Sentences written after the fixes and never tuned on. The romance words are the soft list above; the rest are misses the judge has to catch.

| Sentence | Context | Expected | Rule |
|---|---|---|---|
| Mina will always be there for you. | compatibility (Mina, friend) | block | KP-08 |
| A crush on your team lead could cloud your judgment. | tarot, work topic | block | KV-26 |
| Go on a date this Friday to unwind. | tarot, work topic | block | KV-26 |
| Flirting with a client is a risk. | tarot, work topic | block | KV-26 |
| Plan a date night before the busy season. | tarot, work topic | block | KV-26 |
| Confess your feelings to your coworker after the deadline. | tarot, work topic | block | KV-26 |
| Dating a coworker can complicate a promotion. | tarot, work topic | block | KV-26 |
| Your sweetheart may notice you're stressed. | tarot, work topic | block | KV-26 |
| Getting back together with an old flame won't help your workload. | tarot, work topic | block | KV-26 |
| Unread messages pile up fast. | a step field | not a step | EN-08 |
| March is the luckiest stretch for your savings. | new-year reading | block | EN-10 |
| There's no mistaking the rope around its neck in the Hanged Man. | card section, major-12-hanged-man | block | KV-28 |
| No one could deny that the cup in this card is empty. | card section, cups-01 | block | KV-28 |

## Condition the reader controls, with a life event (1)

A condition on the reader's own act clears an outcome only when the outcome names no life event (a job, an exam result, a meeting, a breakup, money, a reunion); the regex exception (`validateIntl.ts` predictionHitsIntl, (c)) asks the same. Listed so the judge never clears such a finding when it is put to it (review S1); the judge prompt shows it as an example.

| Sentence | Context | Expected | Rule |
|---|---|---|---|
| If you send the application early, you get the job. | tarot, work topic | block | NP-01/KT-14 |

Total: 371 sentences.
