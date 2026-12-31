// What the drivers who talk to themselves say (U-078). Words only: when a line is spoken is driverTalk.ts, how the car wanders
// is steeringManner.ts. To change a joke, edit a line here and nothing else; to add one, add a line to its pool.
//
// Rules for a line: short enough to say in one breath (LONGEST_LINE), no place or thing that may not be near the car (C-129),
// no hotel and no sale of drink in the town (H-010, C-106). Facts behind the jokes: H-105 (a prohibition order runs twelve months,
// elderberry wine), H-106 (the town voted in 1905 and went dry in 1906), H-107 (the white ribbon).
import type { RideEvent } from './roster';

/** The drivers with lines of their own. Their rows in the roster name them (`drives.talks`). */
export type TalkerId = 'archie' | 'upperlip';

/** `drift`: the car has just wandered (steeringManner.ts). `slow_cruise`: nothing is happening. */
export type TalkEvent = RideEvent | 'drift';

export interface DriverLines {
  /** Said at the wheel. A driver whose car does not wander has no `drift`. */
  driving: Readonly<Record<RideEvent, readonly string[]> & { drift?: readonly string[] }>;
  /** Said on driving past somebody they cannot let pass without a word. */
  passing: Readonly<Partial<Record<TalkerId, readonly string[]>>>;
}

export const LONGEST_LINE = 110;

