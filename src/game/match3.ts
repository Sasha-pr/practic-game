import type { GemKind, MatchCell } from './types'

const SIZE = 6
const KINDS = 5

const COLORS: Record<GemKind, { fill: string; gloss: string }> = {
  0: { fill: '#c43b3b', gloss: '#f08a8a' },
  1: { fill: '#f0c75e', gloss: '#fff1b8' },
  2: { fill: '#1f6b4a', gloss: '#6fc49a' },
  3: { fill: '#4d8fd6', gloss: '#b7d8ff' },
  4: { fill: '#8b5a2b', gloss: '#d4a574' },
}

function randKind(): GemKind {
  return Math.floor(Math.random() * KINDS) as GemKind
}

function wait(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outer: number,
  inner: number,
) {
  let rot = (Math.PI / 2) * 3
  const step = Math.PI / spikes
  ctx.beginPath()
  ctx.moveTo(cx, cy - outer)
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outer, cy + Math.sin(rot) * outer)
    rot += step
    ctx.lineTo(cx + Math.cos(rot) * inner, cy + Math.sin(rot) * inner)
    rot += step
  }
  ctx.closePath()
  ctx.fill()
}

function drawGem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  kind: GemKind,
  selected: boolean,
  pulse: number,
  matched: boolean,
) {
  const color = COLORS[kind]
  const bob = selected ? Math.sin(pulse * 8) * 2 : 0
  ctx.save()
  ctx.translate(x, y + bob)

  if (selected) {
    ctx.shadowColor = 'rgba(240, 199, 94, 0.7)'
    ctx.shadowBlur = 12
  }

  ctx.fillStyle = matched ? '#ffffff' : color.fill
  roundRect(ctx, 0, 0, s, s, 10)
  ctx.fill()

  ctx.shadowBlur = 0
  ctx.fillStyle = color.gloss
  ctx.globalAlpha = 0.35
  roundRect(ctx, 4, 4, s * 0.45, s * 0.28, 6)
  ctx.fill()
  ctx.globalAlpha = 1

  ctx.fillStyle = '#fff8e7'
  ctx.globalAlpha = 0.9
  if (kind === 0) {
    ctx.beginPath()
    ctx.arc(s / 2, s / 2, s * 0.22, 0, Math.PI * 2)
    ctx.fill()
  } else if (kind === 1) {
    drawStar(ctx, s / 2, s / 2, 5, s * 0.28, s * 0.12)
  } else if (kind === 2) {
    ctx.beginPath()
    ctx.moveTo(s / 2, s * 0.22)
    ctx.lineTo(s * 0.72, s * 0.72)
    ctx.lineTo(s * 0.28, s * 0.72)
    ctx.closePath()
    ctx.fill()
  } else if (kind === 3) {
    ctx.beginPath()
    ctx.moveTo(s * 0.25, s * 0.65)
    ctx.lineTo(s * 0.5, s * 0.25)
    ctx.lineTo(s * 0.75, s * 0.65)
    ctx.closePath()
    ctx.fill()
  } else {
    ctx.fillRect(s * 0.28, s * 0.28, s * 0.44, s * 0.44)
    ctx.fillStyle = color.fill
    ctx.fillRect(s * 0.45, s * 0.28, s * 0.1, s * 0.44)
    ctx.fillRect(s * 0.28, s * 0.45, s * 0.44, s * 0.1)
  }
  ctx.restore()
}

export class Match3Board {
  readonly size = SIZE
  cells: MatchCell[][] = []
  selected: { r: number; c: number } | null = null
  matchesDone = 0
  movesLeft: number
  goal: number
  animating = false
  message = ''
  private cellSize = 52
  private originX = 0
  private originY = 0
  private pulse = 0

  constructor(goal: number, moves: number) {
    this.goal = goal
    this.movesLeft = moves
    this.resetBoard()
  }

  resetBoard() {
    do {
      this.cells = Array.from({ length: SIZE }, () =>
        Array.from({ length: SIZE }, () => ({ kind: randKind() })),
      )
      this.clearInitialMatches()
    } while (this.findMatches().length > 0)
    this.selected = null
    this.message = ''
  }

