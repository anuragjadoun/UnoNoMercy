import {
  CardColor,
  CardValue,
  GameAlert,
  GameState,
  LobbyPlayer,
  PlayerState,
  UnoCard,
} from '../types/uno';

const COLORS: CardColor[] = ['red', 'yellow', 'green', 'blue'];
const NUMBER_VALUES: CardValue[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
const ACTION_VALUES: CardValue[] = ['skip', 'reverse', 'draw2'];

export function fisherYatesShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createUnoDeck(): UnoCard[] {
  const deck: UnoCard[] = [];
  let seq = 0;

  for (const color of COLORS) {
    deck.push({ id: `c_${seq++}`, color, value: '0' });
    for (const val of NUMBER_VALUES) {
      deck.push({ id: `c_${seq++}`, color, value: val });
      deck.push({ id: `c_${seq++}`, color, value: val });
    }
    for (const val of ACTION_VALUES) {
      deck.push({ id: `c_${seq++}`, color, value: val });
      deck.push({ id: `c_${seq++}`, color, value: val });
    }
  }

  for (let i = 0; i < 4; i++) {
    deck.push({ id: `c_${seq++}`, color: 'wild', value: 'wild' });
    deck.push({ id: `c_${seq++}`, color: 'wild', value: 'wild4' });
  }

  return fisherYatesShuffle(deck);
}

export function isSpecialCard(card: UnoCard): boolean {
  return (
    card.value === 'skip' ||
    card.value === 'reverse' ||
    card.value === 'draw2' ||
    card.value === 'wild' ||
    card.value === 'wild4'
  );
}

export function formatCardLabel(card: UnoCard): string {
  const colorLabel = card.color === 'wild' ? '' : `${card.color[0].toUpperCase()}${card.color.slice(1)} `;
  switch (card.value) {
    case 'skip':
      return `${colorLabel}Skip`;
    case 'reverse':
      return `${colorLabel}Reverse`;
    case 'draw2':
      return `${colorLabel}+2`;
    case 'wild':
      return 'Wild';
    case 'wild4':
      return 'Wild +4';
    default:
      return `${colorLabel}${card.value}`;
  }
}

export function isValidPlay(
  card: UnoCard,
  topCard: UnoCard,
  activeColor: CardColor,
  handLength: number
): { valid: boolean; reason?: string } {
  if (handLength === 1 && isSpecialCard(card)) {
    return {
      valid: false,
      reason: 'Cannot win on a special card! Draw a number card.',
    };
  }

  if (card.color === 'wild') {
    return { valid: true };
  }
  if (card.color === activeColor) {
    return { valid: true };
  }
  if (card.value === topCard.value) {
    return { valid: true };
  }

  return {
    valid: false,
    reason: `Play a ${activeColor.toUpperCase()} card, a ${formatCardLabel({ ...topCard, color: 'wild' })} match, or a Wild.`,
  };
}

function makeAlert(text: string, kind: GameAlert['kind'], nonce: number): GameAlert {
  return { id: nonce, text, kind };
}

function getNextActiveIndex(
  players: PlayerState[],
  fromIndex: number,
  direction: 1 | -1,
  steps = 1
): number {
  const total = players.length;
  if (total === 0) return 0;

  let idx = fromIndex;
  let remaining = steps;
  let guard = 0;

  while (remaining > 0 && guard < total * 4) {
    idx = (idx + direction + total) % total;
    if (!players[idx].finished) {
      remaining--;
    }
    guard++;
  }
  return idx;
}

function replenishDrawPile(drawPile: UnoCard[], discardPile: UnoCard[]): { drawPile: UnoCard[]; discardPile: UnoCard[] } {
  if (drawPile.length > 0 || discardPile.length <= 1) {
    return { drawPile, discardPile };
  }
  const top = discardPile[discardPile.length - 1];
  const rest = discardPile.slice(0, -1).map((c) => ({ ...c }));
  return {
    drawPile: fisherYatesShuffle(rest),
    discardPile: [top],
  };
}

function drawNCards(
  drawPile: UnoCard[],
  discardPile: UnoCard[],
  count: number
): { drawn: UnoCard[]; drawPile: UnoCard[]; discardPile: UnoCard[] } {
  let currentDraw = [...drawPile];
  let currentDiscard = [...discardPile];
  const drawn: UnoCard[] = [];

  for (let i = 0; i < count; i++) {
    if (currentDraw.length === 0) {
      const replenished = replenishDrawPile(currentDraw, currentDiscard);
      currentDraw = replenished.drawPile;
      currentDiscard = replenished.discardPile;
    }
    const card = currentDraw.pop();
    if (!card) break;
    drawn.push(card);
  }

  return { drawn, drawPile: currentDraw, discardPile: currentDiscard };
}

export function createInitialGameState(roomCode: string, lobbyPlayers: LobbyPlayer[]): GameState {
  let deck = createUnoDeck();

  const players: PlayerState[] = lobbyPlayers.map((lp) => {
    const hand = deck.splice(0, 7);
    return {
      id: lp.id,
      name: lp.name,
      isHost: lp.isHost,
      isBot: lp.isBot,
      transport: lp.transport,
      hand,
      calledUno: false,
      unoVulnerable: false,
      finished: false,
      finishRank: null,
    };
  });

  // Pick a non-wild starting card for clean round start
  let starterIndex = deck.findIndex((c) => c.color !== 'wild' && !isSpecialCard(c));
  if (starterIndex === -1) starterIndex = 0;
  const [starterCard] = deck.splice(starterIndex, 1);
  const activeColor: CardColor = starterCard.color === 'wild' ? 'red' : starterCard.color;

  return {
    phase: 'PLAYING',
    roomCode,
    players,
    drawPile: deck,
    discardPile: [starterCard],
    activeColor,
    currentPlayerIndex: 0,
    direction: 1,
    hasDrawnThisTurn: false,
    finishedCount: 0,
    loserId: null,
    alert: makeAlert(`Game started! ${players[0]?.name ?? 'Player 1'} goes first.`, 'info', 1),
    turnNonce: 1,
  };
}

export function applyCallUno(state: GameState, playerId: string): GameState {
  if (state.phase !== 'PLAYING') return state;
  const idx = state.players.findIndex((p) => p.id === playerId);
  if (idx === -1) return state;

  const player = state.players[idx];
  // Strictly requires exact 2 cards and not already called
  if (player.finished || player.hand.length !== 2 || player.calledUno) {
    return state;
  }

  const nextNonce = state.turnNonce + 1;
  const players = state.players.map((p, i) =>
    i === idx ? { ...p, calledUno: true } : p
  );

  return {
    ...state,
    players,
    turnNonce: nextNonce,
    alert: makeAlert(`${player.name} called UNO!`, 'uno', nextNonce),
  };
}

export function applyCatchUno(state: GameState, catcherId: string): GameState {
  if (state.phase !== 'PLAYING') return state;
  const catcher = state.players.find((p) => p.id === catcherId);
  if (!catcher) return state;

  // Find a vulnerable player OTHER than the catcher
  const targetIdx = state.players.findIndex(
    (p) => p.id !== catcherId && !p.finished && p.unoVulnerable
  );
  if (targetIdx === -1) return state;

  const target = state.players[targetIdx];
  const { drawn, drawPile, discardPile } = drawNCards(state.drawPile, state.discardPile, 7);
  const nextNonce = state.turnNonce + 1;

  const players = state.players.map((p, i) =>
    i === targetIdx
      ? {
          ...p,
          hand: [...p.hand, ...drawn],
          unoVulnerable: false,
          calledUno: false,
        }
      : p
  );

  return {
    ...state,
    players,
    drawPile,
    discardPile,
    turnNonce: nextNonce,
    alert: makeAlert(`CAUGHT! ${target.name} forgot UNO and got +7 cards!`, 'caught', nextNonce),
  };
}

export function applyDrawOneCard(state: GameState, playerId: string): GameState {
  if (state.phase !== 'PLAYING') return state;
  const current = state.players[state.currentPlayerIndex];
  if (!current || current.id !== playerId || current.finished || state.hasDrawnThisTurn) {
    return state;
  }

  const { drawn, drawPile, discardPile } = drawNCards(state.drawPile, state.discardPile, 1);
  if (drawn.length === 0) {
    return state;
  }

  const nextNonce = state.turnNonce + 1;
  const players = state.players.map((p, i) => {
    if (i !== state.currentPlayerIndex) return p;
    const newHand = [...p.hand, ...drawn];
    return {
      ...p,
      hand: newHand,
      // Drawing above 2 or 1 resets UNO states cleanly
      calledUno: false,
      unoVulnerable: false,
    };
  });

  return {
    ...state,
    players,
    drawPile,
    discardPile,
    hasDrawnThisTurn: true,
    turnNonce: nextNonce,
    alert: makeAlert(`${current.name} drew 1 card.`, 'info', nextNonce),
  };
}

export function applyPassTurn(state: GameState, playerId: string): GameState {
  if (state.phase !== 'PLAYING') return state;
  const current = state.players[state.currentPlayerIndex];
  if (!current || current.id !== playerId || current.finished || !state.hasDrawnThisTurn) {
    return state;
  }

  const nextIdx = getNextActiveIndex(state.players, state.currentPlayerIndex, state.direction, 1);
  const nextNonce = state.turnNonce + 1;

  return {
    ...state,
    currentPlayerIndex: nextIdx,
    hasDrawnThisTurn: false,
    turnNonce: nextNonce,
    alert: makeAlert(`${current.name} passed turn to ${state.players[nextIdx].name}.`, 'info', nextNonce),
  };
}

export function applyPlayCard(
  state: GameState,
  playerId: string,
  cardId: string,
  chosenColor?: CardColor
): { nextState: GameState; error?: string } {
  if (state.phase !== 'PLAYING') {
    return { nextState: state, error: 'Game is not active.' };
  }

  const currentIdx = state.currentPlayerIndex;
  const current = state.players[currentIdx];
  if (!current || current.id !== playerId || current.finished) {
    return { nextState: state, error: 'Not your turn.' };
  }

  const cardIdx = current.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) {
    return { nextState: state, error: 'Card not in hand.' };
  }

  const card = current.hand[cardIdx];
  const topCard = state.discardPile[state.discardPile.length - 1];
  const validation = isValidPlay(card, topCard, state.activeColor, current.hand.length);
  if (!validation.valid) {
    return { nextState: state, error: validation.reason };
  }

  if (card.color === 'wild' && !chosenColor) {
    return { nextState: state, error: 'Select a color for your Wild card.' };
  }

  const newHand = current.hand.filter((c) => c.id !== cardId);
  const hadTwoCards = current.hand.length === 2;
  const droppedToOne = newHand.length === 1;

  // Strict UNO rule:
  // When holding 2 cards, player MUST have pressed UNO! BEFORE playing down to 1 card.
  // If they drop from 2 to 1 without calledUno === true, immediately mark unoVulnerable = true!
  let nextCalledUno = current.calledUno;
  let nextUnoVulnerable = current.unoVulnerable;

  if (hadTwoCards && droppedToOne) {
    if (current.calledUno) {
      nextUnoVulnerable = false;
    } else {
      nextUnoVulnerable = true;
    }
  } else if (newHand.length === 0 || newHand.length >= 2) {
    nextCalledUno = false;
    nextUnoVulnerable = false;
  }

  const didWin = newHand.length === 0;
  let nextFinishedCount = state.finishedCount;
  if (didWin) {
    nextFinishedCount += 1;
  }

  let players = state.players.map((p, i) =>
    i === currentIdx
      ? {
          ...p,
          hand: newHand,
          calledUno: nextCalledUno,
          unoVulnerable: nextUnoVulnerable,
          finished: didWin,
          finishRank: didWin ? nextFinishedCount : null,
        }
      : p
  );

  let nextDrawPile = [...state.drawPile];
  let nextDiscardPile = [...state.discardPile, card];
  const nextActiveColor: CardColor =
    card.color === 'wild' ? (chosenColor || 'red') : card.color;

  let nextDirection = state.direction;
  const activeCount = players.filter((p) => !p.finished).length;
  const nextNonce = state.turnNonce + 1;

  // Check Play-Until-1-Loser condition
  if (activeCount <= 1) {
    const loser = players.find((p) => !p.finished) ?? null;
    if (loser) {
      players = players.map((p) =>
        p.id === loser.id ? { ...p, unoVulnerable: false } : p
      );
    }
    return {
      nextState: {
        ...state,
        phase: 'GAME_OVER',
        players,
        drawPile: nextDrawPile,
        discardPile: nextDiscardPile,
        activeColor: nextActiveColor,
        finishedCount: nextFinishedCount,
        loserId: loser ? loser.id : null,
        hasDrawnThisTurn: false,
        turnNonce: nextNonce,
        alert: makeAlert(
          `${current.name} finished #${nextFinishedCount}! ${loser ? `${loser.name} is the last player standing.` : 'Round complete!'}`,
          'win',
          nextNonce
        ),
      },
    };
  }

  let steps = 1;
  let extraMessage = '';

  if (card.value === 'reverse') {
    if (activeCount === 2) {
      // Official UNO rule: Reverse acts like Skip when only 2 active players remain
      steps = 2;
      extraMessage = ' (Skip!)';
    } else {
      nextDirection = (state.direction === 1 ? -1 : 1);
      extraMessage = ' (Direction reversed!)';
    }
  } else if (card.value === 'skip') {
    const skippedIdx = getNextActiveIndex(players, currentIdx, nextDirection, 1);
    steps = 2;
    extraMessage = ` (${players[skippedIdx].name} skipped!)`;
  } else if (card.value === 'draw2' || card.value === 'wild4') {
    const penaltyCount = card.value === 'draw2' ? 2 : 4;
    const victimIdx = getNextActiveIndex(players, currentIdx, nextDirection, 1);
    const drawnRes = drawNCards(nextDrawPile, nextDiscardPile, penaltyCount);
    nextDrawPile = drawnRes.drawPile;
    nextDiscardPile = drawnRes.discardPile;

    players = players.map((p, i) =>
      i === victimIdx
        ? {
            ...p,
            hand: [...p.hand, ...drawnRes.drawn],
            calledUno: false,
            unoVulnerable: false,
          }
        : p
    );
    steps = 2;
    extraMessage = ` (${players[victimIdx].name} +${penaltyCount} & skipped!)`;
  }

  const nextPlayerIndex = getNextActiveIndex(players, currentIdx, nextDirection, steps);

  let bannerKind: GameAlert['kind'] = 'info';
  let bannerText = `${current.name} played ${formatCardLabel(card)}${card.color === 'wild' ? ` → ${nextActiveColor.toUpperCase()}` : ''}${extraMessage}`;

  if (didWin) {
    bannerKind = 'win';
    bannerText = `${current.name} went out in #${nextFinishedCount} place!`;
  }

  return {
    nextState: {
      ...state,
      players,
      drawPile: nextDrawPile,
      discardPile: nextDiscardPile,
      activeColor: nextActiveColor,
      currentPlayerIndex: nextPlayerIndex,
      direction: nextDirection,
      hasDrawnThisTurn: false,
      finishedCount: nextFinishedCount,
      turnNonce: nextNonce,
      alert: makeAlert(bannerText, bannerKind, nextNonce),
    },
  };
}