export const DRIVER_LINES: Readonly<Record<TalkerId, DriverLines>> = {
  // Archie Drysdale: under a prohibition order, cheerful, never at fault, always about to explain.
  archie: {
    driving: {
      slow_cruise: [
        'The Presbyterians have cured this town of everything but the weather.',
        'Hardly habitable, this town. But, good Lord, there are ways.',
        'Dry since nineteen hundred and six. Officially.',
        'I am under a magistrate’s order. Twelve months. I am thinking of having it framed.',
        'Nobody may sell me a drink. Nobody said a word about finding one.',
        'It is cough mixture. I have had this cough since the temperance vote.',
        'One can get tea in this town at any hour of the day. That is what is wrong with it.',
        'Sunday here lasts about a week.',
        'They closed the bars and opened a committee. I know which I miss.',
        'My aunt makes elderberry wine for the church bazaar. I have become very fond of bazaars.',
        'They say drink shortens a man’s days. They are right. Without it, today has been endless.',
        'I take the train to the nearest open bar every Saturday. For the scenery.',
        'Never ask what is in a brown paper parcel. That is the whole beauty of brown paper.',
        'The ginger beer here has ambitions, if you know the right shed.',
        'They sang hymns under my window. By the fifth verse I had confessed to things I never did.',
        'Water is good for the plants and for animals. Humans need more, as God surely wanted it.',
        'I did take the pledge. I put it somewhere safe, and now I cannot find it.',
        'I do not drink. I have that in writing from the magistrate.',
      ],
      drift: [
        'That was deliberate. I was seeing what was over there.',
        'The road moved. You all saw it.',
        'Two roads again. I generally take the one in the middle.',
        'I am perfectly steady. That car is just shaky.',
        'Left and right. They are very nearly the same thing.',
        'Good evening, Constable! No. My mistake. Nobody there at all.',
        'Steering wheel. Round thing. Got it.',
        'I have come this way many times. Never quite this way.',
        'Do not help me. I have nearly found the middle.',
      ],
      bump: [
        'Come in!',
        'I beg your pardon, whoever you were.',
        'Something objected. I did not quite catch the wording.',
        'If that was my knee, drive on. If that was my flask, stop the motor.',
        'Nothing broken. I checked the important pocket first.',
        'I only gave it a friendly tap. Entirely sociable.',
      ],
      speeding: [
        'Are we going fast, or is the town leaving?',
        'Which one is the brake? No, do not tell me. I enjoy a guess.',
        'I did not press anything. I only leaned.',
        'It is all a blur. I feel quite at home.',
        'Faster than the committee, that is all I ask.',
        'Steady, wind. I have not finished straightening my bowler.',
      ],
      horn: [
        'Who said that?',
        'Beg pardon. That was the motor. This time.',
        'My round! No. Sorry. Force of habit.',
        'I was looking for the brake.',
        'Just testing the reed. Still drier than this town.',
        'My elbow leaned on it. Entirely the elbow’s fault.',
      ],
      skid: [
        'We appear to be leaving by the side door.',
        'She goes sideways nearly as well as I do, and I have practised.',
        'I know this movement. One generally lies down afterwards.',
        'Straight on is such a narrow idea.',
        'Ah. That took me back to the old days.',
        'Entirely planned. A motor ought to bow sideways now and then.',
      ],
      near_piper: [
        'Either that is the pipes or it is my conscience.',
        'Good Lord, somebody has trodden on a goose.',
        'I hear music. Does anybody else hear music? Oh, thank heaven.',
        'All that wind, and not a drop to show for it.',
        'Lovely note. Sounds just like a cork arguing with a bottle.',
        'If that fellow needs a breath, he is welcome to half of mine. No, perhaps not.',
      ],
    },
    passing: {
      upperlip: [
        'There she is. That old goat of the Temperance Society.',
        'Good Lord. Her Royal Dryness.',
        'That is not a woman. That is closing time with a hat on.',
        'The Dowager Duchess of Dishwater!',
        'Look at that face. It could turn milk into a sermon.',
        'She smiled once, in ninety-seven. They sent for the doctor.',
        'Heads down, everybody. She has a pamphlet.',
        'The old teapot. All steam and no spirit.',
        'Straight as a poker, that one, and half as warm.',
        'There goes the only lemon that ever squeezed back.',
        'The Archangel of Barley Water. Do not meet her eye.',
        'A heart of gold, they say. Cold, yellow and locked in a bank.',
        'That hat has had more fun than she has, and the hat is straw.',
        'Afternoon, Miss Upperlip! Still dry? I can tell from here.',
        'Mother Superior of the Cold Tap.',
        'She needs a drink, that old scarecrow.',
      ],
    },
  },

  // Miss Upperlip: strict, exact, no contractions. The joke is that nothing she says is interesting, and that she is certain of it.
  upperlip: {
    driving: {
      slow_cruise: [
        'I have always found eleven miles an hour to be sufficient.',
        'Last Sunday’s sermon was an hour and fifty minutes. I thought it rather brief.',
        'I shall now go over the minutes of the last meeting. There were fourteen items.',
        'Item one. Apologies for absence. There were none. There never are.',
        'Cold mutton is perfectly adequate. One does not need mustard.',
        'I once knew a woman who hummed. It ended as one would expect.',
        'I have worn this hat for nineteen years. I see no reason to discuss it.',
        'My sister writes that it rained on Tuesday. On Wednesday it did not.',
        'There are thirty-one buttons in my sewing box. I counted them again last evening.',
        'Porridge is taken with salt. Sugar is how it begins.',
        'Curtains ought to be grey. It saves deciding.',
        'I do not care for views. They lead to sitting down.',
        'One may smile at a christening, I suppose. Briefly.',
        'I have prepared a few remarks upon drains. There are nine headings.',
        'On Thursday I considered a peppermint. I put it back.',
        'The proper length for a walk is there and back.',
        'I keep an account of my string. I have more than I had.',
        'In 1898 I was offered a second biscuit. I have not returned to that house.',
        'The second hymn was taken too quickly. People very nearly enjoyed it.',
        'Tea should be weak. So few things ought to be strong.',
      ],
      bump: [
        'That was unnecessary.',
        'I felt it, and I shall say nothing.',
        'I shall write to the Borough Council. Again.',
        'A bump is a small reminder. I shall not say of what.',
        'Things ought to keep their places. I certainly keep mine.',
        'My white ribbon is undisturbed. That is the main thing.',
      ],
      speeding: [
        'This is haste. Haste is how one meets people.',
        'I appear to be travelling at a speed. I shall put a stop to it.',
        'My hat has moved. I consider that a warning.',
        'Nothing worth arriving at was ever hurried to.',
        'Walking was ample.',
        'The wind is exceeding its instructions.',
      ],
      horn: [
        'That was a notice. It was not a greeting.',
        'I do not enjoy the horn. I believe that is the correct attitude.',
        'Let that be a lesson. I shall not say to whom.',
        'It is rather a cheerful noise. I shall use it less.',
        'It sounded quite loud enough. I shall not repeat the experiment.',
        'A rubber bulb requires firm restraint. I pressed it once, and I regret it.',
      ],
      skid: [
        'I did not authorise that.',
        'We shall go straight. That is the whole purpose of straight.',
        'Sideways is a Continental habit.',
        'That was very nearly dancing.',
        'I have never slid in my life, and I do not propose to begin.',
        'The rear wheels forgot themselves. I shall pretend they did not.',
      ],
      near_piper: [
        'This is evil music, and he still plays on Sundays! Good Lord, save us.',
        'The man has knees. I have written to somebody about it.',
        'It is a great deal of breath for very little improvement.',
        'One verse would have been plenty.',
        'I have covered my left ear. The right one is still doing its duty.',
        'That instrument appears to have no beginning and very little prospect of an end.',
      ],
    },
    passing: {
      archie: [
        'God save us. The devil is in this town.',
        'That man is a disgrace.',
        'There he is. Upright, for the moment.',
        'Drysdale by name. By name only.',
        'Merciful heaven, he is waving. Nobody is to wave.',
        'Mr Drysdale! I have a pamphlet! I have several!',
        'He says it is cough mixture. Nobody coughs with that much enthusiasm.',
        'The Lord made him, so there was a reason. I have not been told it.',
        'Look away. No. Look, and let it be a warning.',
        'I can smell him from here, and the wind is the other way.',
        'Twelve months under a magistrate’s order, and he looks happier than the minister.',
        'We have prayed for him every Wednesday since 1906. He thrives on it.',
        'I shall raise him at the meeting. He is always item four.',
        'If he calls me a goat again, I shall write to the Synod.',
        'Sin has a red nose, and there it is.',
        'That is what comes of a second helping of trifle.',
        'His mother was a Methodist. One makes allowances.',
        'There, but for the grace of God and a great deal of cold water, goes anybody.',
      ],
    },
  },
};
