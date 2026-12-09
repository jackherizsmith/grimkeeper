export type Team = 'townsfolk' | 'outsider' | 'minion' | 'demon' | 'traveller' | 'fabled'
type Edition = 'tb' | 'bmr' | 'snv' | 'fabled'

type NightEffect = 'kill' | 'reminder' | 'none'

export interface Character {
  id: string
  name: string
  team: Team
  edition: Edition
  ability: string
  firstNight?: string
  otherNight?: string
  reminders: string[]
  choose?: number
  effect?: NightEffect
  effectReminder?: string
  outsiderModifier?: number | 'plusOrMinusOne'
  setupNote?: string
  chooseCharacters?: number
  characterTeams?: Team[]
  isOptional?: boolean
  cannotChooseSelf?: boolean
}


const c = (x: Omit<Character, 'reminders'> & { reminders?: string[] }): Character => ({ reminders: [], ...x })

export const CHARACTERS: Character[] = [
  c({ id: 'washerwoman', name: 'Washerwoman', team: 'townsfolk', edition: 'tb', ability: 'You start knowing that 1 of 2 players is a particular Townsfolk.', firstNight: 'Show a Townsfolk character token, then point to two players: one of them is that character.', reminders: ['Townsfolk', 'Wrong'] }),
  c({ id: 'librarian', name: 'Librarian', team: 'townsfolk', edition: 'tb', ability: 'You start knowing that 1 of 2 players is a particular Outsider. (Or that there are none in play.)', firstNight: 'Show an Outsider token and two players, one of whom is that Outsider. If there are no Outsiders, show zero.', reminders: ['Outsider', 'Wrong'] }),
  c({ id: 'investigator', name: 'Investigator', team: 'townsfolk', edition: 'tb', ability: 'You start knowing that 1 of 2 players is a particular Minion.', firstNight: 'Show a Minion token and two players, one of whom is that Minion.', reminders: ['Minion', 'Wrong'] }),
  c({ id: 'chef', name: 'Chef', team: 'townsfolk', edition: 'tb', ability: 'You start knowing how many pairs of evil players sit next to each other.', firstNight: 'Show the number of adjacent evil pairs.' }),
  c({ id: 'empath', name: 'Empath', team: 'townsfolk', edition: 'tb', ability: 'Each night, you learn how many of your 2 living neighbours are evil.', firstNight: 'Show how many of their two living neighbours are evil.', otherNight: 'Show how many of their two living neighbours are evil.' }),
  c({ id: 'fortuneteller', name: 'Fortune Teller', team: 'townsfolk', edition: 'tb', ability: 'Each night, choose 2 players: you learn if either is the Demon. One good player always reads as the Demon to you (the red herring).', firstNight: 'They point at two players. Nod if either is the Demon or the red herring, otherwise shake.', otherNight: 'They point at two players. Nod if either is the Demon or the red herring, otherwise shake.', reminders: ['Red herring'], choose: 2, setupNote: 'Mark a good player as the red herring.' }),
  c({ id: 'undertaker', name: 'Undertaker', team: 'townsfolk', edition: 'tb', ability: 'Each night except the first, you learn which character died by execution today.', otherNight: 'If someone was executed today, show their character token.', reminders: ['Executed'] }),
  c({ id: 'monk', name: 'Monk', team: 'townsfolk', edition: 'tb', ability: 'Each night except the first, choose a player other than yourself: they are safe from the Demon tonight.', otherNight: 'They point at a player (not themself), who is protected from the Demon tonight.', reminders: ['Safe'], choose: 1, effect: 'reminder', effectReminder: 'Safe' }),
  c({ id: 'ravenkeeper', name: 'Ravenkeeper', team: 'townsfolk', edition: 'tb', ability: 'If you die at night, you wake to choose a player and learn their character.', otherNight: 'Only if they died tonight: wake them, they point at a player, show that player\'s character.', choose: 1 }),
  c({ id: 'virgin', name: 'Virgin', team: 'townsfolk', edition: 'tb', ability: 'The first time you are nominated, if the nominator is a Townsfolk, they are executed immediately.', reminders: ['No ability'] }),
  c({ id: 'slayer', name: 'Slayer', team: 'townsfolk', edition: 'tb', ability: 'Once per game, during the day, publicly choose a player: if they are the Demon, they die.', reminders: ['No ability'] }),
  c({ id: 'soldier', name: 'Soldier', team: 'townsfolk', edition: 'tb', ability: 'You are safe from the Demon.' }),
  c({ id: 'mayor', name: 'Mayor', team: 'townsfolk', edition: 'tb', ability: 'If only 3 players live and nobody is executed, your team wins. If you die at night, another player might die instead.' }),
  c({ id: 'butler', name: 'Butler', team: 'outsider', edition: 'tb', ability: 'Each night, choose a player (not yourself): tomorrow you may only vote if they are voting too.', firstNight: 'They point at a player (not themself): their Master.', otherNight: 'They point at a player (not themself): their Master.', reminders: ['Master'], choose: 1, effect: 'reminder', effectReminder: 'Master' }),
  c({ id: 'drunk', name: 'Drunk', team: 'outsider', edition: 'tb', ability: 'You do not know you are the Drunk. You think you are a Townsfolk, but your ability does nothing.', setupNote: 'Give them a Townsfolk that is not in play. Their info can be wrong.' }),
  c({ id: 'recluse', name: 'Recluse', team: 'outsider', edition: 'tb', ability: 'You might register as evil, and as a Minion or Demon, even when dead.' }),
  c({ id: 'saint', name: 'Saint', team: 'outsider', edition: 'tb', ability: 'If you die by execution, your team loses.' }),
  c({ id: 'poisoner', name: 'Poisoner', team: 'minion', edition: 'tb', ability: 'Each night, choose a player: they are poisoned tonight and tomorrow day.', firstNight: 'They point at a player, who is poisoned.', otherNight: 'They point at a player, who is poisoned.', reminders: ['Poisoned'], choose: 1, effect: 'reminder', effectReminder: 'Poisoned' }),
  c({ id: 'spy', name: 'Spy', team: 'minion', edition: 'tb', ability: 'Each night, you see the Grimoire. You might register as good, and as a Townsfolk or Outsider, even when dead.', firstNight: 'Their phone shows the Grimoire (Town tab) until dawn. Wake them so they can look.', otherNight: 'Their phone shows the Grimoire (Town tab) until dawn. Wake them so they can look.' }),
  c({ id: 'scarletwoman', name: 'Scarlet Woman', team: 'minion', edition: 'tb', ability: 'If 5 or more players are alive and the Demon dies, you become the Demon. (Travellers do not count.)', otherNight: 'If they became the Demon today, show them the "You are" card and the Demon token.', reminders: ['Demon'] }),
  c({ id: 'baron', name: 'Baron', team: 'minion', edition: 'tb', ability: 'There are 2 extra Outsiders in play.', outsiderModifier: 2 }),
  c({ id: 'imp', name: 'Imp', team: 'demon', edition: 'tb', ability: 'Each night except the first, choose a player: they die. If you kill yourself this way, a Minion becomes the Imp.', otherNight: 'They point at a player, who dies. If they chose themself, wake a Minion and show them they are now the Imp.', reminders: ['Dead'], choose: 1, effect: 'kill' }),

  c({ id: 'grandmother', name: 'Grandmother', team: 'townsfolk', edition: 'bmr', ability: 'You start knowing a good player and their character. If the Demon kills them, you die too.', firstNight: 'Point to their grandchild and show that player\'s character.', otherNight: 'If the grandchild was killed by the Demon tonight, the Grandmother dies too.', reminders: ['Grandchild'] }),
  c({ id: 'sailor', name: 'Sailor', team: 'townsfolk', edition: 'bmr', ability: 'Each night, choose an alive player: either you or they are drunk until dusk. You cannot die.', firstNight: 'They point at a living player. Either the Sailor or that player is drunk.', otherNight: 'They point at a living player. Either the Sailor or that player is drunk.', reminders: ['Drunk'], choose: 1, effect: 'reminder', effectReminder: 'Drunk' }),
  c({ id: 'chambermaid', name: 'Chambermaid', team: 'townsfolk', edition: 'bmr', ability: 'Each night, choose 2 alive players (not yourself): you learn how many woke tonight because of their ability.', firstNight: 'They point at two living players. Show how many of them woke tonight for their ability.', otherNight: 'They point at two living players. Show how many of them woke tonight for their ability.', choose: 2 }),
  c({ id: 'exorcist', name: 'Exorcist', team: 'townsfolk', edition: 'bmr', ability: 'Each night except the first, choose a player (different to last night): if it is the Demon, they learn who you are and do not wake tonight.', otherNight: 'They point at a player. If it is the Demon, wake the Demon to see the Exorcist; the Demon does not act tonight.', reminders: ['Chosen'], choose: 1, effect: 'reminder', effectReminder: 'Chosen' }),
  c({ id: 'innkeeper', name: 'Innkeeper', team: 'townsfolk', edition: 'bmr', ability: 'Each night except the first, choose 2 players: they cannot die tonight, but 1 of them is drunk until dusk.', otherNight: 'They point at two players. Both are protected; one of them is drunk.', reminders: ['Protected', 'Drunk'], choose: 2, effect: 'reminder', effectReminder: 'Protected' }),
  c({ id: 'gambler', name: 'Gambler', team: 'townsfolk', edition: 'bmr', ability: 'Each night except the first, choose a player and guess their character: if you guess wrong, you die.', otherNight: 'They point at a player and a character on the sheet. If wrong, the Gambler dies.', reminders: ['Dead'], choose: 1 }),
  c({ id: 'gossip', name: 'Gossip', team: 'townsfolk', edition: 'bmr', ability: 'Each day, you may make a public statement. Tonight, if it was true, a player dies.', otherNight: 'If the Gossip\'s statement today was true, choose a player to die.', reminders: ['Dead'] }),
  c({ id: 'courtier', name: 'Courtier', team: 'townsfolk', edition: 'bmr', ability: 'Once per game, at night, choose a character: they are drunk for 3 nights and 3 days.', firstNight: 'They may point at a character on the sheet. That character is drunk for 3 nights and days.', otherNight: 'They may point at a character on the sheet. That character is drunk for 3 nights and days.', reminders: ['Drunk 1', 'Drunk 2', 'Drunk 3', 'No ability'] }),
  c({ id: 'professor', name: 'Professor', team: 'townsfolk', edition: 'bmr', ability: 'Once per game, at night, choose a dead player: if they are a Townsfolk, they are resurrected.', otherNight: 'They may point at a dead player. If a Townsfolk, they come back to life.', reminders: ['Alive', 'No ability'], choose: 1 }),
  c({ id: 'minstrel', name: 'Minstrel', team: 'townsfolk', edition: 'bmr', ability: 'When a Minion dies by execution, all other players (except Travellers) are drunk until dusk tomorrow.', reminders: ['Everyone drunk'] }),
  c({ id: 'tealady', name: 'Tea Lady', team: 'townsfolk', edition: 'bmr', ability: 'If both your alive neighbours are good, they cannot die.', reminders: ['Cannot die'] }),
  c({ id: 'pacifist', name: 'Pacifist', team: 'townsfolk', edition: 'bmr', ability: 'Executed good players might not die.' }),
  c({ id: 'fool', name: 'Fool', team: 'townsfolk', edition: 'bmr', ability: 'The first time you die, you do not.', reminders: ['No ability'] }),
  c({ id: 'tinker', name: 'Tinker', team: 'outsider', edition: 'bmr', ability: 'You might die at any time.', otherNight: 'Optionally, the Tinker dies.', reminders: ['Dead'] }),
  c({ id: 'moonchild', name: 'Moonchild', team: 'outsider', edition: 'bmr', ability: 'When you learn that you died, publicly choose 1 alive player. Tonight, if it was a good player, they die.', otherNight: 'If the Moonchild chose a good player today, that player dies.', reminders: ['Dead'] }),
  c({ id: 'goon', name: 'Goon', team: 'outsider', edition: 'bmr', ability: 'Each night, the 1st player to choose you with their ability is drunk until dusk. You become their alignment.', reminders: ['Drunk'] }),
  c({ id: 'lunatic', name: 'Lunatic', team: 'outsider', edition: 'bmr', ability: 'You think you are a Demon, but you are not. The Demon knows who you are and whom you choose at night.', firstNight: 'If 7+ players, show them fake Minions and Demon bluffs. Wake them as the Demon they think they are.', otherNight: 'Let them choose as their "Demon". Then show the real Demon whom they chose.', reminders: ['Attack 1', 'Attack 2', 'Attack 3'], choose: 1, setupNote: 'Show them a Demon token. The real Demon learns who the Lunatic is.' }),
  c({ id: 'godfather', name: 'Godfather', team: 'minion', edition: 'bmr', ability: 'You start knowing which Outsiders are in play. If 1 died today, choose a player tonight: they die. [−1 or +1 Outsider]', firstNight: 'Show the Outsider tokens in play.', otherNight: 'If an Outsider died today, they point at a player, who dies.', reminders: ['Died today', 'Dead'], choose: 1, effect: 'kill', outsiderModifier: 'plusOrMinusOne' }),
  c({ id: 'devilsadvocate', name: "Devil's Advocate", team: 'minion', edition: 'bmr', ability: 'Each night, choose a living player (different to last night): if executed tomorrow, they do not die.', firstNight: 'They point at a living player who survives execution tomorrow.', otherNight: 'They point at a living player who survives execution tomorrow.', reminders: ['Survives execution'], choose: 1, effect: 'reminder', effectReminder: 'Survives execution' }),
  c({ id: 'assassin', name: 'Assassin', team: 'minion', edition: 'bmr', ability: 'Once per game, at night (not the first), choose a player: they die, even if they could not otherwise.', otherNight: 'They may point at a player, who dies regardless of protection.', reminders: ['Dead', 'No ability'], choose: 1, effect: 'kill' }),
  c({ id: 'mastermind', name: 'Mastermind', team: 'minion', edition: 'bmr', ability: 'If the Demon dies by execution (ending the game), play one more day. If a player is then executed, their team loses.' }),
  c({ id: 'zombuul', name: 'Zombuul', team: 'demon', edition: 'bmr', ability: 'Each night (not the first), if nobody died today, choose a player: they die. The first time you die, you live but register as dead.', otherNight: 'If nobody died today, they point at a player, who dies.', reminders: ['Died today', 'Dead'], choose: 1, effect: 'kill' }),
  c({ id: 'pukka', name: 'Pukka', team: 'demon', edition: 'bmr', ability: 'Each night, choose a player: they are poisoned. The previously poisoned player dies, then becomes healthy.', firstNight: 'They point at a player, who is poisoned.', otherNight: 'They point at a player, who is poisoned. The previously poisoned player dies.', reminders: ['Poisoned', 'Dead'], choose: 1, effect: 'reminder', effectReminder: 'Poisoned' }),
  c({ id: 'shabaloth', name: 'Shabaloth', team: 'demon', edition: 'bmr', ability: 'Each night (not the first), choose 2 players: they die. A dead player you chose last night might be regurgitated.', otherNight: 'They point at two players, who die. You may bring back one of last night\'s victims.', reminders: ['Dead', 'Alive'], choose: 2, effect: 'kill' }),
  c({ id: 'po', name: 'Po', team: 'demon', edition: 'bmr', ability: 'Each night (not the first), you may choose a player: they die. If your last choice was nobody, choose 3 players tonight.', otherNight: 'They may point at a player, or nobody. If they chose nobody last night, they point at three players.', reminders: ['Dead', '3 attacks'], choose: 3, effect: 'kill' }),

  c({ id: 'clockmaker', name: 'Clockmaker', team: 'townsfolk', edition: 'snv', ability: 'You start knowing how many steps from the Demon to its nearest Minion.', firstNight: 'Show the number of seats between the Demon and the closest Minion (neighbours = 1).' }),
  c({ id: 'dreamer', name: 'Dreamer', team: 'townsfolk', edition: 'snv', ability: 'Each night, choose a player (not yourself or Travellers): you learn 1 good and 1 evil character, 1 of which is correct.', firstNight: 'They point at a player. Show one good and one evil character token; one is correct.', otherNight: 'They point at a player. Show one good and one evil character token; one is correct.', choose: 1 }),
  c({ id: 'snakecharmer', name: 'Snake Charmer', team: 'townsfolk', edition: 'snv', ability: 'Each night, choose an alive player: if you choose the Demon, you swap characters and alignments, and the new Snake Charmer is poisoned.', firstNight: 'They point at a living player. If the Demon, swap them and tell both. The new Snake Charmer is poisoned.', otherNight: 'They point at a living player. If the Demon, swap them and tell both. The new Snake Charmer is poisoned.', reminders: ['Poisoned'], choose: 1 }),
  c({ id: 'mathematician', name: 'Mathematician', team: 'townsfolk', edition: 'snv', ability: 'Each night, you learn how many players\' abilities worked abnormally (since dawn) due to another character.', firstNight: 'Show how many abilities malfunctioned because of another character.', otherNight: 'Show how many abilities malfunctioned because of another character.', reminders: ['Abnormal'] }),
  c({ id: 'flowergirl', name: 'Flowergirl', team: 'townsfolk', edition: 'snv', ability: 'Each night except the first, you learn if a Demon voted today.', otherNight: 'Nod if the Demon voted today, otherwise shake.', reminders: ['Demon voted', 'Demon not voted'] }),
  c({ id: 'towncrier', name: 'Town Crier', team: 'townsfolk', edition: 'snv', ability: 'Each night except the first, you learn if a Minion nominated today.', otherNight: 'Nod if a Minion nominated today, otherwise shake.', reminders: ['Minion nominated', 'No Minion nominated'] }),
  c({ id: 'oracle', name: 'Oracle', team: 'townsfolk', edition: 'snv', ability: 'Each night except the first, you learn how many dead players are evil.', otherNight: 'Show how many dead players are evil.' }),
  c({ id: 'savant', name: 'Savant', team: 'townsfolk', edition: 'snv', ability: 'Each day, you may visit the Storyteller to learn 2 things in private: 1 is true and 1 is false.' }),
  c({ id: 'seamstress', name: 'Seamstress', team: 'townsfolk', edition: 'snv', ability: 'Once per game, at night, choose 2 players (not yourself): you learn if they are the same alignment.', firstNight: 'They may point at two players. Nod if same alignment, otherwise shake.', otherNight: 'They may point at two players. Nod if same alignment, otherwise shake.', reminders: ['No ability'], choose: 2 }),
  c({ id: 'philosopher', name: 'Philosopher', team: 'townsfolk', edition: 'snv', ability: 'Once per game, at night, choose a good character: gain that ability. If this character is in play, they are drunk.', firstNight: 'They may point at a good character on the sheet. They gain that ability; if it is in play, that player is drunk.', otherNight: 'They may point at a good character on the sheet. They gain that ability; if it is in play, that player is drunk.', reminders: ['Drunk', 'Is the Philosopher'] }),
  c({ id: 'artist', name: 'Artist', team: 'townsfolk', edition: 'snv', ability: 'Once per game, during the day, privately ask the Storyteller any yes/no question.', reminders: ['No ability'] }),
  c({ id: 'juggler', name: 'Juggler', team: 'townsfolk', edition: 'snv', ability: 'On your 1st day, publicly guess up to 5 players\' characters. That night, you learn how many you got right.', otherNight: 'On their first night after juggling, show how many guesses were correct.', reminders: ['Correct'] }),
  c({ id: 'sage', name: 'Sage', team: 'townsfolk', edition: 'snv', ability: 'If the Demon kills you, you learn that it is 1 of 2 players.', otherNight: 'If the Demon killed them tonight, point to two players, one of whom is the Demon.' }),
  c({ id: 'mutant', name: 'Mutant', team: 'outsider', edition: 'snv', ability: 'If you are "mad" about being an Outsider, you might be executed.' }),
  c({ id: 'sweetheart', name: 'Sweetheart', team: 'outsider', edition: 'snv', ability: 'When you die, 1 player is drunk from now on.', otherNight: 'If they died today or tonight, choose a player who is drunk from now on.', reminders: ['Drunk'] }),
  c({ id: 'barber', name: 'Barber', team: 'outsider', edition: 'snv', ability: 'If you died today or tonight, the Demon may choose 2 players (not another Demon) to swap characters.', otherNight: 'If the Barber died today or tonight, the Demon may point at two players to swap characters. Tell them.', reminders: ['Haircuts tonight'] }),
  c({ id: 'klutz', name: 'Klutz', team: 'outsider', edition: 'snv', ability: 'When you learn that you died, publicly choose 1 alive player: if they are evil, your team loses.' }),
  c({ id: 'eviltwin', name: 'Evil Twin', team: 'minion', edition: 'snv', ability: 'You and an opposing player know each other. If the good twin is executed, evil wins. Good cannot win while both twins are alive.', firstNight: 'Wake both twins. Show each the other\'s character.', reminders: ['Twin'] }),
  c({ id: 'witch', name: 'Witch', team: 'minion', edition: 'snv', ability: 'Each night, choose a player: if they nominate tomorrow, they die. If just 3 players live, you lose this ability.', firstNight: 'They point at a player, who is cursed.', otherNight: 'They point at a player, who is cursed.', reminders: ['Cursed'], choose: 1, effect: 'reminder', effectReminder: 'Cursed' }),
  c({ id: 'cerenovus', name: 'Cerenovus', team: 'minion', edition: 'snv', ability: 'Each night, choose a player and a good character: they are "mad" they are this character tomorrow, or might be executed.', firstNight: 'They point at a player and a good character. Wake that player and tell them.', otherNight: 'They point at a player and a good character. Wake that player and tell them.', reminders: ['Mad'], choose: 1, effect: 'reminder', effectReminder: 'Mad' }),
  c({ id: 'pithag', name: 'Pit-Hag', team: 'minion', edition: 'snv', ability: 'Each night except the first, choose a player and a character they become (if not in play). If a Demon is made, deaths tonight are arbitrary.', otherNight: 'They point at a player and a character. If not in play, that player becomes it; tell them.', choose: 1 }),
  c({ id: 'fanggu', name: 'Fang Gu', team: 'demon', edition: 'snv', ability: 'Each night except the first, choose a player: they die. The 1st Outsider this kills becomes an evil Fang Gu and you die instead. [+1 Outsider]', otherNight: 'They point at a player, who dies. If the first Outsider chosen, that player becomes the Fang Gu instead and the Demon dies.', reminders: ['Dead', 'Once'], choose: 1, effect: 'kill', outsiderModifier: 1 }),
  c({ id: 'vigormortis', name: 'Vigormortis', team: 'demon', edition: 'snv', ability: 'Each night except the first, choose a player: they die. Minions you kill keep their ability and poison one Townsfolk neighbour. [−1 Outsider]', otherNight: 'They point at a player, who dies. A Minion killed keeps their ability and poisons a Townsfolk neighbour.', reminders: ['Dead', 'Has ability', 'Poisoned'], choose: 1, effect: 'kill', outsiderModifier: -1 }),
  c({ id: 'nodashii', name: 'No Dashii', team: 'demon', edition: 'snv', ability: 'Each night except the first, choose a player: they die. Your 2 nearest Townsfolk neighbours are poisoned.', otherNight: 'They point at a player, who dies.', reminders: ['Dead', 'Poisoned'], choose: 1, effect: 'kill', setupNote: 'Mark the nearest Townsfolk on each side as poisoned.' }),
  c({ id: 'vortox', name: 'Vortox', team: 'demon', edition: 'snv', ability: 'Each night except the first, choose a player: they die. Townsfolk abilities yield false info. Each day, if nobody is executed, evil wins.', otherNight: 'They point at a player, who dies.', reminders: ['Dead'], choose: 1, effect: 'kill' }),

  c({ id: 'scapegoat', name: 'Scapegoat', team: 'traveller', edition: 'tb', ability: 'If a player of your alignment is executed, you might be executed instead.' }),
  c({ id: 'gunslinger', name: 'Gunslinger', team: 'traveller', edition: 'tb', ability: 'Each day, after the 1st vote has been tallied, you may choose a player that voted: they die.' }),
  c({ id: 'beggar', name: 'Beggar', team: 'traveller', edition: 'tb', ability: 'You must use a vote token to vote. If a dead player gives you theirs, you learn their alignment. You are sober and healthy.' }),
  c({ id: 'bureaucrat', name: 'Bureaucrat', team: 'traveller', edition: 'tb', ability: 'Each night, choose a player (not yourself): their vote counts as 3 votes tomorrow.', firstNight: 'They point at a player whose vote counts as 3 tomorrow.', otherNight: 'They point at a player whose vote counts as 3 tomorrow.', reminders: ['3 votes'], choose: 1, effect: 'reminder', effectReminder: '3 votes' }),
  c({ id: 'thief', name: 'Thief', team: 'traveller', edition: 'tb', ability: 'Each night, choose a player (not yourself): their vote counts negatively tomorrow.', firstNight: 'They point at a player whose vote counts negatively tomorrow.', otherNight: 'They point at a player whose vote counts negatively tomorrow.', reminders: ['Negative vote'], choose: 1, effect: 'reminder', effectReminder: 'Negative vote' }),
  c({ id: 'apprentice', name: 'Apprentice', team: 'traveller', edition: 'bmr', ability: 'On your 1st night, you gain a Townsfolk ability (if good) or a Minion ability (if evil).', firstNight: 'Show them the character whose ability they gain.', reminders: ['Is the Apprentice'] }),
  c({ id: 'matron', name: 'Matron', team: 'traveller', edition: 'bmr', ability: 'Each day, you may choose up to 3 sets of 2 players to swap seats. Players may not leave their seats to talk in private.' }),
  c({ id: 'judge', name: 'Judge', team: 'traveller', edition: 'bmr', ability: 'Once per game, if another player nominated, you may choose to force the current execution to pass or fail.', reminders: ['No ability'] }),
  c({ id: 'bishop', name: 'Bishop', team: 'traveller', edition: 'bmr', ability: 'Only the Storyteller can nominate. At least 1 opposing player must be nominated each day.' }),
  c({ id: 'voudon', name: 'Voudon', team: 'traveller', edition: 'bmr', ability: 'Only you and the dead can vote. They do not need a vote token to do so. A 50% majority is not required.' }),
  c({ id: 'barista', name: 'Barista', team: 'traveller', edition: 'snv', ability: 'Each night, until dusk, 1) a player becomes sober, healthy and gets true info, or 2) their ability works twice. They learn which.', firstNight: 'Choose a player and an effect, then wake them and tell them.', otherNight: 'Choose a player and an effect, then wake them and tell them.', reminders: ['Sober & healthy', 'Ability twice'] }),
  c({ id: 'harlot', name: 'Harlot', team: 'traveller', edition: 'snv', ability: 'Each night except the first, choose a living player: if they agree, you learn their character, but you both might die.', otherNight: 'They point at a player. Wake that player; if they nod, show the Harlot their character. Both may die.', choose: 1 }),
  c({ id: 'butcher', name: 'Butcher', team: 'traveller', edition: 'snv', ability: 'Each day, after the 1st execution, you may nominate again.' }),
  c({ id: 'bonecollector', name: 'Bone Collector', team: 'traveller', edition: 'snv', ability: 'Once per game, at night, choose a dead player: they regain their ability until dusk.', otherNight: 'They may point at a dead player, who regains their ability until dusk.', reminders: ['Has ability', 'No ability'], choose: 1 }),
  c({ id: 'deviant', name: 'Deviant', team: 'traveller', edition: 'snv', ability: 'If you were funny today, you cannot die by exile.' }),

  c({ id: 'toymaker', name: 'Toymaker', team: 'fabled', edition: 'fabled', ability: 'The Demon may choose not to attack, and must do so at least once per game. Evil players get normal starting info.', reminders: ['Final night: no attack'] }),
  c({ id: 'doomsayer', name: 'Doomsayer', team: 'fabled', edition: 'fabled', ability: 'If 4 or more players live, each living player may publicly choose (once per game) that a player of their own alignment dies.' }),
  c({ id: 'angel', name: 'Angel', team: 'fabled', edition: 'fabled', ability: 'Something bad might happen to whoever is most responsible for the death of a new player.' }),
  c({ id: 'buddhist', name: 'Buddhist', team: 'fabled', edition: 'fabled', ability: 'For the first 2 minutes of each day, veteran players may not talk.' }),
  c({ id: 'hellslibrarian', name: "Hell's Librarian", team: 'fabled', edition: 'fabled', ability: 'Something bad might happen to whoever talks when the Storyteller has asked for silence.' }),
  c({ id: 'revolutionary', name: 'Revolutionary', team: 'fabled', edition: 'fabled', ability: '2 neighbouring players are known to be the same alignment. Once per game, one of them registers falsely.' }),
  c({ id: 'fiddler', name: 'Fiddler', team: 'fabled', edition: 'fabled', ability: 'Once per game, the Demon secretly chooses an opposing player: all players choose which of these 2 players wins.' }),
  c({ id: 'fibbin', name: 'Fibbin', team: 'fabled', edition: 'fabled', ability: 'Once per game, 1 good player might get incorrect information.' }),
  c({ id: 'sentinel', name: 'Sentinel', team: 'fabled', edition: 'fabled', ability: 'There might be 1 extra or 1 fewer Outsider in play.' }),
  c({ id: 'spiritofivory', name: 'Spirit of Ivory', team: 'fabled', edition: 'fabled', ability: 'There cannot be more than 1 extra evil player.' }),
  c({ id: 'djinn', name: 'Djinn', team: 'fabled', edition: 'fabled', ability: 'Use the special rule for characters that do not work well together (shown to all players).' }),
]

