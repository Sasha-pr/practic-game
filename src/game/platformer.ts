import type { Checkpoint, InputState, LevelDef, Platform, Rect } from './types'

const GRAVITY = 1800
const MOVE_SPEED = 260
const JUMP_VELOCITY = -560
const PLAYER_W = 34
const PLAYER_H = 44

function aabb(a: Rect, b: Rect) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

export class PlatformerWorld {
  level: LevelDef
  checkpoints: Checkpoint[]
  player = { x: 0, y: 0, vx: 0, vy: 0, onGround: false, facing: 1 }
  cameraX = 0
  finished = false
  private viewW = 960
  private viewH = 540
  private time = 0
  private chestPulse = 0

  constructor(level: LevelDef) {
    this.level = level
    this.checkpoints = level.checkpoints.map((c) => ({ ...c, opened: false }))
    this.resetPlayer()
  }

  resetPlayer() {
    this.player.x = this.level.spawn.x
    this.player.y = this.level.spawn.y
    this.player.vx = 0
    this.player.vy = 0
    this.player.onGround = false
    this.finished = false
  }

  setView(w: number, h: number) {
    this.viewW = w
    this.viewH = h
  }

  allChestsOpened() {
    return this.checkpoints.every((c) => c.opened)
  }

  nextClosedChest(): Checkpoint | null {
    return this.checkpoints.find((c) => !c.opened) ?? null
  }

  update(dt: number, input: InputState) {
    this.time += dt
    this.chestPulse += dt

    const p = this.player
    let ax = 0
    if (input.left) ax -= 1
    if (input.right) ax += 1
    p.facing = ax !== 0 ? Math.sign(ax) : p.facing
    p.vx = ax * MOVE_SPEED
    p.vy += GRAVITY * dt

    if (input.jumpPressed && p.onGround) {
      p.vy = JUMP_VELOCITY
      p.onGround = false
    }

    p.x += p.vx * dt
    this.resolveCollisions('x')
    p.y += p.vy * dt
    p.onGround = false
    this.resolveCollisions('y')

    if (p.x < 0) p.x = 0
    if (p.x + PLAYER_W > this.level.width) p.x = this.level.width - PLAYER_W

    if (p.y > this.viewH + 120) {
      this.resetPlayer()
    }

    this.cameraX = Math.max(
      0,
      Math.min(this.level.width - this.viewW, p.x + PLAYER_W / 2 - this.viewW / 2),
    )

    if (this.allChestsOpened() && aabb(this.playerRect(), this.level.goal)) {
      this.finished = true
    }
  }

  private playerRect(): Rect {
    return { x: this.player.x, y: this.player.y, w: PLAYER_W, h: PLAYER_H }
  }

  private resolveCollisions(axis: 'x' | 'y') {
    const pret = this.playerRect()
    for (const plat of this.level.platforms) {
      if (!aabb(pret, plat)) continue
      if (axis === 'x') {
        if (this.player.vx > 0) this.player.x = plat.x - PLAYER_W
        else if (this.player.vx < 0) this.player.x = plat.x + plat.w
        this.player.vx = 0
        pret.x = this.player.x
      } else {
        if (this.player.vy > 0) {
          this.player.y = plat.y - PLAYER_H
          this.player.vy = 0
          this.player.onGround = true
        } else if (this.player.vy < 0) {
          this.player.y = plat.y + plat.h
          this.player.vy = 0
        }
        pret.y = this.player.y
      }
    }
  }

  touchingChest(): Checkpoint | null {
    const pret = this.playerRect()
    for (const chest of this.checkpoints) {
      if (chest.opened) continue
      const zone = { x: chest.x - 8, y: chest.y - 8, w: chest.w + 16, h: chest.h + 16 }
      if (aabb(pret, zone)) return chest
    }
    return null
  }

  draw(ctx: CanvasRenderingContext2D) {
    const cam = this.cameraX
    this.drawBackdrop(ctx, cam)
    for (const plat of this.level.platforms) this.drawPlatform(ctx, plat, cam)
    for (const chest of this.checkpoints) this.drawChest(ctx, chest, cam)
    this.drawGoal(ctx, cam)
    this.drawPlayer(ctx, cam)
    this.drawHint(ctx)
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D, cam: number) {
    const g = ctx.createLinearGradient(0, 0, 0, this.viewH)
    g.addColorStop(0, '#12294a')
    g.addColorStop(0.55, '#0c1d36')
    g.addColorStop(1, '#081526')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, this.viewW, this.viewH)

