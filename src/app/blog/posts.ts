export interface BlogSection {
  heading: string;
  paragraphs: string[];
  list?: string[];
}

export interface BlogPost {
  slug: string;
  title: string;
  /** Short display title used on cards. */
  cardTitle: string;
  description: string;
  keyword: string;
  keywords: string[];
  tag: string;
  date: string;
  readingTime: string;
  intro: string;
  sections: BlogSection[];
  note: string;
  faqs: { question: string; answer: string }[];
  related: string[];
}

export const BLOG_BASE = "https://www.myoath.live";

export const posts: BlogPost[] = [
  {
    slug: "how-to-stop-procrastinating",
    title: "How to Stop Procrastinating (When Willpower Keeps Losing)",
    cardTitle: "How to stop procrastinating",
    description:
      "Procrastination is not a time problem, it is a consequences problem. Here is how to kill procrastination with deadlines, proof, and stakes that actually bite.",
    keyword: "how to stop procrastinating",
    keywords: [
      "how to stop procrastinating",
      "kill procrastination",
      "end procrastination",
      "procrastination cure",
      "accountability app",
    ],
    tag: "Procrastination",
    date: "2026-12-26",
    readingTime: "5 min read",
    intro:
      "You do not have a time management problem. You have a consequences problem. The task you keep avoiding has no teeth: nothing bad happens today if you skip it, so your brain quite rationally picks the couch. Here is how to give your goals teeth.",
    sections: [
      {
        heading: "Why you procrastinate (it is not laziness)",
        paragraphs: [
          "Procrastination is your brain choosing a certain small reward now over an uncertain bigger reward later. Scrolling pays out instantly. The essay, the workout, the application pays out in weeks, maybe. Given that trade, delay is not a character flaw — it is the predictable output of a system where starting hurts and skipping is free.",
          "That is why advice like \"just be disciplined\" fails. Discipline asks you to win the same argument with yourself every single day, forever, against an opponent who knows all your excuses because he wrote them. You do not need a stronger argument. You need to change what skipping costs.",
        ],
      },
      {
        heading: "Shrink the task until starting is embarrassing to avoid",
        paragraphs: [
          "Most procrastination is really ambiguity in a trench coat. \"Work on the project\" is not a task, it is a fog. Your brain avoids fog. Replace it with a physical, finishable action: open the document and write one ugly paragraph. Put on gym shoes and walk to the gate. Send the first email, not \"network more.\"",
          "A useful test: if you cannot picture yourself doing it in the next ten minutes, it is still too big. Cut it again. Starting is the expensive part; once you are moving, continuing is comparatively cheap. The goal of the first step is not progress, it is ignition.",
        ],
        list: [
          "Write the task as a verb plus an object: \"draft the intro,\" not \"thesis.\"",
          "Give it a finish line you can hit today, not a vibe.",
          "Decide where and when before the day starts, so there is nothing left to negotiate.",
        ],
      },
      {
        heading: "Use if-then plans instead of motivation",
        paragraphs: [
          "Motivation is weather. Plans are architecture. An implementation intention is a pre-made decision in the form: \"If it is 7am and I have had coffee, then I sit at the desk and write for 25 minutes.\" Research on this format consistently finds it works better than goal-setting alone, because the cue does the remembering and the decision is already made.",
          "Write yours down the night before. One plan, one cue, one action. When the cue fires, you are not deciding whether to work — you are just following a decision past-you already signed. Present-you is a terrible negotiator anyway; stop letting him chair the meeting.",
        ],
      },
      {
        heading: "Add a deadline with a witness",
        paragraphs: [
          "A private deadline is a suggestion. You set it, you can move it, and both of you know it. A deadline someone else can see behaves completely differently: now skipping costs you reputation, not just time. This is why people who cannot write a page for themselves can produce a report overnight for a boss.",
          "Pick a referee — a friend, a partner, a squad — and tell them exactly what proof they will receive and by when. Proof matters. \"I studied\" is an opinion. A photo of completed problem sets with a timestamp is evidence. The stricter the proof standard, the fewer loopholes your future self can crawl through.",
        ],
      },
      {
        heading: "Put something on the line",
        paragraphs: [
          "The final lever is loss. People generally feel losses more sharply than equivalent gains — psychologists call this loss aversion — which means money or pride you might lose motivates harder than a reward you might earn. Staking something turns \"I should\" into \"I have to, or else.\"",
          "That is the entire idea behind OATH: set a goal, choose what takes the hit if you bail — your wallet or your dignity — and upload proof before the clock runs out. A referee, duo partner, or squad reviews it. Succeed and you keep your stake. Ghost the deadline and the consequence executes without a debate. No motivational speeches. Just arithmetic your brain respects.",
        ],
      },
      {
        heading: "A 7-day anti-procrastination protocol",
        paragraphs: [
          "Do not overhaul your life. Run one week like an experiment. Pick the single task you have been avoiding longest, shrink it to a daily 25-minute action, attach it to a morning cue, and tell one person they will get proof every evening. If you want it to actually hurt to skip, stake a small amount on completing all seven days.",
          "At the end of the week you will have either seven days of proof or a very specific piece of information about where you break. Both are worth more than another month of intending. Procrastination dies when skipping becomes the expensive option. Make it expensive.",
        ],
      },
    ],
    note: "You are not lazy. Skipping is just free right now. Fix the price.",
    faqs: [
      {
        question: "How do I stop procrastinating when I have no motivation?",
        answer:
          "Stop waiting for motivation and change the cost of skipping. Shrink the task to a ten-minute action, attach it to a fixed cue with an if-then plan, and give someone a deadline to check your proof. Motivation usually shows up after you start, not before.",
      },
      {
        question: "Is procrastination a sign of laziness?",
        answer:
          "Usually not. Procrastination is typically your brain avoiding an ambiguous, boring, or anxiety-loaded task whose deadline carries no real consequence. Making the task concrete and the deadline witnessed fixes most cases that willpower does not.",
      },
      {
        question: "What is the fastest way to kill procrastination today?",
        answer:
          "Pick one avoided task, cut it to the smallest visible step, set a timer for 25 minutes, and tell a friend they will receive proof when the timer ends. A witnessed deadline plus a tiny first step beats a perfect plan with neither.",
      },
    ],
    related: [
      "commitment-devices-put-money-on-your-goals",
      "why-deadlines-work",
      "accountability-partner-guide",
    ],
  },
  {
    slug: "accountability-partner-guide",
    title: "Accountability Partner: How Accountability Actually Works",
    cardTitle: "How accountability actually works",
    description:
      "An accountability partner only works if there is proof, a deadline, and a consequence. Here is how to set up accountability that survives week two.",
    keyword: "accountability partner",
    keywords: [
      "accountability partner",
      "accountability app",
      "how accountability works",
      "accountability buddy",
      "stay accountable",
    ],
    tag: "Accountability",
    date: "2026-12-26",
    readingTime: "5 min read",
    intro:
      "Most accountability partnerships die the same death: two friends text \"gym?\" for nine days, then both quietly agree to never speak of it again. Accountability is not a person. It is a system with three parts, and most people only install one.",
    sections: [
      {
        heading: "The three parts of accountability that works",
        paragraphs: [
          "Working accountability needs a clear commitment, verifiable proof, and a consequence for missing. Remove any one and the whole thing collapses into encouragement. Encouragement is lovely. It is also what you have been giving yourself, and look where that got you.",
          "The commitment must be specific enough to fail. \"Get fit\" cannot fail, so it cannot hold you. \"Run 5km before 8am on Monday, Wednesday, and Friday\" can fail three times a week, which is exactly why it works. Specificity is what turns a wish into a contract.",
        ],
        list: [
          "Commitment: a specific action, a specific time, a specific frequency.",
          "Proof: evidence a stranger could verify, sent before a deadline.",
          "Consequence: something you would genuinely rather avoid, agreed in advance.",
        ],
      },
      {
        heading: "Why your accountability buddy went soft",
        paragraphs: [
          "Your friend is not a bad accountability partner because they are weak. They are bad at it because the job description is impossible: be supportive enough to keep the friendship, strict enough to call out your excuses, and available at the exact moment you are deciding whether to skip. Nobody sustains that. They go soft because soft is what friendship rewards.",
          "The fix is to take judgement out of the friendship. Agree the rules in advance, in writing, when you are both calm: what proof counts, when it is due, and what happens if it does not arrive. Then your partner is not deciding whether your excuse is good enough. They are just reading the scoreboard. Referees do not negotiate with players mid-match.",
        ],
      },
      {
        heading: "Proof beats promises",
        paragraphs: [
          "Self-reporting is where accountability goes to die. \"Yeah, I worked out\" costs nothing to say. Proof raises the price of lying until honesty is cheaper. A timestamped photo, a screenshot of the completed workout, a document with actual words in it — evidence that exists outside your say-so.",
          "Set the proof standard before you start, and make it slightly annoying to fake. If a photo of your gym shoes counts as a workout, you will eventually send a photo of your gym shoes from your bed. Everyone does. Design for the version of you who is tired, hungover, and extremely creative with loopholes, because he is the one who will be submitting proof.",
        ],
      },
      {
        heading: "Solo, duo, or squad: pick your poison",
        paragraphs: [
          "Solo with a referee suits private goals: one trusted person reviews your proof and holds the line. Duo works when both people have skin in the game and review each other — mutual hostage-taking, in the friendliest sense. Squads add quorum: several people, shared deadlines, and the special shame of being the only one who did not show up.",
          "Bigger groups are not automatically better. A squad of three committed people beats a group chat of thirty spectators. Spectators create an audience; participants create pressure. You want pressure. Choose the smallest group where everyone has something to lose.",
        ],
      },
      {
        heading: "How OATH structures it",
        paragraphs: [
          "OATH builds the three parts into the product so your friends do not have to be the bad guy. You set the goal and deadline, choose a consequence — money at stake or a social ransom you would rather not pay — and upload proof for review. Solo referees, duo partners, or squad quorums approve or reject it. Miss the deadline and the consequence executes automatically. No awkward \"hey, so about that money\" conversation, because the system already had it.",
          "That automation is the point. The moment enforcement depends on someone's mood, availability, or courage, it stops being enforcement. Rules agreed in advance and executed without debate are what separate accountability from a group chat with good intentions.",
        ],
      },
      {
        heading: "Set yours up this week",
        paragraphs: [
          "Pick one goal, write it so it can fail, choose your proof, and recruit exactly one referee or partner. Agree the consequence before day one, while you are still feeling brave. Then run it for two weeks before judging — the first week is novelty, the second week is where the system earns its keep.",
          "If your partner goes soft, do not find a sterner friend. Remove the discretion. The less anyone has to decide in the moment, the longer accountability survives contact with real life.",
        ],
      },
    ],
    note: "Encouragement is not accountability. Proof, deadline, consequence — or it is just vibes.",
    faqs: [
      {
        question: "Does having an accountability partner actually work?",
        answer:
          "Yes, when it is structured: a specific commitment, verifiable proof by a deadline, and a pre-agreed consequence. Unstructured check-ins between friends usually fade within a couple of weeks because nobody wants to enforce anything.",
      },
      {
        question: "How do I choose a good accountability partner?",
        answer:
          "Pick someone reliable who will follow pre-agreed rules rather than judge your excuses in the moment. A referee who simply checks proof against a standard beats a motivational friend every time. Duo and squad setups work well when everyone has something at stake.",
      },
      {
        question: "What should an accountability partner check?",
        answer:
          "Proof, not promises. Timestamped photos, screenshots, completed work — evidence that exists independently of your say-so, submitted before an agreed deadline, with a consequence already decided if it does not arrive.",
      },
    ],
    related: [
      "how-to-stop-procrastinating",
      "commitment-devices-put-money-on-your-goals",
      "gym-consistency-accountability",
    ],
  },
  {
    slug: "commitment-devices-put-money-on-your-goals",
    title: "Commitment Devices: Why Putting Money on Your Goals Works",
    cardTitle: "Put money on your goals",
    description:
      "A commitment device makes quitting expensive before you feel like quitting. How stakes, loss aversion, and deadlines turn intentions into finished goals.",
    keyword: "commitment device",
    keywords: [
      "commitment device",
      "put money on your goals",
      "stake money on goals",
      "loss aversion motivation",
      "bet on yourself app",
    ],
    tag: "Stakes",
    date: "2026-12-26",
    readingTime: "5 min read",
    intro:
      "Ulysses had himself tied to the mast because he knew future-Ulysses could not be trusted near the sirens. That is a commitment device: a decision your clear-headed self makes to constrain your weaker self. Money is simply the most honest rope.",
    sections: [
      {
        heading: "What is a commitment device?",
        paragraphs: [
          "A commitment device is any arrangement that makes a future bad choice costly or impossible. Deleting the app, giving your friend your console until the exam ends, booking the non-refundable flight — all commitment devices. They work because they move the decision from the moment of temptation, where you are weakest, to a moment of clarity, where you are strongest.",
          "The key insight is that you have two selves with opposing agendas. Morning-you wants the promotion, the marathon, the finished novel. 11pm-you wants snacks and oblivion. Willpower asks morning-you to win that fight nightly. A commitment device ends the fight by changing the battlefield.",
        ],
      },
      {
        heading: "Why loss motivates harder than reward",
        paragraphs: [
          "Behavioural economists describe loss aversion: losing something hurts more than gaining the same thing pleases. A promised reward for finishing can be quietly abandoned — you simply do not collect it, and nothing feels lost. Money already staked is different. It is yours, it is sitting there, and failure means watching it leave.",
          "This is why \"I will treat myself if I finish\" underperforms \"I lose this if I do not.\" The treat is hypothetical. The stake is real, present-tense, and already counted as yours. Your brain defends what it owns far more fiercely than it chases what it might get.",
        ],
      },
      {
        heading: "How much should you stake?",
        paragraphs: [
          "Enough to sting, not enough to ruin you. The right stake is the amount that makes you get off the couch on a rainy Tuesday but would not make you lie, cheat, or resent the process. For most people that is somewhere between a nice dinner and a month of streaming subscriptions — noticeable, survivable.",
          "Escalate slowly. Start small while you learn whether your goal, deadline, and proof standard are realistic. A stake attached to a badly designed goal just buys you an expensive lesson. Once the system works, raise the amount until skipping genuinely feels stupid. That feeling is the product working.",
        ],
        list: [
          "Too small: you happily pay to skip. That is not a stake, it is a subscription to your excuses.",
          "Too big: you start gaming the proof instead of doing the work.",
          "Just right: skipping costs more than starting, every single time.",
        ],
      },
      {
        heading: "Money is not the only currency",
        paragraphs: [
          "Pride works too, sometimes better. A public failure wall, a pre-written confession you must send if you miss, a forfeit your squad will absolutely not let you forget — social consequences exploit the same loss aversion through reputation instead of cash.",
          "The best consequence is the one you personally would pay to avoid. For some people that is money. For others it is their mother receiving a screenshot that says \"you were right.\" Know your own pressure points and stake accordingly. Generic consequences produce generic effort.",
        ],
      },
      {
        heading: "The rules that make stakes work",
        paragraphs: [
          "Three design rules separate a working stake from an expensive tantrum. First, the goal must be binary: done or not done, no partial credit negotiated at midnight. Second, proof must be verifiable by someone who is not you. Third, the consequence must execute automatically — if collecting the forfeit requires an awkward conversation, it will not be collected, and your brain will learn that stakes are theatre.",
          "OATH is built around exactly this: stake money or pride, upload proof before the deadline, and let a referee, duo partner, or squad judge it. Succeed and your stake comes back. Fail and it is gone, no debate, no renegotiation with the version of you who suddenly has very compelling reasons. That automaticity is what makes the rope hold.",
        ],
      },
      {
        heading: "Try it on one goal",
        paragraphs: [
          "Pick the goal you have restarted four times. Give it a deadline inside the next two weeks, a proof standard a stranger could check, and a stake that stings. Tell one person. Then notice how differently the days feel when skipping has a price tag.",
          "You do not need more motivation. You need your clear-headed self to make one good decision that your tired self cannot undo. Tie yourself to the mast before the sirens start singing.",
        ],
      },
    ],
    note: "Rewards can be abandoned. Stakes get defended. Stake something.",
    faqs: [
      {
        question: "What is a commitment device?",
        answer:
          "A commitment device is an arrangement your clear-headed self sets up to make a future bad choice costly or impossible — for example staking money on a goal, deleting a distracting app, or giving a friend something you only get back when you finish.",
      },
      {
        question: "Does putting money on your goals actually work?",
        answer:
          "It works because of loss aversion: losing money you already consider yours hurts more than missing a future reward. With a clear deadline, verifiable proof, and automatic forfeiture, a stake makes skipping more expensive than starting.",
      },
      {
        question: "How much money should I stake on a goal?",
        answer:
          "Enough to sting but not enough to make you cheat or resent it — roughly the price of a nice dinner for most people. Start small, confirm your goal and proof standard are realistic, then raise the stake until skipping feels genuinely stupid.",
      },
    ],
    related: [
      "how-to-stop-procrastinating",
      "why-deadlines-work",
      "accountability-partner-guide",
    ],
  },
  {
    slug: "how-to-build-a-habit-that-sticks",
    title: "How to Build a Habit That Sticks: The 30-Day Challenge Guide",
    cardTitle: "Build a habit that sticks",
    description:
      "Habits fail when the system is fragile, not when you are. A practical 30-day challenge framework with cues, proof, and consequences that survive bad days.",
    keyword: "how to build a habit",
    keywords: [
      "how to build a habit",
      "30 day challenge",
      "habit building",
      "make habits stick",
      "habit tracker accountability",
    ],
    tag: "Habits",
    date: "2026-12-26",
    readingTime: "5 min read",
    intro:
      "You have built habits before. You brush your teeth, check your phone, make coffee the same way every morning. The machinery works. Your new habit keeps dying because you installed it with no cue, no proof, and no consequence — then blamed your character.",
    sections: [
      {
        heading: "A habit is a loop, not a personality trait",
        paragraphs: [
          "Every durable habit runs on a loop: a cue that triggers it, an action that is easy to start, and a payoff that arrives quickly. Teeth get brushed because the cue (bathroom, morning) is fixed, the action is tiny, and the payoff (not feeling gross) is immediate. Your 6am run has none of that: the cue is willpower, the action is huge, and the payoff is months away.",
          "So stop asking \"how do I become disciplined?\" and start asking \"where is my loop broken?\" Almost always it is the cue or the size of the action. Fix those two and discipline becomes mostly unnecessary, which is fortunate, because it was never coming.",
        ],
      },
      {
        heading: "Attach it to something that already happens",
        paragraphs: [
          "The strongest cue is an existing habit. After coffee, write. After lunch, walk. After brushing teeth, read ten pages. This is habit stacking, and it works because the old habit does the remembering for the new one. No alarms to snooze, no decisions to make — the trigger fires on its own.",
          "Be specific about the anchor: \"after I pour my first coffee\" beats \"in the morning.\" Vague cues produce vague behaviour. If you cannot point to the exact moment your habit starts, it starts whenever you feel like it, which is never o'clock.",
        ],
      },
      {
        heading: "Make the first version embarrassingly small",
        paragraphs: [
          "Two minutes. That is the correct starting size for almost any habit: two minutes of writing, one page, five push-ups, shoes on and out the door. It feels too small to matter, which is precisely why it survives bad days — and surviving bad days is the entire game. A habit you do badly for thirty days beats a perfect routine you abandon on day four.",
          "Small also removes the negotiation. Nobody argues with two minutes. Once you have started, you will often continue past the minimum, but continuing is a bonus, never the requirement. The requirement is showing up, because showing up is what rewires the loop.",
        ],
        list: [
          "Reading: one page after brushing teeth.",
          "Exercise: shoes on, out the door, walk to the corner.",
          "Writing: one ugly paragraph after coffee.",
          "Studying: open the notes and do five flashcards.",
        ],
      },
      {
        heading: "Track proof, not feelings",
        paragraphs: [
          "Memory lies about habits. You will sincerely believe you \"mostly\" did it this month. A visible record — a calendar cross, a streak, a daily proof photo — replaces belief with data. It also creates a new asset you do not want to lose: the chain itself. Breaking a 19-day streak feels worse than skipping a random Tuesday, and that feeling is free motivation.",
          "Proof sent to another person is stronger still. A streak you keep privately can be quietly edited. Proof a referee or squad has seen cannot. That is why OATH oaths run on uploaded evidence with deadlines: the record is public to your people, and the chain has witnesses.",
        ],
      },
      {
        heading: "Design for the day you want to quit",
        paragraphs: [
          "Every habit meets its worst day around week two: bad sleep, a crisis at work, weather doing its worst. If your system requires a good day, it is not a system, it is a mood. Decide in advance what the minimum viable version is on a terrible day, and give yourself full credit for doing it. Five push-ups on the worst day keeps the loop alive; skipping \"because it would not count anyway\" kills it.",
          "Add a consequence for a full miss and the maths changes again. A small stake or a social forfeit turns \"I will restart Monday\" into \"I will do the two-minute version right now.\" Consequences are not punishment. They are insurance for the days motivation does not show up to work.",
        ],
      },
      {
        heading: "Your 30-day challenge, set up properly",
        paragraphs: [
          "Pick one habit. Anchor it to an existing routine. Shrink it to two minutes. Decide your proof. Then run thirty days with a witness and something small at stake — an OATH squad challenge works well here because everyone is protecting their own streak and nobody wants to be first to break.",
          "After thirty days, scale the action up only if the loop feels automatic. The goal was never thirty days of effort. It was building a loop that keeps running when effort leaves the room.",
        ],
      },
    ],
    note: "Two minutes, same cue, proof daily. Boring is what sticks.",
    faqs: [
      {
        question: "How long does it take to build a habit?",
        answer:
          "It varies by person and habit, so treat any fixed number with suspicion. What matters is repetition under a stable cue: a small action, attached to an existing routine, with daily proof. Thirty days is a good test window, not a magic threshold.",
      },
      {
        question: "Why do my habits always fail after a week?",
        answer:
          "Usually the action is too big, the cue is vague, and there is no consequence for missing. Shrink the habit to two minutes, anchor it to something you already do daily, track proof, and add a small stake so a bad day cannot quietly end the streak.",
      },
      {
        question: "Does a 30-day challenge actually build habits?",
        answer:
          "It can, if it is designed as a loop rather than a test of willpower: fixed cue, tiny starting action, daily proof, and a witness or stake. Without those, thirty days is just a countdown to quitting with extra steps.",
      },
    ],
    related: [
      "how-to-wake-up-early",
      "gym-consistency-accountability",
      "accountability-partner-guide",
    ],
  },
  {
    slug: "how-to-wake-up-early",
    title: "How to Wake Up Early and Actually Stay Up",
    cardTitle: "Wake up early, stay up",
    description:
      "Waking up early fails at night, not in the morning. Fix your evening, your alarm placement, and your first ten minutes — then add stakes so snoozing costs you.",
    keyword: "how to wake up early",
    keywords: [
      "how to wake up early",
      "morning routine discipline",
      "stop snoozing",
      "wake up at 5am",
      "early riser habits",
    ],
    tag: "Mornings",
    date: "2026-12-26",
    readingTime: "5 min read",
    intro:
      "Nobody loses the wake-up battle at 5am. They lose it at 11:47pm, scrolling in bed, telling themselves tomorrow will be different. Tomorrow-you is not different. He is just tired. Here is how to win the night before and make snoozing expensive.",
    sections: [
      {
        heading: "Your wake-up time is decided the night before",
        paragraphs: [
          "Sleep is not optional equipment. If you need eight hours and want to rise at five, lights-out is nine — not \"around eleven, then five hours and vibes.\" Most failed early risers are not undisciplined in the morning; they are sleep-deprived people being asked to perform a miracle daily. Miracles have terrible attendance records.",
          "Move your bedtime earlier in small steps, fifteen minutes every few days, and protect the last hour: dim lights, phone out of the bed, tomorrow's clothes and plan laid out. You are not just going to sleep earlier. You are removing every decision tomorrow-morning-you would otherwise have to make while half-conscious.",
        ],
      },
      {
        heading: "Make snoozing physically annoying",
        paragraphs: [
          "An alarm within arm's reach is a snooze button with a soundtrack. Put the phone across the room, or in the bathroom, so turning it off requires standing, walking, and being vertical — at which point the hardest part is already done. Environment beats intention, especially at 5am when intention is still asleep.",
          "Then chain the next sixty seconds: lights on, water, bathroom, clothes that were laid out last night. Do not check messages in bed. The bed is a gravity well and the phone is its accomplice; every minute horizontal with a screen is a negotiation you will lose.",
        ],
        list: [
          "Alarm across the room, never in bed.",
          "Clothes, bag, and plan prepared the night before.",
          "Lights on immediately; darkness is an invitation back.",
          "No phone until you are dressed and vertical.",
        ],
      },
      {
        heading: "Give the morning a job",
        paragraphs: [
          "\"Wake up early\" is not a goal, it is a container. Empty containers get refilled with sleep. Decide what the first hour is for — training, writing, studying, building the thing — and make it specific enough to start half-asleep. People do not rise for abstract self-improvement. They rise for a run with a friend waiting, a page that must exist, a session that is booked.",
          "The job should also be front-loaded with the part you enjoy least being skipped. If the morning exists for a workout, shoes by the door. If it exists for deep work, document open on the desk. Friction is the enemy; remove it the night before while you still have a functioning brain.",
        ],
      },
      {
        heading: "Weekends are where early rising dies",
        paragraphs: [
          "Sleeping in three extra hours on Saturday feels like recovery and functions like jet lag. Monday then demands a wake-up your body thinks is the middle of the night, and the whole system collapses by Wednesday. Keep your wake time within about an hour, seven days a week, and nap or go to bed earlier if you need more sleep.",
          "This is the least popular advice in this article and the most important. Consistency is what makes early waking stop hurting. Your body adapts to a rhythm; it cannot adapt to a rhythm that changes every five days.",
        ],
      },
      {
        heading: "Add a witness and a stake",
        paragraphs: [
          "Here is the uncomfortable truth: you can do everything above and still snooze, because at 5am the cost of staying in bed is zero and the bed is winning. So make it non-zero. Send proof — a timestamped photo outside, at the desk, in gym clothes — to a referee or squad by a fixed time. Miss it and something you care about takes the hit.",
          "That is a natural OATH: up and proof uploaded by 5:15am, five days a week, money or pride on the line. Suddenly the alarm is not a suggestion from a stranger; it is a deadline with a witness and a price. Snoozing stops being free, and free was the whole problem.",
        ],
      },
      {
        heading: "Start smaller than your ego wants",
        paragraphs: [
          "Do not leap from 9am to 5am because a podcast told you to. Move thirty minutes earlier, hold it for a week with proof and a small stake, then move again. Each step your body actually adapts to is worth more than a heroic schedule you abandon by Thursday.",
          "Early rising is not a personality. It is an evening routine, an alarm placement, a first hour with a job, and a cost for snoozing. Install those four and the morning takes care of itself.",
        ],
      },
    ],
    note: "Win 11pm and 5am stops being a fight.",
    faqs: [
      {
        question: "How can I wake up early if I am not a morning person?",
        answer:
          "Move your bedtime earlier in fifteen-minute steps, keep the same wake time all week, put your alarm across the room, and give the first hour a specific job. Add proof sent to a witness by a fixed time so snoozing has a cost.",
      },
      {
        question: "How do I stop hitting snooze?",
        answer:
          "Make snoozing physically difficult and financially or socially expensive: alarm out of reach, lights on immediately, clothes laid out the night before, and a deadline to send timestamped proof to someone. Environment and consequences beat willpower at 5am.",
      },
      {
        question: "Is waking up at 5am actually better?",
        answer:
          "Only if the hour is used for something specific and your sleep is protected. An early wake-up bought by cutting sleep is a loan with interest. Choose the earliest time you can sustain with enough sleep, seven days a week.",
      },
    ],
    related: [
      "how-to-build-a-habit-that-sticks",
      "gym-consistency-accountability",
      "how-to-stop-procrastinating",
    ],
  },
  {
    slug: "gym-consistency-accountability",
    title: "Gym Consistency: How to Stop Skipping Workouts",
    cardTitle: "Stop skipping workouts",
    description:
      "Motivation gets you to the gym twice. Systems get you there for a year. Scheduling, proof, training partners, and stakes for workout accountability that lasts.",
    keyword: "gym consistency",
    keywords: [
      "gym consistency",
      "workout accountability",
      "stop skipping workouts",
      "gym motivation",
      "fitness accountability partner",
    ],
    tag: "Fitness",
    date: "2026-12-26",
    readingTime: "5 min read",
    intro:
      "You do not have a gym motivation problem. You have a Tuesday problem: work ran late, it is raining, legs are still sore, and nobody would know if you skipped. Consistency is what happens when skipping stops being invisible and free.",
    sections: [
      {
        heading: "Schedule workouts like meetings, not moods",
        paragraphs: [
          "\"I will go when I feel like it\" schedules your training for never o'clock, because after a full day you will rarely feel like it. Put sessions in the calendar at fixed times, the way you would a meeting with someone whose opinion you fear. The decision gets made once, weekly, instead of renegotiated daily at your weakest moment.",
          "Pick times that survive your real life, not your ideal one. A 6pm session that collides with work three days a week is not a plan, it is a recurring disappointment. Morning sessions survive because fewer things can ambush them; lunch sessions survive because they are short. Choose boring and reliable over heroic and fictional.",
        ],
      },
      {
        heading: "Shrink the bad-day workout",
        paragraphs: [
          "Consistency dies from all-or-nothing thinking: if the full session cannot happen, nothing happens, and nothing becomes the new habit. Define a minimum workout in advance — twenty minutes, three exercises, or even just showing up and walking on the treadmill. On good days you will exceed it. On bad days it saves the streak, and the streak is the asset.",
          "Showing up is the habit; performance is a separate variable that fluctuates with sleep, stress, and life. Protect attendance ruthlessly and let intensity be flexible. A year of imperfect sessions builds a body. A month of perfect ones followed by quitting builds a story you tell at parties.",
        ],
        list: [
          "Full session: your normal programme.",
          "Minimum session: 20 minutes, compound movements, done.",
          "Emergency session: gym clothes on, walk through the door, 10 minutes. Counts.",
        ],
      },
      {
        heading: "Train with witnesses",
        paragraphs: [
          "A training partner waiting at the rack is the oldest accountability device in fitness, and it still works because skipping now inconveniences a specific human. Squads amplify it: when three friends post proof and you are the empty slot, the group chat does your motivation for you.",
          "If schedules do not align, asynchronous proof works nearly as well. Photo at the gym, screenshot of the workout log, sent by an agreed time. The point is not surveillance; it is that your attendance exists in someone else's awareness, where your excuses cannot quietly edit it.",
        ],
      },
      {
        heading: "Track attendance, not just progress",
        paragraphs: [
          "Progress is slow and noisy; attendance is binary and immediate. Track sessions per week on a visible calendar and protect the number. When the metric you defend is showing up, bad workouts stop feeling like failures — you came, it counts, the chain survives. Bodies change as a side effect of chains that survive.",
          "Review monthly, not daily. One missed session is weather. Three missed weeks is climate, and climate means the schedule, the programme, or the stakes need redesigning — not another speech about discipline.",
        ],
      },
      {
        heading: "Put a stake on the streak",
        paragraphs: [
          "Here is where money sharpens everything. Stake a small amount on hitting your weekly session target, with proof uploaded after each workout and a referee or squad judging it. Now the rainy Tuesday decision is not \"gym or couch\" — it is \"gym or pay.\" Couches lose that argument surprisingly often.",
          "OATH was practically designed for this: set the weekly target, choose your stake or social forfeit, upload proof before each deadline. Duo mode works beautifully for training partners who review each other; squad mode turns a friend group into a league nobody wants to finish last in. Keep stakes small enough to survive a genuinely sick week without resentment — the goal is pressure, not punishment.",
        ],
      },
      {
        heading: "Your next four weeks",
        paragraphs: [
          "Fix three session times. Define your minimum workout. Recruit one witness or squad. Stake something small on twelve sessions in four weeks, proof after each. That is the whole system. No new programme, no supplement stack, no identity overhaul.",
          "Consistency is not a trait you are missing. It is what a calendar, a minimum, a witness, and a stake produce automatically. Install the system and let it drag you through the Tuesdays.",
        ],
      },
    ],
    note: "Attendance first. Intensity can fluctuate; showing up cannot.",
    faqs: [
      {
        question: "How do I stay consistent with the gym?",
        answer:
          "Schedule fixed session times, define a minimum bad-day workout, send proof to a partner or squad, track attendance weekly, and stake something small on hitting your target. Systems survive low motivation; motivation alone does not.",
      },
      {
        question: "What is workout accountability?",
        answer:
          "Workout accountability means someone else can see whether you trained: a partner waiting for you, proof photos by a deadline, or a stake you lose if you skip. It works because skipping stops being invisible and free.",
      },
      {
        question: "How many workouts a week do I need for consistency?",
        answer:
          "The number you can hit on your worst week, not your best. Three scheduled sessions you actually complete beat six planned sessions you abandon. Start with a sustainable target, protect the streak, then add volume.",
      },
    ],
    related: [
      "how-to-wake-up-early",
      "how-to-build-a-habit-that-sticks",
      "accountability-partner-guide",
    ],
  },
  {
    slug: "study-motivation-stop-scrolling",
    title: "Study Motivation: How to Focus and Stop Scrolling",
    cardTitle: "Focus. Stop scrolling.",
    description:
      "You do not need more study motivation, you need fewer exits. Phone friction, timed sprints, proof of work, and stakes to make focus the default.",
    keyword: "study motivation",
    keywords: [
      "study motivation",
      "how to focus on studying",
      "stop scrolling",
      "study accountability",
      "focus tips students",
    ],
    tag: "Focus",
    date: "2026-12-26",
    readingTime: "5 min read",
    intro:
      "Your phone is a slot machine engineered by thousands of people to interrupt you, and your study plan is \"try harder.\" That is not a fair fight. Focus is not a mood you wait for; it is an environment you build and a cost you attach to leaving.",
    sections: [
      {
        heading: "Motivation is the wrong tool for studying",
        paragraphs: [
          "Study motivation spikes after a bad grade or an inspiring video, then evaporates by Thursday. Anything that evaporates cannot be your system. What actually predicts studying is boring: a fixed time, a fixed place, a defined task, and a phone that is not within reach. Students who look motivated usually just have fewer decisions left to make.",
          "So stop asking how to feel like studying. Ask how to make starting automatic and scrolling inconvenient. Those are engineering problems, and engineering problems have solutions that work on days you feel like doing nothing — which is most of the days that matter.",
        ],
      },
      {
        heading: "Make the phone expensive to reach",
        paragraphs: [
          "Willpower versus a feed designed to be irresistible is a rigged match, so change the venue. Phone in another room, or in a bag, or face-down across the desk with notifications off — every metre of distance and every extra step cuts checking dramatically, because most checks are reflexes, not decisions. You cannot reflexively grab what is not there.",
          "Use friction deliberately: log out of the worst apps, move them off the home screen, set app timers that lock during study hours. None of this makes you virtuous. It makes the scroll require effort, and effort is exactly what a reflex will not pay.",
        ],
        list: [
          "Phone in another room during study sprints. Not silent — absent.",
          "One tab, one document, one task visible at a time.",
          "Blockers on during scheduled hours; decide once, not hourly.",
          "A notepad beside you for intruding thoughts — park them, do not chase them.",
        ],
      },
      {
        heading: "Study in sprints with a finish line",
        paragraphs: [
          "Open-ended studying invites open-ended avoidance. Work in timed sprints — 25 to 50 minutes — each with a defined output: twenty problems, one section summarised, fifty flashcards reviewed. A sprint you can finish beats an afternoon you dread. When the timer ends, take a real break away from the desk, then decide on the next sprint.",
          "Define the output before the timer starts. \"Study biology\" produces highlighting and self-deception. \"Answer these fifteen questions without notes\" produces evidence. If you cannot say what will exist when the sprint ends, you are planning to sit near a book, which is a different activity.",
        ],
      },
      {
        heading: "Active recall beats re-reading",
        paragraphs: [
          "Re-reading feels productive because the material looks familiar, and familiarity masquerades as knowledge right up until the exam. Testing yourself — flashcards, past papers, explaining the topic aloud without notes — feels harder because it is working. The struggle to retrieve is what builds memory that survives the exam hall.",
          "Make proof of recall your unit of progress: a completed problem set, a page of answers checked against the key, a voice note teaching the topic. Proof also happens to be exactly what a study partner or referee can verify, which brings us to the part that makes all of this stick.",
        ],
      },
      {
        heading: "Add a witness, a deadline, and a stake",
        paragraphs: [
          "Studying alone with no deadline is where good intentions go to be scrolled away. Send your sprint outputs to a study partner by a fixed evening deadline. Better, form a small squad with daily proof and a weekly target. Best, stake something small on hitting it — because the evening you would rather scroll than summarise chapter nine, \"or lose the money\" is a remarkably clarifying thought.",
          "That is an OATH study oath: daily proof by 9pm, squad reviews it, stake or social forfeit if you ghost. It converts studying from a private intention into a public commitment with a price, which is precisely the conversion your phone has been preventing.",
        ],
      },
      {
        heading: "A focus system for this week",
        paragraphs: [
          "Fix two sprint times a day. Phone in another room. One defined output per sprint, tested not re-read. Proof to a partner or squad by a set time, small stake on the week. That is it. No new app subscriptions, no 4am club, no personality transplant.",
          "Focus is not something you find. It is what remains when the exits are closed, the task is concrete, and leaving costs you something. Close the exits.",
        ],
      },
    ],
    note: "Phone in another room. Sprint, output, proof. Repeat.",
    faqs: [
      {
        question: "How do I get motivated to study?",
        answer:
          "Do not rely on motivation. Fix study times, put your phone in another room, define a concrete output per timed sprint, and send proof to a partner or squad by a deadline. Systems produce studying on days motivation does not show up.",
      },
      {
        question: "How do I stop scrolling while studying?",
        answer:
          "Add friction: phone absent rather than silent, blockers during study hours, apps logged out and off the home screen, and a notepad for intruding thoughts. Most checking is reflex, and reflexes do not pay effort costs.",
      },
      {
        question: "What is the most effective way to study?",
        answer:
          "Active recall in timed sprints: test yourself with problems, flashcards, or teaching the topic aloud, then check against the source. It feels harder than re-reading because retrieval is what builds durable memory.",
      },
    ],
    related: [
      "how-to-stop-procrastinating",
      "why-deadlines-work",
      "how-to-build-a-habit-that-sticks",
    ],
  },
  {
    slug: "why-deadlines-work",
    title: "Why Deadlines Work (And How to Set Ones You Cannot Dodge)",
    cardTitle: "Why deadlines work",
    description:
      "Deadlines concentrate effort because they make delay costly and visible. How self-imposed deadlines fail, and how to set ones with witnesses and stakes.",
    keyword: "why deadlines work",
    keywords: [
      "why deadlines work",
      "self-imposed deadlines",
      "deadline motivation",
      "set deadlines for goals",
      "Parkinson's law",
    ],
    tag: "Deadlines",
    date: "2026-12-26",
    readingTime: "5 min read",
    intro:
      "Give yourself a month and the work takes a month, most of it in the final 48 hours. Give yourself two days and somehow it gets done. Deadlines are not scheduling tools. They are effort-concentrating devices — if they are built so you cannot dodge them.",
    sections: [
      {
        heading: "Work expands, deadlines compress",
        paragraphs: [
          "Parkinson's law observes that work expands to fill the time available for it. A generous deadline does not create relaxed, high-quality work; it creates weeks of low-grade avoidance followed by the same panic you would have had anyway, just later. The panic was never the problem. The panic is the engine. The deadline decides when it switches on.",
          "This is why the night-before version of you is so productive. Nothing about your ability changed; the cost of delay finally exceeded the cost of starting. A good deadline simply manufactures that crossover point earlier, on purpose, before it can ambush you.",
        ],
      },
      {
        heading: "Why self-imposed deadlines usually fail",
        paragraphs: [
          "A deadline you set alone has a fatal design flaw: the person enforcing it is the person breaking it. When it arrives, you hold a brief negotiation with yourself, grant an extension, and learn that your deadlines are decorative. Each moved deadline trains the next one to be ignored. Within a month, your calendar is fiction.",
          "Real deadlines — exams, launches, a boss waiting — work because someone else holds them and missing has consequences you do not control. The lesson is not that you lack character. It is that enforcement must live outside the person being enforced. That is true for governments and it is true for your essay.",
        ],
      },
      {
        heading: "The anatomy of a deadline that bites",
        paragraphs: [
          "A working deadline has four parts: a specific deliverable, a specific time, a witness who will check, and a consequence for missing. \"Finish the report soon\" has none of them. \"Draft to Priya by Friday 6pm or I stake the weekend budget\" has all four, and behaves accordingly.",
          "Intermediate deadlines beat one big one. A single deadline a month away lets you borrow time from yourself daily. Weekly checkpoints with proof owed each time keep the crossover point close, so effort stays switched on instead of spiking once and dying.",
        ],
        list: [
          "Deliverable: something that exists and can be inspected.",
          "Time: a date and hour, not a season.",
          "Witness: a person or squad expecting proof.",
          "Consequence: money, pride, or a forfeit agreed in advance.",
        ],
      },
      {
        heading: "Make the consequence automatic",
        paragraphs: [
          "Consequences that require someone to collect them usually are not collected, and an uncollected consequence teaches you that deadlines are negotiable. Automatic beats awkward: the stake that leaves on its own, the forfeit already written and scheduled, the public wall that updates without anyone having to be the villain.",
          "This is the mechanical heart of OATH. You set the goal and deadline, choose what takes the hit, and upload proof for a referee, duo, or squad to judge. Miss the clock and the consequence executes — no meeting, no mercy negotiation, no extension granted by the accused. The deadline bites because nobody has to decide to bite.",
        ],
      },
      {
        heading: "Set deadlines slightly too tight",
        paragraphs: [
          "Comfortable deadlines invite expansion; impossible ones invite surrender. The sweet spot is slightly uncomfortable: achievable if you start now and keep moving, painful if you drift. If you finish every deadline with days to spare, they are too loose to concentrate anything. If you miss most of them, they are fantasies, and fantasies train ignoring.",
          "Calibrate with data. Track hit rate for a month and adjust. You are not looking for perfection; you are looking for the tightness where effort switches on early and stays on. That setting is personal, and finding it is worth more than any productivity app.",
        ],
      },
      {
        heading: "Put your next goal on a real clock",
        paragraphs: [
          "Take the goal currently floating in \"soon.\" Give it a deliverable, a date inside two weeks, a witness, and a stake. Break it into two or three proof checkpoints. Then watch how quickly \"someday\" becomes a schedule.",
          "Deadlines work because they make delay expensive and visible. Build yours so they cannot be dodged, and you will stop needing to feel ready. The clock does not care how you feel. That is its charm.",
        ],
      },
    ],
    note: "A deadline nobody enforces is a diary entry. Add a witness and a price.",
    faqs: [
      {
        question: "Why do deadlines make people more productive?",
        answer:
          "A deadline makes delay costly and visible, so effort concentrates instead of expanding to fill available time. As the deadline nears, the cost of not starting exceeds the cost of starting — that crossover is what produces the night-before productivity surge.",
      },
      {
        question: "How do I set self-imposed deadlines that work?",
        answer:
          "Give the deadline a specific deliverable, a date and hour, a witness expecting proof, and a pre-agreed consequence that executes automatically. Deadlines you enforce yourself get renegotiated; deadlines held by others with stakes attached do not.",
      },
      {
        question: "What is Parkinson's law?",
        answer:
          "Parkinson's law is the observation that work expands to fill the time available for it. Generous deadlines therefore create avoidance followed by last-minute panic, while tighter deadlines with checkpoints keep effort switched on earlier.",
      },
    ],
    related: [
      "how-to-stop-procrastinating",
      "commitment-devices-put-money-on-your-goals",
      "study-motivation-stop-scrolling",
    ],
  },
];