export function chooseBotMove(
  state: GameState,
  botPlayer: PlayerState
):
  | { kind: 'CALL_UNO' }
  | { kind: 'PLAY'; cardId: string; chosenColor?: CardColor }
  | { kind: 'DRAW' }
  | { kind: 'PASS' } {
  const topCard = state.discardPile[state.discardPile.length - 1];

  // Bot remembers to press UNO! 75% of the time when holding 2 cards and has a playable card
  const playableCards = botPlayer.hand.filter(
    (c) => isValidPlay(c, topCard, state.activeColor, botPlayer.hand.length).valid
  );

  if (botPlayer.hand.length === 2 && !botPlayer.calledUno && playableCards.length > 0) {
    if (Math.random() < 0.75) {
      return { kind: 'CALL_UNO' };
    }
  }

  if (playableCards.length > 0) {
    // Prefer number cards first so bots don't get stuck on a special card at 1 card
    const sorted = [...playableCards].sort((a, b) => {
      const aSpec = isSpecialCard(a) ? 1 : 0;
      const bSpec = isSpecialCard(b) ? 1 : 0;
      return aSpec - bSpec;
    });
    const chosen = sorted[0];

    let chosenColor: CardColor | undefined;
    if (chosen.color === 'wild') {
      const counts: Record<CardColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 };
      for (const c of botPlayer.hand) {
        if (c.color !== 'wild') counts[c.color]++;
      }
      chosenColor = (Object.keys(counts) as CardColor[]).sort((a, b) => counts[b] - counts[a])[0];
    }

    return { kind: 'PLAY', cardId: chosen.id, chosenColor };
  }

  if (!state.hasDrawnThisTurn) {
    return { kind: 'DRAW' };
  }

  return { kind: 'PASS' };
}
