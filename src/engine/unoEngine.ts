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
const NUMBER_VALUES: CardValue[] = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const MERCY_LIMIT = 25;

/**
 * Unbiased cryptographic random integer in [0, maxExclusive) using rejection sampling.
 */
export function cryptoRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const range = 0x100000000;
    const limit = range - (range % maxExclusive);
    const buf = new Uint32Array(1);
    let value = 0;
    do {
      crypto.getRandomValues(buf);
      value = buf[0];
    } while (value >= limit);
    return value % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

/**
 * Pure, mathematically unbiased Fisher-Yates shuffle seeded via crypto.getRandomValues().
 */
export function fisherYatesShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Builds the full 168-card UNO Show 'Em No Mercy deck and shuffles purely via Fisher-Yates.
 * 4 colors × 34 colored cards (136) + 32 wild power cards = 168 cards total.
 */
export function createNoMercyDeck(): UnoCard[] {
  const deck: UnoCard[] = [];
  let seq = 0;

  for (const color of COLORS) {
    // 20 number cards per color (2 each of 0-9)
    for (const val of NUMBER_VALUES) {
      deck.push({ id: `c_${seq++}`, color, value: val });
      deck.push({ id: `c_${seq++}`, color, value: val });
    }
    // 14 colored action cards per color
    for (let i = 0; i < 2; i++) {
      deck.push({ id: `c_${seq++}`, color, value: 'skip' });
      deck.push({ id: `c_${seq++}`, color, value: 'skip_everyone' });
      deck.push({ id: `c_${seq++}`, color, value: 'draw4' });
      deck.push({ id: `c_${seq++}`, color, value: 'discard_all' });
    }
    for (let i = 0; i < 3; i++) {
      deck.push({ id: `c_${seq++}`, color, value: 'reverse' });
      deck.push({ id: `c_${seq++}`, color, value: 'draw2' });
    }
  }

  // 32 wild power cards
  for (let i = 0; i < 8; i++) {
    deck.push({ id: `c_${seq++}`, color: 'wild', value: 'wild_reverse_draw4' });
    deck.push({ id: `c_${seq++}`, color: 'wild', value: 'wild_draw6' });
    deck.push({ id: `c_${seq++}`, color: 'wild', value: 'wild_draw10' });
    deck.push({ id: `c_${seq++}`, color: 'wild', value: 'wild_color_roulette' });
  }

  return fisherYatesShuffle(deck);
}

export function getDrawCardValue(value: CardValue): number {
  switch (value) {
    case 'draw2':
      return 2;
    case 'draw4':
    case 'wild_reverse_draw4':
      return 4;
    case 'wild_draw6':
      return 6;
    case 'wild_draw10':
      return 10;
    default:
      return 0;
  }
}

export function formatCardLabel(card: UnoCard): string {
  const colorLabel = card.color === 'wild' ? '' : `${card.color[0].toUpperCase()}${card.color.slice(1)} `;
  switch (card.value) {
    case 'skip':
      return `${colorLabel}Skip`;
    case 'skip_everyone':
      return `${colorLabel}Skip Everyone`;
    case 'reverse':
      return `${colorLabel}Reverse`;
    case 'draw2':
      return `${colorLabel}+2`;
    case 'draw4':
      return `${colorLabel}+4`;
    case 'discard_all':
      return `${colorLabel}Discard All`;
    case 'wild_reverse_draw4':
      return 'Wild Reverse +4';
    case 'wild_draw6':
      return 'Wild +6';
    case 'wild_draw10':
      return 'Wild +10';
    case 'wild_color_roulette':
      return 'Color Roulette';
    default:
      return `${colorLabel}${card.value}`;
  }
}

export function isValidPlay(
  card: UnoCard,
  topCard: UnoCard,
  activeColor: CardColor,
  pendingDrawCount: number,
  pendingDrawMinValue: number
): { valid: boolean; reason?: string } {
  // When a draw stack (+2/+4/+6/+10) is active, only equal or higher draw cards can be stacked
  if (pendingDrawCount > 0) {
    const drawVal = getDrawCardValue(card.value);
    if (drawVal > 0 && drawVal >= pendingDrawMinValue) {
      return { valid: true };
    }
    return {
      valid: false,
      reason: `Stack a +${pendingDrawMinValue} or higher draw card, or draw ${pendingDrawCount} cards.`,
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
    reason: `Match ${activeColor.toUpperCase()} or ${formatCardLabel({ ...topCard, color: 'wild' })}.`,
  };
}

export function isNumberCard(card: UnoCard): boolean {
  return card.color !== 'wild' && NUMBER_VALUES.includes(card.value);
}

export function getMatchingNumberCombo(hand: UnoCard[], targetCard: UnoCard): UnoCard[] {
  if (!isNumberCard(targetCard)) return [];
  return hand.filter(
    (c) => isNumberCard(c) && c.color === targetCard.color && c.value === targetCard.value
  );
}

export function canPlayerCallUno(
  hand: UnoCard[],
  topCard: UnoCard,
  activeColor: CardColor,
  pendingDrawCount: number,
  pendingDrawMinValue: number
): boolean {
  if (hand.length === 2) return true;
  if (hand.length < 3 || pendingDrawCount > 0) return false;

  // Check if holding identical playable number cards whose throw leaves exactly 1 card
  const neededComboSize = hand.length - 1;
  const counts = new Map<string, UnoCard[]>();
  for (const card of hand) {
    if (!isNumberCard(card)) continue;
    const key = `${card.color}:${card.value}`;
    const list = counts.get(key) ?? [];
    list.push(card);
    counts.set(key, list);
  }

  for (const group of counts.values()) {
    if (group.length === neededComboSize) {
      if (isValidPlay(group[0], topCard, activeColor, pendingDrawCount, pendingDrawMinValue).valid) {
        return true;
      }
    }
  }
  return false;
}

export function hasAnyPlayableCard(
  hand: UnoCard[],
  topCard: UnoCard,
  activeColor: CardColor,
  pendingDrawCount: number,
  pendingDrawMinValue: number
): boolean {
  return hand.some(
    (card) => isValidPlay(card, topCard, activeColor, pendingDrawCount, pendingDrawMinValue).valid
  );
}

function makeAlert(text: string, kind: GameAlert['kind'], nonce: number): GameAlert {
  return { id: nonce, text, kind };
}

function isPlayerActive(p: PlayerState): boolean {
  return !p.finished && !p.eliminated;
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
    if (isPlayerActive(players[idx])) {
      remaining--;
    }
    guard++;
  }
  return idx;
}