const GOOD: Team[] = ['townsfolk', 'outsider']
const PHONE_ACTIONS: Record<string, Partial<Character>> = {
  monk: { cannotChooseSelf: true },
  butler: { cannotChooseSelf: true },
  chambermaid: { cannotChooseSelf: true },
  dreamer: { cannotChooseSelf: true },
  seamstress: { cannotChooseSelf: true, isOptional: true },
  bureaucrat: { cannotChooseSelf: true },
  thief: { cannotChooseSelf: true },
  courtier: { chooseCharacters: 1, isOptional: true },
  philosopher: { chooseCharacters: 1, characterTeams: GOOD, isOptional: true },
  gambler: { chooseCharacters: 1 },
  cerenovus: { chooseCharacters: 1, characterTeams: GOOD },
  pithag: { chooseCharacters: 1 },
  professor: { isOptional: true },
  assassin: { isOptional: true },
  po: { isOptional: true },
  bonecollector: { isOptional: true },
}
for (const ch of CHARACTERS) Object.assign(ch, PHONE_ACTIONS[ch.id])

export const BY_ID: Record<string, Character> = Object.fromEntries(CHARACTERS.map((ch) => [ch.id, ch]))

export const FIRST_NIGHT_ORDER = [
  'dusk', 'barista', 'bureaucrat', 'thief', 'philosopher', 'apprentice', 'minioninfo', 'lunatic', 'demoninfo',
  'sailor', 'poisoner', 'courtier', 'snakecharmer', 'godfather', 'devilsadvocate', 'eviltwin', 'witch', 'cerenovus',
  'pukka', 'washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'butler', 'grandmother',
  'clockmaker', 'dreamer', 'seamstress', 'spy', 'chambermaid', 'mathematician', 'dawn',
]

