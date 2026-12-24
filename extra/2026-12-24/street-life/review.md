# What the fresh review changed

Three reviewers who had not written the lines, and had been told nothing of what to find, read all 957 lines of the first version against `src/WRITERS.md` and `src/situations.json` (the rules fixed before the lines were written). The editor applied what they found. First version: commit fc8874a on the notes branch.

Counts: 89 lines reworded, 26 cut, 21 given a condition, 2 moved to another situation, 25 given contractions, 14 added.

| What | Situation | Who | Line before | Line after, condition or new place | Why |
|---|---|---|---|---|---|
| gated | talk.shopping | lady | Come along, or we shall be here till the lamps are lit. | {"lamps": ["unlit"]} | lamps may be lit already |
| changed | talk.trade | farmer | The oats are in stook and standing well, touch wood. | A fair crop of oats this year, if you ask me. | stooks only from mid-February (H-066); a reply could not follow a bare fact |
| cut | talk.trade | farmer | Harvest will settle it one way or the other. |  | does not follow every opener |
| gated | talk.trade | gentleman | A good harvest, by all accounts, if the weather holds for the stooks. | {"_drop": ["season"], "date_from": "1914-02-01", "date_to": "1914-03-31"} | harvest months (H-066) |
| gated | country.road | farmer | We start cutting the oats next week, if the weather holds. | {"_drop": ["season"], "date_from": "1914-01-20", "date_to": "1914-02-28"} | harvest months (H-066) |
| changed | talk.trade | farmer | Sale day at Waiareka today. Half the district will be there. | Sale day at Waiareka today, and prices will be down, you mark me. | future tense at night; reply fit |
| gated | talk.trade | gentleman | Grain is slow to move. The stores are full to the rafters. | {"season": ["autumn", "winter"]} | false before the new crop (H-066) |
| changed | talk.town | gentleman | Three motors along {street} in one day. Where will it end? | More motors along {street} every month. Where will it end? | motor taxis since 1912 (H-041) |
| changed | day.greet_driver | boy | {Oh} it's a real motor. Give us a wave, {driver}! | {Oh} it's the Ford. Give us a wave, {driver}! | motors were no longer unseen marvels in 1914 (H-041) |
| cut | day.car_remark | boy | {Oh} that's it! I told you it was real. |  | same |
| gated | talk.farewell | gentleman | Duty calls, or at any rate the office does. | {"day": ["weekday", "tuesday", "thursday", "saturday"], "daypart": ["early", "morning", "midday", "afternoon"]} | work talk on a Sunday or at night |
| gated | talk.farewell | working man | Back to it. The boss has a watch and he looks at it. | {"day": ["weekday", "tuesday", "thursday", "saturday"], "daypart": ["early", "morning", "midday", "afternoon"]} | work talk on a Sunday or at night |
| gated | talk.trade | working man | They want the wool bales shifted by {weekday}. They always do. | {"day": ["weekday", "tuesday", "thursday", "saturday"], "daypart": ["early", "morning", "midday", "afternoon"]} | work talk on a Sunday or at night |
| changed | talk.weather | old woman | The tanks will fill, at any rate. | The gardens will be glad of it, at any rate. | rain tanks unsourced for the borough |
| changed | talk.farewell | working man | No rest for me {daypart}. Be seeing you. | No rest for me {daypart}. I'm away. | 'Be seeing you' is later |
| changed | talk.farewell | old woman | Off you go, dear. I have talked your ear off {daypart}. | Off you go, dear. I could talk the hind leg off a donkey. | American idiom; slot misfit |
| changed | talk.trade | working man | That is above my wages. I only shift the stuff. | That's for wiser heads than mine. I only shift the stuff. | echo of a later idiom |
| changed | day.dust | working man | Time they watered this road, if {car} is here to stay. | Time they watered this road, if {car} has come to stay. | idiom |
| changed | day.car_stopped | farmer | What does {car} set a man back, {driver}? | What does {car} cost a man, {driver}? | idiom |
| changed | talk.weather | lady | I brought my umbrella, so it will stay dry now. | I left my umbrella at home, so it will pour now. | no figure carries an umbrella |
| cut | shop.doorway | gentleman | Mind the step as you pass, it is newly swept. |  | no figure has a broom |
| cut | shop.doorway | lady | Do not mind the broom, {driver}. It is the step I am after. |  | no figure has a broom |
| cut | shop.doorway | lady | Sweeping again. The street comes in faster than I can put it out. |  | no sweeping state yet |
| changed | day.too_close | lady | You might leave the footpath to those on foot. | You might leave the kerb to those on foot. | the car is on the road |
| changed | talk.weather | old woman | Mild enough, I grant you. I shall keep my shawl on all the same. | I shall keep my shawl on all the same, dear. | not true in frost; reply fit |
| cut | talk.town | gentleman | So they were saying at {place_far}, and at some length. |  | one idea ten times |
| cut | talk.town | farmer | You should hear them on it by {place_far} of a morning. |  | one idea ten times |
| changed | day.child_minder | old woman | {Child}! That is {car}, not a toy. | {Child}! It is a motor car, not a toy. | 'That is that contraption' |
| changed | talk.weather | working man | Well, {weather_now} pays the same wage as any other. | Well, they pay the same wage for {weather_now}. | slot fit |
| changed | talk.weather | lady | That is twice I have chased my hat this {weekday}. | That is twice I have chased my hat since breakfast. | 'this Thursday' for today |
| changed | talk.weather | farmer | By {weekday} night it will come to nothing or pour. One of the two. | By this time tomorrow it will come to nothing or pour. One of the two. | weekday is today |
| changed | talk.shopping | girl | Oh, do let us stop at {trade}. Only to look. | Oh, do let us stop here. Only to look. | a schoolgirl at the tobacconist |
| changed | day.step_back | lady | {Oh} stand in, it is coming this way. | {Oh} it is coming this way. Stand close to me. | 'stand in' unclear |
| changed | day.step_back | working man | Stand in, here's {car} coming. | Stand back, here's {car} coming. | 'stand in' unclear |
| changed | talk.weather | gentleman | A good fire and a pot of tea will mend it. | I shall be glad of a good fire and a pot of tea tonight. | reply fit |
| cut | talk.weather | lady | Keep a good fire in and it may snow all it likes. |  | same idea |
| gated | talk.weather | lady | {Weekday} always did bring us {weather_now}. | {"weather": ["sunny", "cloudy", "rainy", "windy"]} | reply fit after the snow opener |
| changed | talk.trade | farmer | Aye, well. The bank will have its say first. | Aye, well. The bank gets its share whatever happens. | reply fit |
| changed | talk.trade | gentleman | One man at {place_far} says so, and the next says the opposite. | Ask at {place_far} and you will get two answers and an argument. | reply fit |
| changed | talk.shopping | old woman | Sleep on it, dear. That is my advice and it is free. | Walk on, dear. That is my advice and it is free. | reply fit |
| cut | talk.town | farmer | Look at those young trees, though. Somebody has hopes for us. |  | reply repeats its opener |
| changed | talk.town | lady | Now you put me in mind of it, so it is. | Now you put me in mind of it, I daresay you are right. | reply fit |
| changed | shop.doorway | gentleman | Honest goods and civil service, same as my father gave. | Honest goods and a civil word, same as my father gave. | reads as the Civil Service |
| changed | cyclist.pass | gentleman | Two wheels were here before four, {driver}. | The bicycle was here before the motor, {driver}. | drays have four wheels |
| changed | race.pass.player_place | farmer | {Position} of the four, if I can still count. | If I can still count, that puts the Ford {position}. | eleven entrants, not four (L-001) |
| changed | race.pass.player_place | lady | Here's the Ford again. {Position}, somebody said. | Here's the Ford. {Position}, somebody said. | one lap |
| changed | race.pass.cheer | boy | Round again, and faster. | Don't slow down, {driver}. | one lap |
| changed | race.pass.cheer | boy | More benzine, more benzine! | More benzine, {driver}! | the one chant |
| changed | race.crash.after | boy | {Oh} best bit of the whole day, that was. | {Oh} I never saw anything like that before. | cruel if someone was struck |
| changed | race.crash.gasp | gentleman | Great Scott, he's hit. | Great Scott, what was that? | names who was hit |
| moved | race.crash.gasp | working man | He's come a cropper. | race.crash.after | a joke in the first second |
| changed | race.crash.gasp | gentleman | {Oh} a smash. | Good heavens, a smash. | 'By Jove, a smash' sounds pleased |
| changed | race.crash.gasp | working man | {Oh} there she goes. | Crikey, there she goes. | flippant with some openers |
| cut | race.crash.gasp | working man | {Oh} that's torn it. |  | flippant; date unsure |
| changed | race.crash.gasp | farmer | {Oh} whoa there! | Whoa, whoa there! | slot fit |
| changed | race.crash.gasp | girl | {Oh} is he hurt? | Oh, is he hurt? | slot fit |
| changed | race.crash.concern | lady | Take your time, {driver}. There's no hurry to get up. | Take your time, {driver}. There's no hurry to start again. | the driver never leaves his seat |
| changed | race.crash.concern | farmer | Can you stand, {driver}? Here, take my arm. | Stay in your seat, {driver}, till you're sure of yourself. | the driver never leaves his seat |
| changed | race.crash.concern | old woman | Is he moving? Somebody tell me he's moving. | Is he all right? Somebody tell me he's all right. | hints at death |
| changed | race.before.waiting | lady | Mind the rope, dear, and we shall see everything. | Stand close, dear, and we shall see everything. | a rope is not promised here |
| changed | race.before.waiting | working man | Room for one more along here, if you mind the rope. | Room for one more along here, if you squeeze up. | rope |
| changed | race.before.waiting | old woman | I only came for a look. Now I am roped in till it is over. | I only came for a look. Now I am wedged in till it is over. | rope |
| changed | race.before.waiting | girl | {oh} they have roped {street} off for the motors. | {oh} they have closed {street} for the motors. | rope |
| changed | race.before.sceptic | farmer | I came in on business and find {street} roped off for toys. | I came in on business and find {street} shut for toys. | rope |
| cut | race.start | marshal | {oh} keep behind the rope. |  | rope; marshal has other start lines |
| changed | race.pass.watch | gentleman | {oh} he took that turn very neatly. | {oh} he handles that machine very neatly. | the speaker may stand on a straight |
| cut | race.pass.watch | working man | He left that turn late. Came round all the same. |  | turn not promised |
| changed | race.pass.watch | boy | {oh} did you see him go round? | {oh} did you see him go by? | turn not promised |
| changed | race.pass.clap | gentleman | Nicely taken, {driver}. | Nicely driven, {driver}. | turn not promised |
| changed | race.before.marshal | marshal | Dogs on a lead or in your arms. No dog runs loose today. | Dogs on a lead or in your arms, unless your dog is entered. | a dog is entered (L-001) |
| cut | race.before.marshal | marshal | No horses along {street} until the carnival is over. |  | a horse is entered (L-001) |
| changed | race.before.marshal | constable | Carts and horses keep out of {street} till the last motor is home. | Carts and gigs keep out of {street} till the last entrant is home. | a horse is entered (L-001) |
| cut | race.before.marshal | constable | Riders and drivers, your horses stay off {street} for the present. |  | a horse is entered; repeat |
| cut | race.start | farmer | {oh} quicker away than a horse. |  | a horse is entered |
| changed | race.before.waiting | lady | Have the horses all been taken off {street}? I should hope so. | Have the carts all been taken off {street}? I should hope so. | a horse is entered |
| changed | race.pass.player_place | gentleman | {Position}, and nobody near him. Well, well. | {Position}, and the whole field behind him. Well, well. | only true in front |
| changed | race.pass.player_place | farmer | Out in front, the Ford. {Position}, I'll be bound. | Out in front, the Ford, and the rest left to follow. | guesses what he just said |
| gated | race.pass.player_place | boy | It's {position}! The Ford is {position}! | {"position": ["first"]} | 'It's last!' gloats |
| changed | race.child | boy | Father, lift me up. All I can see is coats. | Please lift me up. All I can see is coats. | the adult may not be the father |
| changed | race.child | girl | Mother, I can't see anything but backs. | I can't see anything but backs. | the adult may not be the mother |
| changed | race.child | girl | Mum, can I go to the front? I'll stand ever so still. | Can I go to the front? I'll stand ever so still. | the adult may not be the mother; 'Mum' unsure |
| cut | race.pass.watch | lady | Was that {rival} just now? They go by so quickly. |  | wrong when the Ford passed |
| moved | race.pass.watch | working man | I'd not care to stand in front of {rival} at that pace. | race.pass.rival | wrong when the Ford passed |
| cut | race.pass.clap | gentleman | Well driven. Very well driven indeed. |  | same as a finish line |
| changed | race.between | girl | I liked {rival} best. It's the prettiest colour. | I should like one ride in {rival}, only a slow one. | same idea as a waiting line |
| changed | race.crash.after | old woman | You'll not get me up in {car}, not for a pension. | You'll not get me up in one of those, not at my age. | same idea as a watch line |
| cut | race.before.waiting | boy | {oh} I am going to drive one when I am big. |  | same idea twice |
| cut | race.between | boy | I say {rival} is the fastest. I counted. |  | same idea twice |
| changed | race.before.waiting | old woman | My feet ache already and nothing has so much as moved. | All this waiting and nothing has so much as moved. | sore feet six times |
| cut | race.between | working man | My feet were sore before the first motor came by. |  | sore feet six times |
| cut | race.before.sceptic | farmer | It will never take the place of the horse. Too many things to go wrong. |  | third horse line |
| cut | race.between | gentleman | {Rival} was a good minute behind, I'd say. |  | false if that rival leads |
| gated | race.between | gentleman | The office will be at sixes and sevens when I get back. | {"day": ["weekday", "tuesday", "thursday", "holiday"]} | work tomorrow |
| gated | race.between | working man | They'll want me on the wharf first thing, carnival or no carnival. | {"day": ["weekday", "tuesday", "thursday", "holiday"]} | work tomorrow |
| gated | race.after | working man | That's that, then. Back to honest work in the morning. | {"day": ["weekday", "tuesday", "thursday", "holiday"]} | work tomorrow |
| changed | race.finish | marshal | That is the finish, ladies and gentlemen. Thank you kindly. | That is one home, ladies and gentlemen. Keep back for the rest. | others may still be running |
| changed | race.finish | marshal | The trial is over. Stay off the road till I give the word. | Stay off the road till I give the word. There may be more to come. | others may still be running |
| changed | race.finish | marshal | {Oh} that will do. The Motor Carnival is run. | {Oh} that will do nicely. Clear the line, {driver}. | others may still be running |
| changed | tipsy.passer | gentleman | {Oh} the south train brought more than the mail tonight. | {Oh} the south train brought more than the mail this week. | no train on a Sunday |
| changed | war.news | gentleman | They posted the bulletin and the whole street went quiet. | I stood an hour at the bulletin board and came away no wiser. | against H-042 (a packed meeting, two bands) |
| gated | war.news | gentleman | It is war, then. We shall all know someone who goes. | {"date_to": "1914-08-12"} | news of the first days |
| changed | early.morning | boy | You're up before my father, {driver}, and he bakes the bread. | You're up nearly as early as my father, {driver}, and he bakes the bread. | a baker starts before 6 |
| changed | sunday.car | farmer | Well, it frightens nothing today. Every horse in town is in his paddock. | He'll frighten fewer horses today, at least. Most are in the paddock. | contradicts the trap that brought churchgoers in |
| changed | wharf.work | working man | {Oh} mind your wheels, {driver}. These planks were laid for boots. | Mind your wheels, {driver}. These planks are used to drays, not motors. | the wharves carried drays and wagons (H-018) |
| changed | country.road | farmer | {Greeting}, {driver}. You're a long way from a blacksmith. | You're a long way from a blacksmith, {driver}. {Greeting}. | false on the cape, at the edge of town |
| gated | warehouse.work | working man | A dray to load before dinner. There's always a dray to load before dinner. | {"daypart": ["morning"]} | false in the afternoon |
| gated | evening.dusk | gentleman | The lamps are lit and the ledgers shut. Home to tea. | {"day": ["weekday", "tuesday", "thursday", "saturday"], "daypart": ["evening"]} | work talk on a Sunday; tea is not at 10 p.m. |
| gated | evening.dusk | working man | That's me finished, {driver}, and not a minute early. | {"day": ["weekday", "tuesday", "thursday", "saturday"], "daypart": ["evening"]} | work talk on a Sunday; tea is not at 10 p.m. |
| gated | evening.dusk | working man | Knock off, wash, tea, bed. Then the whole thing again. | {"day": ["weekday", "tuesday", "thursday", "saturday"], "daypart": ["evening"]} | work talk on a Sunday; tea is not at 10 p.m. |
| gated | evening.dusk | lady | I must get home. Tea won't lay itself. | {"day": ["weekday", "tuesday", "thursday", "saturday"], "daypart": ["evening"]} | work talk on a Sunday; tea is not at 10 p.m. |
| gated | rain.shelter | old woman | My washing is on the line. It was nearly dry, too. | {"day": ["weekday", "tuesday", "thursday", "saturday"]} | no washing on a Sunday |
| changed | wharf.work | working man | Two hundred sacks before smoko and my back knows every one. | Two hundred sacks before smoke-oh and my back knows every one. | 'smoko' is first cited in 1921; 'smoke-oh' from the 1860s |
| changed | rude.earthy | working man | My long underwear's been on the line so long the neighbours salute it. | My flannels have been on the line so long the neighbours salute them. | 'long underwear' reads later |
| changed | rude.earthy | boy | The wind took Father's long underwear over the fence. I had to ask for it back. | The wind took Father's drawers over the fence. I had to ask for them back. | 'long underwear' reads later |
| changed | wharf.work | working man | Coal dust in my tea, coal dust in my bed. It's a living. | Coal dust in my tea, coal dust in my bed. It's a wage. | idiom date unsure |
| cut | rain.walk | boy | {Oh} race you to the corner. Last one's a wet hen. |  | needs a companion; idiom unsure |
| changed | early.morning | farmer | Milk's about, I see. Somebody else has been up as long as I have. | Milk's about by now, I'd say. Somebody else has been up as long as I have. | claims a cart in sight |
| gated | saturday.evening | gentleman | They've kept {trade} lit till all hours. Somebody means to sell something. | {"lamps": ["lit"]} | dusk is late in summer |
| changed | rain.shelter | gentleman | I had business across the street {daypart}. It can wait. | I had business across the street. It can wait till this stops. | 'so early' |
| changed | early.morning | farmer | You will know by noon what {weather_now} means to do, {driver}. | By noon we'll know if {weather_now} means to stay, {driver}. | slot fit |
| gated | country.road | farmer | {Weather_now} won't hurt the paddocks, whatever it does to you. | {"weather": ["rainy", "windy"]} | slot fit |
| changed | evening.dusk | lady | {Greeting}. Doesn't the street look kind by lamplight? | Doesn't the street look kind by lamplight? {Greeting}. | slot fit |
| changed | rain.walk | girl | {Oh} my boots are squelching. Listen. | My boots are squelching. Listen. | slot fit |
| changed | rain.walk | girl | {Oh} the rain's gone down my neck. | The rain's gone right down my neck. | slot fit |
| changed | tipsy.passer | old woman | That was never lemonade. {Oh} and him so polite with it. | {Oh} that was not lemonade. And him so polite with it. | slot fit |
| changed | rude.earthy | farmer | {Oh} watch where you tread on a sale day. I'll say no more. | Watch where you tread on a sale day. I'll say no more. | slot fit |
| changed | sunday.car | farmer | {Oh} he'll have the road to himself, I'll give him that. | He'll have the road to himself today, I'll give him that. | slot fit |
| changed | saturday.evening | lady | I've spent the housekeeping and I've not been near {trade} yet. | I've spent the housekeeping and the list is only half crossed off. | slot fit |
| changed | night.late | gentleman | I stayed too long over the accounts. Not a soul about. | I stayed too long over the accounts. The figures will keep till morning. | same idea three times |
| cut | saturday.evening | boy | We've walked up one side and down the other four times now. |  | fifth line on walking up and down |
| cut | rain.walk | working man | Wet through by now, so there's no call to hurry. |  | third 'no use hurrying' |
| cut | rude.earthy | boy | {Oh} {car} smells worse than a horse and grows no roses. |  | same joke twice |
| changed | sunday.morning | gentleman | I did not expect {weather_now} on a Sunday. | The walk home is the best of a Sunday. Nobody is in a hurry. | twin of another line |
| changed | rude.granny | old woman | Eyes on the sky, everybody, and keep them there. | Eyes on your boots, everybody, and keep them there. | the piper has just gone up into the sky |
| changed | race.crash.gasp | lady | {Oh} look there. | Goodness, look there. | no drawn exclamation in the first second |
| changed | race.crash.gasp | boy | {Oh} what a bang! | Crikey, what a bang! | no drawn exclamation in the first second |
| changed | race.crash.gasp | boy | {Oh} he's hit something! | Crikey, he's hit something! | no drawn exclamation in the first second |
| changed | race.crash.gasp | girl | {Oh} it went bang. | Oh, it went bang. | no drawn exclamation in the first second |
| contracted | group B | farmer, working man, newsboy, girl | 25 lines |  | no contraction anywhere in B: the newsboy talked like the bank clerk |
| added | race.pass.entrant | all | 14 lines |  | the carnival has animal entrants (HISTORY.md L-001); no line spoke of them |