function replenishDrawPile(
  drawPile: UnoCard[],
  discardPile: UnoCard[]
): { drawPile: UnoCard[]; discardPile: UnoCard[] } {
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

function drawTopCard(
  drawPile: UnoCard[],
  discardPile: UnoCard[]
): { card: UnoCard | undefined; drawPile: UnoCard[]; discardPile: UnoCard[] } {
  let currentDraw = [...drawPile];
  let currentDiscard = [...discardPile];

  if (currentDraw.length === 0) {
    const replenished = replenishDrawPile(currentDraw, currentDiscard);
    currentDraw = replenished.drawPile;
    currentDiscard = replenished.discardPile;
  }

  const card = currentDraw.pop();
  return { card, drawPile: currentDraw, discardPile: currentDiscard };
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
    const res = drawTopCard(currentDraw, currentDiscard);
    currentDraw = res.drawPile;
    currentDiscard = res.discardPile;
    if (!res.card) break;
    drawn.push(res.card);
  }

  return { drawn, drawPile: currentDraw, discardPile: currentDiscard };
}

function checkKnockoutsAndSurvivor(
  players: PlayerState[],
  drawPile: UnoCard[],
  caughtTargetId: string | null
): {
  players: PlayerState[];
  drawPile: UnoCard[];
  caughtTargetId: string | null;
  knockedOutNames: string[];
  survivorWinner: PlayerState | null;
} {
  let nextDrawPile = [...drawPile];
  let nextCaught = caughtTargetId;
  const knockedOutNames: string[] = [];

  const updatedPlayers = players.map((p) => {
    if (!p.eliminated && !p.finished && p.hand.length >= MERCY_LIMIT) {
      knockedOutNames.push(p.name);
      if (nextCaught === p.id) {
        nextCaught = null;
      }
      // Return eliminated player's cards back to bottom of shuffled draw pile
      const recycled = fisherYatesShuffle(p.hand);
      nextDrawPile = [...recycled, ...nextDrawPile];
      return {
        ...p,
        hand: [],
        eliminated: true,
        calledUno: false,
      };
    }
    return p;
  });

  const active = updatedPlayers.filter(isPlayerActive);
  const survivorWinner = active.length === 1 ? active[0] : null;

  return {
    players: updatedPlayers,
    drawPile: nextDrawPile,
    caughtTargetId: nextCaught,
    knockedOutNames,
    survivorWinner,
  };
}

export function createInitialGameState(
  roomCode: string,
  lobbyPlayers: LobbyPlayer[],
  bonusZeroSevenEnabled = true,
  turnTimerEnabled = false
): GameState {
  const deck = createNoMercyDeck();

  const players: PlayerState[] = lobbyPlayers.map((lp) => {
    const hand: UnoCard[] = [];
    for (let i = 0; i < 7; i++) {
      const c = deck.pop();
      if (c) hand.push(c);
    }
    return {
      id: lp.id,
      name: lp.name,
      avatarIndex: lp.avatarIndex,
      isHost: lp.isHost,
      isBot: lp.isBot,
      transport: lp.transport,
      hand,
      calledUno: false,
      finished: false,
      eliminated: false,
      finishRank: null,
    };
  });

  // Pop from top until we find a clean colored number starter card (put skipped wilds/actions at bottom)
  let starterCard = deck.pop()!;
  let guard = 0;
  while ((starterCard.color === 'wild' || Number.isNaN(Number(starterCard.value))) && guard < 40) {
    deck.unshift(starterCard);
    starterCard = deck.pop()!;
    guard++;
  }
  const activeColor: CardColor = starterCard.color === 'wild' ? 'red' : starterCard.color;

  return {
    phase: 'PLAYING',
    roomCode,
    bonusZeroSevenEnabled,
    turnTimerEnabled,
    players,
    drawPile: deck,
    discardPile: [starterCard],
    activeColor,
    currentPlayerIndex: 0,
    direction: 1,
    pendingDrawCount: 0,
    pendingDrawMinValue: 0,
    hasDrawnThisTurn: false,
    awaitingRoulettePlayerId: null,
    caughtTargetId: null,
    winnerId: null,
    winReason: null,
    alert: makeAlert(`Match started! ${players[0]?.name ?? 'Player 1'} goes first.`, 'info', 1),
    turnNonce: 1,
    turnId: 1,
  };
}