export const OTHER_NIGHT_ORDER = [
  'dusk', 'barista', 'bureaucrat', 'thief', 'harlot', 'bonecollector', 'philosopher', 'sailor', 'courtier', 'innkeeper',
  'gambler', 'poisoner', 'snakecharmer', 'monk', 'devilsadvocate', 'witch', 'cerenovus', 'pithag', 'scarletwoman',
  'lunatic', 'exorcist', 'imp', 'zombuul', 'pukka', 'shabaloth', 'po', 'fanggu', 'nodashii', 'vortox', 'vigormortis',
  'assassin', 'godfather', 'gossip', 'barber', 'sweetheart', 'sage', 'professor', 'tinker', 'moonchild', 'grandmother',
  'ravenkeeper', 'empath', 'fortuneteller', 'undertaker', 'dreamer', 'flowergirl', 'towncrier', 'oracle', 'seamstress',
  'juggler', 'butler', 'spy', 'chambermaid', 'mathematician', 'dawn',
]

interface Script {
  id: string
  name: string
  characterIds: string[]
  isTeensy?: boolean
  blurb: string
}

const edition = (e: Edition) => CHARACTERS.filter((ch) => ch.edition === e && ch.team !== 'traveller').map((ch) => ch.id)

export const SCRIPTS: Script[] = [
  { id: 'tb', name: 'Trouble Brewing', characterIds: edition('tb'), blurb: 'The starter script. Clear information, one Demon, a gentle learning curve.' },
  { id: 'bmr', name: 'Bad Moon Rising', characterIds: edition('bmr'), blurb: 'Death and protection. Lots of killing, resurrecting and characters that cannot die.' },
  { id: 'snv', name: 'Sects & Violets', characterIds: edition('snv'), blurb: 'Madness and changing characters. The hardest of the three.' },
  { id: 'teensy-trouble', name: 'Teensy Trouble', isTeensy: true, characterIds: ['washerwoman', 'investigator', 'chef', 'empath', 'fortuneteller', 'monk', 'drunk', 'recluse', 'poisoner', 'scarletwoman', 'imp'], blurb: '5 or 6 players. Trouble Brewing pared down to its clearest characters.' },
  { id: 'teensy-moon', name: 'Teensy Moon', isTeensy: true, characterIds: ['grandmother', 'sailor', 'chambermaid', 'exorcist', 'innkeeper', 'fool', 'tinker', 'moonchild', 'devilsadvocate', 'assassin', 'zombuul'], blurb: '5 or 6 players. Protection against a Demon that is hard to pin down.' },
  { id: 'teensy-violets', name: 'Teensy Violets', isTeensy: true, characterIds: ['clockmaker', 'dreamer', 'seamstress', 'oracle', 'artist', 'sage', 'sweetheart', 'klutz', 'witch', 'cerenovus', 'nodashii'], blurb: '5 or 6 players. Madness and misdirection in a tight circle.' },
]