    // distant hills
    ctx.fillStyle = '#14304f'
    ctx.beginPath()
    ctx.moveTo(0, 360)
    for (let x = 0; x <= this.viewW; x += 40) {
      const wx = x + cam * 0.2
      const y = 340 + Math.sin(wx * 0.01) * 18 + Math.cos(wx * 0.02) * 10
      ctx.lineTo(x, y)
    }
    ctx.lineTo(this.viewW, this.viewH)
    ctx.lineTo(0, this.viewH)
    ctx.fill()

    // moon
    const moonX = this.viewW * 0.82 - cam * 0.05
    ctx.fillStyle = '#f5f0d8'
    ctx.beginPath()
    ctx.arc(moonX, 78, 28, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#12294a'
    ctx.beginPath()
    ctx.arc(moonX + 10, 70, 22, 0, Math.PI * 2)
    ctx.fill()

    // soft trees in parallax
    for (let i = 0; i < 8; i++) {
      const tx = ((i * 220 - cam * 0.35) % (this.viewW + 120)) - 40
      this.drawPine(ctx, tx, 300 + (i % 3) * 8, 0.7 + (i % 2) * 0.15)
    }
  }

  private drawPine(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(scale, scale)
    ctx.fillStyle = '#1a4d38'
    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      ctx.moveTo(0, -90 + i * 22)
      ctx.lineTo(34 - i * 4, -20 + i * 18)
      ctx.lineTo(-34 + i * 4, -20 + i * 18)
      ctx.closePath()
      ctx.fill()
    }
    ctx.fillStyle = '#6b4226'
    ctx.fillRect(-5, 0, 10, 28)
    ctx.restore()
  }

  private drawPlatform(ctx: CanvasRenderingContext2D, plat: Platform, cam: number) {
    const x = plat.x - cam
    const y = plat.y
    if (x + plat.w < -20 || x > this.viewW + 20) return

    if (plat.kind === 'ground') {
      ctx.fillStyle = '#254864'
      ctx.fillRect(x, y, plat.w, plat.h)
      ctx.fillStyle = '#dce9f7'
      ctx.fillRect(x, y, plat.w, 10)
      for (let sx = 8; sx < plat.w; sx += 28) {
        ctx.fillStyle = 'rgba(255,255,255,0.35)'
        ctx.beginPath()
        ctx.ellipse(x + sx, y + 4, 7, 3, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    } else if (plat.kind === 'ice') {
      ctx.fillStyle = '#7eb7e0'
      ctx.fillRect(x, y, plat.w, plat.h)
      ctx.fillStyle = 'rgba(255,255,255,0.55)'
      ctx.fillRect(x + 4, y + 3, plat.w - 8, 5)
    } else {
      ctx.fillStyle = '#8b5a2b'
      ctx.fillRect(x, y, plat.w, plat.h)
      ctx.strokeStyle = 'rgba(0,0,0,0.2)'
      ctx.strokeRect(x + 0.5, y + 0.5, plat.w - 1, plat.h - 1)
      ctx.fillStyle = '#c9874a'
      ctx.fillRect(x, y, plat.w, 5)
    }
  }

  private drawChest(ctx: CanvasRenderingContext2D, chest: Checkpoint, cam: number) {
    const x = chest.x - cam
    const y = chest.y + Math.sin(this.chestPulse * 3 + chest.x * 0.01) * (chest.opened ? 0 : 2)
    ctx.save()
    if (chest.opened) {
      ctx.globalAlpha = 0.55
      ctx.fillStyle = '#6b4226'
      ctx.fillRect(x, y + 18, chest.w, chest.h - 18)
      ctx.fillStyle = '#f0c75e'
      ctx.fillRect(x - 2, y + 8, chest.w + 4, 12)
    } else {
      ctx.fillStyle = '#8b5a2b'
      ctx.fillRect(x, y + 14, chest.w, chest.h - 14)
      ctx.fillStyle = '#c43b3b'
      ctx.fillRect(x, y, chest.w, 18)
      ctx.fillStyle = '#f0c75e'
      ctx.fillRect(x + chest.w / 2 - 4, y + 16, 8, 18)
      ctx.beginPath()
      ctx.arc(x + chest.w / 2, y + 28, 4, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(240,199,94,0.35)'
      ctx.beginPath()
      ctx.arc(x + chest.w / 2, y - 8, 10 + Math.sin(this.chestPulse * 4) * 2, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  private drawGoal(ctx: CanvasRenderingContext2D, cam: number) {
    const g = this.level.goal
    const x = g.x - cam
    const locked = !this.allChestsOpened()
    ctx.save()
    this.drawPine(ctx, x + 28, g.y + g.h - 10, 1.15)
    // ornaments
    const ornaments = [
      ['#c43b3b', -12, -48],
      ['#f0c75e', 10, -62],
      ['#4d8fd6', 0, -34],
      ['#c43b3b', 14, -42],
    ] as const
    for (const [color, ox, oy] of ornaments) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(x + 28 + ox, g.y + g.h - 10 + oy, 5, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#f0c75e'
    ctx.beginPath()
    ctx.moveTo(x + 28, g.y - 18)
    ctx.lineTo(x + 36, g.y - 4)
    ctx.lineTo(x + 20, g.y - 4)
    ctx.closePath()
    ctx.fill()

    if (locked) {
      ctx.fillStyle = 'rgba(7,20,38,0.55)'
      ctx.fillRect(x - 10, g.y - 24, g.w + 40, g.h + 40)
      ctx.fillStyle = '#a8bdd8'
      ctx.font = '700 12px Manrope, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('откройте сундук', x + 28, g.y - 8)
    } else {
      ctx.fillStyle = '#f0c75e'
      ctx.font = '800 12px Manrope, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('финиш', x + 28, g.y - 10)
    }
    ctx.restore()
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, cam: number) {
    const p = this.player
    const x = p.x - cam
    const y = p.y
    const bounce = p.onGround ? Math.abs(Math.sin(this.time * 10)) * 1.5 : 0

    ctx.save()
    ctx.translate(x + PLAYER_W / 2, y + PLAYER_H - bounce)
    ctx.scale(p.facing, 1)

    // scarf / body as gift-runner
    ctx.fillStyle = '#dce9f7'
    ctx.beginPath()
    ctx.ellipse(0, -34, 13, 12, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#c43b3b'
    ctx.fillRect(-12, -24, 24, 22)
    ctx.fillStyle = '#f0c75e'
    ctx.fillRect(-3, -24, 6, 22)
    ctx.fillRect(-12, -14, 24, 5)
    ctx.fillStyle = '#1f6b4a'
    ctx.fillRect(-14, -26, 28, 5)
    ctx.beginPath()
    ctx.moveTo(10, -24)
    ctx.lineTo(18, -10)
    ctx.lineTo(8, -12)
    ctx.closePath()
    ctx.fill()

    // eyes
    ctx.fillStyle = '#0b1a33'
    ctx.beginPath()
    ctx.arc(-4, -36, 2, 0, Math.PI * 2)
    ctx.arc(4, -36, 2, 0, Math.PI * 2)
    ctx.fill()

    // legs
    ctx.strokeStyle = '#254864'
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    const gait = p.onGround && Math.abs(p.vx) > 10 ? Math.sin(this.time * 14) * 6 : 0
    ctx.beginPath()
    ctx.moveTo(-5, -2)
    ctx.lineTo(-5 - gait, 8)
    ctx.moveTo(5, -2)
    ctx.lineTo(5 + gait, 8)
    ctx.stroke()
    ctx.restore()
  }

  private drawHint(ctx: CanvasRenderingContext2D) {
    const chest = this.touchingChest()
    ctx.save()
    const text = chest
      ? 'Нажмите / коснитесь сундука — откроется «три в ряд»'
      : this.allChestsOpened()
        ? 'Бегите к ёлке на финише'
        : this.level.themeHint
    ctx.font = '600 13px Manrope, sans-serif'
    const width = ctx.measureText(text).width + 20
    ctx.fillStyle = 'rgba(7, 20, 38, 0.78)'
    ctx.fillRect(10, this.viewH - 36, width, 26)
    ctx.fillStyle = '#e8f2ff'
    ctx.textAlign = 'left'
    ctx.fillText(text, 20, this.viewH - 18)
    ctx.restore()
  }
}