export function applyCallUno(state: GameState, playerId: string): GameState {
  if (state.phase !== 'PLAYING') return state;
  const idx = state.players.findIndex((p) => p.id === playerId);
  if (idx === -1) return state;

  const player = state.players[idx];
  const topCard = state.discardPile[state.discardPile.length - 1];
  const eligible =
    isPlayerActive(player) &&
    !player.calledUno &&
    Boolean(topCard) &&
    canPlayerCallUno(
      player.hand,
      topCard,
      state.activeColor,
      state.pendingDrawCount,
      state.pendingDrawMinValue
    );

  if (!eligible) {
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
  if (state.phase !== 'PLAYING' || !state.caughtTargetId) return state;
  // Latest-offender cannot catch themselves
  if (state.caughtTargetId === catcherId) return state;

  const targetIdx = state.players.findIndex(
    (p) => p.id === state.caughtTargetId && isPlayerActive(p)
  );
  if (targetIdx === -1) return state;

  const target = state.players[targetIdx];
  const { drawn, drawPile, discardPile } = drawNCards(state.drawPile, state.discardPile, 5);
  const nextNonce = state.turnNonce + 1;

  const rawPlayers = state.players.map((p, i) =>
    i === targetIdx
      ? {
          ...p,
          hand: [...p.hand, ...drawn],
          calledUno: false,
        }
      : p
  );

  const koCheck = checkKnockoutsAndSurvivor(rawPlayers, drawPile, null);

  if (koCheck.survivorWinner) {
    const winner = koCheck.survivorWinner;
    return {
      ...state,
      phase: 'GAME_OVER',
      players: koCheck.players.map((p) =>
        p.id === winner.id ? { ...p, finished: true, finishRank: 1 } : p
      ),
      drawPile: koCheck.drawPile,
      discardPile,
      caughtTargetId: null,
      winnerId: winner.id,
      winReason: `${target.name} hit 25+ cards! ${winner.name} is the last survivor!`,
      turnNonce: nextNonce,
      alert: makeAlert(
        `CAUGHT! ${target.name} got +5 and was knocked out! ${winner.name} wins!`,
        'win',
        nextNonce
      ),
    };
  }

  // If the caught player got knocked out while it was their turn, advance turn
  let nextPlayerIdx = state.currentPlayerIndex;
  let nextTurnId = state.turnId;
  if (!isPlayerActive(koCheck.players[nextPlayerIdx])) {
    nextPlayerIdx = getNextActiveIndex(koCheck.players, nextPlayerIdx, state.direction, 1);
    nextTurnId = state.turnId + 1;
  }

  const koNote =
    koCheck.knockedOutNames.length > 0
      ? ` ${koCheck.knockedOutNames[0]} hit 25+ cards and is OUT!`
      : '';

  return {
    ...state,
    players: koCheck.players,
    drawPile: koCheck.drawPile,
    discardPile,
    currentPlayerIndex: nextPlayerIdx,
    caughtTargetId: null,
    turnNonce: nextNonce,
    turnId: nextTurnId,
    alert: makeAlert(`CAUGHT! ${target.name} forgot UNO and drew +5 cards!${koNote}`, 'caught', nextNonce),
  };
}

export function applyDrawCard(state: GameState, playerId: string): GameState {
  if (state.phase !== 'PLAYING' || state.awaitingRoulettePlayerId) return state;
  const currentIdx = state.currentPlayerIndex;
  const current = state.players[currentIdx];
  if (!current || current.id !== playerId || !isPlayerActive(current)) {
    return state;
  }

  const topCard = state.discardPile[state.discardPile.length - 1];
  const nextNonce = state.turnNonce + 1;

  // Case 1: Taking an active Draw Stack (+2/+4/+6/+10)
  if (state.pendingDrawCount > 0) {
    const penalty = state.pendingDrawCount;
    const { drawn, drawPile, discardPile } = drawNCards(state.drawPile, state.discardPile, penalty);

    const rawPlayers = state.players.map((p, i) =>
      i === currentIdx
        ? { ...p, hand: [...p.hand, ...drawn], calledUno: false }
        : p
    );

    const nextCaught = state.caughtTargetId === current.id ? null : state.caughtTargetId;
    const koCheck = checkKnockoutsAndSurvivor(rawPlayers, drawPile, nextCaught);

    if (koCheck.survivorWinner) {
      const winner = koCheck.survivorWinner;
      return {
        ...state,
        phase: 'GAME_OVER',
        players: koCheck.players.map((p) =>
          p.id === winner.id ? { ...p, finished: true, finishRank: 1 } : p
        ),
        drawPile: koCheck.drawPile,
        discardPile,
        pendingDrawCount: 0,
        pendingDrawMinValue: 0,
        hasDrawnThisTurn: false,
        caughtTargetId: null,
        winnerId: winner.id,
        winReason: `${winner.name} is the last survivor!`,
        turnNonce: nextNonce,
        alert: makeAlert(
          `${current.name} drew +${penalty} and hit 25+ cards! ${winner.name} wins!`,
          'win',
          nextNonce
        ),
      };
    }

    const nextIdx = getNextActiveIndex(koCheck.players, currentIdx, state.direction, 1);
    const koNote =
      koCheck.knockedOutNames.length > 0
        ? ` ${koCheck.knockedOutNames[0]} hit 25+ cards and is OUT!`
        : '';

    return {
      ...state,
      players: koCheck.players,
      drawPile: koCheck.drawPile,
      discardPile,
      currentPlayerIndex: nextIdx,
      pendingDrawCount: 0,
      pendingDrawMinValue: 0,
      hasDrawnThisTurn: false,
      caughtTargetId: koCheck.caughtTargetId,
      turnNonce: nextNonce,
      turnId: state.turnId + 1,
      alert: makeAlert(`${current.name} drew +${penalty} cards.${koNote}`, koNote ? 'knockout' : 'info', nextNonce),
    };
  }

  // Case 2: No active stack -> Draw Until You Can Play when no playable card in hand,
  // or draw 1 card if player already holds a playable card.
  const alreadyHasPlayable = hasAnyPlayableCard(
    current.hand,
    topCard,
    state.activeColor,
    0,
    0
  );

  if (alreadyHasPlayable && state.hasDrawnThisTurn) {
    return state;
  }

  let workingDraw = [...state.drawPile];
  let workingDiscard = [...state.discardPile];
  const workingHand = [...current.hand];
  let drawnCount = 0;

  if (alreadyHasPlayable) {
    const res = drawTopCard(workingDraw, workingDiscard);
    workingDraw = res.drawPile;
    workingDiscard = res.discardPile;
    if (res.card) {
      workingHand.push(res.card);
      drawnCount = 1;
    }
  } else {
    // Draw until a playable card is drawn OR Mercy Limit (25 cards) is reached
    while (workingHand.length < MERCY_LIMIT) {
      const res = drawTopCard(workingDraw, workingDiscard);
      workingDraw = res.drawPile;
      workingDiscard = res.discardPile;
      if (!res.card) break;
      workingHand.push(res.card);
      drawnCount += 1;
      if (isValidPlay(res.card, topCard, state.activeColor, 0, 0).valid) {
        break;
      }
    }
  }

  if (drawnCount === 0) return state;

  const rawPlayers = state.players.map((p, i) =>
    i === currentIdx
      ? { ...p, hand: workingHand, calledUno: false }
      : p
  );

  const nextCaught = state.caughtTargetId === current.id ? null : state.caughtTargetId;
  const koCheck = checkKnockoutsAndSurvivor(rawPlayers, workingDraw, nextCaught);

  if (koCheck.survivorWinner) {
    const winner = koCheck.survivorWinner;
    return {
      ...state,
      phase: 'GAME_OVER',
      players: koCheck.players.map((p) =>
        p.id === winner.id ? { ...p, finished: true, finishRank: 1 } : p
      ),
      drawPile: koCheck.drawPile,
      discardPile: workingDiscard,
      hasDrawnThisTurn: false,
      caughtTargetId: null,
      winnerId: winner.id,
      winReason: `${winner.name} is the last survivor!`,
      turnNonce: nextNonce,
      alert: makeAlert(
        `${current.name} drew ${drawnCount} and hit 25+ cards! ${winner.name} wins!`,
        'win',
        nextNonce
      ),
    };
  }

  if (koCheck.knockedOutNames.length > 0) {
    const nextIdx = getNextActiveIndex(koCheck.players, currentIdx, state.direction, 1);
    return {
      ...state,
      players: koCheck.players,
      drawPile: koCheck.drawPile,
      discardPile: workingDiscard,
      currentPlayerIndex: nextIdx,
      hasDrawnThisTurn: false,
      caughtTargetId: koCheck.caughtTargetId,
      turnNonce: nextNonce,
      turnId: state.turnId + 1,
      alert: makeAlert(
        `${current.name} drew ${drawnCount} cards, hit 25+, and was knocked out!`,
        'knockout',
        nextNonce
      ),
    };
  }

  return {
    ...state,
    players: koCheck.players,
    drawPile: koCheck.drawPile,
    discardPile: workingDiscard,
    hasDrawnThisTurn: true,
    caughtTargetId: koCheck.caughtTargetId,
    turnNonce: nextNonce,
    alert: makeAlert(
      `${current.name} drew ${drawnCount} ${drawnCount === 1 ? 'card' : 'cards'}.`,
      'info',
      nextNonce
    ),
  };
}

export function applyPassTurn(state: GameState, playerId: string): GameState {
  if (state.phase !== 'PLAYING' || state.awaitingRoulettePlayerId) return state;
  const current = state.players[state.currentPlayerIndex];
  if (!current || current.id !== playerId || !isPlayerActive(current)) return state;
  if (!state.hasDrawnThisTurn || state.pendingDrawCount > 0) return state;

  const topCard = state.discardPile[state.discardPile.length - 1];
  if (!hasAnyPlayableCard(current.hand, topCard, state.activeColor, 0, 0)) {
    return state;
  }

  const nextIdx = getNextActiveIndex(state.players, state.currentPlayerIndex, state.direction, 1);
  const nextNonce = state.turnNonce + 1;

  return {
    ...state,
    currentPlayerIndex: nextIdx,
    hasDrawnThisTurn: false,
    turnNonce: nextNonce,
    turnId: state.turnId + 1,
    alert: makeAlert(`${current.name} passed to ${state.players[nextIdx].name}.`, 'info', nextNonce),
  };
}

export function applyRoulettePickColor(
  state: GameState,
  playerId: string,
  chosenColor: CardColor
): GameState {
  if (state.phase !== 'PLAYING' || state.awaitingRoulettePlayerId !== playerId) {
    return state;
  }

  const victimIdx = state.players.findIndex((p) => p.id === playerId && isPlayerActive(p));
  if (victimIdx === -1) return state;

  const victim = state.players[victimIdx];
  let workingDraw = [...state.drawPile];
  let workingDiscard = [...state.discardPile];
  const flipped: UnoCard[] = [];

  // Flip cards until a card matching chosenColor is revealed (wild cards don't count as matching)
  let guard = 0;
  while (guard < 168) {
    guard++;
    const res = drawTopCard(workingDraw, workingDiscard);
    workingDraw = res.drawPile;
    workingDiscard = res.discardPile;
    if (!res.card) break;
    flipped.push(res.card);
    if (res.card.color === chosenColor) {
      break;
    }
  }

  const nextNonce = state.turnNonce + 1;
  const rawPlayers = state.players.map((p, i) =>
    i === victimIdx
      ? {
          ...p,
          hand: [...p.hand, ...flipped],
          calledUno: false,
        }
      : p
  );

  const nextCaught = state.caughtTargetId === victim.id ? null : state.caughtTargetId;
  const koCheck = checkKnockoutsAndSurvivor(rawPlayers, workingDraw, nextCaught);

  if (koCheck.survivorWinner) {
    const winner = koCheck.survivorWinner;
    return {
      ...state,
      phase: 'GAME_OVER',
      players: koCheck.players.map((p) =>
        p.id === winner.id ? { ...p, finished: true, finishRank: 1 } : p
      ),
      drawPile: koCheck.drawPile,
      discardPile: workingDiscard,
      activeColor: chosenColor,
      awaitingRoulettePlayerId: null,
      hasDrawnThisTurn: false,
      caughtTargetId: null,
      winnerId: winner.id,
      winReason: `${winner.name} is the last survivor!`,
      turnNonce: nextNonce,
      alert: makeAlert(
        `${victim.name} flipped ${flipped.length} cards on ${chosenColor.toUpperCase()} Roulette and was knocked out! ${winner.name} wins!`,
        'win',
        nextNonce
      ),
    };
  }

  // Victim loses their turn after Color Roulette
  const nextIdx = getNextActiveIndex(koCheck.players, victimIdx, state.direction, 1);
  const koNote =
    koCheck.knockedOutNames.length > 0
      ? ` ${koCheck.knockedOutNames[0]} hit 25+ cards and is OUT!`
      : '';

  return {
    ...state,
    players: koCheck.players,
    drawPile: koCheck.drawPile,
    discardPile: workingDiscard,
    activeColor: chosenColor,
    currentPlayerIndex: nextIdx,
    awaitingRoulettePlayerId: null,
    hasDrawnThisTurn: false,
    caughtTargetId: koCheck.caughtTargetId,
    turnNonce: nextNonce,
    turnId: state.turnId + 1,
    alert: makeAlert(
      `Color Roulette (${chosenColor.toUpperCase()}): ${victim.name} took ${flipped.length} cards & lost turn!${koNote}`,
      koNote ? 'knockout' : 'info',
      nextNonce
    ),
  };
}

export function applyPlayCard(
  state: GameState,
  playerId: string,
  cardId: string,
  chosenColor?: CardColor,
  swapTargetId?: string
): { nextState: GameState; error?: string } {
  if (state.phase !== 'PLAYING' || state.awaitingRoulettePlayerId) {
    return { nextState: state, error: 'Cannot play a card right now.' };
  }

  const currentIdx = state.currentPlayerIndex;
  const current = state.players[currentIdx];
  if (!current || current.id !== playerId || !isPlayerActive(current)) {
    return { nextState: state, error: 'Not your turn.' };
  }

  const cardIdx = current.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) {
    return { nextState: state, error: 'Card not in hand.' };
  }

  const card = current.hand[cardIdx];
  const topCard = state.discardPile[state.discardPile.length - 1];
  const check = isValidPlay(
    card,
    topCard,
    state.activeColor,
    state.pendingDrawCount,
    state.pendingDrawMinValue
  );
  if (!check.valid) {
    return { nextState: state, error: check.reason };
  }

  // Wild cards except Color Roulette require player's chosenColor
  if (card.color === 'wild' && card.value !== 'wild_color_roulette' && !chosenColor) {
    return { nextState: state, error: 'Choose a color for your Wild card.' };
  }

  const beforeCount = current.hand.length;
  let newHand = current.hand.filter((c) => c.id !== cardId);
  let extraDiscards: UnoCard[] = [];

  // Discard All removes ALL other cards in hand matching this card's color
  if (card.value === 'discard_all' && card.color !== 'wild') {
    extraDiscards = newHand.filter((c) => c.color === card.color);
    newHand = newHand.filter((c) => c.color !== card.color);
  }

  const afterCount = newHand.length;
  const didWin = afterCount === 0;
  const nextNonce = state.turnNonce + 1;

  // Latest-Offender UNO & CAUGHT tracking:
  // If player held 2 cards, played down to 1 card, and forgot UNO (calledUno === false),
  // immediately set caughtTargetId = player.id (overwriting any earlier un-caught offender!).
  let nextCaughtTargetId = state.caughtTargetId === current.id ? null : state.caughtTargetId;
  let nextCalledUno = current.calledUno;

  if (beforeCount === 2 && afterCount === 1) {
    if (!current.calledUno) {
      nextCaughtTargetId = current.id;
    }
  } else if (afterCount !== 1) {
    nextCalledUno = false;
  }

  let players = state.players.map((p, i) =>
    i === currentIdx
      ? {
          ...p,
          hand: newHand,
          calledUno: nextCalledUno,
          finished: didWin,
          finishRank: didWin ? 1 : null,
        }
      : p
  );

  // Put extra discarded cards beneath the played Discard All card so Discard All stays on top
  const nextDiscardPile = [...state.discardPile, ...extraDiscards, card];
  const nextActiveColor: CardColor =
    card.color === 'wild'
      ? chosenColor || state.activeColor
      : card.color;

  if (didWin) {
    return {
      nextState: {
        ...state,
        phase: 'GAME_OVER',
        players,
        discardPile: nextDiscardPile,
        activeColor: nextActiveColor,
        pendingDrawCount: 0,
        pendingDrawMinValue: 0,
        hasDrawnThisTurn: false,
        caughtTargetId: null,
        winnerId: current.id,
        winReason: `${current.name} emptied their hand!`,
        turnNonce: nextNonce,
        alert: makeAlert(`${current.name} wins NoMercyUno!`, 'win', nextNonce),
      },
    };
  }

  const activePlayers = players.filter(isPlayerActive);
  const activeCount = activePlayers.length;
  let nextDirection = state.direction;
  let nextPendingDraw = state.pendingDrawCount;
  let nextPendingMin = state.pendingDrawMinValue;
  let nextPlayerIndex = getNextActiveIndex(players, currentIdx, nextDirection, 1);
  let awaitingRoulettePlayerId: string | null = null;
  let note = `${current.name} played ${formatCardLabel(card)}`;

  if (card.color === 'wild' && card.value !== 'wild_color_roulette') {
    note += ` → ${nextActiveColor.toUpperCase()}`;
  }
  if (extraDiscards.length > 0) {
    note += ` (+${extraDiscards.length} ${card.color} dropped)`;
  }

  // Handle 0 Card: everyone passes their hand in play direction (only when 0 & 7 Bonus Rules ON)
  if (state.bonusZeroSevenEnabled && card.value === '0' && activeCount >= 2) {
    const activeIndices = players
      .map((p, i) => (isPlayerActive(p) ? i : -1))
      .filter((i) => i !== -1);

    const oldHands = new Map<number, UnoCard[]>();
    for (const idx of activeIndices) {
      oldHands.set(idx, players[idx].hand);
    }

    players = players.map((p, idx) => {
      if (!isPlayerActive(p)) return p;
      // Find who passes INTO idx (opposite of direction)
      const giverIdx = getNextActiveIndex(players, idx, nextDirection === 1 ? -1 : 1, 1);
      return {
        ...p,
        hand: oldHands.get(giverIdx) ?? p.hand,
        calledUno: false,
      };
    });
    // Hands rotated, so any un-caught offender's 1-card hand moved
    nextCaughtTargetId = null;
    note += ' — All hands rotated!';
  }

  // Handle 7 Card: swap hands with chosen target player (only when 0 & 7 Bonus Rules ON)
  if (state.bonusZeroSevenEnabled && card.value === '7' && activeCount >= 2) {
    const validTargets = activePlayers.filter((p) => p.id !== current.id);
    const chosenTarget =
      validTargets.find((p) => p.id === swapTargetId) ??
      (validTargets.length === 1 ? validTargets[0] : undefined);

    if (!chosenTarget) {
      return { nextState: state, error: 'Select a player to swap hands with.' };
    }

    const mySwapHand = [...players[currentIdx].hand];
    const targetSwapHand = [...chosenTarget.hand];

    players = players.map((p) => {
      if (p.id === current.id) {
        return { ...p, hand: targetSwapHand, calledUno: false };
      }
      if (p.id === chosenTarget.id) {
        return { ...p, hand: mySwapHand, calledUno: false };
      }
      return p;
    });

    if (nextCaughtTargetId === current.id || nextCaughtTargetId === chosenTarget.id) {
      nextCaughtTargetId = null;
    }
    note += ` — Swapped hands with ${chosenTarget.name}!`;
  }

  // Handle Action & Power Effects
  if (card.value === 'skip') {
    const skippedIdx = getNextActiveIndex(players, currentIdx, nextDirection, 1);
    nextPlayerIndex = getNextActiveIndex(players, currentIdx, nextDirection, 2);
    note += ` (${players[skippedIdx].name} skipped!)`;
  } else if (card.value === 'skip_everyone') {
    nextPlayerIndex = currentIdx;
    note += ' (Everyone skipped — play again!)';
  } else if (card.value === 'reverse') {
    if (activeCount === 2) {
      // Standard 2-player Reverse acts like Skip
      nextPlayerIndex = currentIdx;
      note += ' (Reverse Skip!)';
    } else {
      nextDirection = nextDirection === 1 ? -1 : 1;
      nextPlayerIndex = getNextActiveIndex(players, currentIdx, nextDirection, 1);
      note += ' (Direction reversed!)';
    }
  } else if (card.value === 'draw2') {
    nextPendingDraw += 2;
    nextPendingMin = Math.max(nextPendingMin, 2);
    nextPlayerIndex = getNextActiveIndex(players, currentIdx, nextDirection, 1);
    note += ` (Stack at +${nextPendingDraw}!)`;
  } else if (card.value === 'draw4') {
    nextPendingDraw += 4;
    nextPendingMin = Math.max(nextPendingMin, 4);
    nextPlayerIndex = getNextActiveIndex(players, currentIdx, nextDirection, 1);
    note += ` (Stack at +${nextPendingDraw}!)`;
  } else if (card.value === 'wild_draw6') {
    nextPendingDraw += 6;
    nextPendingMin = Math.max(nextPendingMin, 6);
    nextPlayerIndex = getNextActiveIndex(players, currentIdx, nextDirection, 1);
    note += ` (Stack at +${nextPendingDraw}!)`;
  } else if (card.value === 'wild_draw10') {
    nextPendingDraw += 10;
    nextPendingMin = Math.max(nextPendingMin, 10);
    nextPlayerIndex = getNextActiveIndex(players, currentIdx, nextDirection, 1);
    note += ` (Stack at +${nextPendingDraw}!)`;
  } else if (card.value === 'wild_reverse_draw4') {
    nextPendingDraw += 4;
    nextPendingMin = Math.max(nextPendingMin, 4);
    if (activeCount === 2) {
      // Rebounds directly onto the player who played it in 2-player games
      nextPlayerIndex = currentIdx;
      note += ` (Rebounded! Stack +${nextPendingDraw} on ${current.name}!)`;
    } else {
      nextDirection = nextDirection === 1 ? -1 : 1;
      nextPlayerIndex = getNextActiveIndex(players, currentIdx, nextDirection, 1);
      note += ` (Reversed! Stack at +${nextPendingDraw}!)`;
    }
  } else if (card.value === 'wild_color_roulette') {
    const victimIdx = getNextActiveIndex(players, currentIdx, nextDirection, 1);
    nextPlayerIndex = victimIdx;
    awaitingRoulettePlayerId = players[victimIdx].id;
    note = `${current.name} played Color Roulette! ${players[victimIdx].name} must pick a color.`;
  }

  return {
    nextState: {
      ...state,
      players,
      discardPile: nextDiscardPile,
      activeColor: nextActiveColor,
      currentPlayerIndex: nextPlayerIndex,
      direction: nextDirection,
      pendingDrawCount: nextPendingDraw,
      pendingDrawMinValue: nextPendingMin,
      hasDrawnThisTurn: false,
      awaitingRoulettePlayerId,
      caughtTargetId: nextCaughtTargetId,
      turnNonce: nextNonce,
      turnId: state.turnId + 1,
      alert: makeAlert(note, 'info', nextNonce),
    },
  };
}

