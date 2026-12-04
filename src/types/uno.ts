export type CardColor = 'red' | 'yellow' | 'green' | 'blue';
export type CardPalette = CardColor | 'wild';

export type NumberValue = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';
export type ColoredActionValue =
  | 'skip'
  | 'skip_everyone'
  | 'reverse'
  | 'draw2'
  | 'draw4'
  | 'discard_all';
export type WildPowerValue =
  | 'wild_reverse_draw4'
  | 'wild_draw6'
  | 'wild_draw10'
  | 'wild_color_roulette';

export type CardValue = NumberValue | ColoredActionValue | WildPowerValue;

export interface UnoCard {
  id: string;
  color: CardPalette;
  value: CardValue;
}

export type TransportKind = 'host' | 'webrtc' | 'relay' | 'bot';

export interface LobbyPlayer {
  id: string;
  name: string;
  avatarIndex: number;
  isHost: boolean;
  isBot: boolean;
  transport: TransportKind;
}

export interface PlayerState {
  id: string;
  name: string;
  avatarIndex: number;
  isHost: boolean;
  isBot: boolean;
  transport: TransportKind;
  hand: UnoCard[];
  calledUno: boolean;
  finished: boolean;
  eliminated: boolean;
  finishRank: number | null;
}

export type GamePhase = 'LOBBY' | 'PLAYING' | 'GAME_OVER';

export interface GameAlert {
  id: number;
  text: string;
  kind: 'info' | 'caught' | 'uno' | 'win' | 'knockout' | 'error' | 'timeout';
}

export interface GameState {
  phase: GamePhase;
  roomCode: string;
  bonusZeroSevenEnabled: boolean;
  turnTimerEnabled: boolean;
  players: PlayerState[];
  drawPile: UnoCard[];
  discardPile: UnoCard[];
  activeColor: CardColor;
  currentPlayerIndex: number;
  direction: 1 | -1;
  pendingDrawCount: number;
  pendingDrawMinValue: number;
  hasDrawnThisTurn: boolean;
  awaitingRoulettePlayerId: string | null;
  caughtTargetId: string | null;
  winnerId: string | null;
  winReason: string | null;
  alert: GameAlert | null;
  turnNonce: number;
  turnId: number;
}

export interface PublicRoomSummary {
  code: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
}

export type ClientAction =
  | {
      type: 'PLAY_CARD';
      playerId: string;
      cardId: string;
      chosenColor?: CardColor;
      swapTargetId?: string;
    }
  | {
      type: 'PLAY_COMBO';
      playerId: string;
      cardIds: string[];
      swapTargetId?: string;
    }
  | { type: 'DRAW_CARD'; playerId: string }
  | { type: 'PASS_TURN'; playerId: string }
  | { type: 'CALL_UNO'; playerId: string }
  | { type: 'CATCH_UNO'; playerId: string }
  | { type: 'ROULETTE_PICK_COLOR'; playerId: string; chosenColor: CardColor };
