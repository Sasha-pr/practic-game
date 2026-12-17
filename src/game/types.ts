export type ScreenId = 'start' | 'play' | 'match3' | 'levelComplete' | 'win' | 'lose'

export type Rect = { x: number; y: number; w: number; h: number }

export type Platform = Rect & { kind?: 'ground' | 'ice' | 'wood' }

export type Checkpoint = Rect & {
  id: string
  opened: boolean
  label: string
}

export type LevelDef = {
  id: number
  title: string
  width: number
  platforms: Platform[]
  checkpoints: Omit<Checkpoint, 'opened'>[]
  spawn: { x: number; y: number }
  goal: Rect
  matchGoal: number
  matchMoves: number
  themeHint: string
}

export type InputState = {
  left: boolean
  right: boolean
  jump: boolean
  jumpPressed: boolean
}

export type GemKind = 0 | 1 | 2 | 3 | 4

export type MatchCell = {
  kind: GemKind
  matched?: boolean
  fallFrom?: number
}