export function applyPlayCombo(
  state: GameState,
  playerId: string,
  cardIds: string[],
  swapTargetId?: string
): { nextState: GameState; error?: string } {
  if (state.phase !== 'PLAYING' || state.awaitingRoulettePlayerId) {
    return { nextState: state, error: 'Cannot play cards right now.' };
  }
  if (state.pendingDrawCount > 0) {
    return { nextState: state, error: 'Cannot combo number cards during a draw stack.' };
  }

  const currentIdx = state.currentPlayerIndex;
  const current = state.players[currentIdx];
  if (!current || current.id !== playerId || !isPlayerActive(current)) {
    return { nextState: state, error: 'Not your turn.' };
  }

  const uniqueIds = Array.from(new Set(cardIds));
  if (uniqueIds.length < 2) {
    return { nextState: state, error: 'Combo requires 2 or more identical number cards.' };
  }

  const comboCards: UnoCard[] = [];
  for (const cid of uniqueIds) {
    const found = current.hand.find((c) => c.id === cid);
    if (!found) {
      return { nextState: state, error: 'One or more combo cards are not in hand.' };
    }
    comboCards.push(found);
  }

  const first = comboCards[0];
  if (!isNumberCard(first)) {
    return { nextState: state, error: 'Multi-play is only allowed for normal number cards (0–9).' };
  }

  const allExactMatch = comboCards.every(
    (c) => isNumberCard(c) && c.color === first.color && c.value === first.value
  );
  if (!allExactMatch) {
    return { nextState: state, error: 'All combo cards must share the exact same color and number.' };
  }

  const topCard = state.discardPile[state.discardPile.length - 1];
  const check = isValidPlay(first, topCard, state.activeColor, 0, 0);
  if (!check.valid) {
    return { nextState: state, error: check.reason };
  }

  const idSet = new Set(uniqueIds);
  const beforeCount = current.hand.length;
  const newHand = current.hand.filter((c) => !idSet.has(c.id));
  const afterCount = newHand.length;
  const didWin = afterCount === 0;
  const nextNonce = state.turnNonce + 1;

  // UNO / CAUGHT synchronization for multi-card throw:
  // If combo leaves player with 1 card without calling UNO beforehand -> Latest-Offender caughtTargetId!
  let nextCaughtTargetId = state.caughtTargetId === current.id ? null : state.caughtTargetId;
  let nextCalledUno = current.calledUno;

  if (beforeCount >= 2 && afterCount === 1) {
    if (!current.calledUno) {
      nextCaughtTargetId = current.id;
    }
  } else if (afterCount !== 1) {
    nextCalledUno = false;
  }

  let players = state.players.map((p, i) =>
    i === currentIdx
      ? {
          ...p,
          hand: newHand,
          calledUno: nextCalledUno,
          finished: didWin,
          finishRank: didWin ? 1 : null,
        }
      : p
  );

  const nextDiscardPile = [...state.discardPile, ...comboCards];
  const nextActiveColor: CardColor = first.color === 'wild' ? state.activeColor : first.color;

  if (didWin) {
    return {
      nextState: {
        ...state,
        phase: 'GAME_OVER',
        players,
        discardPile: nextDiscardPile,
        activeColor: nextActiveColor,
        pendingDrawCount: 0,
        pendingDrawMinValue: 0,
        hasDrawnThisTurn: false,
        caughtTargetId: null,
        winnerId: current.id,
        winReason: `${current.name} emptied their hand with a x${comboCards.length} combo!`,
        turnNonce: nextNonce,
        alert: makeAlert(`${current.name} wins NoMercyUno!`, 'win', nextNonce),
      },
    };
  }

  const activePlayers = players.filter(isPlayerActive);
  const activeCount = activePlayers.length;
  let note = `Combo Play! x${comboCards.length} — ${current.name} threw ${comboCards.length}× ${formatCardLabel(first)}`;

  // Trigger 0 pass-hands effect ONCE for the combo turn (only when 0 & 7 Bonus Rules ON)
  if (state.bonusZeroSevenEnabled && first.value === '0' && activeCount >= 2) {
    const activeIndices = players
      .map((p, i) => (isPlayerActive(p) ? i : -1))
      .filter((i) => i !== -1);

    const oldHands = new Map<number, UnoCard[]>();
    for (const idx of activeIndices) {
      oldHands.set(idx, players[idx].hand);
    }

    players = players.map((p, idx) => {
      if (!isPlayerActive(p)) return p;
      const giverIdx = getNextActiveIndex(players, idx, state.direction === 1 ? -1 : 1, 1);
      return {
        ...p,
        hand: oldHands.get(giverIdx) ?? p.hand,
        calledUno: false,
      };
    });
    nextCaughtTargetId = null;
    note += ' — All hands rotated!';
  }

  // Trigger 7 swap-hands effect ONCE for the combo turn (only when 0 & 7 Bonus Rules ON)
  if (state.bonusZeroSevenEnabled && first.value === '7' && activeCount >= 2) {
    const validTargets = activePlayers.filter((p) => p.id !== current.id);
    const chosenTarget =
      validTargets.find((p) => p.id === swapTargetId) ??
      (validTargets.length === 1 ? validTargets[0] : undefined);

    if (!chosenTarget) {
      return { nextState: state, error: 'Select a player to swap hands with.' };
    }

    const mySwapHand = [...players[currentIdx].hand];
    const targetSwapHand = [...chosenTarget.hand];

    players = players.map((p) => {
      if (p.id === current.id) {
        return { ...p, hand: targetSwapHand, calledUno: false };
      }
      if (p.id === chosenTarget.id) {
        return { ...p, hand: mySwapHand, calledUno: false };
      }
      return p;
    });

    if (nextCaughtTargetId === current.id || nextCaughtTargetId === chosenTarget.id) {
      nextCaughtTargetId = null;
    }
    note += ` — Swapped hands with ${chosenTarget.name}!`;
  }

  const nextPlayerIndex = getNextActiveIndex(players, currentIdx, state.direction, 1);

  return {
    nextState: {
      ...state,
      players,
      discardPile: nextDiscardPile,
      activeColor: nextActiveColor,
      currentPlayerIndex: nextPlayerIndex,
      hasDrawnThisTurn: false,
      caughtTargetId: nextCaughtTargetId,
      turnNonce: nextNonce,
      turnId: state.turnId + 1,
      alert: makeAlert(note, 'info', nextNonce),
    },
  };
}