  private clearInitialMatches() {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        while (this.wouldMatch(r, c, this.cells[r][c].kind)) {
          this.cells[r][c].kind = randKind()
        }
      }
    }
  }

  private wouldMatch(r: number, c: number, kind: GemKind): boolean {
    if (c >= 2 && this.cells[r][c - 1].kind === kind && this.cells[r][c - 2].kind === kind) {
      return true
    }
    if (r >= 2 && this.cells[r - 1][c].kind === kind && this.cells[r - 2][c].kind === kind) {
      return true
    }
    return false
  }

  layout(viewW: number, viewH: number) {
    this.cellSize = Math.min(56, Math.floor(Math.min(viewW, viewH) * 0.11))
    const boardW = this.cellSize * SIZE
    this.originX = Math.floor((viewW - boardW) / 2)
    this.originY = Math.floor(viewH * 0.22)
  }

  private findMatches(): { r: number; c: number }[] {
    const marked = new Set<string>()
    const key = (r: number, c: number) => `${r},${c}`

    for (let r = 0; r < SIZE; r++) {
      let run = 1
      for (let c = 1; c <= SIZE; c++) {
        const same = c < SIZE && this.cells[r][c].kind === this.cells[r][c - 1].kind
        if (same) run++
        else {
          if (run >= 3) {
            for (let k = 0; k < run; k++) marked.add(key(r, c - 1 - k))
          }
          run = 1
        }
      }
    }

    for (let c = 0; c < SIZE; c++) {
      let run = 1
      for (let r = 1; r <= SIZE; r++) {
        const same = r < SIZE && this.cells[r][c].kind === this.cells[r - 1][c].kind
        if (same) run++
        else {
          if (run >= 3) {
            for (let k = 0; k < run; k++) marked.add(key(r - 1 - k, c))
          }
          run = 1
        }
      }
    }

    return [...marked].map((s) => {
      const [r, c] = s.split(',').map(Number)
      return { r, c }
    })
  }

  private collapse() {
    for (let c = 0; c < SIZE; c++) {
      const kept: MatchCell[] = []
      for (let r = SIZE - 1; r >= 0; r--) {
        if (!this.cells[r][c].matched) {
          kept.push({ kind: this.cells[r][c].kind })
        }
      }
      for (let r = SIZE - 1; r >= 0; r--) {
        const next = kept[SIZE - 1 - r]
        this.cells[r][c] = next ?? { kind: randKind() }
      }
    }
  }

  private async resolve(onScore: (n: number) => void): Promise<boolean> {
    this.animating = true
    let any = false
    for (;;) {
      const matches = this.findMatches()
      if (matches.length === 0) break
      any = true
      const groups = Math.max(1, Math.floor(matches.length / 3))
      this.matchesDone += groups
      onScore(groups * 25 + matches.length * 5)
      for (const m of matches) this.cells[m.r][m.c].matched = true
      await wait(180)
      this.collapse()
      await wait(140)
    }
    this.animating = false
    return any
  }

  async trySelect(
    r: number,
    c: number,
    onScore: (n: number) => void,
  ): Promise<'ok' | 'fail' | 'busy' | 'done' | 'lost'> {
    if (this.animating) return 'busy'
    if (this.won) return 'done'
    if (this.lost) return 'lost'
    if (r < 0 || c < 0 || r >= SIZE || c >= SIZE) return 'busy'

    if (!this.selected) {
      this.selected = { r, c }
      return 'ok'
    }

    const sr = this.selected.r
    const sc = this.selected.c
    if (sr === r && sc === c) {
      this.selected = null
      return 'ok'
    }

    const adjacent = Math.abs(sr - r) + Math.abs(sc - c) === 1
    if (!adjacent) {
      this.selected = { r, c }
      return 'ok'
    }

    this.swap(sr, sc, r, c)
    this.selected = null
    this.movesLeft -= 1
    const matched = await this.resolve(onScore)
    if (!matched) {
      this.swap(sr, sc, r, c)
      this.message = 'Нет комбинации'
      await wait(280)
      this.message = ''
      if (this.movesLeft <= 0 && !this.won) return 'lost'
      return 'fail'
    }

    this.message = 'Отлично!'
    await wait(220)
    this.message = ''
    if (this.won) return 'done'
    if (this.movesLeft <= 0) return 'lost'
    return 'ok'
  }

  private swap(r1: number, c1: number, r2: number, c2: number) {
    const tmp = this.cells[r1][c1]
    this.cells[r1][c1] = this.cells[r2][c2]
    this.cells[r2][c2] = tmp
  }

  get won() {
    return this.matchesDone >= this.goal
  }

  get lost() {
    return this.movesLeft <= 0 && this.matchesDone < this.goal
  }

  hitTest(x: number, y: number): { r: number; c: number } | null {
    const c = Math.floor((x - this.originX) / this.cellSize)
    const r = Math.floor((y - this.originY) / this.cellSize)
    if (r < 0 || c < 0 || r >= SIZE || c >= SIZE) return null
    return { r, c }
  }

  update(dt: number) {
    this.pulse += dt
  }

  draw(ctx: CanvasRenderingContext2D, viewW: number, viewH: number) {
    this.layout(viewW, viewH)
    const pad = 18
    const panelW = this.cellSize * SIZE + pad * 2
    const panelH = this.cellSize * SIZE + pad * 2 + 54
    const panelX = this.originX - pad
    const panelY = this.originY - pad - 48

    ctx.save()
    ctx.fillStyle = 'rgba(7, 20, 38, 0.86)'
    roundRect(ctx, panelX, panelY, panelW, panelH, 16)
    ctx.fill()
    ctx.strokeStyle = 'rgba(168, 189, 216, 0.28)'
    ctx.lineWidth = 1.5
    ctx.stroke()

    ctx.fillStyle = '#f0c75e'
    ctx.font = '700 14px Manrope, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('Откройте сундук: три в ряд', viewW / 2, panelY + 24)

    ctx.fillStyle = '#a8bdd8'
    ctx.font = '600 13px Manrope, sans-serif'
    ctx.fillText(
      `Собрано ${this.matchesDone}/${this.goal} · Ходов ${this.movesLeft}`,
      viewW / 2,
      panelY + 44,
    )

    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const x = this.originX + c * this.cellSize
        const y = this.originY + r * this.cellSize
        const cell = this.cells[r][c]
        const selected = this.selected?.r === r && this.selected?.c === c
        drawGem(
          ctx,
          x + 3,
          y + 3,
          this.cellSize - 6,
          cell.kind,
          selected,
          this.pulse,
          !!cell.matched,
        )
      }
    }

    if (this.message) {
      ctx.fillStyle = 'rgba(240, 199, 94, 0.95)'
      ctx.font = '800 18px Manrope, sans-serif'
      ctx.fillText(this.message, viewW / 2, this.originY + this.cellSize * SIZE + 28)
    }
    ctx.restore()
  }
}