export const TEAM_LABEL: Record<Team, string> = {
  townsfolk: 'Townsfolk', outsider: 'Outsiders', minion: 'Minions', demon: 'Demons', traveller: 'Travellers', fabled: 'Fabled',
}

export const isGoodTeam = (team: Team) => team === 'townsfolk' || team === 'outsider'

export const ICONS: Record<string, string> = {
  washerwoman: '🧺', librarian: '📚', investigator: '🔍', chef: '🍲', empath: '💞', fortuneteller: '🔮', undertaker: '⚱️', monk: '📿',
  ravenkeeper: '🐦‍⬛', virgin: '🕊️', slayer: '🏹', soldier: '🛡️', mayor: '🎖️', butler: '🛎️', drunk: '🍺', recluse: '🏚️', saint: '😇',
  poisoner: '🧪', spy: '🕵️', scarletwoman: '💋', baron: '🎩', imp: '😈',
  grandmother: '👵', sailor: '⚓', chambermaid: '🕯️', exorcist: '✝️', innkeeper: '🏨', gambler: '🎲', gossip: '🗣️', courtier: '🍷',
  professor: '🧑‍🔬', minstrel: '🎻', tealady: '🫖', pacifist: '☮️', fool: '🃏', tinker: '🔧', moonchild: '🌙', goon: '🥊', lunatic: '🤪',
  godfather: '🤵', devilsadvocate: '⚖️', assassin: '🗡️', mastermind: '🧠', zombuul: '🧟', pukka: '🐍', shabaloth: '🦑', po: '💥',
  clockmaker: '🕰️', dreamer: '💤', snakecharmer: '🪈', mathematician: '🧮', flowergirl: '💐', towncrier: '📣', oracle: '👁️', savant: '🧑‍🏫',
  seamstress: '🧵', philosopher: '📜', artist: '🎨', juggler: '🤹', sage: '🦉', mutant: '🧬', sweetheart: '💘', barber: '💈', klutz: '🍌',
  eviltwin: '👥', witch: '🧙', cerenovus: '🌀', pithag: '🫕', fanggu: '🐺', vigormortis: '💀', nodashii: '🐙', vortox: '🌪️',
  scapegoat: '🐐', gunslinger: '🔫', beggar: '🥣', bureaucrat: '📋', thief: '💎', apprentice: '🛠️', matron: '👓', judge: '🔨',
  bishop: '⛪', voudon: '☠️', barista: '☕', harlot: '👠', butcher: '🔪', bonecollector: '🦴', deviant: '⛓️',
  toymaker: '🧸', doomsayer: '📯', angel: '👼', buddhist: '🧘', revolutionary: '✊', fiddler: '🎼', fibbin: '🤥', sentinel: '🗼',
  spiritofivory: '🐘', djinn: '🧞', hellslibrarian: '🤫', newimp: '😈',
}