export function applyTurnTimeout(state: GameState, expectedTurnId?: number): GameState {
  if (state.phase !== 'PLAYING' || !state.turnTimerEnabled) return state;
  if (expectedTurnId !== undefined && state.turnId !== expectedTurnId) return state;

  const currentIdx = state.currentPlayerIndex;
  const current = state.players[currentIdx];
  if (!current || !isPlayerActive(current)) return state;

  const nextNonce = state.turnNonce + 1;
  const nextTurnId = state.turnId + 1;
  const skipMessage = `⏱️ ${current.name} skipped — did not play a card within 10 seconds!`;

  if (state.pendingDrawCount > 0) {
    const penalty = state.pendingDrawCount;
    const { drawn, drawPile, discardPile } = drawNCards(state.drawPile, state.discardPile, penalty);

    const rawPlayers = state.players.map((p, i) =>
      i === currentIdx ? { ...p, hand: [...p.hand, ...drawn], calledUno: false } : p
    );

    const nextCaught = state.caughtTargetId === current.id ? null : state.caughtTargetId;
    const koCheck = checkKnockoutsAndSurvivor(rawPlayers, drawPile, nextCaught);

    if (koCheck.survivorWinner) {
      const winner = koCheck.survivorWinner;
      return {
        ...state,
        phase: 'GAME_OVER',
        players: koCheck.players.map((p) =>
          p.id === winner.id ? { ...p, finished: true, finishRank: 1 } : p
        ),
        drawPile: koCheck.drawPile,
        discardPile,
        pendingDrawCount: 0,
        pendingDrawMinValue: 0,
        hasDrawnThisTurn: false,
        awaitingRoulettePlayerId: null,
        caughtTargetId: null,
        winnerId: winner.id,
        winReason: `${winner.name} is the last survivor!`,
        turnNonce: nextNonce,
        turnId: nextTurnId,
        alert: makeAlert(
          `${skipMessage} (${current.name} drew +${penalty} & hit 25+ cards — ${winner.name} wins!)`,
          'win',
          nextNonce
        ),
      };
    }

    const nextIdx = getNextActiveIndex(koCheck.players, currentIdx, state.direction, 1);
    const koNote =
      koCheck.knockedOutNames.length > 0
        ? ` (${koCheck.knockedOutNames[0]} drew +${penalty}, hit 25+, and is OUT!)`
        : ` (Drew +${penalty} stack penalty)`;

    return {
      ...state,
      players: koCheck.players,
      drawPile: koCheck.drawPile,
      discardPile,
      currentPlayerIndex: nextIdx,
      pendingDrawCount: 0,
      pendingDrawMinValue: 0,
      hasDrawnThisTurn: false,
      awaitingRoulettePlayerId: null,
      caughtTargetId: koCheck.caughtTargetId,
      turnNonce: nextNonce,
      turnId: nextTurnId,
      alert: makeAlert(`${skipMessage}${koNote}`, 'timeout', nextNonce),
    };
  }

  const updatedPlayers = state.players.map((p, i) =>
    i === currentIdx ? { ...p, calledUno: false } : p
  );
  const nextIdx = getNextActiveIndex(updatedPlayers, currentIdx, state.direction, 1);

  return {
    ...state,
    players: updatedPlayers,
    currentPlayerIndex: nextIdx,
    hasDrawnThisTurn: false,
    awaitingRoulettePlayerId: null,
    turnNonce: nextNonce,
    turnId: nextTurnId,
    alert: makeAlert(skipMessage, 'timeout', nextNonce),
  };
}

