type Flake = {
  x: number
  y: number
  r: number
  speed: number
  drift: number
  alpha: number
}

export class Snowfield {
  private flakes: Flake[] = []
  private width = 960
  private height = 540

  constructor(count = 70) {
    for (let i = 0; i < count; i++) {
      this.flakes.push(this.makeFlake(true))
    }
  }

  resize(width: number, height: number) {
    this.width = width
    this.height = height
  }

  private makeFlake(anywhere: boolean): Flake {
    return {
      x: Math.random() * this.width,
      y: anywhere ? Math.random() * this.height : -8,
      r: 1.2 + Math.random() * 2.4,
      speed: 18 + Math.random() * 42,
      drift: -12 + Math.random() * 24,
      alpha: 0.35 + Math.random() * 0.5,
    }
  }

  update(dt: number) {
    for (const f of this.flakes) {
      f.y += f.speed * dt
      f.x += f.drift * dt
      if (f.y > this.height + 10 || f.x < -20 || f.x > this.width + 20) {
        Object.assign(f, this.makeFlake(false))
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, cameraX = 0) {
    ctx.save()
    for (const f of this.flakes) {
      ctx.globalAlpha = f.alpha
      ctx.fillStyle = '#eef6ff'
      ctx.beginPath()
      ctx.arc(f.x - cameraX * 0.15, f.y, f.r, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
}
