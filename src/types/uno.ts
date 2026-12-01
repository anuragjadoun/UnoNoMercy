export type CardColor = 'red' | 'yellow' | 'green' | 'blue';
export type CardPalette = CardColor | 'wild';

export type NumberValue = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';
export type SpecialValue = 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4';
export type CardValue = NumberValue | SpecialValue;

export interface UnoCard {
  id: string;
  color: CardPalette;
  value: CardValue;
}

export type TransportKind = 'host' | 'webrtc' | 'relay' | 'bot';

export interface LobbyPlayer {
  id: string;
  name: string;
  isHost: boolean;
  isBot: boolean;
  transport: TransportKind;
}

export interface PlayerState {
  id: string;
  name: string;
  isHost: boolean;
  isBot: boolean;
  transport: TransportKind;
  hand: UnoCard[];
  calledUno: boolean;
  unoVulnerable: boolean;
  finished: boolean;
  finishRank: number | null;
}

export type GamePhase = 'LOBBY' | 'PLAYING' | 'GAME_OVER';

export interface GameAlert {
  id: number;
  text: string;
  kind: 'info' | 'caught' | 'uno' | 'win' | 'error';
}

export interface GameState {
  phase: GamePhase;
  roomCode: string;
  players: PlayerState[];
  drawPile: UnoCard[];
  discardPile: UnoCard[];
  activeColor: CardColor;
  currentPlayerIndex: number;
  direction: 1 | -1;
  hasDrawnThisTurn: boolean;
  finishedCount: number;
  loserId: string | null;
  alert: GameAlert | null;
  turnNonce: number;
}

export interface PublicRoomSummary {
  code: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
}

export type ClientAction =
  | { type: 'PLAY_CARD'; playerId: string; cardId: string; chosenColor?: CardColor }
  | { type: 'DRAW_CARD'; playerId: string }
  | { type: 'PASS_TURN'; playerId: string }
  | { type: 'CALL_UNO'; playerId: string }
  | { type: 'CATCH_UNO'; playerId: string };