export function chooseBotMove(
  state: GameState,
  botPlayer: PlayerState
):
  | { kind: 'CALL_UNO' }
  | { kind: 'ROULETTE_PICK'; chosenColor: CardColor }
  | { kind: 'PLAY'; cardId: string; chosenColor?: CardColor; swapTargetId?: string }
  | { kind: 'DRAW' }
  | { kind: 'PASS' } {
  if (state.awaitingRoulettePlayerId === botPlayer.id) {
    const counts: Record<CardColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 };
    for (const c of botPlayer.hand) {
      if (c.color !== 'wild') counts[c.color]++;
    }
    const bestColor = (Object.keys(counts) as CardColor[]).sort((a, b) => counts[b] - counts[a])[0];
    return { kind: 'ROULETTE_PICK', chosenColor: bestColor };
  }

  const topCard = state.discardPile[state.discardPile.length - 1];
  const playableCards = botPlayer.hand.filter(
    (c) =>
      isValidPlay(
        c,
        topCard,
        state.activeColor,
        state.pendingDrawCount,
        state.pendingDrawMinValue
      ).valid
  );

  if (botPlayer.hand.length === 2 && !botPlayer.calledUno && playableCards.length > 0) {
    if (cryptoRandomInt(100) < 75) {
      return { kind: 'CALL_UNO' };
    }
  }

  if (playableCards.length > 0) {
    const activeCount = state.players.filter(isPlayerActive).length;
    // Avoid rebounding Wild Reverse Draw 4 onto self in 2-player if another card is playable
    const safeChoices =
      activeCount === 2 && playableCards.length > 1
        ? playableCards.filter((c) => c.value !== 'wild_reverse_draw4')
        : playableCards;
    const chosen = safeChoices[0] ?? playableCards[0];

    let chosenColor: CardColor | undefined;
    if (chosen.color === 'wild' && chosen.value !== 'wild_color_roulette') {
      const counts: Record<CardColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 };
      for (const c of botPlayer.hand) {
        if (c.color !== 'wild') counts[c.color]++;
      }
      chosenColor = (Object.keys(counts) as CardColor[]).sort((a, b) => counts[b] - counts[a])[0];
    }

    let swapTargetId: string | undefined;
    if (state.bonusZeroSevenEnabled && chosen.value === '7') {
      const opponents = state.players
        .filter((p) => isPlayerActive(p) && p.id !== botPlayer.id)
        .sort((a, b) => a.hand.length - b.hand.length);
      swapTargetId = opponents[0]?.id;
    }

    return { kind: 'PLAY', cardId: chosen.id, chosenColor, swapTargetId };
  }

  if (!state.hasDrawnThisTurn || state.pendingDrawCount > 0) {
    return { kind: 'DRAW' };
  }

  return { kind: 'PASS' };
}
